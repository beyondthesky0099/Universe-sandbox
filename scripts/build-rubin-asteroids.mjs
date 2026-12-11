#!/usr/bin/env node
/**
 * Build public/data/rubin-asteroids.json: the asteroids, Kuiper belt objects and near-Earth
 * objects the Vera C. Rubin Observatory discovered (Minor Planet Center observatory code X05), on
 * their orbits.
 *
 * - Which objects: every observation the MPC credits as a discovery observation ('*' in its
 *   `disc` column) among Rubin's observations submitted to the MPC. The Asteroid Institute (B612
 *   Foundation) publishes them openly, exported from its replica of the MPC database:
 *   https://b612.ai/rubin-mpc-downloads/ (the full CSV, about 1 GB, read once as a stream; only the
 *   discovery rows are kept, in node_modules/.cache/rubin/discoveries.csv).
 * - Their orbits: the NASA/JPL Small-Body Database Query API (heliocentric ecliptic J2000
 *   osculating elements). Objects the MPC has since linked to an older designation, and so are
 *   filed under it, are left out.
 *
 * Output: { source, asOf, discoveries, classes, bodies: [[designation, a (AU), e, i, node, peri,
 * M (°), epoch (JD), class index, H, discovery date as days after 2024-01-01]] }, by discovery date.
 *
 *   node scripts/build-rubin-asteroids.mjs
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';

const EXPORT = 'https://storage.googleapis.com/asteroid-institute-public/production/rubin/mpc/obs_sbn/full/csv/obs_sbn_X05_full.csv.gz';
const SBDB = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api';
const cache = new URL('../node_modules/.cache/rubin/', import.meta.url).pathname;
mkdirSync(cache, { recursive: true });

/** Split one CSV line (RFC 4180 quoting). */
function splitCsv(line) {
  const out = [];
  let cur = '', q = false;
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (q) {
      if (ch === '"' && line[k + 1] === '"') (cur += '"'), k++;
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') out.push(cur), (cur = '');
    else cur += ch;
  }
  out.push(cur);
  return out;
}

// 1. Rubin's discovery observations.
const discFile = `${cache}discoveries.csv`;
if (!existsSync(discFile)) {
  console.log('Streaming the Rubin (X05) MPC export (about 1 GB)…');
  const res = await fetch(EXPORT);
  if (!res.ok) throw new Error(`Export HTTP ${res.status}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()), crlfDelay: Infinity });
  const tmp = `${discFile}.part`;
  const out = createWriteStream(tmp);
  out.write('provid,permid,obstime\n');
  let head, n = 0, kept = 0;
  for await (const line of lines) {
    if (!head) {
      head = splitCsv(line);
      continue;
    }
    if (++n % 1e6 === 0) console.log(`  ${n / 1e6} million observations, ${kept} discoveries`);
    // Cheap test first: the discovery flag is a lone '*' field.
    if (!line.includes(',*,') && !line.includes(',"*",')) continue;
    const r = Object.fromEntries(splitCsv(line).map((v, k) => [head[k], v]));
    if (r.disc !== '*') continue;
    out.write(`${r.provid},${r.permid},${r.obstime}\n`);
    kept++;
  }
  await new Promise((r) => out.end(r));
  renameSync(tmp, discFile);
}
const discoveries = readFileSync(discFile, 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => {
    const [provid, permid, obstime] = l.split(',');
    return { desig: provid || permid, date: obstime.slice(0, 10) };
  })
  .filter((d) => d.desig);
if (discoveries.length < 20000) throw new Error(`Only ${discoveries.length} discoveries`);

// 2. Their orbits from JPL: everything first seen since Rubin began observing, plus 2024–26
// designations whose orbits reach back to older precovery images.
async function sbdb(name, constraint) {
  const file = `${cache}sbdb-${name}.json`;
  if (!existsSync(file)) {
    const url = new URL(SBDB);
    url.searchParams.set('fields', 'pdes,a,e,i,om,w,ma,epoch,H,class');
    url.searchParams.set('sb-cdata', JSON.stringify(constraint));
    const res = await fetch(url);
    if (!res.ok) throw new Error(`SBDB HTTP ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}
const orbits = new Map();
for (const q of [
  await sbdb('new', { AND: ['first_obs|GE|2024-11-01'] }),
  await sbdb('older', { AND: ['first_obs|LT|2024-11-01', 'pdes|RE|^202[456] '] }),
])
  for (const r of q.data) orbits.set(r[0], r);

const classes = [];
const bodies = [];
const DAY0 = Date.UTC(2024, 0, 1);
const seen = new Set();
for (const d of discoveries.sort((a, b) => a.date.localeCompare(b.date))) {
  const o = orbits.get(d.desig);
  if (!o || seen.has(d.desig)) continue;
  const [, a, e, i, om, w, ma, epoch, H, cls] = o;
  const nums = [a, e, i, om, w, ma, epoch].map(Number);
  if (nums.some((v) => !Number.isFinite(v)) || nums[1] >= 1) continue;
  seen.add(d.desig);
  let c = classes.indexOf(cls);
  if (c === -1) c = classes.push(cls) - 1;
  const r = (v, k) => Number(v.toFixed(k));
  bodies.push([d.desig, r(nums[0], 4), r(nums[1], 4), r(nums[2], 2), r(nums[3], 2), r(nums[4], 2), r(nums[5], 2), nums[6], c, H === null ? null : r(Number(H), 1), Math.round((Date.parse(d.date) - DAY0) / 86400000)]);
}
const asOf = discoveries.at(-1).date;
writeFileSync(
  new URL('../public/data/rubin-asteroids.json', import.meta.url),
  JSON.stringify({
    source: "Discoveries: Rubin Observatory (X05) observations submitted to the Minor Planet Center, via the Asteroid Institute's export (b612.ai/rubin-mpc-downloads). Orbits: NASA/JPL Small-Body Database.",
    asOf,
    discoveries: discoveries.length,
    classes,
    bodies,
  }) + '\n',
);
const counts = Object.fromEntries(classes.map((c, k) => [c, bodies.filter((b) => b[8] === k).length]));
console.log(`Wrote ${bodies.length} of ${discoveries.length} Rubin discoveries (to ${asOf})`, counts);
