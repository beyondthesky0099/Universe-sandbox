/**
 * Giant radio galaxies found by LOFAR (scripts/build-giant-radio-galaxies.mjs): the 2,060 in its
 * Two-metre Sky Survey (LoTSS-DR2; Oei et al. 2023, A&A 672, A163), each a galaxy whose black hole
 * has blown radio lobes more than 0.7 megaparsecs (2.3 million light-years) end to end. Alcyoneus,
 * 5 Mpc (16 million light-years) across, is the second longest.
 */
/** [RA (°), Dec (°), redshift, projected length (Mpc), host galaxy (SDSS DR12 name)] */
export type GiantRadioGalaxy = [number, number, number, number, string];

export interface GiantRadioGalaxies {
  /** Longest first. */
  giants: GiantRadioGalaxy[];
  /** [index into giants, name] for the ones with a name of their own. */
  named: [number, string][];
}

export const GIANT_RADIO_CREDIT = 'Giant radio galaxies: LOFAR LoTSS-DR2, Oei et al. 2023, A&A 672, A163.';

/** A giant's length in light-years (1 Mpc = 3.2616 million light-years). */
export function giantLengthLy(mpc: number): number {
  return mpc * 3.2616e6;
}

/** "5.0 Mpc (16 million light-years)". */
export function giantLengthText(mpc: number): string {
  return `${mpc.toFixed(1)} Mpc (${Math.round(giantLengthLy(mpc) / 1e6)} million light-years)`;
}

let promise: Promise<GiantRadioGalaxies> | undefined;

export function loadGiantRadioGalaxies(baseUrl = import.meta.env.BASE_URL): Promise<GiantRadioGalaxies> {
  promise ??= fetch(`${baseUrl}data/giant-radio-galaxies.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the giant radio galaxies (HTTP ${r.status})`);
    return r.json() as Promise<GiantRadioGalaxies>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
