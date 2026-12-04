#!/usr/bin/env node
/**
 * Build public/data/moons.json: every planetary moon in NASA/JPL Horizons that isn't already in
 * public/data/solar-system.json (which holds the 28 large moons with full physical data).
 *
 * - The list of moons: Horizons' major-body list (COMMAND='MB'), every satellite id (301–998 and
 *   the provisional 5xxxx–9xxxx ids, without the provisional ids that a numbered moon lists as an
 *   alias).
 * - Orbits: fitted *mean* elements, exactly as in scripts/build-solar-system.mjs (about 200 orbits,
 *   at most 20 years, of Horizons osculating elements, fitted to a constant a/e/i plus linear node,
 *   periapsis and mean-longitude rates). Where Horizons can't cover that span, the osculating
 *   elements at the epoch are kept instead.
 * - Sizes and masses: measured GM and mean radius from the JPL Planetary Satellite Physical
 *   Parameters table (ssd.jpl.nasa.gov/sats/phys_par/) where there is one. Otherwise the diameter,
 *   absolute magnitude, orbital group and discovery year from Wikipedia's "Moons of …" tables
 *   (CC BY-SA 4.0), which compile the discovery papers and MPC circulars. Diameters there are mostly
 *   estimated from brightness with an assumed albedo; masses are estimated from the radius.
 *
 *   node scripts/build-moons.mjs
 *
 * Horizons responses are cached in node_modules/.cache/horizons (shared with build-solar-system),
 * so a rerun after an outage resumes where it stopped.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const CACHE = new URL('../node_modules/.cache/horizons/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const EPOCH = '2026-11-01';
const EPOCH_NEXT = '2026-11-02';
const GM_SUN = 1.32712440041e11; // km^3/s^2
/** Assumed bulk density (g/cm³) for masses estimated from a radius: icy rubble. */
const DENSITY = 1.3;
/** Assumed geometric albedo for sizes estimated from an absolute magnitude (dark irregular moons). */
const ALBEDO = 0.04;

const PLANETS = { 3: 'Earth', 4: 'Mars', 5: 'Jupiter', 6: 'Saturn', 7: 'Uranus', 8: 'Neptune', 9: 'Pluto' };
const WIKI_PAGES = { Mars: 'Moons_of_Mars', Jupiter: 'Moons_of_Jupiter', Saturn: 'Moons_of_Saturn', Uranus: 'Moons_of_Uranus', Neptune: 'Moons_of_Neptune', Pluto: 'Moons_of_Pluto' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cachedText(url, { json = false, pause = 1000, name } = {}) {
  const cacheFile = new URL(createHash('sha1').update(url).digest('hex') + '.txt', CACHE);
  if (existsSync(cacheFile)) return readFileSync(cacheFile, 'utf8');
  for (let attempt = 0; attempt < 7; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'astrarium-data-build/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let text;
      if (json) {
        const body = await res.json();
        if (body.error) throw Object.assign(new Error(body.error), { permanent: true });
        text = body.result;
      } else {
        text = await res.text();
      }
      writeFileSync(cacheFile, text);
      await sleep(pause);
      return text;
    } catch (err) {
      if (err.permanent || attempt === 6) throw err;
      console.warn(`  retry ${name ?? url}: ${err.message}`);
      await sleep(3000 * 2 ** Math.min(attempt, 4));
    }
  }
}

function horizons(params) {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', ...params })) url.searchParams.set(k, k === 'format' ? v : `'${v}'`);
  return cachedText(url.href, { json: true, name: params.COMMAND });
}

// ---------------------------------------------------------------------------------------------
// The list of moons

/** "S2023_S60" → "S/2023 S 60". */
const provisional = (s) => s.replace(/^S(\d{4})_([A-Z])0*(\d+)$/, 'S/$1 $2 $3');
/** Names compared without case, punctuation, spacing or zero padding ("S/2005 S 06" = "S/2005 S 6"). */
const nameKey = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b0+(\d)/g, '$1').replace(/ /g, '');

function parseMajorBodies(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s{0,8}(\d+)\s{2}(.{34})\s(.{11})\s?\s?(.*)$/);
    if (m) rows.push({ id: Number(m[1]), name: m[2].trim(), des: m[3].trim(), other: m[4].trim() });
  }
  const isMoon = (id) => (id >= 301 && id <= 998 && id % 100 !== 99 && id % 100 !== 0) || (id >= 50000 && id < 100000);
  const moons = rows.filter((r) => isMoon(r.id));
  const aliased = new Set();
  for (const r of moons) if (r.id < 1000) for (const t of r.other.split(/\s+/)) if (/^\d{5}$/.test(t)) aliased.add(Number(t));
  return moons
    .filter((r) => !aliased.has(r.id))
    .map((r) => {
      const planetDigit = r.id < 1000 ? Math.floor(r.id / 100) : Math.floor(r.id / 10000);
      const name = r.name ? provisional(r.name) : provisional(r.des);
      const designation = r.des && provisional(r.des) !== name ? provisional(r.des) : undefined;
      const roman = r.other.split(/\s+/).find((t) => /^[A-Z][IVXLC]+$/.test(t));
      return { id: r.id, name, designation, roman, planet: PLANETS[planetDigit] };
    })
    .filter((m) => m.planet);
}

// ---------------------------------------------------------------------------------------------
// Physical data

function clean(html) {
  return html
    .replace(/<sup[\s\S]*?<\/sup>/g, '')
    .replace(/<span[^>]*display:\s*none[^>]*>[\s\S]*?<\/span>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^\s>]*data-sort-value=\\?"[^"\\]*\\?"[^\s]*/g, ' ')
    .replace(/&shy;|&#173;/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#8722;|&minus;/g, '−')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&[a-z]+;/g, ' ')
    .replace(/­/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first number in a cell, e.g. "≈ 1,062 (0.30 D☾)" → 1062; "?" → undefined. */
function firstNumber(cell) {
  const m = cell.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

/** JPL measured physical parameters: { id → { gm, radiusKm } }. */
function parseJplPhysical(html) {
  let t = html.slice(html.indexOf('id="sat_phys_par"'));
  t = t.slice(0, t.indexOf('</table>'));
  const cells = t.split(/<td[^>]*>/).slice(1).map(clean);
  const out = new Map();
  for (let i = 1; i + 9 < cells.length; i++) {
    if (!/^\d{3,5}$/.test(cells[i])) continue;
    const gm = /^[\d.]+$/.test(cells[i + 1]) ? Number(cells[i + 1]) : undefined;
    const radiusKm = /^[\d.]+$/.test(cells[i + 4]) ? Number(cells[i + 4]) : undefined;
    out.set(Number(cells[i]), { gm, radiusKm });
    i += 9;
  }
  return out;
}

/** Wikipedia's "Moons of …" table: { name → { diameterKm, approx, H, group, year } }. */
function parseWikiTable(html) {
  const out = new Map();
  for (const table of html.match(/<table class="wikitable[^"]*sortable[\s\S]*?<\/table>/g) ?? []) {
    const rows = table.split(/<\/tr>/);
    const heads = [...rows[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => clean(m[1]).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '').toLowerCase());
    const col = (re) => heads.findIndex((h) => re.test(h));
    const iName = col(/^name$/);
    const iDia = col(/^diameter/);
    const iMag = col(/^abs/);
    const iGroup = col(/^group/);
    const iYear = col(/^discoveryyear/);
    if (iName < 0 || iDia < 0) continue;
    for (const row of rows.slice(1)) {
      const cells = row.split(/<t[dh][^>]*>/).slice(1).map(clean);
      if (cells.length < heads.length - 1) continue;
      // Names lose their footnote marks (‡ § ±); markup can split a long name ("Philo phrosyne").
      const name = cells[iName]?.replace(/\s*\(.*\)$/, '').replace(/[^\p{L}\p{N})]+$/u, '').trim();
      if (!name) continue;
      const dia = cells[iDia] ?? '';
      out.set(nameKey(name), {
        diameterKm: firstNumber(dia),
        // Only a measured size shows its uncertainty or shape (±, ×); the rest come from brightness.
        approx: !/[±×]/.test(dia) || undefined,
        H: iMag >= 0 ? firstNumber(cells[iMag] ?? '') : undefined,
        group: iGroup >= 0 && cells[iGroup] && !/^[—–-]$/.test(cells[iGroup]) ? cells[iGroup].replace(/\bL (\d) ?\)/, 'L$1)') : undefined,
        year: iYear >= 0 ? firstNumber(cells[iYear] ?? '') : undefined,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Orbits (as in build-solar-system.mjs)

function parseRows(result) {
  const block = result.split('$$SOE')[1]?.split('$$EOE')[0] ?? '';
  return block
    .trim()
    .split('\n')
    .map((line) => line.split(',').map((s) => s.trim()))
    .filter((c) => c.length > 12)
    .map((c) => ({ jd: Number(c[0]), e: Number(c[2]), q: Number(c[3]), i: Number(c[4]), node: Number(c[5]), peri: Number(c[6]), tp: Number(c[7]), n: Number(c[8]), M: Number(c[9]), a: Number(c[11]) }));
}

function unwrap(values) {
  const out = [values[0]];
  for (let k = 1; k < values.length; k++) {
    let d = values[k] - values[k - 1];
    d -= 360 * Math.round(d / 360);
    out.push(out[k - 1] + d);
  }
  return out;
}

function lineFit(t, y) {
  const n = t.length;
  const mt = t.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let num = 0, den = 0;
  for (let k = 0; k < n; k++) {
    num += (t[k] - mt) * (y[k] - my);
    den += (t[k] - mt) ** 2;
  }
  const slope = num / den;
  return [my - slope * mt, slope];
}

/** Mean elements from ~200 orbits centred on the epoch, or ending at it when the ephemeris stops there. */
async function meanElements(command, center, periodDays, epochJd, endsAtEpoch = false) {
  const spanDays = Math.min(200 * periodDays, 20 * 365.25);
  const stepMin = Math.max(1, Math.round((periodDays * 1440) / 6));
  const result = await horizons({
    COMMAND: command,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'ELEMENTS',
    CENTER: `500@${center}`,
    START_TIME: `JD${epochJd - (endsAtEpoch ? spanDays : spanDays / 2)}`,
    STOP_TIME: `JD${epochJd + (endsAtEpoch ? 0 : spanDays / 2)}`,
    STEP_SIZE: `${stepMin}m`,
    REF_PLANE: 'ECLIPTIC',
    OUT_UNITS: 'AU-D',
    CSV_FORMAT: 'YES',
  });
  const rows = parseRows(result);
  if (rows.length < 12) throw new Error(`only ${rows.length} samples`);
  const t = rows.map((r) => r.jd - epochJd);
  const node = unwrap(rows.map((r) => r.node));
  const varpi = unwrap(rows.map((r) => r.node + r.peri));
  const L = unwrap(rows.map((r) => r.node + r.peri + r.M));
  const [node0, nodeRate] = lineFit(t, node);
  const [varpi0, varpiRate] = lineFit(t, varpi);
  let varpiRateB = varpiRate;
  const [L0, LRate] = lineFit(t, L);
  // On a near-circular orbit the periapsis is ill-defined and can soak up the orbital motion
  // itself (S/2009 S 2: e = 0.0004). Real apsidal precession is far slower than 5% of the mean
  // motion of such a moon (inner moons precess by well under 1%), so beyond that keep the
  // periapsis fixed; the position depends only on L then. Eccentric irregular moons really do
  // precess fast under the Sun's pull, so they keep their fitted rate.
  const eMean = rows.reduce((s, r) => s + r.e, 0) / rows.length;
  if (eMean < 0.05 && Math.abs(varpiRate) > 0.05 * Math.abs(LRate)) varpiRateB = 0;
  const mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  const norm = (d) => ((d % 360) + 360) % 360;
  return {
    samples: rows.length,
    a: mean('a'),
    e: mean('e'),
    i: mean('i'),
    node: norm(node0),
    peri: norm(varpi0 - node0),
    M: norm(L0 - varpi0),
    n: LRate - varpiRateB,
    nodeRate,
    periRate: varpiRateB,
  };
}

// ---------------------------------------------------------------------------------------------

const solar = JSON.parse(readFileSync(new URL('../public/data/solar-system.json', import.meta.url), 'utf8'));
const have = new Set(solar.bodies.map((b) => b.name));
// Pluto's small moons circle the Pluto–Charon barycentre (Horizons id 9), as Nix and Hydra do
// in solar-system.json; Pluto itself swings around it, so elements about Pluto's centre would be
// meaningless.
const planetIds = { Earth: 399, Mars: 499, Jupiter: 599, Saturn: 699, Uranus: 799, Neptune: 899, Pluto: 9 };

const list = parseMajorBodies(await cachedText(`${API}?format=text&COMMAND='MB'`, { name: 'MB' }));
console.log(`Horizons lists ${list.length} moons.`);
const jpl = parseJplPhysical(await cachedText('https://ssd.jpl.nasa.gov/sats/phys_par/', { name: 'phys_par' }));
const wiki = new Map();
for (const [planet, page] of Object.entries(WIKI_PAGES)) {
  const html = await cachedText(`https://en.wikipedia.org/w/index.php?title=${page}&action=render`, { pause: 3000, name: page });
  const table = parseWikiTable(html);
  console.log(`Wikipedia ${page}: ${table.size} rows`);
  for (const [name, v] of table) wiki.set(`${planet}|${name}`, v);
}

const out = [];
let fallbacks = 0;
let unsized = 0;
for (const m of list) {
  if (have.has(m.name)) continue;
  const center = planetIds[m.planet];
  const elementsAt = (start, stop) =>
    horizons({
      COMMAND: String(m.id),
      OBJ_DATA: 'NO',
      MAKE_EPHEM: 'YES',
      EPHEM_TYPE: 'ELEMENTS',
      CENTER: `500@${center}`,
      START_TIME: start,
      STOP_TIME: stop,
      STEP_SIZE: '1d',
      REF_PLANE: 'ECLIPTIC',
      OUT_UNITS: 'AU-D',
      CSV_FORMAT: 'YES',
    });
  let result;
  let endsAtEpoch = false;
  let note;
  try {
    result = await elementsAt(EPOCH, EPOCH_NEXT);
  } catch (err) {
    // Some moons' ephemerides stop (Daphnis's ends in 2018, with Cassini's tracking): take the
    // elements on the last covered day and propagate from there.
    const end = String(err.message).match(/after A\.D\. (\d{4}-[A-Z]{3}-\d{2})/i);
    if (!end) throw err;
    const last = new Date(`${end[1]} UTC`);
    const day = (d) => d.toISOString().slice(0, 10);
    result = await elementsAt(day(new Date(last.getTime() - 2 * 86400e3)), day(new Date(last.getTime() - 86400e3)));
    endsAtEpoch = true;
    note = `JPL's orbit for it ends on ${day(last)}; its position since then is propagated.`;
    console.warn(`${m.name}: ${note}`);
  }
  const osc = parseRows(result)[0];
  if (!osc || !(osc.e < 1)) {
    console.warn(`${m.name}: no bound orbit, skipped`);
    continue;
  }
  let elements;
  try {
    const f = await meanElements(String(m.id), center, 360 / osc.n, osc.jd, endsAtEpoch);
    elements = { epochJd: osc.jd, a: f.a, e: f.e, q: f.a * (1 - f.e), i: f.i, node: f.node, peri: f.peri, M: f.M, n: f.n, nodeRate: f.nodeRate, periRate: f.periRate, mean: true };
  } catch (err) {
    fallbacks++;
    console.warn(`${m.name}: osculating elements kept (${err.message})`);
    elements = { epochJd: osc.jd, a: osc.a, e: osc.e, q: osc.q, i: osc.i, node: osc.node, peri: osc.peri, M: osc.M, n: osc.n, tp: osc.tp };
  }

  const meas = jpl.get(m.id);
  const w = wiki.get(`${m.planet}|${nameKey(m.name)}`) ?? (m.designation ? wiki.get(`${m.planet}|${nameKey(m.designation)}`) : undefined);
  let radiusKm = meas?.radiusKm;
  let radiusEstimated;
  if (radiusKm === undefined && w?.diameterKm) {
    radiusKm = w.diameterKm / 2;
    radiusEstimated = w.approx;
  }
  if (radiusKm === undefined && w?.H !== undefined) {
    radiusKm = (1329 / Math.sqrt(ALBEDO) / 2) * 10 ** (-w.H / 5);
    radiusEstimated = true;
  }
  if (radiusKm === undefined) unsized++;
  let gm = meas?.gm;
  let massEstimated;
  if (!gm && radiusKm) {
    gm = (4 / 3) * Math.PI * (radiusKm * 1e3) ** 3 * DENSITY * 1000 * 6.6743e-20;
    massEstimated = true;
  }
  const round = (v, d) => (typeof v === 'number' ? Number(v.toPrecision(d)) : v);
  const entry = {
    name: m.name,
    kind: 'moon',
    parent: m.planet,
    barycentric: center === 9 || undefined,
    designation: m.designation,
    roman: m.roman,
    mass: gm ? round(gm / GM_SUN, 4) : undefined,
    massEstimated,
    radiusKm: round(radiusKm, 3),
    radiusEstimated,
    note,
    group: w?.group,
    // Else the year in its provisional designation (S/2011 P 1 → 2011).
    discovered: w?.year ?? (Number((m.designation ?? m.name).match(/^S\/(\d{4}) /)?.[1]) || undefined),
    elements: Object.fromEntries(Object.entries(elements).map(([k, v]) => [k, k === 'epochJd' || k === 'tp' ? v : round(v, 9)])),
  };
  for (const k of Object.keys(entry)) if (entry[k] === undefined) delete entry[k];
  if (!w) console.warn(`${m.name}: not in Wikipedia's table`);
  out.push(entry);
  console.log(`${m.planet} ${m.name}: a=${elements.a.toPrecision(4)} e=${elements.e.toFixed(3)} i=${elements.i.toFixed(1)} R=${radiusKm?.toPrecision(3) ?? '–'}${radiusEstimated ? '~' : ''} ${w?.group ?? ''}`);
}

out.sort((a, b) => Object.values(PLANETS).indexOf(a.parent) - Object.values(PLANETS).indexOf(b.parent) || a.elements.a - b.elements.a);
const data = {
  source:
    'Orbits: NASA/JPL Horizons (ssd.jpl.nasa.gov/horizons), mean elements fitted to osculating elements, ecliptic & mean equinox J2000. ' +
    'Sizes and masses: JPL Planetary Satellite Physical Parameters (ssd.jpl.nasa.gov/sats/phys_par) where measured; otherwise Wikipedia "Moons of …" tables (CC BY-SA 4.0), ' +
    `mostly estimated from brightness; masses estimated at ${DENSITY} g/cm³.`,
  epoch: EPOCH,
  bodies: out,
};
writeFileSync(new URL('../public/data/moons.json', import.meta.url), JSON.stringify(data) + '\n');
const counts = Object.fromEntries(Object.values(PLANETS).map((p) => [p, out.filter((b) => b.parent === p).length]));
console.log(`Wrote ${out.length} moons`, counts, `(${fallbacks} with osculating elements, ${unsized} without a size)`);
