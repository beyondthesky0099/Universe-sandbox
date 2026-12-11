#!/usr/bin/env node
/**
 * The gamma-ray sky from NASA's Fermi telescope (its Large Area Telescope, LAT):
 *
 * - 4FGL-DR4, the 14-year source catalogue (Ballet et al. 2023, arXiv:2307.12546): 7,195 sources,
 *   counted by class.
 * - 4LAC-DR3, its active galaxies (Ajello et al. 2022, ApJS 263, 24), high and low latitude: the
 *   blazars and radio galaxies with a measured redshift, for the Universe map.
 * - 3PC, the third catalogue of gamma-ray pulsars (Smith et al. 2023, ApJ 958, 191): 294 pulsars,
 *   with distances, for the Galaxy Map.
 *
 * Files from the Fermi Science Support Center (fermi.gsfc.nasa.gov/ssc), cached under
 * node_modules/.cache/fermi. NASA data: public domain.
 *
 * Writes public/data/fermi.json:
 *   { source, counts: { sources, blazars, pulsars, unassociated },
 *     blazars: [[name, l, b, z, class, energy flux above 100 MeV (1e-12 erg/cm²/s)]],
 *     pulsars: [[PSR J name, l, b, distance (kpc), gamma-ray luminosity (erg/s), millisecond 0/1, radio 0/1 (a radio flux at 1.4 GHz; 0: radio-quiet)]] }
 *
 *   node scripts/build-fermi.mjs
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFitsTable } from './lib/fits-table.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'node_modules/.cache/fermi');
mkdirSync(cache, { recursive: true });
const FSSC = 'https://fermi.gsfc.nasa.gov/ssc/data/access/lat/';
const FILES = ['14yr_catalog/gll_psc_v35.fit', '4LACDR3/table-4LAC-DR3-h.fits', '4LACDR3/table-4LAC-DR3-l.fits', '3rd_PSR_catalog/3PC_Catalog+SEDs_20230803.fits'];

for (const f of FILES) {
  const file = join(cache, f.split('/')[1]);
  if (existsSync(file)) continue;
  const res = await fetch(FSSC + f);
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}
const local = (f) => join(cache, f.split('/')[1]);

// 4FGL-DR4: what the sources are. Capitals mean a firm identification, lower case an association.
const fgl = readFitsTable(local(FILES[0]));
const cls = fgl.text('CLASS1').map((c) => c.toLowerCase());
const counts = {
  sources: fgl.rows,
  blazars: cls.filter((c) => ['bll', 'fsrq', 'bcu'].includes(c)).length,
  pulsars: cls.filter((c) => c === 'psr' || c === 'msp').length,
  unassociated: cls.filter((c) => c === '' || c === 'unk').length,
};

// 4LAC-DR3: active galaxies with redshifts.
const blazars = [];
for (const f of [FILES[1], FILES[2]]) {
  const t = readFitsTable(local(f));
  const name = t.text('ASSOC1'), c = t.text('CLASS'), l = t.column('GLON'), b = t.column('GLAT'), z = t.column('Redshift'), ef = t.column('Energy_Flux100');
  for (let i = 0; i < t.rows; i++) {
    if (!(z[i] >= 0.001)) continue; // a few placeholder redshifts round to 0
    blazars.push([name[i], +l[i].toFixed(3), +b[i].toFixed(3), +z[i].toFixed(4), c[i].toLowerCase(), +(ef[i] * 1e12).toPrecision(3)]);
  }
}
blazars.sort((a, b) => b[5] - a[5]);

// 3PC: gamma-ray pulsars. Distance: 3PC's own choice (parallax, association, ...), else from dispersion.
const p = readFitsTable(local(FILES[3]));
const jn = p.text('PSRJ'), gl = p.column('Gl'), gb = p.column('Gb'), p0 = p.column('P0'), d3 = p.text('D3PC').map(Number), ddm = p.column('DISTDM'), lum = p.text('LUMG').map(Number), s1400 = p.text('S1400').map(Number);
const pulsars = [];
for (let i = 0; i < p.rows; i++) {
  const d = d3[i] > 0 ? d3[i] : ddm[i] > 0 ? ddm[i] : 0;
  if (!d) continue;
  pulsars.push([jn[i].startsWith('J') ? jn[i] : `J${jn[i]}`, +gl[i].toFixed(3), +gb[i].toFixed(3), +d.toPrecision(3), lum[i] > 0 ? +lum[i].toPrecision(3) : 0, p0[i] < 0.03 ? 1 : 0, s1400[i] > 0 ? 1 : 0]);
}

const out = {
  source: 'NASA Fermi LAT: 4FGL-DR4 (Ballet et al. 2023, arXiv:2307.12546), 4LAC-DR3 (Ajello et al. 2022, ApJS 263, 24), 3PC (Smith et al. 2023, ApJ 958, 191), from the Fermi Science Support Center.',
  counts,
  blazars,
  pulsars,
};
writeFileSync(join(root, 'public/data/fermi.json'), JSON.stringify(out) + '\n');
console.log(`4FGL-DR4: ${counts.sources} sources (${counts.blazars} blazars, ${counts.pulsars} pulsars, ${counts.unassociated} unassociated); ${blazars.length} active galaxies with redshifts; ${pulsars.length} gamma-ray pulsars with distances`);
