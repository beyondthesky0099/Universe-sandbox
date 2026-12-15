/**
 * Query the ESA Gaia archive (gea.esac.esa.int TAP) and cache the CSV in node_modules/.cache/gaia/.
 * Big DR4 queries time out (anonymous jobs get 60 s, and a synchronous query can stop early without
 * an error), so each query runs in slices of sky, and each slice's rows are checked against a count.
 *
 *   const csv = await gaiaQuery({ select: 'source_id, ra, dec', from: 'gaiadr4.gaia_source', where: 'parallax > 10' }, 'name.csv');
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const TAP = 'https://gea.esac.esa.int/tap-server/tap';
const cacheDir = new URL('../node_modules/.cache/gaia/', import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One synchronous query; the CSV text. */
async function runSync(adql) {
  const res = await fetch(`${TAP}/sync`, {
    method: 'POST',
    body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', MAXREC: '2000000', QUERY: adql }),
    signal: AbortSignal.timeout(300000),
  });
  const text = await res.text();
  if (!res.ok || text.startsWith('<')) throw new Error(`HTTP ${res.status} ${text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)}`);
  return text;
}

/** Gaia source_ids start with the star's level-12 HEALPix pixel: slices of them are slices of sky. */
const SOURCE_ID_MAX = 12n * 4n ** 12n * 2n ** 35n;

/**
 * The CSV for `SELECT ${select} FROM ${from} WHERE ${where}`, from the cache file `name` or the
 * archive. The sky is queried in `slices` slices of source_id; a slice that times out or comes back
 * short is split in two (down to 1/4096 of the sky), and finished slices are kept in `name`.parts/
 * so an interrupted run picks up where it stopped.
 */
export async function gaiaQuery({ select, from, where, idColumn = 'source_id' }, name, slices = 32) {
  mkdirSync(cacheDir, { recursive: true });
  const file = new URL(name, cacheDir);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const parts = new URL(`${name}.parts/`, cacheDir);
  mkdirSync(parts, { recursive: true });
  let header;
  const body = [];
  let done = 0;
  const fetchRange = async (lo, hi, depth) => {
    const part = new URL(`${lo}-${hi}.csv`, parts);
    let lines;
    if (existsSync(part)) {
      lines = readFileSync(part, 'utf8').trim().split('\n');
    } else {
      const cond = `(${where}) AND ${idColumn} BETWEEN ${lo} AND ${hi}`;
      for (let attempt = 0; ; attempt++) {
        try {
          const text = await runSync(`SELECT ${select} FROM ${from} WHERE ${cond}`);
          lines = text.trim().split('\n');
          // A query that runs out of time can end early without an error: count the rows to be sure.
          const count = Number((await runSync(`SELECT COUNT(*) AS n FROM ${from} WHERE ${cond}`)).trim().split('\n')[1]);
          if (count !== lines.length - 1) throw new Error(`slice cut short: ${lines.length - 1} of ${count} rows`);
          writeFileSync(part, lines.join('\n') + '\n');
          break;
        } catch (err) {
          const slow = /408|timeout|cut short/i.test(err.message);
          if (slow && depth < 7) {
            // Too much sky for one query: halve it.
            const mid = (lo + hi) / 2n;
            await fetchRange(lo, mid, depth + 1);
            await fetchRange(mid + 1n, hi, depth + 1);
            return;
          }
          if (attempt >= 5) throw err;
          console.warn(`Gaia archive: ${err.message.slice(0, 200)}, retrying…`);
          await sleep(5000 * 2 ** attempt);
        }
      }
    }
    header ??= lines[0];
    body.push(...lines.slice(1));
    done += Number(((hi - lo + 1n) * 100000n) / SOURCE_ID_MAX) / 1000;
    console.log(`  Gaia: ${done.toFixed(1)}% of the sky, ${body.length} rows`);
  };
  for (let i = 0; i < slices; i++) {
    const lo = (SOURCE_ID_MAX * BigInt(i)) / BigInt(slices), hi = (SOURCE_ID_MAX * BigInt(i + 1)) / BigInt(slices) - 1n;
    await fetchRange(lo, hi, 0);
  }
  const text = [header, ...body].join('\n') + '\n';
  writeFileSync(file, text);
  return text;
}

/** Parse the archive's CSV (no quoted commas in the numeric columns these scripts ask for). */
export function parseCsv(text) {
  const lines = text.trim().split('\n');
  const head = lines[0].split(',').map((h) => h.trim());
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  return { col, rows: lines.slice(1).map((l) => l.split(',')) };
}

/**
 * Gaia DR4 distance (pc) from the parallax corrected by the star's own tentative bias (DR4 gives
 * one per source, about −0.05 mas; `fallback` when it is missing).
 */
export function dr4Parallax(parallax, bias, fallback) {
  return parallax - (bias ?? fallback);
}

/** DR4's non-single-star tables that can hold a star's astrometry (gaia_source.astrometry_origin). */
const NSS_ASTROMETRY = ['nss_acceleration_astro', 'nss_two_body_orbit', 'nss_multiple_orbits', 'nss_vim_fl'];

/**
 * Stars whose DR4 astrometry comes from a binary (non-single-star) solution, from the NSS table
 * that won (astrometry_origin). gaia_source leaves the parallax and proper motion of some of them
 * empty: see missingBinaries.
 * `select` names gaia_source columns (as s.…); the rows add the solution's parallax,
 * parallax_error, pmra and pmdec under those names. `where` may use s.… and n.… (the solution).
 * A star with several solutions in a table keeps the one with the most precise parallax.
 */
export async function gaiaBinaryAstrometry({ select, where }, name, slices = 8) {
  let col;
  const best = new Map();
  for (const table of NSS_ASTROMETRY) {
    const csv = await gaiaQuery(
      {
        select: `${select}, n.parallax, n.parallax_error, n.pmra, n.pmdec`,
        from: `gaiadr4.gaia_source AS s JOIN gaiadr4.${table} AS n ON n.source_id = s.source_id`,
        where: `s.astrometry_origin = '${table}' AND n.parallax IS NOT NULL AND (${where})`,
        idColumn: 's.source_id',
      },
      `${name}-${table}.csv`,
      slices,
    );
    const parsed = parseCsv(csv);
    col ??= parsed.col;
    for (const r of parsed.rows) {
      const id = r[col.source_id];
      const old = best.get(id);
      if (!old || Number(r[col.parallax_error]) < Number(old[col.parallax_error])) best.set(id, r);
    }
  }
  return { col, rows: [...best.values()] };
}

/**
 * The binaries that `rows` (the main query, columns `col`) lack, laid out like them. gaia_source
 * copies the parallax of most orbit solutions in, so those stars are already there; it leaves it
 * empty for acceleration solutions and some orbits.
 */
export function missingBinaries(bin, col, rows) {
  const have = new Set(rows.map((r) => r[col.source_id]));
  const names = Object.keys(col);
  return bin.rows.filter((r) => !have.has(r[bin.col.source_id])).map((r) => names.map((h) => (bin.col[h] === undefined ? '' : r[bin.col[h]])));
}

/** Columns of gaia_source for a list of source_ids (300 at a time), cached as `name`. */
export function gaiaColumnsFor(ids, select, name) {
  return gaiaRowsFor('gaia_source', ids, `source_id, ${select}`, name);
}

/**
 * Rows of any DR4 table (or `schema.table`) for a list of source_ids (300 at a time), cached as
 * `name`. Looking rows up by id is fast; joining the same tables in one query times out.
 */
export async function gaiaRowsFor(table, ids, select, name) {
  mkdirSync(cacheDir, { recursive: true });
  const file = new URL(name, cacheDir);
  if (existsSync(file)) return parseCsv(readFileSync(file, 'utf8'));
  let header;
  const body = [];
  for (let i = 0; i < ids.length; i += 300) {
    for (let attempt = 0; ; attempt++) {
      try {
        const text = await runSync(`SELECT ${select} FROM ${table.includes('.') ? table : `gaiadr4.${table}`} WHERE source_id IN (${ids.slice(i, i + 300).join(',')})`);
        const lines = text.trim().split('\n');
        header ??= lines[0];
        body.push(...lines.slice(1));
        break;
      } catch (err) {
        if (attempt >= 5) throw err;
        console.warn(`Gaia archive: ${err.message.slice(0, 200)}, retrying…`);
        await sleep(5000 * 2 ** attempt);
      }
    }
  }
  const text = [header, ...body].join('\n') + '\n';
  writeFileSync(file, text);
  return parseCsv(text);
}
