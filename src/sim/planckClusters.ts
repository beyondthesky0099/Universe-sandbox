/**
 * Galaxy clusters Planck found by the Sunyaev–Zel'dovich effect (scripts/build-planck-clusters.mjs):
 * the second Planck SZ catalogue (PSZ2; Planck Collaboration 2016, A&A 594, A27), the 1,094 with
 * a measured redshift. A cluster's hot gas (tens of millions of degrees) scatters the cosmic
 * microwave background's photons to higher energies, so the cluster is a faint shadow in the
 * afterglow below 217 GHz; the strength of that shadow gives its mass.
 */
/** [PSZ2 name, l (°), b (°), redshift, M500 (10^14 Suns), S/N, other name, familiar name] */
export type PlanckCluster = [string, number, number, number, number, number, string | null, string | null];

export const PLANCK_CREDIT = "Planck SZ clusters: Planck Collaboration 2016, A&A 594, A27 (PSZ2).";

let promise: Promise<PlanckCluster[]> | undefined;

export function loadPlanckClusters(baseUrl = import.meta.env.BASE_URL): Promise<PlanckCluster[]> {
  promise ??= fetch(`${baseUrl}data/planck-clusters.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn't load the Planck clusters (HTTP ${r.status})`);
      return r.json() as Promise<{ clusters: PlanckCluster[] }>;
    })
    .then((d) => d.clusters);
  promise.catch(() => (promise = undefined));
  return promise;
}

/** A cluster's name as people know it: its familiar name, else its other catalogue name, else PSZ2. */
export function planckName(c: PlanckCluster): string {
  return c[7] ?? c[6] ?? c[0];
}

/** Mass in Suns, written out: "1.3 quadrillion Suns". */
export function planckMassText(m14: number): string {
  const suns = m14 * 1e14;
  return suns >= 1e15 ? `${(suns / 1e15).toFixed(1)} quadrillion Suns` : `${Math.round(suns / 1e12)} trillion Suns`;
}
