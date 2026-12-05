#!/usr/bin/env node
/**
 * Build public/data/little-red-dots.json: the "little red dots" of Kocevski et al. 2024 (ApJ, "The
 * Rise of Faint, Red AGN at z > 4", arXiv:2404.03576), Table 3, as the authors publish it at
 * github.com/dalekocevski/Kocevski24. 341 compact objects, red in the rest-frame optical and blue in
 * the ultraviolet, found in the JWST/NIRCam images of CEERS, JADES, NGDEEP, PRIMER (COSMOS and UDS)
 * and UNCOVER; most are thought to be black holes growing inside dense gas.
 *
 * Output: { source, dots: [[name, RA (°), Dec (°), z, spectroscopic (1) or photometric (0) redshift,
 * F444W magnitude (AB)]] }.
 *
 *   node scripts/build-little-red-dots.mjs
 */
import { writeFileSync } from 'node:fs';

const URL_TABLE = 'https://raw.githubusercontent.com/dalekocevski/Kocevski24/main/Kocevski24.Table3.dat';
const res = await fetch(URL_TABLE);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const text = await res.text();

const dots = [];
for (const line of text.split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  // "CEERS 260 214.805768 52.878048 7.93 0 …": the name is the survey and its number.
  const f = line.trim().split(/\s+/);
  const [survey, id, ra, dec, z, spec, , , , , mag] = f;
  dots.push([`${survey} ${id}`, Number(ra), Number(dec), Number(z), Number(spec), Number(mag)]);
}
if (dots.some((d) => d.slice(1).some((x) => !Number.isFinite(x)))) throw new Error('Unreadable row');
const out = {
  source:
    'Little red dots: Kocevski et al. 2024, ApJ (arXiv:2404.03576), Table 3 (github.com/dalekocevski/Kocevski24), from the JWST/NIRCam images of CEERS, JADES, NGDEEP, PRIMER and UNCOVER.',
  dots,
};
writeFileSync(new URL('../public/data/little-red-dots.json', import.meta.url), JSON.stringify(out));
const spec = dots.filter((d) => d[4] === 1).length;
console.log(`Wrote ${dots.length} little red dots (${spec} with spectroscopic redshifts), z ${Math.min(...dots.map((d) => d[3]))} to ${Math.max(...dots.map((d) => d[3]))}`);
