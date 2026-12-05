/**
 * Galaxies with JWST/NIRSpec spectroscopic redshifts (scripts/build-jwst-galaxies.mjs): the DAWN
 * JWST Archive's merged table, 19,000 galaxies with secure redshifts from JADES, CEERS, UNCOVER,
 * CAPERS, RUBIES and other programmes. Each deep field is a narrow beam reaching back to within a
 * few hundred million years of the Big Bang.
 */
/** [name ('' when not a well-known field), RA (°), Dec (°), galaxy count, highest redshift] */
export type JwstField = [string, number, number, number, number];
/** [RA (°), Dec (°), redshift, field index] */
export type JwstGalaxy = [number, number, number, number];
export interface JwstGalaxies {
  source: string;
  fields: JwstField[];
  galaxies: JwstGalaxy[];
}

export const JWST_CREDIT =
  'Webb redshifts: DAWN JWST Archive NIRSpec merged table v4.4 (Brammer & Valentino 2025, CC BY 4.0; de Graaff et al. 2025; Heintz et al. 2025; Valentino et al. 2025), from the public JADES, CEERS, UNCOVER, CAPERS, RUBIES and other JWST programmes.';

/** Colour for a redshift: pale blue nearby, through yellow and orange, to deep red beyond z ≈ 10. */
export function redshiftColour(z: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [0.65, 0.8, 1]],
    [1.5, [1, 0.95, 0.75]],
    [4, [1, 0.62, 0.25]],
    [7, [1, 0.3, 0.2]],
    [10, [0.85, 0.12, 0.35]],
  ];
  if (z <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++)
    if (z <= stops[i][0]) {
      const [[a, ca], [b, cb]] = [stops[i - 1], stops[i]];
      const t = (z - a) / (b - a);
      return [0, 1, 2].map((k) => ca[k] + (cb[k] - ca[k]) * t) as [number, number, number];
    }
  return stops[stops.length - 1][1];
}

let promise: Promise<JwstGalaxies> | undefined;

export function loadJwstGalaxies(baseUrl = import.meta.env.BASE_URL): Promise<JwstGalaxies> {
  promise ??= fetch(`${baseUrl}data/jwst-galaxies.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the Webb galaxies (HTTP ${r.status})`);
    return r.json() as Promise<JwstGalaxies>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}

/**
 * "Little red dots" (scripts/build-little-red-dots.mjs): compact objects Webb found in the early
 * universe, red in visible light (as emitted) and blue in the ultraviolet. Most are thought to be
 * black holes growing inside dense gas, more of them than anyone expected (Kocevski et al. 2024).
 * [name, RA (°), Dec (°), redshift, spectroscopic (1) or photometric (0), F444W magnitude (AB)]
 */
export type LittleRedDot = [string, number, number, number, number, number];
export interface LittleRedDots {
  source: string;
  dots: LittleRedDot[];
}

export const LRD_CREDIT = 'Little red dots: Kocevski et al. 2024, ApJ (arXiv:2404.03576), Table 3.';

let lrdPromise: Promise<LittleRedDots> | undefined;

export function loadLittleRedDots(baseUrl = import.meta.env.BASE_URL): Promise<LittleRedDots> {
  lrdPromise ??= fetch(`${baseUrl}data/little-red-dots.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the little red dots (HTTP ${r.status})`);
    return r.json() as Promise<LittleRedDots>;
  });
  lrdPromise.catch(() => (lrdPromise = undefined));
  return lrdPromise;
}
