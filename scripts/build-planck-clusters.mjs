#!/usr/bin/env node
/**
 * Build public/data/planck-clusters.json: the second Planck catalogue of Sunyaev–Zel'dovich sources
 * (PSZ2; Planck Collaboration 2016, A&A 594, A27; VizieR J/A+A/594/A27). Planck found these galaxy
 * clusters by the shadow their hot gas casts in the cosmic microwave background: the gas scatters
 * the afterglow's photons to higher energies, so the cluster is dimmer below 217 GHz and brighter
 * above. Only the 1,094 with a measured redshift are kept; each has a mass from its SZ signal.
 *
 * Output: { source, clusters: [[name, l (°), b (°), z, M500 (10^14 Suns), S/N, other name or null,
 * familiar name or null]] }, nearest first.
 *
 *   node scripts/build-planck-clusters.mjs
 */
import { writeFileSync } from 'node:fs';
import { num, parseTsv, round, vizierClient } from './lib/vizier.mjs';

const vizier = vizierClient('planck');

/** Familiar names of famous clusters, by their PSZ2 name (checked against their positions and redshifts). */
const FAMILIAR = {
  'PSZ2 G057.80+88.00': 'Coma Cluster',
  'PSZ2 G266.04-21.25': 'Bullet Cluster',
  'PSZ2 G297.97-67.74': 'El Gordo',
  'PSZ2 G180.25+21.03': 'MACS J0717',
  'PSZ2 G008.94-81.22': "Abell 2744 (Pandora's Cluster)",
  'PSZ2 G313.33+61.13': 'Abell 1689',
  'PSZ2 G097.72+38.12': 'Abell 2218',
  'PSZ2 G006.49+50.56': 'Abell 2029',
  'PSZ2 G172.98-53.55': 'Abell 370',
  'PSZ2 G349.46-59.95': 'Abell S1063',
};
const rows = parseTsv(
  await vizier('psz2', {
    '-source': 'J/A+A/594/A27/psz2',
    '-out': 'Name,GLON,GLAT,SNR,zID,z,MSZ',
    '-out.max': 'unlimited',
  }),
);
const clusters = [];
for (const r of rows) {
  const z = num(r.z);
  const m = num(r.MSZ);
  if (!(z > 0) || !(m > 0)) continue;
  // The redshift's source names the cluster in other catalogues: Abell, MCXC (RXC), redMaPPer, ACT, SPT…
  const other = r.zID
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^RXCJ/, 'RXC J')
    .replace(/^ACO S ?0*(\d+)/, 'Abell S$1')
    .replace(/^(?:ACO|A) ?0*(\d+)$/, 'Abell $1')
    .replace(/^ACT-CLJ(\d{4})-(\d{4})\d*$/, 'ACT-CL J$1-$2')
    .replace(/^MACSJ/, 'MACS J');
  clusters.push([r.Name.trim(), round(num(r.GLON), 3), round(num(r.GLAT), 3), round(z, 4), round(m, 2), round(num(r.SNR), 1), other && other !== '-' ? other : null, FAMILIAR[r.Name.trim()] ?? null]);
}
if (clusters.some((c) => c.slice(1, 6).some((x) => !Number.isFinite(x)))) throw new Error('Unreadable row');
clusters.sort((a, b) => a[3] - b[3]);
const missing = Object.keys(FAMILIAR).filter((n) => !clusters.some((c) => c[0] === n));
if (missing.length) throw new Error(`Not in the catalogue: ${missing.join(', ')}`);
const out = {
  source:
    "Planck SZ clusters: the second Planck catalogue of Sunyaev–Zel'dovich sources (PSZ2; Planck Collaboration 2016, A&A 594, A27), via VizieR (J/A+A/594/A27). Only clusters with a measured redshift; masses M500 from the SZ signal.",
  clusters,
};
writeFileSync(new URL('../public/data/planck-clusters.json', import.meta.url), JSON.stringify(out));
const heaviest = [...clusters].sort((a, b) => b[4] - a[4])[0];
console.log(`Wrote ${clusters.length} of ${rows.length} PSZ2 clusters, z ${clusters[0][3]} to ${clusters.at(-1)[3]}; heaviest ${heaviest[0]} (${heaviest[6]}) ${heaviest[4]}e14`);
