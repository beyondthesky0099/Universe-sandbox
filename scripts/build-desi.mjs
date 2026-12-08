#!/usr/bin/env node
/**
 * Build public/data/desi.bin: a fixed random subsample of DESI Data Release 1 (DESI Collaboration,
 * "Data Release 1 of the Dark Energy Spectroscopic Instrument", arXiv:2503.14745), from the
 * large-scale-structure clustering catalogues (LSScats v1.5) of its four tracers:
 *   bright galaxies (BGS_BRIGHT, z 0.01–0.5), luminous red galaxies (LRG, z 0.4–1.1),
 *   emission-line galaxies (ELG_LOPnotqso, z 0.8–1.6) and quasars (QSO, z 0.8–3.5),
 * north and south galactic caps together. Each object is kept with the same chance within its
 * tracer, so the subsample keeps the real filaments and voids.
 *
 * Then a thin slice: every bright and luminous red galaxy within 1° of the celestial equator, DR1's
 * best-covered strip, so the filaments and voids show when it is seen face-on.
 *
 * Format (little-endian): "DESI", uint32 version (2), uint32 count for each of the four tracers in
 * the order above, then per object: uint16 RA × 65536/360, int16 Dec × 32767/90, uint16 z × 65535/4.
 * Then the slice: uint32 counts of its bright and red galaxies, then per galaxy: uint16 RA × 65536/360,
 * int8 Dec × 127 (degrees, within ±1°), uint16 z × 65535/4.
 *
 * Downloads about 1 GB into node_modules/.cache/desi/ the first time.
 *
 *   node scripts/build-desi.mjs
 */
import { existsSync, mkdirSync, writeFileSync, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { readFitsTable } from './lib/fits-table.mjs';

const BASE = 'https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.5/';
const cache = new URL('../node_modules/.cache/desi/', import.meta.url).pathname;
mkdirSync(cache, { recursive: true });

/** Tracer, catalogue name and how many to keep. */
const TRACERS = [
  ['bgs', 'BGS_BRIGHT', 200000],
  ['lrg', 'LRG', 90000],
  ['elg', 'ELG_LOPnotqso', 60000],
  ['qso', 'QSO', 50000],
];

async function fetchCached(name) {
  const path = cache + name;
  if (existsSync(path)) return path;
  console.log(`Downloading ${name}…`);
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(path + '.part'));
  const { renameSync } = await import('node:fs');
  renameSync(path + '.part', path);
  return path;
}

// A seeded generator, so the same objects are picked every time.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SLICE_DEC = 1;
const parts = [];
const slice = [[], []];
for (const [key, name, keep] of TRACERS) {
  const tables = [];
  for (const cap of ['NGC', 'SGC']) tables.push(readFitsTable(await fetchCached(`${name}_${cap}_clustering.dat.fits`)));
  const total = tables.reduce((a, t) => a + t.rows, 0);
  const p = keep / total;
  const random = mulberry32(key.charCodeAt(0) * 7919 + key.length);
  const rows = [];
  for (const t of tables) {
    const ra = t.column('RA'), dec = t.column('DEC'), z = t.column('Z');
    const sliceRows = key === 'bgs' ? slice[0] : key === 'lrg' ? slice[1] : undefined;
    for (let i = 0; i < t.rows; i++) {
      if (random() < p) rows.push([ra[i], dec[i], z[i]]);
      if (sliceRows && Math.abs(dec[i]) < SLICE_DEC) sliceRows.push([ra[i], dec[i], z[i]]);
    }
  }
  const zs = rows.map((r) => r[2]).sort((a, b) => a - b);
  console.log(`${key}: kept ${rows.length} of ${total}, z ${zs[0].toFixed(2)}–${zs.at(-1).toFixed(2)}, median ${zs[zs.length >> 1].toFixed(2)}`);
  parts.push(rows);
}

console.log(`slice (|Dec| < ${SLICE_DEC}°): ${slice[0].length} bright and ${slice[1].length} red galaxies`);
const count = parts.reduce((a, r) => a + r.length, 0);
const sliceCount = slice[0].length + slice[1].length;
const buf = Buffer.alloc(4 + 4 + 16 + count * 6 + 8 + sliceCount * 5);
buf.write('DESI', 0, 'latin1');
buf.writeUInt32LE(2, 4);
parts.forEach((rows, i) => buf.writeUInt32LE(rows.length, 8 + 4 * i));
let o = 24;
for (const rows of parts)
  for (const [ra, dec, z] of rows) {
    buf.writeUInt16LE(Math.round((((ra % 360) + 360) % 360) * (65536 / 360)) & 0xffff, o);
    buf.writeInt16LE(Math.round(dec * (32767 / 90)), o + 2);
    buf.writeUInt16LE(Math.min(65535, Math.round(z * (65535 / 4))), o + 4);
    o += 6;
  }
slice.forEach((rows, i) => buf.writeUInt32LE(rows.length, o + 4 * i));
o += 8;
for (const rows of slice)
  for (const [ra, dec, z] of rows) {
    buf.writeUInt16LE(Math.round((((ra % 360) + 360) % 360) * (65536 / 360)) & 0xffff, o);
    buf.writeInt8(Math.round(dec * 127), o + 2);
    buf.writeUInt16LE(Math.min(65535, Math.round(z * (65535 / 4))), o + 3);
    o += 5;
  }
if (o !== buf.length) throw new Error(`Wrote ${o} of ${buf.length} bytes`);
writeFileSync(new URL('../public/data/desi.bin', import.meta.url), buf);
console.log(`Wrote ${count} objects, ${(buf.length / 1e6).toFixed(2)} MB`);
