#!/usr/bin/env node
/**
 * Build public/data/gaia-black-holes.json: the dormant black holes named in Gaia Data Release 4
 * (table gaiadr4.bh_two_body_orbit, ESA Gaia archive). Gaia saw a star wobble around an unseen
 * companion too heavy to be anything but a black hole; each row is that orbit.
 *
 * Kept: the rows Gaia named (Gaia-BH1 … BH26) and did not refute. Per row:
 *   - distance from the parallax corrected by the table's own tentative_parallax_bias;
 *   - black-hole mass m2 with its range (m2_lower, m2_upper), star mass m1;
 *   - orbit: period, eccentricity, inclination, and the time of periastron (DR4 gives it in days
 *     from the reference epoch J2017.5 = JD 2457936.875), so the Sandbox shows the star where it
 *     is on its orbit today;
 *   - the visible star's type from the table's notes (white dwarf, hot subdwarf) or its dereddened
 *     colour and brightness (red giant when BP−RP > 0.7 and M_G < 3).
 *
 * Gaia data: ESA/Gaia/DPAC, CC BY-SA 3.0 IGO.
 *
 *   node scripts/build-gaia-black-holes.mjs
 */
import { writeFileSync } from 'node:fs';

const TAP = 'https://gea.esac.esa.int/tap-server/tap/sync';
const EPOCH_JD = 2457936.875; // J2017.5, DR4's reference epoch
const COLUMNS = [
  'gaia_black_hole_name', 'source_id', 'ra', 'dec', 'parallax', 'parallax_error', 'tentative_parallax_bias',
  'm1', 'm2', 'm2_lower', 'm2_upper', 'period', 'eccentricity', 'inclination', 't_periastron',
  'phot_g_mean_mag', 'abs_g_mag_dereddened', 'bp_rp_dereddened', 'notes', 'refute_reason',
];

async function query(adql) {
  for (let attempt = 0; ; attempt++) {
    try {
      const body = new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', QUERY: adql });
      const res = await fetch(TAP, { method: 'POST', body });
      if (res.ok) return await res.text();
      if (attempt >= 4) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    } catch (err) {
      if (attempt >= 4) throw err;
    }
    await new Promise((r) => setTimeout(r, 3000 * 2 ** attempt));
  }
}

/** Minimal CSV (the archive quotes fields that hold commas). */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...rest] = rows;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const csv = await query(`SELECT ${COLUMNS.join(', ')} FROM gaiadr4.bh_two_body_orbit WHERE gaia_black_hole_name IS NOT NULL`);
const rows = parseCsv(csv).filter((r) => !r.refute_reason);
if (rows.length < 20) throw new Error(`only ${rows.length} named black holes:\n${csv.slice(0, 500)}`);

const num = (s) => (s === '' ? undefined : Number(s));
const round = (x, digits) => Number(x.toPrecision(digits));

/** The visible star, from the table's notes or its dereddened colour and absolute magnitude. */
function starType(r) {
  const notes = r.notes.toLowerCase();
  const mg = num(r.abs_g_mag_dereddened), br = num(r.bp_rp_dereddened);
  if (notes.includes('white dwarf')) return { kind: 'whitedwarf', label: 'white dwarf' };
  if (/\bsdb\b/.test(notes)) return { kind: 'subdwarf', label: 'hot subdwarf (sdB) star' };
  if (br !== undefined && mg !== undefined && br > 0.7 && mg < 3) return { kind: 'giant', label: 'red giant' };
  if (br === undefined) return { kind: 'star', label: 'star' };
  // Dereddened Gaia BP−RP: A stars below ~0.35, F to ~0.65, G (the Sun is 0.82) to ~0.95, then K.
  const label = br < 0.35 ? 'hot A-type star' : br < 0.65 ? 'F-type star' : br < 0.95 ? 'Sun-like star' : 'orange K-type star';
  return { kind: 'star', label };
}

const holes = rows.map((r) => {
  const plx = num(r.parallax) - (num(r.tentative_parallax_bias) ?? 0);
  const type = starType(r);
  const notes = r.notes.trim();
  return {
    name: r.gaia_black_hole_name.replace('-', ' '),
    kind: 'blackhole',
    raDeg: num(r.ra),
    decDeg: num(r.dec),
    distanceKpc: round(1 / plx, 3),
    mass: round(num(r.m2), 3),
    massRange: [round(num(r.m2_lower), 3), round(num(r.m2_upper), 3)],
    sourceId: r.source_id,
    gMag: round(num(r.phot_g_mean_mag), 4),
    catalog: 'Gaia DR4',
    companion: {
      mass: round(num(r.m1), 3),
      periodDays: round(num(r.period), 6),
      ecc: round(num(r.eccentricity), 4),
      kind: type.kind,
      label: type.label,
      dormant: true,
      inclinationDeg: round(num(r.inclination), 4),
      tPeriJd: round(EPOCH_JD + num(r.t_periastron), 9),
      ...(/variable/i.test(notes) ? { note: 'Gaia classes the star as a long-period variable.' } : {}),
    },
    ...(notes.startsWith('Published') ? { published: notes.replace(/^Published in /, '').replace(/\.$/, '') } : {}),
  };
});
holes.sort((a, b) => Number(a.name.slice(7)) - Number(b.name.slice(7)));

// The superlatives, worked out from the data rather than written in.
const by = (f) => [...holes].sort((a, b) => f(a) - f(b));
const nearest = by((o) => o.distanceKpc);
const heaviest = by((o) => -o.mass)[0];
const tightest = by((o) => o.companion.periodDays)[0];
const widest = by((o) => -o.companion.periodDays)[0];
const mostEccentric = by((o) => -o.companion.ecc)[0];
const ly = (kpc) => `${(Math.round((kpc * 3261.6) / 10) * 10).toLocaleString('en-US')} light-years`;
const period = (d) => (d < 2 ? `${Math.round(d * 24)} hours` : d < 1000 ? `${Math.round(d)} days` : `${(d / 365.25).toFixed(1)} years`);

for (const o of holes) {
  const c = o.companion;
  const extra = [];
  if (o === nearest[0]) extra.push(`The nearest black hole known: ${ly(o.distanceKpc)} away, closer than ${nearest[1].name} (${ly(nearest[1].distanceKpc)}) and less than half as far as Gaia BH1, the nearest known before Gaia DR4.`);
  else if (nearest.indexOf(o) < 3) extra.push(`One of the nearest black holes known, ${ly(o.distanceKpc)} away.`);
  if (o === heaviest) extra.push('The heaviest of Gaia\'s black holes, heavier even than Gaia BH3 (33 M☉ in its discovery paper), the most massive stellar black hole known in the Milky Way before Gaia DR4.');
  if (o === tightest) extra.push(`The tightest orbit in Gaia's list: the star goes round in ${period(c.periodDays)}.`);
  if (o === widest) extra.push(`The widest orbit in Gaia's list: ${period(c.periodDays)} per turn.`);
  if (o === mostEccentric) extra.push(`The most stretched orbit in Gaia's list (eccentricity ${c.ecc.toFixed(2)}).`);
  if (c.kind === 'whitedwarf') extra.push('A white dwarf is the burnt-out core of a star.');
  o.about = `A dormant ${o.mass.toFixed(1)} M☉ black hole found by Gaia from the wobble of the ${c.label} that orbits it every ${period(c.periodDays)}.${extra.length ? ' ' + extra.join(' ') : ''}`;
}

writeFileSync(
  new URL('../public/data/gaia-black-holes.json', import.meta.url),
  JSON.stringify(
    {
      source: 'Gaia Data Release 4, table gaiadr4.bh_two_body_orbit (ESA/Gaia/DPAC, CC BY-SA 3.0 IGO): the named black holes, refuted ones left out.',
      epoch: 'Periastron times are Julian dates (converted from days after J2017.5).',
      objects: holes,
    },
    null,
    1,
  ) + '\n',
);
console.log(holes.map((o) => `${o.name}: ${o.mass} M☉, ${o.companion.label} ${o.companion.mass} M☉, P ${o.companion.periodDays} d, ${ly(o.distanceKpc)}`).join('\n'));
