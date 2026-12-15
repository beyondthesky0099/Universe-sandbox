import { radiusFor } from './body';
import { kelvinToRgb, rgbToHex, starColor } from './color';
import { addOrbiting, type SceneSetup } from './presets';
import type { Simulation } from './simulation';
import { EARTH_MASS, JUPITER_MASS } from './units';

/**
 * Gaia Data Release 4's exoplanet candidates (scripts/build-gaia-planets.mjs): one entry per star,
 * with the companion Gaia found by astrometry (the star's wobble), a transit or radial velocity.
 * Masses below 13 Jupiters make a planet, 13–80 a brown dwarf; Gaia also lists heavier companions
 * whose mass it couldn't pin down.
 */
export type CandidateMethod = 'astrometry' | 'transit' | 'rv';
export type CandidateKind = 'planet' | 'browndwarf' | 'star' | 'unknown';

export interface GaiaCandidate {
  /** Gaia's candidate ids (Gaia-ASOI-…, Gaia-TROI-…, Gaia-RVOI-…). */
  ids: string[];
  sourceId: string;
  methods: CandidateMethod[];
  ra: number;
  dec: number;
  distancePc?: number;
  g?: number;
  teff?: number;
  starMass?: number;
  starRadius?: number;
  /** Gaia's own name once confirmed (Gaia-4b). */
  confirmed?: string;
  /** The known system it belongs to (TOI-6136, HD 128717). */
  known?: string;
  /** Gaia flags it for further review. */
  review?: boolean;
  /** The star's spectrum shows two sets of lines: a second star dilutes the signal. */
  sb2?: boolean;
  kind: CandidateKind;
  /** The orbital solution used: Orbital, OrbitalAlternative, SB1, transit, … */
  solution?: string;
  /** Orbits in Gaia's fit: 2 when it found a second companion too (this entry is the lighter one). */
  orbits?: number;
  periodDays?: number;
  ecc?: number;
  incDeg?: number;
  aAu?: number;
  /** Mass if it gives off no light (astrometric orbits). */
  massMj?: number;
  /** Minimum mass, m sin i (radial-velocity orbits). */
  minMassMj?: number;
  /** Gaia's mass range: dark companion to luminous companion. */
  massRangeMj?: [number, number];
  /** Radius from the transit depth. */
  radiusRj?: number;
  depthPct?: number;
}

interface CandidateFile {
  source: string;
  credit: string;
  fields: (keyof GaiaCandidate)[];
  rows: unknown[][];
}

export const GAIA_PLANET_CREDIT = 'Planet candidates: ESA Gaia DR4 (ESA/Gaia/DPAC, CC BY-SA 3.0 IGO).';

/** The file's compact rows as objects (missing values dropped). */
export function parseCandidates(file: CandidateFile): GaiaCandidate[] {
  return file.rows.map((row) => {
    const c: Record<string, unknown> = {};
    file.fields.forEach((f, i) => {
      if (row[i] !== null && row[i] !== undefined) c[f] = row[i];
    });
    return c as unknown as GaiaCandidate;
  });
}

let promise: Promise<GaiaCandidate[]> | undefined;
export function loadGaiaPlanets(baseUrl = import.meta.env.BASE_URL): Promise<GaiaCandidate[]> {
  promise ??= fetch(`${baseUrl}data/gaia-planets.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`gaia-planets.json: HTTP ${r.status}`);
      return r.json() as Promise<CandidateFile>;
    })
    .then(parseCandidates);
  return promise;
}

/** The name shown: Gaia's confirmed name, else the first candidate id. */
export function candidateName(c: GaiaCandidate): string {
  return c.confirmed ?? c.ids[0];
}

const METHOD_LABEL: Record<CandidateMethod, string> = { astrometry: 'astrometry (the star\'s wobble)', transit: 'transit (the star dims)', rv: 'radial velocity' };
export const KIND_LABEL: Record<CandidateKind, string> = { planet: 'planet', browndwarf: 'brown dwarf', star: 'low-mass star', unknown: 'companion' };

/** The companion's mass for the scene (M☉): measured, minimum, from the radius, or a guess by kind. */
export function candidateMass(c: GaiaCandidate): number {
  const mJ = c.massMj ?? c.minMassMj;
  if (mJ !== undefined) return mJ * JUPITER_MASS;
  if (c.radiusRj !== undefined) return (c.radiusRj < 0.3 ? Math.max(1, (c.radiusRj * 11.2) ** 2) * EARTH_MASS : JUPITER_MASS);
  return JUPITER_MASS;
}

const fmt = (x: number, digits = 3) => Number(x.toPrecision(digits)).toLocaleString('en-US');
const periodText = (d: number) => (d < 2 ? `${fmt(d * 24)} hours` : d < 1000 ? `${fmt(d)} days` : `${fmt(d / 365.25)} years`);

/** The companion's mass as text, saying how it was measured. */
export function candidateMassText(c: GaiaCandidate): string {
  if (c.massMj !== undefined) return `${fmt(c.massMj)} Jupiter masses if it gives off no light${c.massRangeMj ? ` (Gaia's range ${fmt(c.massRangeMj[0])}–${fmt(c.massRangeMj[1])})` : ''}`;
  if (c.minMassMj !== undefined) return `at least ${fmt(c.minMassMj)} Jupiter masses (radial velocity gives m sin i)`;
  if (c.radiusRj !== undefined) return `not measured; ${fmt(c.radiusRj)} Jupiter radii across, from the transit depth`;
  return 'not measured';
}

/** Galaxy Map card rows. */
export function candidateFacts(c: GaiaCandidate): [string, string][] {
  const status = c.confirmed ? `Confirmed (${c.confirmed})` : c.known ? `Candidate; ${c.known} is a known planet system` : c.review ? 'Candidate, flagged by Gaia for review' : 'Candidate (not yet confirmed)';
  return [
    ['Type', c.confirmed ? `${KIND_LABEL[c.kind][0].toUpperCase()}${KIND_LABEL[c.kind].slice(1)} found by Gaia` : `Gaia ${KIND_LABEL[c.kind]} candidate`],
    ['Status', status],
    ['Found by', c.methods.map((m) => METHOD_LABEL[m]).join('; ')],
    ['Mass', candidateMassText(c)],
    ...(c.radiusRj !== undefined && (c.massMj !== undefined || c.minMassMj !== undefined) ? ([['Size', `${fmt(c.radiusRj)} Jupiter radii (transit)`]] as [string, string][]) : []),
    ['Orbit', c.periodDays ? `${periodText(c.periodDays)}${c.aAu ? `, ${fmt(c.aAu)} AU` : ''}${c.ecc ? `, eccentricity ${c.ecc.toFixed(2)}` : ''}${c.incDeg !== undefined ? `, tilted ${Math.round(c.incDeg)}° to the sky` : ''}` : 'not measured (a slow drift only)'],
    ['Star', `${c.teff ? `${Math.round(c.teff).toLocaleString('en-US')} K` : 'temperature unknown'}${c.starMass ? `, ${fmt(c.starMass)} M☉` : ''}${c.g !== undefined ? `, magnitude ${c.g.toFixed(1)}` : ''}`],
    ['Distance', c.distancePc ? `${fmt(c.distancePc * 3.2616)} light-years` : 'unknown'],
    ...(c.orbits === 2 ? ([['Also', 'Gaia fitted two companions to this star; this is the lighter one']] as [string, string][]) : []),
    ...(c.sb2 ? ([['Note', 'The spectrum shows a second star, which can mimic or hide the signal']] as [string, string][]) : []),
    ['Gaia ids', `${c.ids.join(', ')} · DR4 ${c.sourceId}`],
    ['Source', 'ESA Gaia DR4 exoplanet candidates'],
  ];
}

/** A sentence for the scene's description. */
export function describeCandidate(c: GaiaCandidate): string {
  const name = candidateName(c);
  const how = c.methods.map((m) => (m === 'astrometry' ? 'the wobble of its star' : m === 'transit' ? 'the dimming of its star' : 'its star\'s changing speed')).join(' and ');
  const where = c.distancePc ? `${fmt(c.distancePc * 3.2616)} light-years away` : 'at an unknown distance';
  return `${name}: a ${c.confirmed ? 'confirmed' : 'candidate'} ${KIND_LABEL[c.kind]} found by Gaia from ${how}, ${where}. Mass: ${candidateMassText(c)}.${c.known ? ` Its star is the known planet host ${c.known}.` : ''} Data: ESA Gaia DR4. Body sizes are scaled to fit the orbit.`;
}

/** The candidate's star with the companion on Gaia's orbit (period, eccentricity, tilt). */
export function loadCandidateSystem(sim: Simulation, c: GaiaCandidate): SceneSetup {
  const m1 = c.starMass ?? 1;
  const star = sim.addBody({
    // The star: its known name, the confirmed planet's name without the b (Gaia-4), else its Gaia id.
    name: c.known ?? c.confirmed?.replace(/b$/, '') ?? `Gaia DR4 ${c.sourceId}`,
    kind: 'star',
    mass: m1,
    color: c.teff ? rgbToHex(kelvinToRgb(c.teff)) : starColor(m1),
    age: 4e9,
  });
  const name = candidateName(c) + (c.confirmed ? '' : ' (candidate)');
  if (!c.periodDays) {
    sim.recenter();
    return { cameraDistance: 3, timeScale: 0.1, elevation: 0.6, tip: `${name}: Gaia saw only a slow drift of the star, not a full orbit, so the companion can't be placed.` };
  }
  const mass = candidateMass(c);
  const years = c.periodDays / 365.25;
  const a = c.aAu ?? Math.cbrt(years * years * (m1 + mass));
  const e = Math.min(c.ecc ?? 0, 0.95);
  const brownDwarf = c.kind === 'browndwarf' || c.kind === 'star';
  const kind = mass >= 10 * EARTH_MASS ? 'gas' : 'rocky';
  const body = addOrbiting(
    sim,
    star,
    { name, kind, mass, color: brownDwarf ? 0x8a3b2a : kind === 'gas' ? 0xc9a27a : 0x9a8f86 },
    { a, e, nu: Math.PI * 0.4, inc: c.incDeg !== undefined ? (c.incDeg * Math.PI) / 180 : 0 },
  );
  // Fit the drawn sizes to the orbit, as for the NASA systems.
  star.radius = Math.min(radiusFor('star', m1), a * (1 - e) * 0.3);
  body.radius = Math.min(radiusFor(kind, mass), a * (1 - e) * 0.12);
  sim.recenter();
  return {
    cameraDistance: a * 3,
    timeScale: Math.min(2, Math.max(0.0005, years / 4)),
    elevation: 0.7,
    tip: `${name}: ${KIND_LABEL[c.kind]} ${c.confirmed ? '' : 'candidate '}on Gaia's ${periodText(c.periodDays)} orbit. Body sizes are scaled to fit.`,
  };
}
