#!/usr/bin/env node
/**
 * Build public/data/jwst-galaxies.json: every galaxy with a secure JWST/NIRSpec redshift in the
 * DAWN JWST Archive's merged table (v4.4; Brammer & Valentino 2025, zenodo.org/records/15472354,
 * CC BY 4.0; de Graaff et al. 2025, Heintz et al. 2025, Valentino et al. 2025). It gathers the
 * public spectra of JADES, CEERS, UNCOVER, CAPERS, RUBIES and many other programmes, reduced the
 * same way (msaexp) and graded by eye.
 *
 * - Kept: grade 3 ("robust redshift from one or more features"), z_best above 0.01 (stars and
 *   brown dwarfs sit at z ≈ 0), one row per source (objid), and duplicates of the same source in
 *   different programmes (within 0.3″) merged.
 * - Fields: galaxies are grouped on the sky (1° cells, joined when they touch), and the well-known
 *   deep fields are named by position.
 *
 * Output: { source, fields: [[name, RA, Dec, count, zMax]], galaxies: [[RA, Dec, z, field]] }
 * with RA/Dec in degrees (4 decimals, 0.36″) and z to 3 decimals.
 *
 *   node scripts/build-jwst-galaxies.mjs
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const URL_CSV = 'https://zenodo.org/api/records/15472354/files/dja_msaexp_emission_lines_v4.4.csv.gz/content';
const cacheDir = new URL('../node_modules/.cache/jwst/', import.meta.url);
mkdirSync(cacheDir, { recursive: true });
const cached = new URL('dja-v4.4.csv.gz', cacheDir);
if (!existsSync(cached)) {
  console.log('Downloading the DJA NIRSpec merged table (133 MB)…');
  const res = await fetch(URL_CSV);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(cached));
}

/** Split one CSV record (RFC 4180 quoting). */
function splitCsv(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') (cur += '"'), i++;
        else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out;
}

const rl = createInterface({ input: createReadStream(cached).pipe(createGunzip()), crlfDelay: Infinity });
let col, pending = '';
const byObj = new Map();
let rows = 0;
for await (const raw of rl) {
  // A quoted comment can hold a line break: join until the quotes balance.
  const line = pending ? `${pending}\n${raw}` : raw;
  if ((line.match(/"/g)?.length ?? 0) % 2) {
    pending = line;
    continue;
  }
  pending = '';
  const f = splitCsv(line);
  if (!col) {
    col = Object.fromEntries(f.map((h, i) => [h, i]));
    continue;
  }
  rows++;
  if (f[col.grade] !== '3') continue;
  const z = Number(f[col.z_best]);
  if (!(z > 0.01)) continue;
  const id = f[col.objid] || `${f[col.root]}:${f[col.srcid]}`;
  if (byObj.has(id)) continue;
  byObj.set(id, { ra: Number(f[col.ra]), dec: Number(f[col.dec]), z, root: f[col.root] });
}
console.log(`DJA v4.4: ${rows} spectra, ${byObj.size} sources with a grade-3 redshift`);

// Merge the same galaxy observed by different programmes (within 0.3″).
const DEG = Math.PI / 180;
const kept = [];
const grid = new Map();
let merged = 0;
for (const g of byObj.values()) {
  const k = Math.floor(g.dec * 3600 / 0.3);
  let dup = false;
  for (let dk = -1; dk <= 1 && !dup; dk++)
    for (const o of grid.get(k + dk) ?? []) {
      const dra = (g.ra - o.ra) * Math.cos(g.dec * DEG) * 3600, ddec = (g.dec - o.dec) * 3600;
      if (Math.hypot(dra, ddec) < 0.3) {
        dup = true;
        break;
      }
    }
  if (dup) {
    merged++;
    continue;
  }
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(g);
  kept.push(g);
}
console.log(`${merged} duplicates merged, ${kept.length} galaxies`);

// Fields: 1° cells, joined with their neighbours (a field can straddle cells).
const parent = new Map();
const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
const key = (g) => `${Math.floor(g.ra * Math.cos(g.dec * DEG))},${Math.floor(g.dec)}`;
for (const g of kept) parent.set(key(g), key(g));
for (const k of parent.keys()) {
  const [x, y] = k.split(',').map(Number);
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const n = `${x + dx},${y + dy}`;
      if (parent.has(n)) parent.set(find(n), find(k));
    }
}
const groups = new Map();
for (const g of kept) {
  const r = find(key(g));
  if (!groups.has(r)) groups.set(r, []);
  groups.get(r).push(g);
}

// The well-known deep fields, by position (RA, Dec of their centres).
const NAMED = [
  ['GOODS-South (JADES)', 53.12, -27.81],
  ['GOODS-North (JADES)', 189.23, 62.24],
  ['Extended Groth Strip (CEERS)', 214.9, 52.88],
  ['Abell 2744 (UNCOVER)', 3.55, -30.38],
  ['COSMOS', 150.12, 2.21],
  ['UKIDSS Ultra Deep Survey', 34.4, -5.17],
  ['MACS J1149', 177.4, 22.4],
  ['MACS J0416', 64.04, -24.07],
  ['Abell 370', 39.97, -1.58],
  ['MACS J0417', 64.39, -11.91],
  ['SMACS 0723 (Webb’s First Deep Field)', 110.8, -73.45],
  ['El Gordo', 15.72, -49.25],
  ['Abell S1063', 342.18, -44.53],
  ['MACS J0647', 101.96, 70.24],
  ['WHL J0137 (Earendel)', 24.35, -8.46],
  ['NEXUS (north ecliptic pole)', 268.0, 65.5],
];
const sep = (ra1, d1, ra2, d2) =>
  Math.acos(Math.min(1, Math.sin(d1 * DEG) * Math.sin(d2 * DEG) + Math.cos(d1 * DEG) * Math.cos(d2 * DEG) * Math.cos((ra1 - ra2) * DEG))) / DEG;
const fields = [...groups.values()]
  .sort((a, b) => b.length - a.length)
  .map((list) => {
    // Centre: the mean direction.
    let x = 0, y = 0, zc = 0;
    for (const g of list) {
      x += Math.cos(g.dec * DEG) * Math.cos(g.ra * DEG);
      y += Math.cos(g.dec * DEG) * Math.sin(g.ra * DEG);
      zc += Math.sin(g.dec * DEG);
    }
    const ra = ((Math.atan2(y, x) / DEG) + 360) % 360, dec = Math.atan2(zc, Math.hypot(x, y)) / DEG;
    const named = NAMED.find(([, r, d]) => sep(ra, dec, r, d) < 1.5);
    return { list, ra, dec, name: named?.[0] ?? '' };
  });
fields.forEach((f) => f.list.forEach((g) => (g.field = fields.indexOf(f))));
const round = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
const out = {
  source:
    'JWST/NIRSpec spectroscopic redshifts from the DAWN JWST Archive (DJA) NIRSpec merged table v4.4 (Brammer & Valentino 2025, doi:10.5281/zenodo.15472354, CC BY 4.0; de Graaff et al. 2025, A&A 697, 189; Heintz et al. 2025, A&A 693, 60; Valentino et al. 2025, A&A 699, A358), grade 3 only, from the public data of JADES, CEERS, UNCOVER, CAPERS, RUBIES and other programmes.',
  fields: fields.map((f) => [f.name, round(f.ra, 3), round(f.dec, 3), f.list.length, round(Math.max(...f.list.map((g) => g.z)), 2)]),
  galaxies: kept.sort((a, b) => a.z - b.z).map((g) => [round(g.ra, 4), round(g.dec, 4), round(g.z, 3), g.field]),
};
const file = new URL('../public/data/jwst-galaxies.json', import.meta.url);
writeFileSync(file, JSON.stringify(out));
console.log(`Wrote ${out.galaxies.length} galaxies in ${out.fields.length} fields (${(JSON.stringify(out).length / 1024).toFixed(0)} KB)`);
for (const f of out.fields.slice(0, 20)) console.log(`  ${f[3].toString().padStart(5)}  z ≤ ${f[4]}  ${f[0] || `(${f[1]}, ${f[2]})`}`);
console.log('Highest redshifts:', out.galaxies.slice(-5).map((g) => g[2]).join(', '));
