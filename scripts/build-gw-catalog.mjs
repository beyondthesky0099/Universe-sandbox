#!/usr/bin/env node
/**
 * Every confident gravitational-wave merger in the cumulative GWTC catalogue with measured masses,
 * from the Gravitational Wave Open Science Center (GWOSC, gwosc.org; CC BY 4.0): LIGO, Virgo and
 * KAGRA's runs O1 to O4b, GWTC-1 to GWTC-5.0. The famous ones, with the discovery papers'
 * numbers and a line about each, stay in gw-events.json (build-gw-events.mjs); the app lists
 * those first and leaves them out of this list.
 *
 * Writes public/data/gw-catalog.json:
 *   { source, events: [[name, UTC date, m1, m2, remnant | null, luminosity distance (Mpc) | null,
 *     redshift | null, catalogue]] }   (masses in the source frame, solar masses)
 *
 *   node scripts/build-gw-catalog.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = join(root, 'node_modules/.cache/gwosc');
mkdirSync(cacheDir, { recursive: true });
const cached = join(cacheDir, 'GWTC.json');
if (!existsSync(cached)) {
  const res = await fetch('https://gwosc.org/eventapi/json/GWTC/');
  if (!res.ok) throw new Error(`GWOSC: HTTP ${res.status}`);
  writeFileSync(cached, await res.text());
}
const all = Object.values(JSON.parse(readFileSync(cached, 'utf8')).events);

// GPS seconds → UTC date (GPS is ahead of UTC by the 18 leap seconds since 1980).
const utc = (gps) => new Date((gps + 315964800 - 18) * 1000).toISOString().slice(0, 10);
const events = all
  .filter((e) => e.mass_1_source != null && e.mass_2_source != null)
  .map((e) => [e.commonName, utc(e.GPS), e.mass_1_source, e.mass_2_source, e.final_mass_source ?? null, e.luminosity_distance ?? null, e.redshift ?? null, e['catalog.shortName']])
  .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
writeFileSync(
  join(root, 'public/data/gw-catalog.json'),
  JSON.stringify({
    source: 'LIGO Scientific Collaboration, Virgo Collaboration and KAGRA Collaboration: the cumulative GWTC catalogue (GWTC-1 to GWTC-5.0) from the Gravitational Wave Open Science Center (gwosc.org), CC BY 4.0.',
    events,
  }) + '\n',
);
const by = {};
for (const e of events) by[e[7]] = (by[e[7]] ?? 0) + 1;
console.log(`${events.length} mergers with masses:`, by);
