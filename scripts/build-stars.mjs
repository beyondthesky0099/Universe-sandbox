#!/usr/bin/env node
/**
 * Build real-star data from the HYG database v4.1 (David Nash / astronexus,
 * https://codeberg.org/astronexus/hyg), licensed CC BY-SA 4.0. The derived files are
 * therefore also CC BY-SA 4.0.
 *
 *   public/data/stars-near.json    every catalogued star within NEAR_PC parsecs (3D positions)
 *                                  with distances and motions from Gaia DR4 where Gaia has them
 *   public/data/stars-bright.json  every star brighter than BRIGHT_MAG (the real night sky)
 *
 * Positions are converted from equatorial J2000 to ecliptic J2000 (the frame used for the
 * Solar System everywhere else in the app).
 *
 * Nearby stars are then matched to Gaia DR4 (ESA, gea.esac.esa.int TAP; Gaia Collaboration
 * 2026) by position and distance, with parallaxes corrected by DR4's per-star tentative bias.
 * For every match, the position and space velocity are recomputed from Gaia's parallax and proper
 * motion, with Gaia's radial velocity (or HYG's when Gaia has none). Very bright stars that Gaia cannot measure well keep their
 * Hipparcos-era HYG values.
 *
 *   node scripts/build-stars.mjs [path-to-hygdata_v41.csv]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dr4Parallax, gaiaBinaryAstrometry, gaiaColumnsFor, gaiaQuery, missingBinaries, parseCsv } from './gaia-tap.mjs';

const URL_HYG = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const NEAR_PC = 20;
const BRIGHT_MAG = 6.5;
const OBLIQUITY = (23.4392911 * Math.PI) / 180;

const text = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await (await fetch(URL_HYG)).text();

/** Minimal CSV parser (quoted fields, no embedded newlines in HYG). */
function parseLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ',
  Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};

function starName(r) {
  if (r.proper) return r.proper;
  if (r.bayer && r.con) {
    const [letter, idx] = r.bayer.split('-');
    return `${GREEK[letter] ?? letter}${idx ? superscript(idx) : ''} ${r.con}`;
  }
  if (r.flam && r.con) return `${r.flam} ${r.con}`;
  if (r.gl) return r.gl.replace(/^Gl\s*/, 'Gliese ').replace(/^GJ\s*/, 'GJ ');
  if (r.hip) return `HIP ${r.hip}`;
  if (r.hd) return `HD ${r.hd}`;
  return `HYG ${r.id}`;
}

function superscript(s) {
  return s.replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
}

/** Equatorial (x, y, z) → ecliptic (x, y, z). */
function toEcliptic(x, y, z) {
  const c = Math.cos(OBLIQUITY), s = Math.sin(OBLIQUITY);
  return [x, c * y + s * z, -s * y + c * z];
}

const lines = text.split('\n');
const header = parseLine(lines[0]);
const col = Object.fromEntries(header.map((h, i) => [h, i]));
const near = [];
const bright = [];
for (let k = 1; k < lines.length; k++) {
  if (!lines[k].trim()) continue;
  const f = parseLine(lines[k]);
  const r = Object.fromEntries(Object.keys(col).map((h) => [h, f[col[h]]]));
  if (r.id === '0') continue; // the Sun
  const dist = Number(r.dist);
  const mag = Number(r.mag);
  const ci = r.ci === '' ? undefined : Number(r.ci);
  const [ex, ey, ez] = toEcliptic(Number(r.x), Number(r.y), Number(r.z));
  const name = starName(r);
  const round = (v, d) => Number(v.toFixed(d));
  if (dist > 0 && dist <= NEAR_PC && dist < 100000) {
    near.push({
      name,
      xyz: [round(ex, 4), round(ey, 4), round(ez, 4)],
      mag: round(mag, 2),
      absmag: round(Number(r.absmag), 2),
      spect: r.spect || undefined,
      ci: ci === undefined ? undefined : round(ci, 3),
      lum: round(Number(r.lum), 6),
      // Space velocity (ecliptic J2000, parsecs per year) from proper motion and radial velocity.
      ...(r.vx !== '' && (Number(r.vx) || Number(r.vy) || Number(r.vz)) ? { v: toEcliptic(Number(r.vx), Number(r.vy), Number(r.vz)).map((c) => round(c, 9)) } : {}),
      ...(r.comp_primary && r.comp_primary !== r.id ? { companionOf: Number(r.comp_primary) } : {}),
      id: Number(r.id),
      // Kept for the Gaia cross-match below, then removed.
      _ra: Number(r.ra) * 15,
      _dec: Number(r.dec),
      _rv: r.rv === '' ? undefined : Number(r.rv),
      _dist: dist,
    });
  }
  if (mag <= BRIGHT_MAG) {
    const len = Math.hypot(ex, ey, ez) || 1;
    // [x, y, z unit vector, magnitude, B−V colour, name if it has a proper name]
    const row = [round(ex / len, 4), round(ey / len, 4), round(ez / len, 4), round(mag, 2), ci === undefined ? 0.6 : round(ci, 2)];
    // Named stars also carry their distance (parsecs; HYG, from Hipparcos), so search can fly to
    // them on the galaxy map.
    if (r.proper) row.push(r.proper, dist > 0 && dist < 100000 ? round(dist, 1) : 0);
    bright.push(row);
  }
}
// --- Gaia DR4 cross-match -------------------------------------------------------------------
const gaiaCsv = await gaiaQuery(
  {
    select: 'source_id, ra, dec, parallax, tentative_parallax_bias, parallax_error, pmra, pmdec, radial_velocity, phot_g_mean_mag, unreliable_astrometry',
    from: 'gaiadr4.gaia_source',
    where: `parallax > ${(1000 / (NEAR_PC * 1.25)).toFixed(1)} AND parallax_over_error > 10`,
  },
  'dr4-near.csv',
);
// Binaries: DR4 keeps their parallax and proper motion in its non-single-star tables.
const binaries = await gaiaBinaryAstrometry(
  {
    select: 's.source_id, s.ra, s.dec, s.tentative_parallax_bias, s.radial_velocity, s.phot_g_mean_mag, s.unreliable_astrometry',
    where: `n.parallax > ${(1000 / (NEAR_PC * 1.25)).toFixed(1)} AND n.parallax > 10 * n.parallax_error`,
  },
  'dr4-near-binaries',
);
const toObjects = ({ col, rows }) =>
  rows.map((c) => Object.fromEntries(Object.entries(col).map(([h, i]) => [h, c[i] === '' || c[i] === undefined ? undefined : h === 'source_id' || h === 'unreliable_astrometry' ? c[i] : Number(c[i])])));
const main = parseCsv(gaiaCsv);
const added = missingBinaries(binaries, main.col, main.rows);
const gaiaAll = toObjects({ col: main.col, rows: [...main.rows, ...added] });
console.log(`Gaia DR4: ${added.length} nearby binaries added from the non-single-star tables`);
const biases = gaiaAll.map((g) => g.tentative_parallax_bias).filter((x) => x !== undefined).sort((x, y) => x - y);
const MEDIAN_BIAS = biases[biases.length >> 1];
// The quality of each fit: a single-star solution with a RUWE above 10 is a poor fit (an unresolved
// binary, say), and the catalogue's distance is kept instead. Close binaries are where DR4 and DR3
// disagree: Gliese 67, 125, 297.1 and 762.1 have RUWE 13–24.
const quality = await gaiaColumnsFor(gaiaAll.map((g) => g.source_id), 'astrometry_origin, ruwe', 'dr4-near-quality.csv');
const poorFit = new Set(quality.rows.filter((r) => r[quality.col.astrometry_origin] === 'all_source_astrometry' && Number(r[quality.col.ruwe]) > 10).map((r) => r[quality.col.source_id]));
// DR4 gives each star its own parallax bias (about −0.05 mas); stars it flags as unreliable are skipped.
const gaia = gaiaAll
  .filter((g) => g.unreliable_astrometry !== 'true' && !poorFit.has(g.source_id))
  .map((g) => ({ ...g, parallax: dr4Parallax(g.parallax, g.tentative_parallax_bias, MEDIAN_BIAS) }));
const DEG = Math.PI / 180;
const KMS_TO_PC_PER_YR = 1 / 977792.2;
const GAIA_EPOCH = 2017.5; // DR4's reference epoch
/** Angular separation (arcsec) between two RA/Dec positions in degrees. */
function sepArcsec(ra1, d1, ra2, d2) {
  const c = Math.sin(d1 * DEG) * Math.sin(d2 * DEG) + Math.cos(d1 * DEG) * Math.cos(d2 * DEG) * Math.cos((ra1 - ra2) * DEG);
  return (Math.acos(Math.min(1, c)) / DEG) * 3600;
}
let matched = 0;
let withGaiaRv = 0;
for (const s of near) {
  // Gaia DR4 positions are for 2017.5; move them back to 2000.0 with the proper motion to compare with HYG.
  let best;
  for (const g of gaia) {
    const dt = 2000 - GAIA_EPOCH;
    const ra = g.ra + ((g.pmra / 3.6e6) * dt) / Math.cos(g.dec * DEG);
    const dec = g.dec + (g.pmdec / 3.6e6) * dt;
    const sep = sepArcsec(s._ra, s._dec, ra, dec);
    if (sep > 20) continue;
    const dist = 1000 / g.parallax;
    if (Math.abs(dist - s._dist) / s._dist > 0.3) continue;
    if (!best || sep < best.sep) best = { g, sep };
  }
  if (best) {
    const { g } = best;
    const d = 1000 / g.parallax;
    const a = g.ra * DEG, de = g.dec * DEG;
    const rhat = [Math.cos(de) * Math.cos(a), Math.cos(de) * Math.sin(a), Math.sin(de)];
    const ahat = [-Math.sin(a), Math.cos(a), 0];
    const dhat = [-Math.sin(de) * Math.cos(a), -Math.sin(de) * Math.sin(a), Math.cos(de)];
    const rv = g.radial_velocity ?? s._rv;
    const round = (v, k) => Number(v.toFixed(k));
    s.xyz = toEcliptic(...rhat.map((c) => c * d)).map((c) => round(c, 4));
    if (rv !== undefined) {
      // km/s: radial velocity along the line of sight, 4.74047 km/s per (arcsec/yr × pc) across it.
      const k = 4.74047 * d / 1000;
      const v = [0, 1, 2].map((i) => rv * rhat[i] + k * (g.pmra * ahat[i] + g.pmdec * dhat[i]));
      s.v = toEcliptic(...v.map((c) => c * KMS_TO_PC_PER_YR)).map((c) => round(c, 9));
    }
    s.gaia = g.source_id;
    matched++;
    if (g.radial_velocity !== undefined) withGaiaRv++;
  }
  delete s._ra;
  delete s._dec;
  delete s._rv;
  delete s._dist;
}
console.log(`Gaia DR4: ${gaia.length} sources within ${NEAR_PC * 1.25} pc (${gaiaAll.filter((g) => g.unreliable_astrometry !== 'true' && poorFit.has(g.source_id)).length} poor single-star fits, RUWE > 10, left out); matched ${matched} of ${near.length} nearby stars (${withGaiaRv} with Gaia radial velocities)`);

near.sort((a, b) => Math.hypot(...a.xyz) - Math.hypot(...b.xyz));
bright.sort((a, b) => a[3] - b[3]);

const credit = 'HYG database v4.1 by David Nash (astronexus), CC BY-SA 4.0 — https://codeberg.org/astronexus/hyg';
const nearCredit = `${credit}. Distances and motions from ESA Gaia DR4 (gaia field = DR4 source_id) where matched.`;
writeFileSync(
  new URL('../public/data/stars-near.json', import.meta.url),
  JSON.stringify({ source: nearCredit, license: 'CC BY-SA 4.0', frame: 'ecliptic J2000; positions in parsecs, velocities v in parsecs per year', maxPc: NEAR_PC, stars: near }) + '\n',
);
writeFileSync(
  new URL('../public/data/stars-bright.json', import.meta.url),
  JSON.stringify({ source: credit, license: 'CC BY-SA 4.0', frame: 'ecliptic J2000 unit vectors', maxMag: BRIGHT_MAG, fields: ['x', 'y', 'z', 'mag', 'bv', 'name?', 'distPc?'], stars: bright }) + '\n',
);
console.log(`near: ${near.length} stars within ${NEAR_PC} pc; bright: ${bright.length} stars brighter than mag ${BRIGHT_MAG}`);
