/**
 * Galaxy clusters and groups found by eROSITA's first all-sky survey (scripts/build-erosita-clusters.mjs):
 * eRASS1 (Bulbul et al. 2024, A&A 685, A106), in the half of the sky eROSITA-DE released (Galactic
 * longitudes 180–360°). eROSITA sees the clusters' gas, at tens of millions of degrees, glowing in
 * X-rays: the most complete map of clusters yet, ten times as many as Planck's.
 */
/** [RA (°), Dec (°), redshift, M500 (10^14 Suns), X-ray luminosity 0.2–2.3 keV (10^44 erg/s)] */
export type ErositaCluster = [number, number, number, number, number];

export interface ErositaClusters {
  /** Every cluster in the catalogue, including those without a redshift or mass. */
  count: number;
  /** Those with both, heaviest first. */
  clusters: ErositaCluster[];
  /** [index into clusters, name] for the ones also in Planck's catalogue with a familiar or Abell name. */
  named: [number, string][];
}

export const EROSITA_CREDIT = 'X-ray clusters: eROSITA eRASS1, Bulbul et al. 2024, A&A 685, A106 (eROSITA-DE DR1).';

let promise: Promise<ErositaClusters> | undefined;

export function loadErositaClusters(baseUrl = import.meta.env.BASE_URL): Promise<ErositaClusters> {
  promise ??= fetch(`${baseUrl}data/erosita-clusters.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the eROSITA clusters (HTTP ${r.status})`);
    return r.json() as Promise<ErositaClusters>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
