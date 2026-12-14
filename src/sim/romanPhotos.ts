import { equatorialToGalactic } from '../procgen/galaxy';
import type { EuclidPhoto } from './euclidPhotos';
import { equatorialToEcliptic } from './rubinAlerts';

/**
 * The Nancy Grace Roman Space Telescope's first pictures (NASA, 7 December 2026), placed on the
 * sky (scripts/build-roman-photos.py). NASA's images carry no sky coordinates, so each was matched
 * star for star against the 2MASS infrared catalogue: its centre, the direction of its top edge
 * and its size on the sky come from that match.
 */
export interface RomanPhoto {
  name: string;
  slug: string;
  /** Centre (J2000 degrees). */
  ra: number;
  dec: number;
  /** Position angle of the picture's top edge: degrees from north towards east. */
  pa: number;
  /** Width and height on the sky (degrees). */
  w: number;
  h: number;
  /** The Universe map entry whose distance it is laid in at (galaxies only). */
  at: string | null;
  /** Map galaxies whose drawn shapes give way to the picture. */
  dims: string[];
  /** Redshift, for a target that isn't on the map. */
  z?: number;
  /** Lies within the Milky Way: shown in the sky, not laid into the Universe map. */
  local?: boolean;
  what: string;
  credit: string;
  /** Stars matched to 2MASS. */
  stars: number;
}

export interface RomanPhotoSet {
  source: string;
  photos: RomanPhoto[];
}

export const ROMAN_CREDIT =
  'Roman pictures: NASA, STScI, Caltech/IPAC (first images, December 2026; image processing J. DePasquale, A. Pagan, R. Hurt, D. Fadda, V. Mehta, M. Rizzo), placed on the sky by matching their stars to 2MASS (UMass/IPAC-Caltech, NASA, NSF).';

const D = Math.PI / 180;

/** The point `dist` degrees from (ra, dec) in position angle `pa` (degrees east of north). */
export function offsetPoint(ra: number, dec: number, pa: number, dist: number): [number, number] {
  const d1 = dec * D, r = dist * D, t = pa * D;
  const sinD = Math.sin(d1) * Math.cos(r) + Math.cos(d1) * Math.sin(r) * Math.cos(t);
  const d2 = Math.asin(Math.max(-1, Math.min(1, sinD)));
  const dra = Math.atan2(Math.sin(t) * Math.sin(r) * Math.cos(d1), Math.cos(r) - Math.sin(d1) * sinD);
  return [(((ra + dra / D) % 360) + 360) % 360, d2 / D];
}

/** A Roman picture of a galaxy, in the form the Universe map lays pictures in (render/euclidPhotos.ts). */
export function romanAsMapPhoto(p: RomanPhoto): EuclidPhoto {
  const [l, b] = equatorialToGalactic(p.ra, p.dec);
  return {
    name: p.name,
    slug: p.slug,
    l,
    b,
    fov: p.w,
    h: p.h,
    up: equatorialToGalactic(...offsetPoint(p.ra, p.dec, p.pa, Math.min(p.h, 0.5) / 2)),
    at: p.at,
    dims: p.dims,
    z: p.z,
    what: p.what,
    src: `roman/${p.slug}.jpg`,
    by: 'Roman',
  };
}

/** Where a Roman picture is pinned in the Sky view: ecliptic unit vectors for its centre and up. */
export function romanSkyFrame(p: RomanPhoto): { v: [number, number, number]; up: [number, number, number]; fieldDeg: number; aspect: number } {
  const v = equatorialToEcliptic(p.ra, p.dec);
  const top = equatorialToEcliptic(...offsetPoint(p.ra, p.dec, p.pa, Math.min(p.h, 0.5) / 2));
  return { v, up: [top[0] - v[0], top[1] - v[1], top[2] - v[2]], fieldDeg: p.w, aspect: p.h / p.w };
}

let promise: Promise<RomanPhotoSet> | undefined;

export function loadRomanPhotos(baseUrl = import.meta.env.BASE_URL): Promise<RomanPhotoSet> {
  promise ??= fetch(`${baseUrl}data/roman-photos.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load Roman's pictures (HTTP ${r.status})`);
    return r.json() as Promise<RomanPhotoSet>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
