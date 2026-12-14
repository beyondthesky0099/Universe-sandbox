#!/usr/bin/env node
/**
 * Build public/data/giant-radio-galaxies.json: the 2,060 giant radio galaxies LOFAR found in its
 * Two-metre Sky Survey (LoTSS-DR2; Oei et al. 2023, A&A 672, A163; VizieR J/A+A/672/A163/tablef1):
 * galaxies whose radio lobes stretch more than 0.7 megaparsecs (2.3 million light-years) end to
 * end. Alcyoneus, 5 Mpc across, was among the largest single structures of galactic origin known
 * when it was found (Oei et al. 2022, A&A 660, A2).
 *
 * Output: { source, giants: [[RA (°), Dec (°), z, projected length (Mpc), host SDSS name]] },
 * longest first, and { named: [[index, name]] }.
 *
 *   node scripts/build-giant-radio-galaxies.mjs
 */
import { writeFileSync } from 'node:fs';
import { num, parseTsv, round, vizierClient } from './lib/vizier.mjs';

const vizier = vizierClient('giant-radio');
const rows = parseTsv(
  await vizier('lotss-grgs', {
    '-source': 'J/A+A/672/A163/tablef1',
    '-out': 'SDSS-DR12,RAJ2000,DEJ2000,z,LengthMpc',
    '-out.max': 'unlimited',
  }),
);
if (rows.length < 2000) throw new Error(`Only ${rows.length} rows`);
const giants = rows
  .map((r) => [round(num(r.RAJ2000), 4), round(num(r.DEJ2000), 4), round(num(r.z), 4), round(num(r.LengthMpc), 2), r['SDSS-DR12'].trim()])
  .filter((g) => g[2] > 0 && g[3] > 0);
giants.sort((a, b) => b[3] - a[3]);
// The one with a name of its own (Oei et al. 2022).
const NAMES = { 'J081421.68+522410.0': 'Alcyoneus' };
const named = giants.flatMap((g, i) => (NAMES[g[4]] ? [[i, NAMES[g[4]]]] : []));
if (!named.length) throw new Error('Alcyoneus not found');
writeFileSync(
  new URL('../public/data/giant-radio-galaxies.json', import.meta.url),
  JSON.stringify({ source: 'Giant radio galaxies of LoTSS-DR2 (Oei et al. 2023, A&A 672, A163), via VizieR (J/A+A/672/A163).', giants, named }),
);
const zs = giants.map((g) => g[2]).sort((a, b) => a - b);
console.log(`Wrote ${giants.length} of ${rows.length} giants, z ${zs[0]} to ${zs.at(-1)}; longest ${giants.slice(0, 3).map((g) => `${g[4]} ${g[3]} Mpc`).join(', ')}; ${named.map(([i, n]) => `${n} #${i + 1}`)}`);
