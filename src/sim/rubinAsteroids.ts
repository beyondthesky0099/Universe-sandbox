/**
 * The asteroids, Kuiper belt objects and near-Earth objects the Vera C. Rubin Observatory has
 * discovered (scripts/build-rubin-asteroids.mjs): the Minor Planet Center credits Rubin (code X05)
 * with their discovery observations; their orbits come from JPL's Small-Body Database.
 */
import type { SmallBody } from './solarSystemData';

/** [designation, a (AU), e, i, node, peri, M (°), epoch (JD), class index, H, discovery (days after 2024-01-01)] */
export type RubinRow = [string, number, number, number, number, number, number, number, number, number | null, number];

export interface RubinAsteroids {
  /** The last discovery date in the export (YYYY-MM-DD). */
  asOf: string;
  /** Discoveries credited to Rubin, including those without a JPL orbit under that designation. */
  discoveries: number;
  classes: string[];
  bodies: RubinRow[];
}

export const RUBIN_ASTEROID_CREDIT =
  "Rubin's discoveries: NSF–DOE Vera C. Rubin Observatory observations (X05) reported to the Minor Planet Center, via the Asteroid Institute; orbits from NASA/JPL's Small-Body Database.";

/** JPL's orbit classes that are near-Earth objects. */
export const NEO_CLASSES = new Set(['APO', 'ATE', 'AMO', 'IEO']);

const DAY0 = Date.UTC(2024, 0, 1);

/** A row's discovery date (YYYY-MM-DD). */
export function rubinDiscoveryDate(r: RubinRow): string {
  return new Date(DAY0 + r[10] * 86400000).toISOString().slice(0, 10);
}

/** A row as a SmallBody (for smallBodyState). */
export function rubinSmallBody(r: RubinRow, classes: string[]): SmallBody {
  return { name: r[0], el: [r[1], r[2], r[3], r[4], r[5], r[6], r[7]], cls: classes[r[8]] ?? '' };
}

/**
 * Diameter range (km) from the absolute magnitude H, for albedos from 0.25 (bright, stony) down to
 * 0.05 (dark, carbon-rich): D = 1329 km / √p × 10^(−H/5).
 */
export function diameterRangeKm(H: number): [number, number] {
  const d = (p: number) => (1329 / Math.sqrt(p)) * 10 ** (-H / 5);
  return [d(0.25), d(0.05)];
}

/** "about 650–1,500 km across" / "about 20–50 m across". */
export function sizeText(H: number): string {
  const [lo, hi] = diameterRangeKm(H);
  const f = (km: number) => (km >= 1 ? `${Math.round(km).toLocaleString('en-US')}` : `${Math.round(km * 1000)}`);
  return `about ${f(lo)}–${f(hi)} ${hi >= 1 ? 'km' : 'm'} across`;
}

/**
 * The ones worth a name in the scene: every near-Earth object, 2025 MN45 (the fastest-spinning
 * asteroid over half a kilometre), the three largest Kuiper belt objects (brightest H) and the
 * one whose orbit reaches farthest. Returns [index, note].
 */
export function notableRubin(data: RubinAsteroids): [number, string][] {
  const cls = (r: RubinRow) => data.classes[r[8]];
  const out: [number, string][] = [];
  data.bodies.forEach((r, i) => {
    if (NEO_CLASSES.has(cls(r))) out.push([i, `near-Earth object${r[9] !== null ? `, ${sizeText(r[9])}` : ''}`]);
    if (r[0] === '2025 MN45') out.push([i, 'spins once every 1.88 minutes: the fastest-spinning asteroid over half a kilometre across known']);
  });
  const tnos = data.bodies.map((r, i) => [r, i] as const).filter(([r]) => cls(r) === 'TNO' && r[9] !== null);
  for (const [r, i] of [...tnos].sort((a, b) => a[0][9]! - b[0][9]!).slice(0, 3)) out.push([i, `Kuiper belt object, ${sizeText(r[9]!)}`]);
  const far = [...tnos].sort((a, b) => b[0][1] - a[0][1])[0];
  if (far) out.push([far[1], `its orbit reaches ${Math.round(far[0][1] * (1 + far[0][2])).toLocaleString('en-US')} AU from the Sun`]);
  return out;
}

let promise: Promise<RubinAsteroids> | undefined;

export function loadRubinAsteroids(baseUrl = import.meta.env.BASE_URL): Promise<RubinAsteroids> {
  promise ??= fetch(`${baseUrl}data/rubin-asteroids.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load Rubin's asteroids (HTTP ${r.status})`);
    return r.json() as Promise<RubinAsteroids>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
