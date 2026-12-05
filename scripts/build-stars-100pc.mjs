#!/usr/bin/env node
/**
 * Build public/data/stars-100pc.json: every star within 100 parsecs (326 light-years) brighter
 * than Gaia G = 11, from ESA Gaia DR4 (gea.esac.esa.int TAP), with parallaxes measured to better
 * than 10%. Positions and space velocities are heliocentric, ecliptic J2000 (the app's frame).
 *
 * - Distances are 1 / (parallax − tentative_parallax_bias): DR4 gives each star its own parallax
 *   bias (about −0.05 mas). Stars DR4 flags with unreliable_astrometry are left out.
 * - Binaries whose motion DR4 fits with an acceleration (and some with an orbit) have their
 *   parallax and proper motion only in the non-single-star tables: they are joined in.
 *
 * - Velocities combine Gaia's proper motions with its radial velocities; the ~10% of stars with
 *   no radial velocity are given only their motion across the sky (flagged).
 * - Temperatures are DR4's teff where given; otherwise from the star's BP−RP
 *   colour, using the median temperature of the stars of the same colour in this very sample.
 * - Bright stars get their proper names from the HYG bright-star list (public/data/stars-bright.json),
 *   matched by direction.
 *
 *   node scripts/build-stars-100pc.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { missingBinaries, dr4Parallax, gaiaBinaryAstrometry, gaiaQuery, parseCsv } from './gaia-tap.mjs';

const MAX_PC = 100;
const MAX_G = 11;

// A little beyond 100 pc before the bias correction (about +0.05 mas), which moves stars in.
const csv = await gaiaQuery(
  {
    select: 'source_id, ra, dec, parallax, tentative_parallax_bias, pmra, pmdec, radial_velocity, phot_g_mean_mag, bp_rp, teff, unreliable_astrometry',
    from: 'gaiadr4.gaia_source',
    where: `parallax > ${1000 / MAX_PC - 0.5} AND parallax_over_error > 10 AND phot_g_mean_mag < ${MAX_G}`,
  },
  `dr4-within-${MAX_PC}pc-G${MAX_G}.csv`,
);
const { col, rows: all } = parseCsv(csv);
// Binaries: DR4 keeps their parallax and proper motion in its non-single-star tables.
const binaries = await gaiaBinaryAstrometry(
  {
    select: 's.source_id, s.ra, s.dec, s.tentative_parallax_bias, s.radial_velocity, s.phot_g_mean_mag, s.bp_rp, s.teff, s.unreliable_astrometry',
    where: `n.parallax > ${1000 / MAX_PC - 0.5} AND n.parallax > 10 * n.parallax_error AND s.phot_g_mean_mag < ${MAX_G}`,
  },
  `dr4-within-${MAX_PC}pc-G${MAX_G}-binaries`,
);
const added = missingBinaries(binaries, col, all);
all.push(...added);
const num = (s) => (s === '' || s === undefined ? undefined : Number(s));
// The star's own parallax bias where DR4 gives one, else the sample's median.
const biases = all.map((r) => num(r[col.tentative_parallax_bias])).filter((x) => x !== undefined).sort((x, y) => x - y);
const MEDIAN_BIAS = biases[biases.length >> 1];
const plx = (r) => dr4Parallax(num(r[col.parallax]), num(r[col.tentative_parallax_bias]), MEDIAN_BIAS);
const unreliable = all.filter((r) => r[col.unreliable_astrometry] === 'true').length;
const rows = all.filter((r) => r[col.unreliable_astrometry] !== 'true' && plx(r) > 1000 / MAX_PC);
console.log(`Gaia DR4: ${rows.length} stars within ${MAX_PC} pc brighter than G = ${MAX_G}, ${added.length} of them binaries from the non-single-star tables (median parallax bias ${MEDIAN_BIAS.toFixed(4)} mas; ${unreliable} with unreliable astrometry left out)`);

// --- Colour → temperature, from this sample's own GSP-Phot temperatures -----------------------
const bins = new Map();
for (const r of rows) {
  const c = num(r[col.bp_rp]), t = num(r[col.teff]);
  if (c === undefined || t === undefined) continue;
  const k = Math.round(c * 20); // 0.05-mag bins
  if (!bins.has(k)) bins.set(k, []);
  bins.get(k).push(t);
}
const binKeys = [...bins.keys()].filter((k) => bins.get(k).length >= 10).sort((a, b) => a - b);
const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
const table = binKeys.map((k) => [k / 20, median(bins.get(k))]);
function teffFromColour(c) {
  if (c <= table[0][0]) return table[0][1];
  if (c >= table[table.length - 1][0]) return table[table.length - 1][1];
  for (let i = 1; i < table.length; i++) {
    if (c <= table[i][0]) {
      const [c0, t0] = table[i - 1], [c1, t1] = table[i];
      return t0 + ((c - c0) / (c1 - c0)) * (t1 - t0);
    }
  }
  return 5800;
}

// --- Names of bright stars, by direction (HYG bright-star list) -------------------------------
const OBL = (23.4392911 * Math.PI) / 180;
const toEcliptic = (x, y, z) => [x, Math.cos(OBL) * y + Math.sin(OBL) * z, -Math.sin(OBL) * y + Math.cos(OBL) * z];
const bright = JSON.parse(readFileSync(new URL('../public/data/stars-bright.json', import.meta.url), 'utf8')).stars.filter((s) => s[5]);

const DEG = Math.PI / 180;
const KMS_TO_PC_PER_YR = 1 / 977792.2;
const out = [];
const names = [];
let noRv = 0;
for (const r of rows) {
  const ra = num(r[col.ra]) * DEG, dec = num(r[col.dec]) * DEG;
  const p = plx(r);
  const d = 1000 / p; // pc
  const rhat = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  const ahat = [-Math.sin(ra), Math.cos(ra), 0];
  const dhat = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
  const rv = num(r[col.radial_velocity]);
  if (rv === undefined) noRv++;
  const k = (4.74047 * d) / 1000;
  const pmra = num(r[col.pmra]) ?? 0, pmdec = num(r[col.pmdec]) ?? 0;
  const v = [0, 1, 2].map((i) => (rv ?? 0) * rhat[i] + k * (pmra * ahat[i] + pmdec * dhat[i])); // km/s
  const [x, y, z] = toEcliptic(...rhat.map((c) => c * d));
  const [vx, vy, vz] = toEcliptic(...v);
  const g = num(r[col.phot_g_mean_mag]);
  const absG = g + 5 * Math.log10(p / 100);
  const teff = num(r[col.teff]) ?? (num(r[col.bp_rp]) !== undefined ? teffFromColour(num(r[col.bp_rp])) : 5800);
  const i = out.length / 9;
  // x, y, z (pc), vx, vy, vz (km/s), Teff (K), absolute G, radial velocity measured (1/0)
  out.push(+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +vx.toFixed(1), +vy.toFixed(1), +vz.toFixed(1), Math.round(teff / 10) * 10, +absG.toFixed(2), rv === undefined ? 0 : 1);
  if (g < 4.5) {
    const [ux, uy, uz] = toEcliptic(...rhat);
    const match = bright.find((s) => s[0] * ux + s[1] * uy + s[2] * uz > Math.cos(0.15 * DEG) && Math.abs(s[3] - g) < 1.2);
    if (match) names.push([i, match[5]]);
  }
}
writeFileSync(
  new URL('../public/data/stars-100pc.json', import.meta.url),
  JSON.stringify({
    source: `ESA Gaia DR4 (Gaia Collaboration 2026): stars within ${MAX_PC} pc with G < ${MAX_G} and parallax_over_error > 10, parallaxes corrected by their tentative_parallax_bias. Names from the HYG database v4.1 (CC BY-SA 4.0).`,
    frame: 'heliocentric ecliptic J2000; positions in pc, velocities in km/s',
    fields: ['x', 'y', 'z', 'vx', 'vy', 'vz', 'teffK', 'absG', 'hasRadialVelocity'],
    stride: 9,
    stars: out,
    names,
  }) + '\n',
);
console.log(`${out.length / 9} stars written (${noRv} without radial velocity), ${names.length} named; colour→Teff table from ${table.length} bins`);
