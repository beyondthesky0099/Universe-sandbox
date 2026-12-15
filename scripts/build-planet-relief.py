#!/usr/bin/env python3
"""
Build real surface and relief maps for the rocky and icy worlds into public/textures/:

- <body>.jpg and <body>-2k.jpg: the surface (4096 × 2048, and 2048 × 1024 for phones).
- <body>-normal.jpg and <body>-normal-2k.jpg: tangent-space normal maps computed from real
  elevation models (laser altimetry and stereo photogrammetry), so craters, canyons and
  mountains catch the light and throw shade near the day–night line.

Every map is equirectangular, longitude −180° at the left edge and +180° at the right (east
positive), latitude +90° at the top. Sources are NASA mission data, most of them as global
mosaics made by the USGS Astrogeology Science Center (U.S. public domain); the Moon's come from
NASA's Scientific Visualization Studio CGI Moon Kit. The credits go into public/textures/CREDITS.md
(the section between the RELIEF markers).

Normal map: for height h(λ, φ) on a sphere of radius R, the slopes east and north are
  ∂h/∂x = ∂h/∂λ / (R cos φ),   ∂h/∂y = ∂h/∂φ / R,
and the surface normal in the local (east, north, up) frame is normalize(−s·∂h/∂x, −s·∂h/∂y, 1),
stored as RGB = 0.5 + 0.5·n. s exaggerates the relief a little for the smaller bodies, whose
slopes averaged over a 4096-pixel map are gentle. three.js reads such maps with the tangent
along +u (east) and the bitangent along +v (north), which is how SphereGeometry is laid out.

Needs Python 3 with numpy, Pillow and rasterio (pip install numpy pillow rasterio); the source
files (about 8 GB) are cached in node_modules/.cache/planets.

    python3 -I scripts/build-planet-relief.py [body ...]
"""
import math
import pathlib
import re
import subprocess
import sys
import warnings

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning

warnings.filterwarnings("ignore", category=NotGeoreferencedWarning)

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "node_modules" / ".cache" / "planets"
OUT = ROOT / "public" / "textures"
WIDTH = 4096
USGS = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/"
SVS = "https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/"

# name, radius (km), surface source, surface options, elevation source (or None), relief
# exaggeration, credits for the surface and the elevation.
BODIES = [
    {
        "name": "moon", "radius": 1737.4,
        "surface": SVS + "lroc_color_poles_4k.tif",
        "dem": SVS + "ldem_16.tif", "dem_units": 1000.0, "relief": 1.0,
        "credit": "NASA Scientific Visualization Studio, CGI Moon Kit: Lunar Reconnaissance Orbiter Camera (LROC WAC) colour map, and elevation from the Lunar Orbiter Laser Altimeter (LOLA)",
    },
    {
        "name": "mars", "radius": 3389.5,
        "surface": USGS + "Mars_Viking_ClrMosaic_global_925m.tif",
        "dem": USGS + "Mars_MGS_MOLA_DEM_mosaic_global_463m.tif", "relief": 1.0,
        "credit": "NASA Viking Orbiter global colour mosaic, and Mars Global Surveyor MOLA elevation (MOLA Science Team), via USGS Astrogeology",
    },
    {
        "name": "mercury", "radius": 2439.4,
        "surface": USGS + "Mercury_MESSENGER_ClrMosaic_global_665m_v3.tif", "saturation": 0.3,
        "dem": USGS + "Mercury_Messenger_USGS_DEM_Global_665m_v2.tif", "relief": 1.2,
        "credit": "NASA/JHUAPL/Carnegie Institution, MESSENGER MDIS global colour mosaic (saturation reduced here: the mosaic is tinted, Mercury looks grey) and USGS stereo elevation model, via USGS Astrogeology",
    },
    {
        "name": "vesta", "radius": 262.7, "grey": True,
        "surface": USGS + "Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif",
        "dem": USGS + "Vesta_Dawn_HAMO_DTM_DLR_Global_48ppd.tif", "relief": 1.0,
        "credit": "NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, Dawn Framing Camera HAMO global mosaic and DLR elevation model of Vesta, via USGS Astrogeology",
    },
    {
        "name": "ceres", "radius": 469.7, "grey": True,
        "surface": USGS + "Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif",
        "dem": USGS + "Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif", "relief": 1.5,
        "credit": "NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, Dawn Framing Camera global mosaic and DLR HAMO elevation model of Ceres, via USGS Astrogeology",
    },
    {
        "name": "pluto", "radius": 1188.3, "grey": True,
        "surface": USGS + "Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif",
        "dem": USGS + "Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif", "relief": 2.0,
        "credit": "NASA/JHUAPL/SwRI, New Horizons LORRI/MVIC global mosaic and stereo elevation model of Pluto (Schenk et al. 2018), via USGS Astrogeology. The south, in darkness during the flyby, was never seen",
    },
    {
        "name": "charon", "radius": 606.0, "grey": True,
        "surface": USGS + "Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif",
        "dem": USGS + "Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif", "relief": 2.0,
        "credit": "NASA/JHUAPL/SwRI, New Horizons LORRI/MVIC global mosaic and stereo elevation model of Charon (Schenk et al. 2018), via USGS Astrogeology",
    },
    {
        "name": "callisto", "radius": 2410.3, "grey": True,
        "surface": USGS + "Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif",
        "credit": "NASA/JPL, Voyager and Galileo SSI global mosaic of Callisto, via USGS Astrogeology",
    },
    {
        "name": "enceladus", "radius": 252.1, "grey": True,
        "surface": USGS + "Enceladus_Cassini_mosaic_global_110m.tif",
        "credit": "NASA/JPL/Space Science Institute, Cassini ISS global mosaic of Enceladus, via USGS Astrogeology",
    },
    {
        "name": "tethys", "radius": 531.1, "grey": True,
        "surface": USGS + "Tethys_Cassini_mosaic_global_293m.tif",
        "credit": "NASA/JPL/Space Science Institute, Cassini ISS global mosaic of Tethys, via USGS Astrogeology",
    },
    {
        "name": "dione", "radius": 561.4, "grey": True,
        "surface": USGS + "Dione_Cassini_Voyager_mosaic_global_154m.tif",
        "credit": "NASA/JPL/Space Science Institute, Cassini ISS and Voyager global mosaic of Dione, via USGS Astrogeology",
    },
    {
        "name": "triton", "radius": 1353.4, "grey": True,
        "surface": USGS + "Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif",
        "credit": "NASA/JPL, Voyager 2 colour global mosaic of Triton (unseen areas filled), via USGS Astrogeology; used in greyscale here, as Voyager's filters gave it a green cast (the app tints it Triton's pinkish white)",
    },
]


def fetch(url):
    """The source file, downloaded once into the cache (curl: resumable, honours the proxy)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    dest = CACHE / url.rsplit("/", 1)[1]
    if not dest.exists() or dest.stat().st_size == 0:
        part = dest.with_suffix(dest.suffix + ".part")
        print(f"  downloading {url}", flush=True)
        subprocess.run(["curl", "-sfL", "--retry", "5", "-C", "-", "-o", str(part), url], check=True)
        part.rename(dest)
    return dest


def read(path, height, bands=None):
    """Read a global map averaged down to height × 2·height, as float32 with NaN for no data.
    The map is rolled so longitude −180° is at the left, whatever the source's convention."""
    with rasterio.open(path) as src:
        idx = bands or list(range(1, min(src.count, 3) + 1))
        out = np.empty((len(idx), height, 2 * height), np.float32)
        raw = src.read(idx, out_shape=(len(idx), height, 2 * height), resampling=Resampling.average, masked=True)
        out[:] = raw.astype(np.float32).filled(np.nan)
        # Scale and offset (e.g. half-metre steps), when the file declares them.
        for i, b in enumerate(idx):
            out[i] = out[i] * src.scales[b - 1] + src.offsets[b - 1]
        if src.nodata == 0 and src.dtypes[0] == "uint8":
            out[out <= 0] = np.nan
        left = src.bounds.left
        if src.crs is None:
            # Not georeferenced (the SVS Moon kit): already −180° to +180°.
            lon0 = -180.0
        elif src.crs.is_geographic:
            lon0 = left
        else:
            # Projected equirectangular (metres along the equator): longitude from the x extent.
            span = src.bounds.right - src.bounds.left
            lon0 = left / span * 360.0
    # Roll the map so its left edge is at −180°.
    shift = int(round((lon0 + 180.0) / 360.0 * 2 * height)) % (2 * height)
    if shift:
        out = np.roll(out, shift, axis=2)
    return out


def fill(img):
    """Fill no-data pixels (NaN) from their neighbourhood: repeated blurs of the known pixels."""
    if not np.isnan(img).any():
        return img
    out = img.copy()
    known = ~np.isnan(out)
    val = np.where(known, out, 0.0)
    wt = known.astype(np.float32)
    level_v, level_w = val, wt
    for _ in range(14):
        level_v = blur(level_v)
        level_w = blur(level_w)
        need = np.isnan(out) & (level_w > 1e-3)
        out[need] = level_v[need] / level_w[need]
        if not np.isnan(out).any():
            break
    out[np.isnan(out)] = np.nanmean(img)
    return out


def blur(a, passes=3):
    """A cheap wide blur (box filters), wrapping in longitude."""
    r = max(1, a.shape[-1] // 256)
    for _ in range(passes):
        a = (np.roll(a, r, -1) + a + np.roll(a, -r, -1)) / 3
        up = np.concatenate([a[..., :1, :].repeat(r, -2), a[..., :-r, :]], -2)
        down = np.concatenate([a[..., r:, :], a[..., -1:, :].repeat(r, -2)], -2)
        a = (up + a + down) / 3
    return a


def normal_map(h, radius_m, relief):
    """Tangent-space normals (east, north, up) from heights in metres, encoded as RGB bytes."""
    H, W = h.shape
    dlon = 2 * math.pi / W
    dlat = math.pi / H
    lat = (0.5 - (np.arange(H) + 0.5) / H) * math.pi
    # East–west differences over k pixels, k ≈ 1/cos φ: one pixel near the poles spans almost no
    # ground, and differences over it would only amplify noise into streaks.
    dx = np.empty_like(h)
    for y in range(H):
        c = max(math.cos(lat[y]), 1e-3)
        k = min(W // 8, max(1, round(1 / c)))
        row = h[y]
        dx[y] = (np.roll(row, -k) - np.roll(row, k)) / (2 * k * dlon * radius_m * c)
    hp = np.vstack([h[:1], h, h[-1:]])
    dy = (hp[:-2] - hp[2:]) / (2 * dlat * radius_m)  # row 0 is north
    nx, ny = -relief * dx, -relief * dy
    nz = np.ones_like(h)
    n = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx / n, ny / n, nz / n], -1) * 0.5 + 0.5
    return (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)


def to_bytes(img):
    """Map a surface image (bands × H × W) to 8-bit, stretching high-bit-depth sources."""
    hi = np.nanpercentile(img, 99.95)
    if hi > 255:
        img = img / hi * 255
    return np.clip(img, 0, 255)


def save(arr, stem, quality=88):
    """Save the 4096 map and its 2048 copy for phones."""
    im = Image.fromarray(arr)
    im.save(OUT / f"{stem}.jpg", quality=quality, optimize=True, progressive=True)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(OUT / f"{stem}-2k.jpg", quality=quality, optimize=True, progressive=True)


def build(body):
    name = body["name"]
    print(name, flush=True)
    H = WIDTH // 2
    surf = read(fetch(body["surface"]), H)
    surf = np.stack([fill(b) for b in surf])
    surf = to_bytes(surf)
    if surf.shape[0] == 1 or body.get("grey"):
        grey = surf.mean(0) if surf.shape[0] > 1 else surf[0]
        # Some mosaics use only the dark part of the range (Callisto's peaks near 150): stretch
        # so the brightest ground is near white. The body's colour comes from a tint in the app.
        grey = np.clip(grey * min(2.0, 240 / max(1.0, np.percentile(grey, 99.5))), 0, 255)
        save((grey + 0.5).astype(np.uint8), name)
    else:
        rgb = np.moveaxis(surf, 0, -1)
        if "saturation" in body:
            g = rgb.mean(-1, keepdims=True)
            rgb = g + (rgb - g) * body["saturation"]
        save((np.clip(rgb, 0, 255) + 0.5).astype(np.uint8), name)
    if body.get("dem"):
        h = read(fetch(body["dem"]), H, bands=[1])[0]
        known = (~np.isnan(h)).astype(np.float32)
        h = fill(h) * body.get("dem_units", 1.0)
        n = normal_map(h, body["radius"] * 1000, body["relief"])
        if known.min() < 1:
            # Unmapped ground (Pluto's and Charon's south) stays flat, feathered into the mapped
            # part, so the edge of the coverage doesn't show as a ridge.
            w = np.clip((blur(known) - 0.5) * 2.5, 0, 1) * known
            flat = np.array([128, 128, 255], np.float32)
            n = (flat + (n.astype(np.float32) - flat) * w[..., None] + 0.5).astype(np.uint8)
        # Normals take a higher quality: small slopes are only a few levels away from flat.
        save(n, f"{name}-normal", quality=95)


def write_credits():
    rows = []
    for b in BODIES:
        files = f"{b['name']}.jpg" + (f", {b['name']}-normal.jpg" if b.get("dem") else "")
        src = b["surface"] + (f" and {b['dem']}" if b.get("dem") else "")
        rows.append(f"| {files} (and -2k) | {b['credit']} | {src} |")
    section = (
        "<!-- RELIEF -->\n"
        "## Surfaces and relief (`scripts/build-planet-relief.py`)\n\n"
        "Resampled to 4096 × 2048 and 2048 × 1024 (greyscale where marked by the source), with\n"
        "normal maps computed from the elevation models.\n\n"
        "| Files | Credit | Source |\n| --- | --- | --- |\n" + "\n".join(rows) + "\n<!-- /RELIEF -->\n"
    )
    path = OUT / "CREDITS.md"
    text = path.read_text()
    if "<!-- RELIEF -->" in text:
        text = re.sub(r"<!-- RELIEF -->.*<!-- /RELIEF -->\n", lambda _: section, text, flags=re.S)
    else:
        text = text.rstrip("\n") + "\n\n" + section
    path.write_text(text)


if __name__ == "__main__":
    wanted = set(sys.argv[1:])
    for b in BODIES:
        if not wanted or b["name"] in wanted:
            build(b)
    write_credits()
