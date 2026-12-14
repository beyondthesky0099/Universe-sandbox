/**
 * What's new in the sky: the latest public alerts from the Vera C. Rubin Observatory's survey
 * (LSST), fetched live from the Fink alert broker's open API (api.lsst.fink-portal.org). Rubin
 * compares every new image with a reference image of the same patch of sky and sends an alert for
 * anything that changed. Fink tags the alerts: this module asks for four of its tags (named
 * transients, likely supernovae, bright rising extragalactic sources and M-dwarf flares) over the
 * last three nights, merges alerts of the same object and keeps its latest brightness.
 */

export type RubinAlertKind = 'supernova' | 'transient' | 'bright' | 'flare';

export interface RubinAlert {
  /** The Transient Name Server name ("SN 2026abc", "AT 2026xyz"), or a description and position. */
  name: string;
  kind: RubinAlertKind;
  ra: number;
  dec: number;
  /** Time of the latest alert (MJD, TAI ≈ UTC to well under a minute). */
  mjd: number;
  /** AB magnitude of the change in the latest alert, if it brightened. */
  mag?: number;
  band: string;
  /** The TNS classification, if spectroscopy has given one ("SN Ia"). */
  type?: string;
  /** Redshift from TNS. */
  z?: number;
  /** Host galaxy (HyperLEDA name), when matched. */
  host?: string;
  /** Whether the TNS name is an official one. */
  tns: boolean;
  /** Number of alerts merged. */
  alerts: number;
}

export const FINK_API = 'https://api.lsst.fink-portal.org/api/v1/tags';

export const RUBIN_TAGS: { tag: string; kind: RubinAlertKind; max: number }[] = [
  { tag: 'in_tns', kind: 'transient', max: 300 },
  { tag: 'most_likely_sn', kind: 'supernova', max: 300 },
  { tag: 'extragalactic_lt20mag_candidate', kind: 'bright', max: 300 },
  { tag: 'mdwarf_flare', kind: 'flare', max: 100 },
];

const COLUMNS = 'r:ra,r:dec,r:midpointMjdTai,r:psfFlux,r:band,f:xm_tns_fullname,f:xm_tns_type,f:xm_tns_redshift,f:xm_mangrove_HyperLEDA_name';

export const RUBIN_ALERT_CREDIT = 'Live alerts: NSF–DOE Vera C. Rubin Observatory (LSST), via the Fink broker (Möller et al. 2021, MNRAS 501, 3272).';

/** Fink fills missing values with null, "nan", "Fail" or "None". */
function text(v: unknown): string | undefined {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return !s || /^(nan|none|fail|null)$/i.test(s) ? undefined : s;
}

/** AB magnitude of a flux in nanojanskys (31.4 = 2.5 log10(3631 Jy / 1 nJy)). */
export function nJyToMag(flux: number): number | undefined {
  return flux > 0 ? 31.4 - 2.5 * Math.log10(flux) : undefined;
}

export function mjdToDate(mjd: number): Date {
  return new Date((mjd - 40587) * 86400000);
}

/** RA/Dec (J2000, degrees) → ecliptic J2000 unit vector, the frame the Sky view uses for the stars. */
export function equatorialToEcliptic(raDeg: number, decDeg: number): [number, number, number] {
  const D = Math.PI / 180, eps = 23.4392911 * D;
  const ra = raDeg * D, dec = decDeg * D;
  const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec);
  return [x, Math.cos(eps) * y + Math.sin(eps) * z, -Math.sin(eps) * y + Math.cos(eps) * z];
}

/** "09h41m +01°26′" */
export function shortPosition(ra: number, dec: number): string {
  const h = ((ra / 15) % 24 + 24) % 24;
  let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  if (mm === 60) (hh = (hh + 1) % 24), (mm = 0);
  const sd = dec < 0 ? '−' : '+';
  const ad = Math.abs(dec);
  let dd = Math.floor(ad), dm = Math.round((ad - dd) * 60);
  if (dm === 60) (dd += 1), (dm = 0);
  return `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}m ${sd}${String(dd).padStart(2, '0')}°${String(dm).padStart(2, '0')}′`;
}

const KIND_LABEL: Record<RubinAlertKind, string> = {
  supernova: 'Possible supernova',
  transient: 'Transient',
  bright: 'Brightening',
  flare: 'Star flare',
};
/** When an object has several tags, the most telling wins. */
const KIND_RANK: Record<RubinAlertKind, number> = { flare: 3, supernova: 2, bright: 1, transient: 0 };

/** One Fink row → an alert (before merging). Rows without a position are dropped. */
export function parseFinkRow(r: Record<string, unknown>, kind: RubinAlertKind): RubinAlert | undefined {
  const ra = Number(r['r:ra']), dec = Number(r['r:dec']), mjd = Number(r['r:midpointMjdTai']);
  if (![ra, dec, mjd].every(Number.isFinite)) return undefined;
  const tnsName = text(r['f:xm_tns_fullname']);
  const host = text(r['f:xm_mangrove_HyperLEDA_name']);
  const z = Number(text(r['f:xm_tns_redshift']));
  const type = text(r['f:xm_tns_type']);
  return {
    name: tnsName ?? `${KIND_LABEL[kind]} ${shortPosition(ra, dec)}`,
    kind: type && /^SN|^SLSN/.test(type) ? 'supernova' : kind,
    ra,
    dec,
    mjd,
    mag: nJyToMag(Number(r['r:psfFlux'])),
    band: text(r['r:band']) ?? '',
    type,
    z: Number.isFinite(z) && z > 0 ? z : undefined,
    // HyperLEDA's bare numbers (PGC numbers) and fractional junk aren't names anyone knows.
    host: host && /[A-Za-z]/.test(host) ? host.replace(/^(NGC|IC|UGC|ESO|PGC)0*(\d)/, '$1 $2') : undefined,
    tns: !!tnsName,
    alerts: 1,
  };
}

/** Merge alerts of the same object (within 2″: positions in the u band scatter by a few tenths), keeping the latest brightness. */
export function mergeAlerts(alerts: RubinAlert[]): RubinAlert[] {
  const out: RubinAlert[] = [];
  const near = (a: RubinAlert, b: RubinAlert) =>
    Math.abs(a.dec - b.dec) * 3600 < 2 && Math.abs(a.ra - b.ra) * 3600 * Math.cos((a.dec * Math.PI) / 180) < 2;
  for (const a of alerts) {
    const o = out.find((b) => near(a, b));
    if (!o) {
      out.push({ ...a });
      continue;
    }
    o.alerts += a.alerts;
    if (a.mjd > o.mjd) Object.assign(o, { mjd: a.mjd, mag: a.mag, band: a.band });
    if (a.tns && !o.tns) Object.assign(o, { name: a.name, tns: true });
    o.type ??= a.type;
    o.z ??= a.z;
    o.host ??= a.host;
    if (KIND_RANK[a.kind] > KIND_RANK[o.kind]) {
      o.kind = a.kind;
      if (!o.tns) o.name = `${KIND_LABEL[a.kind]} ${shortPosition(o.ra, o.dec)}`;
    }
  }
  return out;
}

/**
 * The list to show: classified supernovae first, then the rest by brightness, newest first among
 * equals; at most `max`, of which at most a quarter are flares (they are many and alike).
 */
export function pickAlerts(alerts: RubinAlert[], max = 40): RubinAlert[] {
  const score = (a: RubinAlert) => (a.type ? 0 : 1);
  const sorted = [...alerts].sort((a, b) => score(a) - score(b) || (a.mag ?? 99) - (b.mag ?? 99) || b.mjd - a.mjd);
  const out: RubinAlert[] = [];
  let flares = 0;
  for (const a of sorted) {
    if (out.length >= max) break;
    if (a.kind === 'flare' && ++flares > max / 4) continue;
    out.push(a);
  }
  return out;
}

/** Fetch the last `nights` nights of alerts for every tag, merged and picked. */
export async function fetchRubinAlerts(now = new Date(), nights = 3, fetchFn: typeof fetch = fetch): Promise<{ alerts: RubinAlert[]; total: number }> {
  // Fink takes the start date as an ISO date (its MJD form fails).
  const start = new Date(now.getTime() - nights * 86400000).toISOString().slice(0, 10);
  const lists = await Promise.all(
    RUBIN_TAGS.map(async ({ tag, kind, max }) => {
      const url = `${FINK_API}?${new URLSearchParams({ tag, n: String(max), startdate: start, columns: COLUMNS })}`;
      const res = await fetchFn(url);
      if (!res.ok) throw new Error(`Fink ${tag}: HTTP ${res.status}`);
      const rows = (await res.json()) as Record<string, unknown>[];
      return Array.isArray(rows) ? rows.flatMap((r) => parseFinkRow(r, kind) ?? []) : [];
    }),
  );
  const merged = mergeAlerts(lists.flat());
  return { alerts: pickAlerts(merged), total: merged.length };
}

/** "6 hours ago", "2 days ago". */
export function agoText(mjd: number, now: Date): string {
  const h = (now.getTime() - mjdToDate(mjd).getTime()) / 3600000;
  if (h < 1.5) return `${Math.max(1, Math.round(h * 60))} minutes ago`;
  if (h < 36) return `${Math.round(h)} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** What the list and the info line say about one alert. */
export function alertSummary(a: RubinAlert, now: Date): string {
  const what =
    a.type ? `${/^SN|^SLSN/.test(a.type) ? 'supernova' : 'transient'}, classified ${a.type}` : a.kind === 'flare' ? 'a red dwarf star flaring' : a.kind === 'supernova' ? 'likely a supernova (not yet confirmed)' : a.kind === 'bright' ? 'a source brightening in another galaxy' : 'a new transient';
  const host = a.host ? ` in ${a.host}` : '';
  const z = a.z ? `, redshift ${a.z}` : '';
  const mag = a.mag !== undefined ? `magnitude ${a.mag.toFixed(1)} in ${a.band || 'its band'}` : 'fainter than in the reference image';
  return `${what}${host}${z}; ${mag}, ${agoText(a.mjd, now)}`;
}
