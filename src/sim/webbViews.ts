/**
 * Webb's views of five nebulae (scripts/build-webb-views.mjs): the Crab Nebula, Cassiopeia A,
 * Lynds 483, the Red Spider Nebula and the Exposed Cranium (PMR 1). Each ESA/Webb picture (CC BY
 * 4.0) is reprojected into a galactic square centred on it (galactic north up, as the nebula
 * photographs), and on the Galaxy Map it becomes the nebula's volume up close. The Webb flight
 * (app/webbFlight.ts) flies through all five.
 *
 * Up close each becomes a cloud of glowing points (render/nebulaPoints.ts). A picture shows only how
 * much light comes from each direction, so their depth is a model (`depth`, render/photoPoints.ts):
 * Cassiopeia A a hollow shell, which Doppler maps of its gas show it to be; the Crab gas filling
 * its volume; Lynds 483 and the Red Spider two lobes.
 */
import type { DepthModel } from '../render/photoPoints';
import { nebulaKey } from './nebulaImages';

export interface WebbView {
  name: string;
  /** Other names (for search): designations and nicknames. */
  aliases?: string[];
  subtitle: string;
  /** ESA/Webb image id (esawebb.org/images/<image>/). */
  image: string;
  /** Webb's cameras that took it. */
  instruments: string;
  kind: 'snr' | 'pn' | 'yso';
  /** The catalogue nebula it stands for on the map (sim/nebulae.ts), if any. */
  match?: { kind: string; id: string; l: number; b: number };
  /** Centre of the picture, galactic degrees. */
  l: number;
  b: number;
  distanceKpc: number;
  /** Where the distance is uncertain or differs from the usual figure. */
  distanceNote?: string;
  /** Width of the square on the sky (degrees). */
  fieldDeg: number;
  /** The model for how its gas lies along the line of sight (render/photoPoints.ts). */
  depth: DepthModel;
  /** The picture, a path under data/. */
  file: string;
  fact: string;
  credit: string;
}

export interface WebbViews {
  source: string;
  views: WebbView[];
}

export const LY_PER_KPC = 3261.56;

/** The nebulaKey of the catalogue nebula a view stands for. */
export const webbViewKey = (v: WebbView): string | undefined => (v.match ? nebulaKey(v.match) : undefined);

/** Distance in light-years, rounded as a caption gives it: "650", "5,000", "11,000". */
export function lightYearsText(kpc: number): string {
  const ly = kpc * LY_PER_KPC;
  const step = ly < 1000 ? 10 : ly < 10000 ? 100 : 1000;
  return (Math.round(ly / step) * step).toLocaleString('en-US');
}

/** Physical width of the picture's square in light-years. */
export function viewWidthLy(v: WebbView): number {
  return 2 * v.distanceKpc * LY_PER_KPC * Math.tan(((v.fieldDeg / 2) * Math.PI) / 180);
}

const KIND: Record<WebbView['kind'], string> = { snr: 'Supernova remnant', pn: 'Planetary nebula', yso: 'Newborn stars' };

/** The lines of a view's name card: title, subtitle, what and how far, a fact. */
export function webbCard(v: WebbView): { title: string; subtitle: string; meta: string; fact: string } {
  return {
    title: v.name,
    subtitle: v.subtitle,
    meta: `${KIND[v.kind]} · James Webb Space Telescope, ${v.instruments} · ${lightYearsText(v.distanceKpc)} light-years${v.distanceNote ? '*' : ''}`,
    fact: v.distanceNote ? `${v.fact} *${v.distanceNote}.` : v.fact,
  };
}

export function parseWebbViews(raw: WebbViews): WebbViews {
  return { source: raw.source, views: raw.views.filter((v) => Number.isFinite(v.l) && Number.isFinite(v.b) && v.distanceKpc > 0 && v.fieldDeg > 0) };
}

let promise: Promise<WebbViews> | undefined;
export function loadWebbViews(baseUrl = import.meta.env.BASE_URL): Promise<WebbViews> {
  promise ??= fetch(`${baseUrl}data/webb-views.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load Webb's views (${r.status})`);
    return r.json().then(parseWebbViews);
  });
  return promise;
}
