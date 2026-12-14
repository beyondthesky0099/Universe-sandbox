/**
 * Euclid's pictures of galaxies and gravitational lenses (scripts/build-euclid-photos.mjs): its
 * Early Release Observations and the Einstein ring in NGC 6505, cut from the CDS HiPS surveys,
 * each a square on the sky centred on (l, b), galactic north up, `fov` degrees wide.
 */
export interface EuclidPhoto {
  name: string;
  slug: string;
  /** Galactic longitude and latitude of the picture's centre (degrees). */
  l: number;
  b: number;
  /** Width of the square (degrees). */
  fov: number;
  /** The map entry whose distance it is laid in at. */
  at: string | null;
  /** Map galaxies whose drawn shapes give way to the picture. */
  dims: string[];
  /** Redshift, for a target that isn't on the map. */
  z?: number;
  what: string;
  /** Height (degrees), for a picture that isn't square; it is `fov` wide. */
  h?: number;
  /** Galactic l, b of a point straight above the centre, for a picture not set galactic north up. */
  up?: [number, number];
  /** Image path under data/, when not data/euclid/<slug>.jpg. */
  src?: string;
  /** Whose picture it is, when not Euclid's (Roman's: sim/romanPhotos.ts). */
  by?: string;
}

export interface EuclidPhotoSet {
  credit: string;
  photos: EuclidPhoto[];
}

export const EUCLID_CREDIT = 'Euclid pictures: ESA/Euclid/Euclid Consortium/NASA, image processing by J.-C. Cuillandre, G. Anselmi (and T. Li), CC BY-SA 3.0 IGO.';

/** Physical width (map units, Mpc) of a picture laid in at distance d. */
export function euclidWidth(p: Pick<EuclidPhoto, 'fov'>, d: number): number {
  return 2 * d * Math.tan(((p.fov / 2) * Math.PI) / 180);
}

let promise: Promise<EuclidPhotoSet> | undefined;

export function loadEuclidPhotos(baseUrl = import.meta.env.BASE_URL): Promise<EuclidPhotoSet> {
  promise ??= fetch(`${baseUrl}data/euclid-photos.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the Euclid pictures (HTTP ${r.status})`);
    return r.json() as Promise<EuclidPhotoSet>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
