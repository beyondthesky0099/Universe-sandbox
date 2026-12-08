/**
 * DESI Data Release 1 (scripts/build-desi.mjs): a fixed random subsample, about 1 in 24, of the
 * galaxies and quasars in the large-scale-structure catalogues of the Dark Energy Spectroscopic
 * Instrument, each placed at the comoving distance for its redshift. Its four tracers reach
 * ever deeper: bright galaxies to redshift 0.5, luminous red galaxies to 1.1, star-forming
 * (emission-line) galaxies to 1.6 and quasars to 3.5.
 */
import { comovingDistance } from './cosmology';

export const DESI_TRACERS = [
  { key: 'bgs', name: 'bright galaxies', inDr1: 3957865, zMax: 0.5 },
  { key: 'lrg', name: 'luminous red galaxies', inDr1: 2138627, zMax: 1.1 },
  { key: 'elg', name: 'star-forming galaxies', inDr1: 2432072, zMax: 1.6 },
  { key: 'qso', name: 'quasars', inDr1: 1223391, zMax: 3.5 },
] as const;

export const DESI_CREDIT = 'Cosmic web beyond: DESI Data Release 1 (DESI Collaboration, arXiv:2503.14745), CC BY 4.0.';

export interface DesiSample {
  /** How many of each tracer (DESI_TRACERS order) are in the sample. */
  counts: number[];
  /** Redshift of each object. */
  z: Float32Array;
  /** Position in the Universe frame (Mpc), xyz per object. */
  positions: Float32Array;
  /** The thin slice: every bright and red galaxy within 1° of the celestial equator. */
  slice: { counts: [number, number]; z: Float32Array; positions: Float32Array };
}

/** Half-thickness of the slice, in degrees of declination (scripts/build-desi.mjs). */
export const DESI_SLICE_DEC = 1;

// J2000 equatorial → galactic rotation (the IAU definition, as used by Hipparcos and Gaia).
const R = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];

/** comovingDistance on a table every 0.002 in z out to 4, interpolated: fast for 400,000 objects. */
let table: Float64Array | undefined;
export function fastComovingDistance(z: number): number {
  if (!table) {
    table = new Float64Array(2001);
    for (let i = 0; i <= 2000; i++) table[i] = comovingDistance(i * 0.002);
  }
  const x = Math.min(Math.max(z, 0), 4) / 0.002;
  const i = Math.min(Math.floor(x), 1999);
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

/** Place (RA, Dec, z) at its comoving distance in the Universe frame, into positions[i]. */
function place(positions: Float32Array, i: number, ra: number, dec: number, zi: number): void {
  const D = Math.PI / 180;
  const cd = Math.cos(dec * D);
  const ex = cd * Math.cos(ra * D), ey = cd * Math.sin(ra * D), ez = Math.sin(dec * D);
  const gx = R[0][0] * ex + R[0][1] * ey + R[0][2] * ez;
  const gy = R[1][0] * ex + R[1][1] * ey + R[1][2] * ez;
  const gz = R[2][0] * ex + R[2][1] * ey + R[2][2] * ez;
  const d = fastComovingDistance(zi);
  // Galactic (x towards the centre, y towards l = 90°, z north) → the Universe frame (galacticToCosmos).
  positions[i * 3] = d * gx;
  positions[i * 3 + 1] = d * gz;
  positions[i * 3 + 2] = -d * gy;
}

/** Parse desi.bin (format in scripts/build-desi.mjs). */
export function parseDesi(buf: ArrayBuffer): DesiSample {
  const v = new DataView(buf);
  if (String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)) !== 'DESI' || v.getUint32(4, true) !== 2) throw new Error('Not a DESI sample file');
  const counts = [0, 1, 2, 3].map((i) => v.getUint32(8 + 4 * i, true));
  const n = counts.reduce((a, b) => a + b, 0);
  const z = new Float32Array(n);
  const positions = new Float32Array(n * 3);
  let o = 24;
  for (let i = 0; i < n; i++, o += 6) {
    z[i] = (v.getUint16(o + 4, true) * 4) / 65535;
    place(positions, i, (v.getUint16(o, true) * 360) / 65536, (v.getInt16(o + 2, true) * 90) / 32767, z[i]);
  }
  const sliceCounts: [number, number] = [v.getUint32(o, true), v.getUint32(o + 4, true)];
  o += 8;
  const m = sliceCounts[0] + sliceCounts[1];
  const sz = new Float32Array(m);
  const sp = new Float32Array(m * 3);
  for (let i = 0; i < m; i++, o += 5) {
    sz[i] = (v.getUint16(o + 3, true) * 4) / 65535;
    place(sp, i, (v.getUint16(o, true) * 360) / 65536, v.getInt8(o + 2) / 127, sz[i]);
  }
  return { counts, z, positions, slice: { counts: sliceCounts, z: sz, positions: sp } };
}

let promise: Promise<DesiSample> | undefined;

export function loadDesi(baseUrl = import.meta.env.BASE_URL): Promise<DesiSample> {
  promise ??= fetch(`${baseUrl}data/desi.bin`)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn't load the DESI galaxies (HTTP ${r.status})`);
      return r.arrayBuffer();
    })
    .then(parseDesi);
  promise.catch(() => (promise = undefined));
  return promise;
}
