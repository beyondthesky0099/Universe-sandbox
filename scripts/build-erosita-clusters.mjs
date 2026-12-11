#!/usr/bin/env node
/**
 * Build public/data/erosita-clusters.json: the galaxy clusters and groups of eROSITA's first all-sky
 * survey (eRASS1; Bulbul et al. 2024, A&A 685, A106; VizieR J/A+A/685/A106, primary catalogue).
 * eROSITA found them by the X-rays of their hot gas, in the half of the sky eROSITA-DE released
 * (Galactic longitudes 180–360°). Each has a redshift (spectroscopic or from its galaxies' colours),
 * an X-ray luminosity and a mass. Clusters that are also in Planck's SZ catalogue get its familiar
 * or Abell name, so the famous ones can be labelled.
 *
 * Output: { source, count, clusters: [[RA (°), Dec (°), z, M500 (10^14 Suns), L_X 0.2–2.3 keV
 * (10^44 erg/s)]], named: [[index, name]] }, sorted by mass, heaviest first.
 *
 *   node scripts/build-erosita-clusters.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { equatorialToGalactic, num, parseTsv, round, vizierClient } from './lib/vizier.mjs';

const vizier = vizierClient('erosita');
const rows = parseTsv(
  await vizier('erass1-clusters', {
    '-source': 'J/A+A/685/A106/emain',
    '-out': 'Name,RAJ2000,DEJ2000,zBest,L500,M500',
    '-out.max': 'unlimited',
  }),
);
if (rows.length < 12000) throw new Error(`Only ${rows.length} rows`);
const clusters = [];
for (const r of rows) {
  const z = num(r.zBest), m = num(r.M500), L = num(r.L500);
  if (!(z > 0) || !(m > 0)) continue;
  // The Virgo Cluster (z 0.003) fills eROSITA's field and carries a placeholder mass of 10^15 Suns:
  // nothing real is that heavy, and the Universe view already has Virgo.
  if (m >= 500) continue;
  // M500 in 10^13 Suns → 10^14; L500 in 10^35 W (10^42 erg/s) → 10^44 erg/s.
  clusters.push([round(num(r.RAJ2000), 3), round(num(r.DEJ2000), 3), round(z, 4), round(m / 10, 2), L > 0 ? Number((L / 100).toPrecision(3)) : 0]);
}
clusters.sort((a, b) => b[3] - a[3]);

// Names from Planck's catalogue (built by build-planck-clusters.mjs): same place (within 4′) and redshift.
const planck = JSON.parse(readFileSync(new URL('../public/data/planck-clusters.json', import.meta.url), 'utf8')).clusters;
const D = Math.PI / 180;
const sep = (l1, b1, l2, b2) => Math.acos(Math.min(1, Math.sin(b1 * D) * Math.sin(b2 * D) + Math.cos(b1 * D) * Math.cos(b2 * D) * Math.cos((l1 - l2) * D))) / D;
const named = [];
clusters.forEach((c, i) => {
  const [l, b] = equatorialToGalactic(c[0], c[1]);
  const p = planck.find((p) => Math.abs(p[3] - c[2]) < 0.02 + 0.05 * c[2] && sep(l, b, p[1], p[2]) < 4 / 60);
  const name = p && (p[7] ?? (p[6] && /^Abell /.test(p[6]) ? p[6] : null));
  if (name) named.push([i, name]);
});
writeFileSync(
  new URL('../public/data/erosita-clusters.json', import.meta.url),
  JSON.stringify({
    source: 'eRASS1 galaxy clusters and groups (Bulbul et al. 2024, A&A 685, A106), via VizieR (J/A+A/685/A106); eROSITA-DE DR1.',
    count: rows.length,
    clusters,
    named,
  }),
);
const zs = clusters.map((c) => c[2]).sort((a, b) => a - b);
console.log(`Wrote ${clusters.length} of ${rows.length} eRASS1 clusters, z ${zs[0]} to ${zs.at(-1)} (median ${zs[zs.length >> 1]}); heaviest ${clusters[0]}; ${named.length} named: ${named.slice(0, 12).map((n) => n[1]).join(', ')}`);
