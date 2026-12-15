#!/usr/bin/env node
/**
 * Build public/data/gaia-planets.json: Gaia Data Release 4's exoplanet candidates (table
 * gaiadr4.gaia_exoplanet_candidates, ESA Gaia archive), each with what Gaia measured about it.
 *
 * Gaia finds planets three ways, and the candidate's id says which:
 *   - Gaia-ASOI-…: astrometry, the star's wobble on the sky (orbit in nss_two_body_orbit, masses in
 *     nss_masses);
 *   - Gaia-TROI-…: a transit, the star dimming as the planet crosses it (vari_planetary_transit;
 *     a few only in DR3's table);
 *   - Gaia-RVOI-…: radial velocity from Gaia's spectrometer (nss_two_body_orbit, SB1 solutions).
 * Rows Gaia marks REJECTED or SPURIOUS are left out. A star listed more than once (the same planet
 * found two ways) is one entry with all its ids.
 *
 * Per star: position, DR4 distance (1 / (parallax − tentative_parallax_bias)), G magnitude,
 * temperature, mass and radius (FLAME in ap_xp, else the mass nss_masses used and GSP-Phot's radius). Per companion:
 *   - period, eccentricity, inclination (astrometric orbits);
 *   - mass: an astrometric orbit gives the photocentre's semi-major axis; for a companion that gives
 *     off no light (a planet or brown dwarf) that is the star's own orbit, which fixes the
 *     companion's mass with the star's mass and the period. nss_masses gives the same "dark
 *     companion" value as the low end of its range; its high end allows a faint star instead;
 *   - an RV orbit gives the minimum mass (m sin i) from the semi-amplitude;
 *   - a transit gives the companion's radius from the depth and the star's radius.
 * The companion is called a planet below 13 Jupiter masses, a brown dwarf from 13 to 80, and a
 * low-mass star above (Gaia keeps those as candidates when the mass is uncertain).
 *
 * Gaia data: ESA/Gaia/DPAC, CC BY-SA 3.0 IGO.
 *
 *   node scripts/build-gaia-planets.mjs
 */
import { writeFileSync } from 'node:fs';
import { gaiaQuery, gaiaRowsFor, parseCsv } from './gaia-tap.mjs';

const M_JUP = 9.546e-4; // M☉
const R_JUP_PER_R_SUN = 0.10045;
const num = (s) => (s === undefined || s === '' ? undefined : Number(s));
const round = (x, digits) => (x === undefined || !Number.isFinite(x) ? undefined : Number(x.toPrecision(digits)));

/** Rows of a parsed CSV as objects. */
const objects = ({ col, rows }) => rows.map((r) => Object.fromEntries(Object.entries(col).map(([k, i]) => [k, r[i] ?? ''])));

// The candidate list itself is small: one query (no comma-holding columns in it).
const candidates = objects(
  parseCsv(await gaiaQuery({ select: 'source_id, gaia_candidate_id, gaia_confirmed_id, known_system, origin, solution_type, comments', from: 'gaiadr4.gaia_exoplanet_candidates', where: '1 = 1' }, 'dr4-exoplanet-candidates.csv', 1)),
);
if (candidates.length < 9000) throw new Error(`only ${candidates.length} candidates`);
const kept = candidates.filter((c) => !/REJECTED|SPURIOUS/.test(c.comments));
const ids = [...new Set(kept.map((c) => c.source_id))];
console.log(`${candidates.length} candidates, ${kept.length} not rejected, on ${ids.length} stars`);

const ORBIT_COLUMNS = 'source_id, solution_id, solution_type, period, eccentricity, inclination, semi_major_axis, parallax, semi_amplitude_primary, significance';
const MULTIPLE_COLUMNS = 'source_id, solution_type, parallax, period, eccentricity, inclination, semi_major_axis, semi_amplitude_primary, period2, eccentricity2, inclination2, semi_major_axis2, semi_amplitude_primary2';
// Some candidates come from a DR3 orbit (solution type "DR3 Orbital", "DR3 SB1"): Gaia-5b is one.
const dr3Ids = [...new Set(kept.filter((c) => /DR3 (Orbital|SB1)/.test(c.solution_type)).map((c) => c.source_id))];
const [stars, params, orbits, orbitsSupp, multiples, dr3Orbits, masses, transits4, transits3] = await Promise.all([
  gaiaRowsFor('gaia_source', ids, 'source_id, ra, dec, parallax, tentative_parallax_bias, phot_g_mean_mag, bp_rp, teff', 'dr4-planet-hosts.csv').then(objects),
  gaiaRowsFor('ap_xp', ids, 'source_id, mass_flame, radius_flame, radius_gspphot', 'dr4-planet-host-params.csv').then(objects),
  gaiaRowsFor('nss_two_body_orbit', ids, ORBIT_COLUMNS, 'dr4-planet-orbits.csv').then(objects),
  gaiaRowsFor('nss_two_body_orbit_supp', ids, ORBIT_COLUMNS, 'dr4-planet-orbits-supp.csv').then(objects),
  gaiaRowsFor('nss_multiple_orbits', ids, MULTIPLE_COLUMNS, 'dr4-planet-multiple-orbits.csv').then(objects),
  gaiaRowsFor('gaiadr3.nss_two_body_orbit', dr3Ids, 'source_id, nss_solution_type, period, eccentricity, parallax, a_thiele_innes, b_thiele_innes, f_thiele_innes, g_thiele_innes, semi_amplitude_primary', 'dr3-planet-orbits.csv').then(objects),
  // (solution_id names a whole family of solutions in DR4, not one orbit: masses are matched to
  // the orbit by the combination method and the mass itself, below.)
  gaiaRowsFor('nss_masses', ids, 'source_id, combination_method, m1, m2, m2_lower, m2_upper', 'dr4-planet-masses-by-method.csv').then(objects),
  gaiaRowsFor('vari_planetary_transit', ids, 'source_id, transit_period, transit_depth, transit_duration', 'dr4-planet-transits.csv').then(objects),
  gaiaRowsFor('gaiadr3.vari_planetary_transit', ids, 'source_id, transit_period, transit_depth, transit_duration', 'dr3-planet-transits.csv').then(objects),
]);
const bySource = (rows) => {
  const map = new Map();
  for (const r of rows) map.set(r.source_id, [...(map.get(r.source_id) ?? []), r]);
  return map;
};
const starOf = new Map(stars.map((s) => [s.source_id, s]));
const paramsOf = new Map(params.map((p) => [p.source_id, p]));
// A two-orbit solution (nss_multiple_orbits) counts as two orbits; an orbit-plus-acceleration one as one.
const splitMultiple = (r) => [
  { ...r, part: 1 },
  ...(num(r.period2) ? [{ ...r, part: 2, period: r.period2, eccentricity: r.eccentricity2, inclination: r.inclination2, semi_major_axis: r.semi_major_axis2, semi_amplitude_primary: r.semi_amplitude_primary2 }] : []),
];
/**
 * A DR3 orbit, in DR4's columns. DR3 gives the Thiele–Innes constants A, B, F, G instead of the size
 * and tilt: with k₁ = √((A+G)² + (B−F)²) = α(1 + cos i) and k₂ = √((A−G)² + (B+F)²) = α(1 − cos i),
 * α = (k₁ + k₂) / 2 and cos i = (k₁ − k₂) / (k₁ + k₂).
 */
function dr3Orbit(r) {
  const [A, B, F, G] = ['a', 'b', 'f', 'g'].map((k) => num(r[`${k}_thiele_innes`]));
  const o = { source_id: r.source_id, solution_type: `DR3 ${r.nss_solution_type}`, period: r.period, eccentricity: r.eccentricity, parallax: r.parallax, semi_amplitude_primary: r.semi_amplitude_primary, dr3: true };
  if (A === undefined || B === undefined || F === undefined || G === undefined) return o;
  const k1 = Math.hypot(A + G, B - F), k2 = Math.hypot(A - G, B + F);
  return { ...o, semi_major_axis: String((k1 + k2) / 2), inclination: String((Math.acos((k1 - k2) / (k1 + k2)) * 180) / Math.PI) };
}
const orbitsOf = bySource([...orbits, ...orbitsSupp, ...multiples.flatMap(splitMultiple), ...dr3Orbits.map(dr3Orbit)].filter((o) => num(o.period) > 0));
const massesOf = bySource(masses);
const transitOf = new Map([...transits3, ...transits4].map((t) => [t.source_id, t])); // DR4 wins

/**
 * The order of preference among a star's orbits: the solution types its candidate rows name come
 * first (Gaia chose the candidate from that solution), then astrometric orbits before spectroscopic ones.
 */
const RANK = ['Orbital', 'AstroSpectroSB1', 'OrbitalAlternative', 'OrbitalAlternativeMultiple', 'OrbitalAlternativeAcceleration', 'OrbitalAlternativeJerk', 'OrbitalPoorlyConstrained', 'SB1', 'AstroSpectroSB2', 'SB2'];
const rank = (o, named) => (named.has(o.solution_type) ? 0 : 1000) + (RANK.indexOf(o.solution_type) + 1 || 99);
const isAstrometric = (o) => !!num(o.semi_major_axis);

/**
 * The mass (M☉) of a companion that gives off no light, from the star's own astrometric orbit
 * (a1 = α / ϖ AU), the period and the star's mass: a1 = a · m2 / (m1 + m2) with a³ = (m1 + m2) P².
 */
function darkCompanionMass(a1Au, periodYears, m1) {
  // m2³ / (m1 + m2)² = a1³ / P² (the astrometric mass function); solve by fixed-point iteration.
  const f = a1Au ** 3 / periodYears ** 2;
  let m2 = Math.cbrt(f * m1 * m1);
  for (let i = 0; i < 60; i++) m2 = Math.cbrt(f * (m1 + m2) ** 2);
  return m2;
}

/** Minimum mass (M☉) from a spectroscopic orbit: the mass function with the star's mass. */
function minimumMass(kKms, periodDays, e, m1) {
  // f = P K³ (1 − e²)^1.5 / (2πG) = (m2 sin i)³ / (m1 + m2)²; P in s, K in m/s, G in SI, f in kg.
  const f = ((periodDays * 86400) * (kKms * 1000) ** 3 * (1 - e * e) ** 1.5) / (2 * Math.PI * 6.674e-11) / 1.989e30;
  let m2 = Math.cbrt(f * m1 * m1);
  for (let i = 0; i < 60; i++) m2 = Math.cbrt(f * (m1 + m2) ** 2);
  return m2;
}

const kindOf = (mJ) => (mJ === undefined ? 'unknown' : mJ < 13 ? 'planet' : mJ < 80 ? 'browndwarf' : 'star');
const methodOf = (id) => (id.includes('TROI') ? 'transit' : id.includes('RVOI') ? 'rv' : 'astrometry');

const entries = [];
for (const id of ids) {
  const rows = kept.filter((c) => c.source_id === id);
  const s = starOf.get(id);
  if (!s) continue;
  const bias = num(s.tentative_parallax_bias) ?? -0.057;
  const named = new Set(rows.flatMap((r) => r.solution_type.split(';')));
  const all = orbitsOf.get(id) ?? [];
  const best = Math.min(...all.map((o) => rank(o, named)));
  const starMasses = massesOf.get(id) ?? [];
  const ap = paramsOf.get(id) ?? {};
  const m1 = num(ap.mass_flame) ?? num(starMasses[0]?.m1);
  const plx = (num(s.parallax) ?? num(all[0]?.parallax)) - bias;
  /** The companion's mass on an orbit (M☉): dark-companion mass from astrometry, else m sin i. */
  const companionMass = (o) => {
    const P = num(o.period);
    const oPlx = o.dr3 ? num(o.parallax) : (num(o.parallax) ?? plx + bias) - bias;
    if (isAstrometric(o) && oPlx > 0 && m1) return { mass: darkCompanionMass(num(o.semi_major_axis) / oPlx, P / 365.25, m1), minimum: false };
    if (num(o.semi_amplitude_primary) && m1) return { mass: minimumMass(num(o.semi_amplitude_primary), P, num(o.eccentricity) ?? 0, m1), minimum: true };
    return undefined;
  };
  // Of the preferred solution's orbits (two for a two-orbit fit), the lightest companion is the candidate.
  const orbit = all
    .filter((o) => rank(o, named) === best)
    .map((o) => ({ o, m: companionMass(o) }))
    .sort((a, b) => (a.m?.mass ?? Infinity) - (b.m?.mass ?? Infinity))[0];
  // Gaia's masses row for that orbit: the same kind of solution, nearest in mass.
  const family = orbit && (isAstrometric(orbit.o) ? /^(ORBITAL|ASTROSPECTRO)/ : /SB/);
  // (DR4's masses belong to DR4's orbits, not to a DR3 one.)
  const m = orbit?.m && !orbit.o.dr3 && starMasses
    .filter((r) => family.test(r.combination_method) && num(r.m2 || r.m2_lower) > 0)
    .sort((a, b) => Math.abs(Math.log(num(a.m2 || a.m2_lower) / orbit.m.mass)) - Math.abs(Math.log(num(b.m2 || b.m2_lower) / orbit.m.mass)))[0];
  const transit = transitOf.get(id);
  const methods = [...new Set(rows.map((r) => methodOf(r.gaia_candidate_id)))];
  const e = {
    ids: rows.map((r) => r.gaia_candidate_id).sort(),
    sourceId: id,
    methods,
    ra: round(num(s.ra), 8),
    dec: round(num(s.dec), 8),
    distancePc: plx > 0 ? round(1000 / plx, 4) : undefined,
    g: round(num(s.phot_g_mean_mag), 4),
    teff: round(num(s.teff), 4),
    starMass: round(m1, 3),
    starRadius: round(num(ap.radius_flame) ?? num(ap.radius_gspphot), 3),
  };
  const confirmed = rows.find((r) => r.gaia_confirmed_id)?.gaia_confirmed_id;
  if (confirmed) e.confirmed = `${confirmed}b`;
  const known = rows.find((r) => r.known_system && r.known_system !== confirmed)?.known_system;
  if (known) e.known = known.replace(/^(HD|HIP|GJ|TOI|TIC|BD|Kepler|WASP|HAT-P|KELT)\s*(?=[\d+-])/, '$1 ').replace(/^(HD|HIP|GJ) -/, '$1-');
  if (rows.some((r) => /REVIEW/.test(r.comments))) e.review = true;
  if (rows.some((r) => /SB2/.test(r.comments))) e.sb2 = true;
  if (orbit) {
    const o = orbit.o;
    const P = num(o.period);
    e.periodDays = round(P, 6);
    e.ecc = round(num(o.eccentricity) ?? 0, 3);
    if (num(o.inclination) !== undefined) e.incDeg = round(num(o.inclination), 4);
    e.solution = o.solution_type;
    if (o.part) e.orbits = num(o.period2) ? 2 : 1;
    // Gaia's own mass where it gives one (m2), else the dark-companion or minimum mass worked out here.
    if (orbit.m && !orbit.m.minimum) e.massMj = round((num(m?.m2) ?? orbit.m.mass) / M_JUP, 3);
    else if (orbit.m) e.minMassMj = round(orbit.m.mass / M_JUP, 3);
    if (m?.m2_lower && m?.m2_upper) e.massRangeMj = [round(num(m.m2_lower) / M_JUP, 3), round(num(m.m2_upper) / M_JUP, 3)];
    const mtot = (m1 ?? 1) + ((e.massMj ?? e.minMassMj ?? 0) * M_JUP);
    e.aAu = round(Math.cbrt((P / 365.25) ** 2 * mtot), 4);
  }
  if (transit && num(transit.transit_period)) {
    const depth = 1 - 10 ** (-0.4 * (num(transit.transit_depth) / 1000));
    if (e.periodDays === undefined) {
      e.periodDays = round(num(transit.transit_period), 7);
      e.aAu = round(Math.cbrt((e.periodDays / 365.25) ** 2 * (m1 ?? 1)), 4);
      e.solution = 'transit';
    }
    e.depthPct = round(depth * 100, 3);
    if (e.starRadius) e.radiusRj = round((Math.sqrt(depth) * e.starRadius) / R_JUP_PER_R_SUN, 3);
  }
  e.kind = kindOf(e.massMj ?? e.minMassMj ?? (e.radiusRj !== undefined && e.radiusRj < 2.2 ? 1 : undefined));
  entries.push(e);
}

// Nearest first, so the Galaxy Map's labels and the search go to the nearby ones.
entries.sort((a, b) => (a.distancePc ?? 1e9) - (b.distancePc ?? 1e9));
const count = (k) => entries.filter((e) => e.kind === k).length;
console.log(`${entries.length} stars: ${count('planet')} planets, ${count('browndwarf')} brown dwarfs, ${count('star')} low-mass stars, ${count('unknown')} unknown`);

// Compact rows: one array per star in FIELDS order (undefined → null).
const FIELDS = ['ids', 'sourceId', 'methods', 'ra', 'dec', 'distancePc', 'g', 'teff', 'starMass', 'starRadius', 'confirmed', 'known', 'review', 'sb2', 'kind', 'solution', 'orbits', 'periodDays', 'ecc', 'incDeg', 'aAu', 'massMj', 'minMassMj', 'massRangeMj', 'radiusRj', 'depthPct'];
writeFileSync(
  new URL('../public/data/gaia-planets.json', import.meta.url),
  JSON.stringify({
    source: 'ESA Gaia DR4 (gaiadr4.gaia_exoplanet_candidates with nss_two_body_orbit, nss_masses, vari_planetary_transit and gaia_source), retrieved ' + new Date().toISOString().slice(0, 10),
    credit: 'ESA/Gaia/DPAC, CC BY-SA 3.0 IGO',
    fields: FIELDS,
    rows: entries.map((e) => FIELDS.map((f) => e[f] ?? null)),
  }) + '\n',
);
