/**
 * Real black holes and pulsars.
 * - The famous ones (scripts/build-compact-objects.mjs): positions from SIMBAD, masses, distances
 *   and (for the black holes) the companion star's orbit from the discovery papers.
 * - Gaia DR4's dormant black holes (scripts/build-gaia-black-holes.mjs): Gaia BH1 … BH26, each
 *   with the orbit Gaia measured, including where the star was at a known date.
 * Gaia BH1–3 are in both: their paper values are kept (radial velocities pin them down better),
 * and Gaia DR4 adds the orbital phase and its own mass.
 */
import { julianDate, solveKepler } from './ephemeris';
import { fmt } from './units';

export interface Companion {
  /** Mass (M☉). */
  mass: number;
  periodDays: number;
  ecc: number;
  /** The visible star: main-sequence, giant, white dwarf, or hot subdwarf. */
  kind: 'star' | 'giant' | 'whitedwarf' | 'subdwarf';
  /** A finer description, e.g. "Sun-like star" (Gaia DR4). */
  label?: string;
  /** Not feeding: no accretion disc, no X-rays. */
  dormant?: boolean;
  /** Orbit inclination to the sky (degrees; 90 is edge-on). */
  inclinationDeg?: number;
  /** Julian date of a periastron passage: places the star on its orbit at any date. */
  tPeriJd?: number;
  note?: string;
}

export interface CompactObject {
  name: string;
  kind: 'blackhole' | 'pulsar';
  raDeg: number;
  decDeg: number;
  distanceKpc: number;
  mass?: number;
  /** The black hole's mass range (M☉), when the catalogue gives one. */
  massRange?: [number, number];
  about?: string;
  arxiv?: string;
  /** Set for Gaia DR4's black holes. */
  catalog?: 'Gaia DR4';
  /** Gaia DR4 source id of the visible star. */
  sourceId?: string;
  /** Where a Gaia DR4 black hole was published before DR4. */
  published?: string;
  /** Gaia DR4's own mass, for a famous black hole whose paper mass is shown. */
  gaiaMass?: number;
  companion?: Companion;
}

/**
 * The famous list plus Gaia DR4's. A black hole in both keeps its paper values and gains Gaia's
 * orbital phase, inclination, source id and mass (`gaiaMass`).
 */
export function mergeCompactObjects(famous: CompactObject[], gaia: CompactObject[]): CompactObject[] {
  const byName = new Map(gaia.map((o) => [o.name, o]));
  const merged = famous.map((o) => {
    const g = byName.get(o.name);
    if (!g) return o;
    byName.delete(o.name);
    return {
      ...o,
      sourceId: g.sourceId,
      gaiaMass: g.mass,
      companion: o.companion && g.companion ? { ...o.companion, label: g.companion.label, inclinationDeg: g.companion.inclinationDeg, tPeriJd: g.companion.tPeriJd } : o.companion,
    };
  });
  return [...merged, ...byName.values()];
}

let promise: Promise<CompactObject[]> | undefined;

async function loadJson(url: string): Promise<CompactObject[]> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return ((await r.json()) as { objects: CompactObject[] }).objects;
}

export function loadCompactObjects(baseUrl = import.meta.env.BASE_URL): Promise<CompactObject[]> {
  promise ??= Promise.all([
    loadJson(`${baseUrl}data/compact-objects.json`),
    // The famous ones still show if Gaia's list fails to load.
    loadJson(`${baseUrl}data/gaia-black-holes.json`).catch(() => [] as CompactObject[]),
  ]).then(([famous, gaia]) => mergeCompactObjects(famous, gaia));
  return promise;
}

/**
 * The companion's true anomaly (radians) on a date, from its periastron time; undefined without
 * one. Mean anomaly → Kepler's equation → true anomaly.
 */
export function companionTrueAnomaly(c: Companion, date: Date): number | undefined {
  if (c.tPeriJd === undefined) return undefined;
  const phase = ((((julianDate(date) - c.tPeriJd) / c.periodDays) % 1) + 1) % 1;
  const E = solveKepler(2 * Math.PI * phase, c.ecc);
  return 2 * Math.atan2(Math.sqrt(1 + c.ecc) * Math.sin(E / 2), Math.sqrt(1 - c.ecc) * Math.cos(E / 2));
}

const COMPANION_LABEL: Record<Companion['kind'], string> = { star: 'star', giant: 'giant star', whitedwarf: 'white dwarf', subdwarf: 'hot subdwarf star' };

/** The Galaxy Map card for a real black hole: the paper's values, or Gaia DR4's. */
export function blackHoleFacts(o: CompactObject): [string, string][] {
  const c = o.companion;
  const mass = !o.mass
    ? 'unknown'
    : `${fmt(o.mass)} M☉${o.massRange ? ` (${fmt(o.massRange[0])}–${fmt(o.massRange[1])})` : ''}${o.gaiaMass ? ` (Gaia DR4: ${fmt(o.gaiaMass)})` : ''}`;
  const facts: [string, string][] = [
    ['Type', c?.dormant ? 'Dormant black hole (not feeding)' : 'Black hole in an X-ray binary'],
    ['Mass', mass],
  ];
  if (c) {
    const period = c.periodDays < 2 ? `${fmt(c.periodDays * 24)} hours` : c.periodDays < 1000 ? `${fmt(c.periodDays)} days` : `${fmt(c.periodDays / 365.25)} years`;
    facts.push(['Companion', `${c.label ?? COMPANION_LABEL[c.kind]}, ${fmt(c.mass)} M☉`], ['Orbit', `${period}, eccentricity ${c.ecc.toFixed(2)}`]);
    // Above 90° the star goes round clockwise on the sky; the tilt is the same either way.
    if (c.inclinationDeg !== undefined) facts.push(['Orbit tilt', `${Math.round(Math.min(c.inclinationDeg, 180 - c.inclinationDeg))}° (0° face-on, 90° edge-on)`]);
  }
  facts.push(['Distance', `${fmt(o.distanceKpc * 3261.6)} light-years`]);
  if (o.catalog === 'Gaia DR4') {
    facts.push(['Source', `Gaia DR4 (source ${o.sourceId})`]);
    if (o.published) facts.push(['Published', o.published]);
  } else {
    facts.push(['Source', `${o.arxiv ? `arXiv:${o.arxiv}` : 'discovery paper'}${o.sourceId ? '; orbit phase from Gaia DR4' : ''}`]);
  }
  return facts;
}
