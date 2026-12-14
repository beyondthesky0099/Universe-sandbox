#!/usr/bin/env python3
"""
The Nancy Grace Roman Space Telescope's first pictures, placed on the sky.

NASA released Roman's first images on 7 December 2026 (release 26-101). The JPEGs carry no sky
coordinates (no AVM tags), so each is plate-solved here: stars are found in the picture
(difference of Gaussians, which ignores smooth nebulosity) and matched by triangle patterns
(astroalign) to the brightest 2MASS point sources (Cutri et al. 2003, II/246 at VizieR) around a
first guess at the field. The match is refined by least squares on every star within 2 pixels,
and kept only if at least 100 stars agree. 2MASS sees in the near infrared, as Roman does, so the
same stars stand out in both, through dust and nebulae.

From the fit come the picture's centre, the position angle of its top edge (degrees east of
north) and its width and height on the sky. A mirror-image fit (as if the picture were flipped)
is rejected: astroalign fits rotations and scale only, so a flipped picture would find no match.

Writes public/data/roman/<slug>.jpg (1600 pixels wide) and public/data/roman-photos.json:
  { source, photos: [{ name, slug, ra, dec, pa, w, h, at, dims, z?, local?, what, credit, stars }] }

  pip install numpy scipy pillow astropy astroalign
  python3 scripts/build-roman-photos.py

Downloads are cached in node_modules/.cache/roman/.
"""
import io, json, math, os, sys, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage
import warnings
import astroalign as aa
from astropy.io import fits
from skimage.transform import SimilarityTransform

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CACHE = os.path.join(ROOT, 'node_modules/.cache/roman')
OUT = os.path.join(ROOT, 'public/data/roman')
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

NASA = 'https://www.nasa.gov/wp-content/uploads/2026/12/'
VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv'
SOURCE = 'NASA release 26-101 (7 December 2026), placed by matching stars to 2MASS (VizieR II/246)'
STSCI = 'NASA, STScI, Caltech/IPAC; image processing: '
PROC = 'Alyssa Pagan (STScI), Joseph DePasquale (STScI), Robert Hurt (Caltech/IPAC), Dario Fadda (STScI), Maxime Rizzo (NASA Goddard)'
PROC_J = 'Joseph DePasquale (STScI), Alyssa Pagan (STScI), Robert Hurt (Caltech/IPAC), Dario Fadda (STScI), Maxime Rizzo (NASA Goddard)'

# slug, name, NASA file, first guess (RA, Dec, faintest Ks to ask 2MASS for, or 'image' for stars
# found in the 2MASS survey image instead), box sides to try (degrees), map entry, dims, z,
# local (in the Milky Way or the LMC: sky only), sentence, credit.
TARGETS = [
    ('fornax-a', 'Fornax A', 'fornax-a-crop.jpg', (50.67, -37.21, None), [0.9], 'NGC1316', ['NGC1316', 'NGC1317'], None, False,
     'The giant galaxy NGC 1316, 65 million light-years away, wrapped in faint shells of stars from a merger that began about 3 billion years ago, with the spiral NGC 1317 beside it. Roman took the whole scene in one frame in 9 hours.',
     STSCI + PROC),
    ('abell-3128', 'Abell 3128', 'abell3128-crop.jpg', (52.66, -52.59, None), [0.9], None, [], 0.06, False,
     'A cluster of a few hundred galaxies 800 million light-years away, with hundreds of thousands of more distant galaxies behind it and Milky Way stars, with their spikes, in front.',
     'NASA, Caltech/IPAC, STScI; image processing: Robert Hurt (Caltech/IPAC), Alyssa Pagan (STScI), Joseph DePasquale (STScI), Dario Fadda (STScI), Vihang Mehta (Caltech/IPAC), Maxime Rizzo (NASA-GSFC)'),
    ('orion', 'Orion Nebula', 'orion-crop.jpg', (83.82, -5.39, None), [1.2, 2.0], None, [], None, True,
     'The Orion Nebula, 1,500 light-years away in Orion\'s sword: a nursery of stars and planets, from eight Roman fields of view stitched together.',
     STSCI + 'Joseph DePasquale (STScI), Robert Hurt (Caltech/IPAC), Alyssa Pagan (STScI), Dario Fadda (STScI), Maxime Rizzo (NASA Goddard)'),
    ('carina', 'Carina Nebula: Gum 31', 'carina-crop.jpg', (159.33, -58.62, None), [1.2], None, [], None, True,
     'Part of the Carina Nebula Complex: massive stars near the middle have blown the bubble Gum 31 with their radiation. From a billion-pixel mosaic Roman took in 9 hours.',
     STSCI + PROC_J),
    ('lmc', 'Large Magellanic Cloud', 'lmc-crop.jpg', (80.9, -69.75, 11), [2.5, 1.5, 4.0], None, [], None, True,
     'The bar of the Large Magellanic Cloud, 160,000 light-years away: part of a picture with 10 to 15 million stars, dense star clusters and galaxies far behind.',
     STSCI + PROC),
    ('galactic-centre', 'Milky Way core', 'galactic-center-crop.jpg', (266.42, -29.0, 'image'), [1.5, 2.5], None, [], None, True,
     'The crowded core of the Milky Way, 26,000 light-years away, seen through its dust in the infrared: part of a mosaic of 28 Roman fields of view and 300 million stars.',
     STSCI + PROC),
]

WIDTH = 1256  # the picture is solved at this width
MIN_STARS = 100


def fetch(url, file, tries=6):
    path = os.path.join(CACHE, file)
    for k in range(tries):
        if os.path.exists(path) and os.path.getsize(path) > 2000:
            return path
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'astrarium-build'})
            with urllib.request.urlopen(req, timeout=300) as r:
                data = r.read()
            with open(path, 'wb') as f:
                f.write(data)
        except Exception as e:
            print(f'  {file}: {e}, retrying…', file=sys.stderr)
            time.sleep(10 * (k + 1))
    raise SystemExit(f'Could not download {url}')


def tmass(ra, dec, side, kmax):
    """The 4,000 brightest 2MASS stars (Ks) in a box `side` degrees across, down to Ks `kmax`
    (a cut keeps the query small in crowded fields, where sorting them all times out)."""
    params = {'-source': 'II/246/out', '-c': f'{ra} {dec}', '-c.bd': f'{side}', '-out': 'RAJ2000,DEJ2000,Kmag', '-sort': 'Kmag', '-out.max': '4000'}
    if kmax:
        params['Kmag'] = f'<{kmax}'
    path = fetch(f'{VIZIER}?{urllib.parse.urlencode(params)}', f'2mass-{ra}-{dec}-{side}-{kmax}.tsv')
    rows = [l.rstrip('\n').split('\t') for l in open(path) if l.strip() and not l.startswith('#')][3:]
    out = []
    for r in rows:
        try:
            out.append((float(r[0]), float(r[1]), float(r[2])))
        except (ValueError, IndexError):
            pass
    if len(out) < 100:
        os.remove(path)
        raise SystemExit(f'2MASS query near {ra} {dec} gave {len(out)} stars')
    return np.array(out)


def tmass_image_stars(ra, dec, side):
    """Stars found in the 2MASS Ks survey image (CDS HiPS through hips2fits), 1,000 pixels per
    `side` degrees, in the same pixel frame as the catalogue stars. For the Galactic centre, where
    a catalogue query over millions of stars times out."""
    q = urllib.parse.urlencode({'hips': 'CDS/P/2MASS/K', 'width': 1000, 'height': 1000, 'projection': 'TAN', 'coordsys': 'icrs',
                                'rotation_angle': 0, 'fov': side, 'ra': ra, 'dec': dec, 'format': 'fits'})
    path = fetch(f'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?{q}', f'2mass-k-{ra}-{dec}-{side}.fits')
    a = np.nan_to_num(fits.getdata(path).astype(float))[::-1]  # FITS rows run up; pixel rows run down
    return dog_peaks(a, 2000)


def dog_peaks(a, n):
    """Brightest point sources in an image: peaks of a difference of Gaussians (smooth glow, such as
    nebulae, cancels out), brightest first, as (x, y) pixels."""
    dog = ndimage.gaussian_filter(a, 1.0) - ndimage.gaussian_filter(a, 4.0)
    peaks = np.argwhere((dog == ndimage.maximum_filter(dog, size=9)) & (dog > np.percentile(dog, 99)))
    order = np.argsort(-dog[peaks[:, 0], peaks[:, 1]])[:n]
    return peaks[order][:, ::-1].astype(float)


def tan(ra, dec, ra0, dec0):
    a, d, a0, d0 = map(np.radians, (ra, dec, ra0, dec0))
    c = np.sin(d0) * np.sin(d) + np.cos(d0) * np.cos(d) * np.cos(a - a0)
    return np.degrees(np.cos(d) * np.sin(a - a0) / c), np.degrees((np.cos(d0) * np.sin(d) - np.sin(d0) * np.cos(d) * np.cos(a - a0)) / c)


def untan(xi, eta, ra0, dec0):
    xi, eta = np.radians(xi), np.radians(eta)
    a0, d0 = math.radians(ra0), math.radians(dec0)
    r = np.hypot(xi, eta)
    c = np.arctan(r)
    rs = np.where(r > 0, r, 1)
    d = np.arcsin(np.cos(c) * np.sin(d0) + np.where(r > 0, eta * np.sin(c) * np.cos(d0) / rs, 0))
    a = a0 + np.arctan2(xi * np.sin(c), r * np.cos(d0) * np.cos(c) - eta * np.sin(d0) * np.sin(c))
    return np.degrees(a) % 360, np.degrees(d)


def picture_stars(img, n=300):
    """Brightest point sources: peaks of a difference of Gaussians (smooth glow cancels out)."""
    k = WIDTH / img.width
    a = np.asarray(img.convert('L').resize((WIDTH, round(img.height * k)), Image.LANCZOS), float)
    return dog_peaks(a, n), a.shape


def solve(P, ra0, dec0, sides, kmax):
    best = None
    for side in sides:
        try:
            R = tmass_image_stars(ra0, dec0, side) if kmax == 'image' else None
            S = None if kmax == 'image' else tmass(ra0, dec0, side, kmax)
        except SystemExit as e:  # a failed download: try the next field size
            print(f'  {e}', file=sys.stderr)
            continue
        if S is not None:
            xi, eta = tan(S[:, 0], S[:, 1], ra0, dec0)
            R = np.c_[-xi * 1000 / side + 500, -eta * 1000 / side + 500]  # 1000 px across `side`, east left, north up
        for npts, mult in ((30, 2), (30, 4), (50, 2), (50, 4), (80, 3), (120, 3)):
            np.random.seed(1)
            try:
                T, _ = aa.find_transform(P[:npts], R[: npts * mult], max_control_points=npts * mult)
            except Exception:
                continue
            if not 0.05 < T.scale < 3:
                continue
            # Refine on every star that lands within 2 pixels of a 2MASS star.
            for _ in range(3):
                Q = T(P)
                D = np.hypot(Q[:, None, 0] - R[None, :, 0], Q[:, None, 1] - R[None, :, 1])
                j = np.argmin(D, axis=1)
                ok = D[np.arange(len(P)), j] < 2.0
                if ok.sum() < 10:
                    break
                T2 = SimilarityTransform()
                with warnings.catch_warnings():
                    warnings.simplefilter('ignore', FutureWarning)
                    T2.estimate(P[ok], R[j[ok]])
                T = T2
            Q = T(P)
            D = np.hypot(Q[:, None, 0] - R[None, :, 0], Q[:, None, 1] - R[None, :, 1])
            j = np.argmin(D, axis=1)
            stars = len(set(j[D[np.arange(len(P)), j] < 2.0]))
            if best is None or stars > best[0]:
                best = (stars, side, T)
            if best[0] >= 200:  # a clear match: no need to try further
                return best
    return best


def main():
    only = set(sys.argv[1:])
    out_path = os.path.join(ROOT, 'public/data/roman-photos.json')
    old = {p['slug']: p for p in json.load(open(out_path))['photos']} if os.path.exists(out_path) else {}
    photos = []
    for slug, name, file, (ra0, dec0, kmax), sides, at, dims, z, local, what, credit in TARGETS:
        if only and slug not in only:
            if slug in old:
                photos.append(old[slug])
            continue
        img = Image.open(fetch(NASA + file, file)).convert('RGB')
        P, (h, w) = picture_stars(img)
        best = solve(P, ra0, dec0, sides, kmax)
        if not best or best[0] < MIN_STARS:
            print(f'{name}: no reliable match ({best[0] if best else 0} stars); left out')
            continue
        stars, side, T = best
        pts = np.array([[w / 2, h / 2], [w / 2, 0]])
        Q = T(pts)
        ra, dec = untan(-(Q[:, 0] - 500) * side / 1000, -(Q[:, 1] - 500) * side / 1000, ra0, dec0)
        # Position angle of the top edge's midpoint as seen from the centre.
        dra = math.radians(ra[1] - ra[0])
        d0, d1 = math.radians(dec[0]), math.radians(dec[1])
        pa = math.degrees(math.atan2(math.sin(dra) * math.cos(d1), math.cos(d0) * math.sin(d1) - math.sin(d0) * math.cos(d1) * math.cos(dra))) % 360
        scale = T.scale * side / 1000  # degrees per solved pixel
        entry = {'name': name, 'slug': slug, 'ra': round(float(ra[0]), 5), 'dec': round(float(dec[0]), 5), 'pa': round(pa, 2),
                 'w': round(scale * w, 4), 'h': round(scale * h, 4), 'at': at, 'dims': dims}
        if z is not None:
            entry['z'] = z
        if local:
            entry['local'] = True
        entry.update({'what': what, 'credit': credit, 'stars': stars})
        print(f"{name}: {stars} stars; centre {entry['ra']} {entry['dec']}, PA {entry['pa']}°, {entry['w']}° × {entry['h']}°")
        img.resize((1600, round(img.height * 1600 / img.width)), Image.LANCZOS).save(os.path.join(OUT, f'{slug}.jpg'), quality=84, optimize=True, progressive=True)
        photos.append(entry)
    with open(out_path, 'w') as f:
        json.dump({'source': SOURCE, 'photos': photos}, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print(f'Wrote {len(photos)} pictures to {out_path}')


if __name__ == '__main__':
    main()
