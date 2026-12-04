#!/usr/bin/env node
/**
 * Build public/data/gaia-bright.bin: every star brighter than Gaia G = 8 whose parallax is measured
 * to better than 20% (about 62,000 stars, out to a few thousand light-years), from ESA Gaia DR4
 * (gea.esac.esa.int TAP). They are drawn on the Galaxy Map around the Sun.
 *
 * - Distances are 1 / (parallax − tentative_parallax_bias): DR4 gives each star its own parallax
 *   bias (about −0.05 mas). Stars DR4 flags with unreliable_astrometry are left out.
 * - Binaries whose motion DR4 fits with an acceleration (and some with an orbit) have their
 *   parallax only in the non-single-star tables: they are joined in.
 * - Temperatures are DR4's teff where given. Otherwise they come from the star's
 *   BP−RP colour: the median temperature of the stars of the same colour in this sample.
 *
 * File layout (little-endian), struct of arrays for n stars:
 *   "GAIA" · uint32 n · uint32 version (1)
 *   int16[n]  galactic longitude × 180 (degrees, −180…180)
 *   int16[n]  galactic latitude × 360 (degrees)
 *   uint16[n] distance (parsecs)
 *   uint16[n] temperature (kelvin)
 *   uint16[n] G magnitude × 1000 (plus 2000, so negatives fit)
 *
 *   node scripts/build-gaia-bright.mjs
 */
import { writeFileSync } from 'node:fs';
import { missingBinaries, dr4Parallax, gaiaBinaryAstrometry, gaiaQuery, parseCsv } from './gaia-tap.mjs';

const MAX_G = 8;
const MIN_POE = 5;

const csv = await gaiaQuery(
  {
    select: 'source_id, l, b, parallax, tentative_parallax_bias, phot_g_mean_mag, bp_rp, teff, unreliable_astrometry',
    from: 'gaiadr4.gaia_source',
    where: `phot_g_mean_mag < ${MAX_G} AND parallax_over_error > ${MIN_POE} AND parallax > 0`,
  },
  `dr4-bright-G${MAX_G}-poe${MIN_POE}.csv`,
);
const { col, rows: all } = parseCsv(csv);
// Binaries: DR4 keeps their parallax in its non-single-star tables.
const binaries = await gaiaBinaryAstrometry(
  {
    select: 's.source_id, s.l, s.b, s.tentative_parallax_bias, s.phot_g_mean_mag, s.bp_rp, s.teff, s.unreliable_astrometry',
    where: `s.phot_g_mean_mag < ${MAX_G} AND n.parallax > ${MIN_POE} * n.parallax_error AND n.parallax > 0`,
  },
  `dr4-bright-G${MAX_G}-poe${MIN_POE}-binaries`,
  32,
);
const added = missingBinaries(binaries, col, all);
all.push(...added);
const num = (s) => (s === '' || s === undefined ? undefined : Number(s));
const biases = all.map((r) => num(r[col.tentative_parallax_bias])).filter((x) => x !== undefined).sort((x, y) => x - y);
const MEDIAN_BIAS = biases[biases.length >> 1];
const unreliable = all.filter((r) => r[col.unreliable_astrometry] === 'true').length;
const rows = all.filter((r) => r[col.unreliable_astrometry] !== 'true');
console.log(`Gaia DR4: ${rows.length} stars brighter than G = ${MAX_G} with parallax_over_error > ${MIN_POE}, ${added.length} of them binaries from the non-single-star tables (median parallax bias ${MEDIAN_BIAS.toFixed(4)} mas; ${unreliable} with unreliable astrometry left out)`);

// Colour → temperature from this sample's own GSP-Phot temperatures (bins of 0.05 mag).
const bins = new Map();
for (const r of rows) {
  const c = num(r[col.bp_rp]), t = num(r[col.teff]);
  if (c === undefined || t === undefined) continue;
  const k = Math.round(c / 0.05);
  if (!bins.has(k)) bins.set(k, []);
  bins.get(k).push(t);
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const binTemp = new Map([...bins].filter(([, v]) => v.length >= 5).map(([k, v]) => [k, median(v)]));
const keys = [...binTemp.keys()].sort((a, b) => a - b);
function tempFromColour(c) {
  if (c === undefined) return 5800;
  const k = Math.round(c / 0.05);
  if (binTemp.has(k)) return binTemp.get(k);
  // Nearest bin.
  let best = keys[0];
  for (const q of keys) if (Math.abs(q - k) < Math.abs(best - k)) best = q;
  return binTemp.get(best);
}

const n = rows.length;
const header = 12;
const buf = Buffer.alloc(header + n * 10);
buf.write('GAIA', 0, 'ascii');
buf.writeUInt32LE(n, 4);
buf.writeUInt32LE(1, 8);
const off = { l: header, b: header + n * 2, d: header + n * 4, t: header + n * 6, g: header + n * 8 };
let farthest = 0;
rows.forEach((r, i) => {
  let l = num(r[col.l]);
  if (l > 180) l -= 360;
  const b = num(r[col.b]);
  const plx = dr4Parallax(num(r[col.parallax]), num(r[col.tentative_parallax_bias]), MEDIAN_BIAS);
  const d = Math.min(65535, Math.round(1000 / plx));
  farthest = Math.max(farthest, d);
  const t = Math.round(Math.min(65535, num(r[col.teff]) ?? tempFromColour(num(r[col.bp_rp]))));
  const g = Math.round((num(r[col.phot_g_mean_mag]) + 2) * 1000);
  buf.writeInt16LE(Math.round(l * 180), off.l + i * 2);
  buf.writeInt16LE(Math.round(b * 360), off.b + i * 2);
  buf.writeUInt16LE(d, off.d + i * 2);
  buf.writeUInt16LE(t, off.t + i * 2);
  buf.writeUInt16LE(Math.max(0, Math.min(65535, g)), off.g + i * 2);
});
const out = new URL('../public/data/gaia-bright.bin', import.meta.url);
writeFileSync(out, buf);
console.log(`Wrote ${n} stars (${(buf.length / 1024).toFixed(0)} KB), farthest ${farthest} pc`);
