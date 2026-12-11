import type { BodyKind } from './body';
import type { SceneSetup } from './presets';
import type { Simulation } from './simulation';
import { formatLookback, lookbackTime } from './cosmology';
import { C_AU_PER_YEAR, G } from './units';

/** Gravitational-wave detections (scripts/build-gw-events.mjs; values from the discovery papers). */
export interface GwEvent {
  name: string;
  date: string;
  kind: 'BBH' | 'BNS' | 'NSBH';
  m1: number;
  m2: number;
  final?: number;
  distanceMpc?: number;
  /** The discovery paper (the famous events only). */
  arxiv?: string;
  about: string;
  massNote?: string;
  /** Where the event is listed: 'Famous', or the observing run it came from, e.g. 'O4b (2024–25)'. */
  group?: string;
  /** Redshift, from the catalogue. */
  z?: number;
  /** The GWTC catalogue release it comes from, e.g. 'GWTC-5.0'. */
  catalog?: string;
}

/** A row of gw-catalog.json (scripts/build-gw-catalog.mjs). */
export type GwCatalogRow = [name: string, date: string, m1: number, m2: number, final: number | null, dMpc: number | null, z: number | null, catalog: string];

/** The observing run each catalogue release covers, newest first (the order of the merger list). */
export const GW_RUNS: [catalog: string, run: string, what: string][] = [
  ['GWTC-5.0', 'O4b (2024–25)', "the second part of LIGO, Virgo and KAGRA's fourth observing run (April 2024 to January 2025)"],
  ['GWTC-4', 'O4a (2023–24)', "the first part of LIGO, Virgo and KAGRA's fourth observing run (May 2023 to January 2024)"],
  ['GWTC-3', 'O3b (2019–20)', "the second half of LIGO and Virgo's third observing run (November 2019 to March 2020)"],
  ['GWTC-2', 'O3a (2019)', "the first half of LIGO and Virgo's third observing run (April to October 2019)"],
  ['GWTC-1', 'O1–O2 (2015–17)', "LIGO and Virgo's first two observing runs (2015 to 2017)"],
];
const runOf = (catalog: string) => GW_RUNS.find(([c]) => catalog.startsWith(c)) ?? GW_RUNS[GW_RUNS.length - 1];

/** Neutron stars are lighter than about 3 M☉; anything heavier must be a black hole. */
const NS_MAX = 3;

/**
 * The catalogue's mergers as replayable events, newest run first and newest first within a run.
 * Events already in the famous list (the same name, or the same name plus a time suffix, with a
 * similar heavier mass) are left out.
 */
export function catalogEvents(rows: GwCatalogRow[], famous: GwEvent[]): GwEvent[] {
  const isFamous = (name: string, m1: number) =>
    famous.some((f) => (name === f.name || name.startsWith(`${f.name}_`)) && Math.abs(m1 - f.m1) <= 0.3 * f.m1);
  const kept = rows.filter((r) => !isFamous(r[0], r[2]));
  // Superlatives across the whole catalogue (famous events included).
  const total = (r: GwCatalogRow) => r[2] + r[3];
  const heaviest = rows.reduce((a, b) => (total(b) > total(a) ? b : a));
  const farthest = rows.reduce((a, b) => ((b[6] ?? 0) > (a[6] ?? 0) ? b : a));
  const events = kept.map(([name, date, m1, m2, final, dMpc, z, catalog]): GwEvent => {
    const kind = m1 < NS_MAX ? 'BNS' : m2 < NS_MAX ? 'NSBH' : 'BBH';
    const [, run, what] = runOf(catalog);
    const pair = kind === 'BNS' ? 'two neutron stars' : kind === 'NSBH' ? `a ${m1} M☉ black hole and a ${m2} M☉ neutron star` : 'two black holes';
    const notes: string[] = [];
    if (name === heaviest[0]) notes.push('The heaviest merger in the catalogue.');
    if (name === farthest[0]) notes.push('The farthest merger in the catalogue.');
    if (kind === 'BBH' && m2 < 5) notes.push(`The lighter object, ${m2} M☉, is in the "mass gap" between the heaviest neutron stars and the lightest black holes seen before.`);
    if (m1 > 60 && kind === 'BBH') notes.push(`At ${m1} M☉ the heavier black hole is too big to come straight from a collapsing star; it may itself have formed in an earlier merger.`);
    const ago = z ? ` The waves travelled ${formatLookback(lookbackTime(z))} to reach Earth.` : '';
    return {
      name, date, kind, m1, m2,
      ...(final != null ? { final } : {}),
      ...(dMpc != null ? { distanceMpc: dMpc } : {}),
      ...(z != null ? { z } : {}),
      catalog,
      group: run,
      about: `A merger of ${pair}, detected in ${what}.${ago}${notes.length ? ` ${notes.join(' ')}` : ''}`,
    };
  });
  const order = (g: string | undefined) => GW_RUNS.findIndex(([, run]) => run === g);
  return events.sort((a, b) => order(a.group) - order(b.group) || (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? 1 : -1));
}

/** The speed of light is scaled down so a merger plays out in seconds (as in the inspiral preset). */
const LIGHT_SPEED_SCALE = 0.0016;
/** Target Peters inspiral time (yr); the 1PN terms make the real run a little shorter. */
const TARGET_INSPIRAL_YEARS = 26;

export const GWTC_CREDIT =
  'Gravitational-wave mergers: the GWTC catalogue (GWTC-1 to GWTC-5.0) of the LIGO Scientific, Virgo and KAGRA Collaborations, from the Gravitational Wave Open Science Center (gwosc.org), CC BY 4.0.';

let eventsPromise: Promise<GwEvent[]> | undefined;
/**
 * Every replayable merger: the famous ones first (discovery-paper values), then the rest of the
 * GWTC catalogue by observing run. Without the catalogue the famous ones still load.
 */
export function loadGwEvents(baseUrl = import.meta.env.BASE_URL): Promise<GwEvent[]> {
  eventsPromise ??= Promise.all([
    fetch(`${baseUrl}data/gw-events.json`).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load gravitational-wave events (${r.status})`);
      return r.json() as Promise<{ events: GwEvent[] }>;
    }),
    fetch(`${baseUrl}data/gw-catalog.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ events: GwCatalogRow[] }>) : { events: [] }))
      .catch(() => ({ events: [] as GwCatalogRow[] })),
  ]).then(([famous, cat]) => {
    const curated = famous.events.map((e) => ({ ...e, group: 'Famous' }));
    return [...curated, ...(cat.events.length ? catalogEvents(cat.events, curated) : [])];
  });
  return eventsPromise;
}

function kindFor(mass: number): BodyKind {
  return mass < 2.5 ? 'neutron' : 'blackhole';
}

/**
 * Separation (AU) whose Peters gravitational-wave inspiral time is `years` at light speed `c`:
 * T = 5 c⁵ a⁴ / (256 G³ m₁ m₂ M).
 */
export function separationForInspiral(m1: number, m2: number, c: number, years: number): number {
  const M = m1 + m2;
  return Math.pow((years * 256 * G ** 3 * m1 * m2 * M) / (5 * c ** 5), 0.25);
}

/** Replay a real merger: the real masses on a circular orbit that spirals in through gravitational waves. */
export function loadGwEvent(sim: Simulation, ev: GwEvent): SceneSetup {
  sim.relativity = true;
  sim.lightSpeedScale = LIGHT_SPEED_SCALE;
  sim.tidal = false;
  const c = C_AU_PER_YEAR * LIGHT_SPEED_SCALE;
  const M = ev.m1 + ev.m2;
  const r = separationForInspiral(ev.m1, ev.m2, c, TARGET_INSPIRAL_YEARS);
  // Circular orbit including the 1PN correction: v² = GM/r / (1 + 3GM/(r c²)).
  const gm = G * M;
  const v = Math.sqrt(gm / r / (1 + (3 * gm) / (r * c * c)));
  const x1 = (-r * ev.m2) / M, x2 = (r * ev.m1) / M;
  const names = { BBH: ['Black hole', 'Black hole'], BNS: ['Neutron star', 'Neutron star'], NSBH: ['Black hole', 'Neutron star'] }[ev.kind];
  // Contact radii sum to the innermost stable circular orbit, 6GM/c²: real binaries plunge and
  // merge there, at about 0.4c. Closer in, the post-Newtonian approximation breaks down.
  const isco = (m: number) => (6 * G * m) / (c * c);
  sim.addBody({ name: `${ev.name} ${names[0]} (${ev.m1} M☉)`, kind: kindFor(ev.m1), mass: ev.m1, radius: isco(ev.m1), x: x1, vz: (v * ev.m2) / M });
  sim.addBody({ name: `${ev.name} ${names[1]} (${ev.m2} M☉)`, kind: kindFor(ev.m2), mass: ev.m2, radius: isco(ev.m2), x: x2, vz: (-v * ev.m1) / M });
  const radiated = ev.final ? ` In reality the remnant was ${ev.final} M☉: ${(M - ev.final).toFixed(1)} M☉ turned into gravitational-wave energy.` : '';
  const distance = ev.distanceMpc ? ` It happened ${ev.distanceMpc >= 1000 ? `${(ev.distanceMpc * 3.2616 / 1000).toFixed(1)} billion` : `${Math.round(ev.distanceMpc * 3.2616)} million`} light-years away.` : '';
  return {
    cameraDistance: r * 4.5,
    timeScale: 1.2,
    elevation: 1.0,
    tip: `${ev.name} (${ev.date}): ${ev.about} Real masses ${ev.m1} + ${ev.m2} M☉ (${ev.arxiv ? `arXiv:${ev.arxiv}` : `LIGO/Virgo/KAGRA, ${ev.catalog ?? 'GWTC'}`}).${distance}${radiated} The speed of light and the orbit are scaled so the last moments play out in seconds. Turn on sound to hear the chirp.`,
  };
}
