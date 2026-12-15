import { mulberry32, type Rng } from '../procgen/rng';
import { starlessGas } from './photoGas';

/**
 * A nebula's photograph as a cloud of glowing points in 3D, built without the DOM (in a worker:
 * photoPointsWorker.ts; drawn by nebulaPoints.ts).
 *
 * - The gas: the picture without its stars and its sky background. Each pixel gives
 *   points in proportion to its brightness (to the power 0.75, so faint wisps get points too), each
 *   with the pixel's colour, and together they add up to the pixel's light. So seen from Earth's
 *   side the cloud looks like the photograph; from anywhere else it has depth.
 * - The depth is a model by the nebula's type, since a picture shows only how much light comes
 *   from each direction. The shape (centre, long axis, size) is measured from the picture's light.
 *   - 'shell' (planetary nebulae, supernova remnants): nested ellipsoidal shells, how bright each
 *     is found by onion peeling the picture's rings (the outermost ring's light can only come from
 *     the outermost shell, and so inwards), so a limb-brightened ring becomes a hollow shell and a
 *     faint halo a faint outer one;
 *   - 'bipolar' (a planetary nebula much longer than wide, a young star's outflow): the same about
 *     the long axis, slice by slice along it, so each lobe is round in cross-section;
 *   - 'filled' (the Crab, lit from inside by its pulsar): an ellipsoid, the brighter gas in front;
 *   - 'cloud' (HII and reflection nebulae): a warped layer, the brighter gas nearer Earth, as in a
 *     blister lit on the side facing us.
 *   Each point lies near the middle of where its line of sight's light comes from, not anywhere
 *   along it, so filaments stay filaments seen from the side instead of smearing into haze.
 * - The stars: compact peaks above the star-free picture (starlessGas) become points of their
 *   own in front of the nebula, inside it and behind it, at the same place in the sky; a
 *   planetary nebula's central star sits at its centre.
 *
 * Local coordinates: x right and y up as seen from Earth, the picture spanning −1 to 1; z away
 * from Earth, in the same units.
 */

export type DepthModel = 'shell' | 'filled' | 'bipolar' | 'cloud';

/** The shape measured from a picture's light, in local coordinates. */
export interface ShapeFit {
  cx: number;
  cy: number;
  /** Direction of the long axis (radians from +x). */
  angle: number;
  /** Half-lengths along the long and short axes. */
  a: number;
  b: number;
}

export interface PointOptions {
  model: DepthModel;
  /** About how many gas points. */
  budget: number;
  seed: number;
  /** Most stars kept (the brightest). */
  maxStars?: number;
  /** A planetary nebula: put the brightest star near the centre at the centre. */
  centralStar?: boolean;
  /** A close-up inside another picture (the Pillars of Creation in the Eagle): its square in the parent's texture space (u, v, width, height; v up) and the telescope's footprint in it (centre, two half-axes, in the close-up's texture space). Points come out in the parent's coordinates, weighted by how far inside both they are; no stars. */
  frame?: { rect: [number, number, number, number]; cover: [number, number, number, number, number, number] };
  /** The parent's shape, for a close-up (its depth follows the parent's model). */
  fit?: ShapeFit;
  /** For a close-up: how much to scale each colour to match the parent, and the parent's brightest gas. */
  gain?: [number, number, number];
  maxLight?: number;
}

export interface PointCloud {
  count: number;
  /** xyz per point, local coordinates. */
  positions: Float32Array;
  /** rgb per point, scaled so 255 is colorScale; a: how wide its light is spread, 1 + 7·a/255 pixels (see SPREAD). */
  colors: Uint8Array;
  colorScale: number;
  /** Width of one source pixel in local units: a point's light is spread over that much. */
  pixel: number;
  stars: { count: number; positions: Float32Array; colors: Float32Array };
  fit: ShapeFit;
  /** The brightest gas (0–1 above the sky), for a close-up's depths to follow the same scale. */
  maxLight: number;
  /** The model used ('shell' becomes 'bipolar' for a picture much longer than wide). */
  model: DepthModel;
}

/** A point carrying the light of more than one pixel spreads it that much wider (up to this many pixels across), so a sparse cloud (phones) is as smooth and no brighter than the picture. */
export const SPREAD = 8;
/** A shell longer than this (long axis over short) is drawn as two lobes. */
export const BIPOLAR_ELONGATION = 1.45;
/** Points per pixel go as brightness to this power: more, fainter points in faint gas. */
const GAMMA = 0.75;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function gauss(rand: Rng): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

/** Smooth 2D value noise in [0, 1], about one bump per unit. */
function valueNoise(seed: number): (x: number, y: number) => number {
  const rand = mulberry32(seed);
  const n = 32;
  const lat = Float32Array.from({ length: n * n }, () => rand());
  const at = (i: number, j: number) => lat[(((i % n) + n) % n) + n * (((j % n) + n) % n)];
  return (x, y) => {
    let sum = 0, amp = 0.65, norm = 0, f = 1;
    for (let o = 0; o < 3; o++) {
      const fx = x * f + 7.3 * o, fy = y * f + 3.1 * o;
      const i = Math.floor(fx), j = Math.floor(fy);
      const tx = smoothstep(0, 1, fx - i), ty = smoothstep(0, 1, fy - j);
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * tx;
      const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx;
      sum += amp * (a + (b - a) * ty);
      norm += amp;
      amp *= 0.5;
      f *= 2.1;
    }
    return sum / norm;
  };
}

/** Brightness-weighted shape of a picture's light: centre, long axis, and half-lengths holding 95% of it. */
export function fitShape(light: Float32Array, xs: Float32Array, ys: Float32Array): ShapeFit {
  let w = 0, sx = 0, sy = 0;
  for (let i = 0; i < light.length; i++) {
    if (light[i] <= 0) continue;
    w += light[i];
    sx += light[i] * xs[i];
    sy += light[i] * ys[i];
  }
  if (w <= 0) return { cx: 0, cy: 0, angle: 0, a: 0.5, b: 0.5 };
  const cx = sx / w, cy = sy / w;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < light.length; i++) {
    if (light[i] <= 0) continue;
    const dx = xs[i] - cx, dy = ys[i] - cy;
    xx += light[i] * dx * dx;
    yy += light[i] * dy * dy;
    xy += light[i] * dx * dy;
  }
  xx /= w;
  yy /= w;
  xy /= w;
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const tr = xx + yy, det = Math.sqrt(Math.max(0, ((xx - yy) / 2) ** 2 + xy * xy));
  const sa = Math.sqrt(Math.max(1e-8, tr / 2 + det)), sb = Math.sqrt(Math.max(1e-8, tr / 2 - det));
  // The elliptical radius (in units of the spreads) holding 95% of the light.
  const ca = Math.cos(angle), sn = Math.sin(angle);
  const bins = new Float64Array(256);
  const top = 6;
  for (let i = 0; i < light.length; i++) {
    if (light[i] <= 0) continue;
    const dx = xs[i] - cx, dy = ys[i] - cy;
    const u = dx * ca + dy * sn, v = -dx * sn + dy * ca;
    const r = Math.hypot(u / sa, v / sb);
    bins[Math.min(255, Math.floor((r / top) * 256))] += light[i];
  }
  let acc = 0, r95 = top;
  for (let k = 0; k < 256; k++) {
    acc += bins[k];
    if (acc >= 0.95 * w) {
      r95 = ((k + 1) / 256) * top;
      break;
    }
  }
  return { cx, cy, angle, a: Math.max(0.02, r95 * sa), b: Math.max(0.02, r95 * sb) };
}

/**
 * Onion peeling: the light per unit volume in K nested shells (radii k·dr to (k+1)·dr) from the
 * mean brightness in K rings at the same radii, outermost first (each ring's light is what its
 * line of sight crosses: its own shell and every shell outside it). For each ring, the
 * cumulative chance its light comes from shell i, i+1, … K−1, as a flat K×K table.
 */
export function peel(I: Float64Array, dr: number): Float32Array {
  const K = I.length;
  const chord = (i: number, k: number) => {
    const rho = (i + 0.5) * dr;
    return 2 * (Math.sqrt(Math.max(0, ((k + 1) * dr) ** 2 - rho * rho)) - Math.sqrt(Math.max(0, (k * dr) ** 2 - rho * rho)));
  };
  const j = new Float64Array(K);
  for (let k = K - 1; k >= 0; k--) {
    let outer = 0;
    for (let m = k + 1; m < K; m++) outer += j[m] * chord(k, m);
    j[k] = Math.max(0, (I[k] - outer) / chord(k, k));
  }
  // Peeling amplifies noise from ring to ring; smooth the shells a little.
  for (let pass = 0; pass < 2; pass++) {
    const prev = Float64Array.from(j);
    for (let k = 1; k < K - 1; k++) j[k] = 0.25 * prev[k - 1] + 0.5 * prev[k] + 0.25 * prev[k + 1];
  }
  const cdf = new Float32Array(K * K);
  for (let i = 0; i < K; i++) {
    let sum = 0;
    for (let k = i; k < K; k++) sum += j[k] * chord(i, k);
    let acc = 0;
    for (let k = i; k < K; k++) {
      acc += sum > 0 ? (j[k] * chord(i, k)) / sum : k === i ? 1 : 0;
      cdf[i * K + k] = acc;
    }
  }
  return cdf;
}

/** Distance from the sky plane (|z|) of light seen at radius rho, drawn from peel's table. */
function peelDepth(cdf: Float32Array, K: number, dr: number, rho: number, pick: number, rand: Rng): number {
  const i = Math.min(K - 1, Math.floor(rho / dr));
  let k = i;
  while (k < K - 1 && cdf[i * K + k] < pick) k++;
  const lo = Math.sqrt(Math.max(0, (k * dr) ** 2 - rho * rho)), hi = Math.sqrt(Math.max(0, ((k + 1) * dr) ** 2 - rho * rho));
  return lo + (hi - lo) * rand();
}

/** Mean brightness in K bins of a coordinate (all pixels counted, dark ones too), lightly smoothed. */
function profile(light: Float32Array, at: (p: number) => number, K: number, top: number, pick?: (p: number) => boolean): Float64Array {
  const sum = new Float64Array(K), n = new Float64Array(K);
  for (let p = 0; p < light.length; p++) {
    if (pick && !pick(p)) continue;
    const k = Math.floor((at(p) / top) * K);
    if (k < 0 || k >= K) continue;
    sum[k] += light[p];
    n[k]++;
  }
  const mean = Array.from(sum, (v, k) => (n[k] ? v / n[k] : 0));
  return Float64Array.from(mean, (v, k) => (k > 0 && k < K - 1 ? 0.25 * mean[k - 1] + 0.5 * v + 0.25 * mean[k + 1] : v));
}

/** Build the point cloud of one square picture (RGBA, rows top-down). */
export function makePointCloud(pixels: Uint8ClampedArray, size: number, opts: PointOptions): PointCloud {
  const N = size, P = N * N;
  const rand = mulberry32(opts.seed * 7919 + 17);
  const frame = opts.frame;
  // Each pixel's place in local coordinates, and how much of it is kept (soft edges; a close-up's
  // footprint).
  const xs = new Float32Array(P), ys = new Float32Array(P), keep = new Float32Array(P);
  const pixel = frame ? (2 * frame.rect[2]) / N : 2 / N;
  let inv: number[] | undefined;
  if (frame) {
    const [, , ax, ay, bx, by] = frame.cover;
    const det = ax * by - ay * bx;
    inv = [by / det, -ay / det, -bx / det, ax / det];
  }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const p = j * N + i;
      const u = (i + 0.5) / N, v = 1 - (j + 0.5) / N;
      if (frame && inv) {
        const du = u - frame.cover[0], dv = v - frame.cover[1];
        const s = inv[0] * du + inv[2] * dv, t = inv[1] * du + inv[3] * dv;
        const inFoot = Math.min(1 - Math.abs(s), 1 - Math.abs(t));
        const inSquare = Math.min(u, 1 - u, v, 1 - v);
        xs[p] = (frame.rect[0] + u * frame.rect[2]) * 2 - 1;
        ys[p] = (frame.rect[1] + v * frame.rect[3]) * 2 - 1;
        keep[p] = smoothstep(0, 0.15, Math.min(inFoot, inSquare)) * (1 - smoothstep(0.85, 1, Math.hypot(xs[p], ys[p])));
      } else {
        xs[p] = 2 * u - 1;
        ys[p] = 2 * v - 1;
        keep[p] = 1 - smoothstep(0.8, 1, Math.hypot(xs[p], ys[p]));
      }
    }
  }
  const { stars: found, gas } = separateStars(pixels, N, xs, ys, keep);
  // The sky background: a low percentile of the gas brightness (at most 0.06).
  const lum = new Float32Array(P);
  const hist = new Uint32Array(256);
  for (let p = 0; p < P; p++) {
    lum[p] = (0.3 * gas[p * 4] + 0.5 * gas[p * 4 + 1] + 0.2 * gas[p * 4 + 2]) / 255;
    hist[Math.min(255, Math.round(lum[p] * 255))]++;
  }
  let bg = 0;
  for (let k = 0, acc = 0; k < 256; k++) {
    acc += hist[k];
    if (acc >= 0.1 * P) {
      bg = Math.min(0.06, k / 255);
      break;
    }
  }
  const light = new Float32Array(P);
  const tint = opts.gain ?? [1, 1, 1];
  const gain = 0.3 * tint[0] + 0.5 * tint[1] + 0.2 * tint[2];
  for (let p = 0; p < P; p++) light[p] = Math.max(0, lum[p] - bg) * keep[p] * gain;
  const fit = opts.fit ?? fitShape(light, xs, ys);
  const model: DepthModel = opts.model === 'shell' && fit.a / fit.b > BIPOLAR_ELONGATION ? 'bipolar' : opts.model;
  const noise = valueNoise(opts.seed * 131 + 5);
  const ca = Math.cos(fit.angle), sn = Math.sin(fit.angle);
  const along = (p: number) => (xs[p] - fit.cx) * ca + (ys[p] - fit.cy) * sn;
  const across = (p: number) => -(xs[p] - fit.cx) * sn + (ys[p] - fit.cy) * ca;
  // 'shell': nested ellipsoidal shells, their light found by onion peeling the rings
  // of the picture (in units of the long axis; the depth axis the mean of the other two).
  const q = fit.b / fit.a;
  const ellipse = (p: number) => Math.hypot(along(p), across(p) / q);
  // 'bipolar': the same, about the long axis, in bands across it, one set per slice along it.
  const SLICES = 48;
  let reach = 0, wide = 0;
  for (let p = 0; p < P; p++) {
    if (light[p] <= 0) continue;
    reach = Math.max(reach, model === 'bipolar' ? Math.abs(along(p)) : ellipse(p));
    wide = Math.max(wide, Math.abs(across(p)));
  }
  reach = Math.max(reach, 1e-3) * 1.001;
  wide = Math.max(wide, 1e-3) * 1.001;
  const K = model === 'bipolar' ? 32 : 64;
  const tables: Float32Array[] = [];
  if (model === 'shell') tables.push(peel(profile(light, ellipse, K, reach), reach / K));
  if (model === 'bipolar') {
    for (let sl = 0; sl < SLICES; sl++) {
      const inSlice = (p: number) => Math.floor(((along(p) + reach) / (2 * reach)) * SLICES) === sl;
      tables.push(peel(profile(light, (p) => Math.abs(across(p)), K, wide, inSlice), wide / K));
    }
  }
  const S = Math.min(1, Math.sqrt(fit.a * fit.b));
  let maxLight = opts.maxLight ?? 0;
  if (!opts.maxLight) for (let p = 0; p < P; p++) maxLight = Math.max(maxLight, light[p]);
  /** Depth (local z) of a point at (x, y) in gas of this brightness. */
  // Each point lies near the middle (the median) of where its line of sight's light comes from,
  // not anywhere along it: so a shell is one smooth surface in front and one behind, and a
  // filament stays a filament from the side instead of smearing into a haze. The spread around
  // the median gives the surfaces some thickness; front or back is drawn for each point.
  const spread = 0.35;
  const pick = () => 0.5 + (rand() - 0.5) * spread;
  const side = () => (rand() < 0.5 ? -1 : 1);
  const depth = (x: number, y: number, bright: number): number => {
    const dx = x - fit.cx, dy = y - fit.cy;
    const u = dx * ca + dy * sn, v = -dx * sn + dy * ca;
    switch (model) {
      case 'filled': {
        // Inside the ellipsoid, without a copy in front and behind (which would double every
        // filament seen from the side): the brighter gas in front, the fainter glow behind.
        const env = Math.sqrt(q) * reach * Math.sqrt(Math.max(0, 1 - (Math.hypot(u, v / q) / reach) ** 2));
        const b = Math.sqrt(bright / Math.max(1e-6, maxLight));
        return env * (0.6 * (0.5 - b) + 0.05 * gauss(rand));
      }
      case 'shell':
        return side() * peelDepth(tables[0], K, reach / K, Math.hypot(u, v / q), pick(), rand) * Math.sqrt(q);
      case 'bipolar': {
        // (The slice dithered between neighbours, so the depth changes smoothly along the axis.)
        const sl = Math.min(SLICES - 1, Math.max(0, Math.floor(((u + reach) / (2 * reach)) * SLICES - 0.5 + rand())));
        return side() * peelDepth(tables[sl], K, wide / K, Math.abs(v), pick(), rand);
      }
      case 'cloud': {
        // A warped mid-surface; the brighter gas nearer Earth (an HII region is mostly a blister
        // lit on the side facing us, its stars eating into the cloud behind), so the picture's own
        // structure stands out in relief; and a little spread about it, more where it is brighter.
        const b = Math.sqrt(bright / Math.max(1e-6, maxLight));
        const mid = (noise(x * 1.4 + 11, y * 1.4 + 5) - 0.5) * 0.7 * S - 0.3 * S * b;
        return Math.max(-1.2, Math.min(1.2, mid + S * (0.03 + 0.07 * b) * gauss(rand)));
      }
    }
  };
  // How many points each pixel gives: in proportion to light^GAMMA, rounded with the error carried
  // on to the next pixel (so the counts follow the picture closely, without the grain of rounding
  // each pixel at random), and a random offset (so faint gas shows no regular pattern).
  let W = 0;
  for (let p = 0; p < P; p++) if (light[p] > 0) W += light[p] ** GAMMA;
  const counts = new Uint16Array(P);
  let count = 0;
  if (W > 0) {
    let carry = 0;
    for (let p = 0; p < P; p++) {
      if (light[p] <= 0) continue;
      const acc = (opts.budget * light[p] ** GAMMA) / W + carry;
      const n = Math.max(0, Math.min(65535, Math.floor(acc + rand())));
      carry = acc - n;
      counts[p] = n;
      count += n;
    }
  }
  const positions = new Float32Array(count * 3);
  const rgb = new Float32Array(count * 3);
  const widths = new Uint8Array(count);
  let maxC = 0;
  for (let p = 0, k = 0; p < P; p++) {
    const n = counts[p];
    if (!n) continue;
    // Each point carries 1/expected of the pixel's light (the expectation, so the sum is unbiased).
    const e = (opts.budget * light[p] ** GAMMA) / W;
    const scale = (light[p] / Math.max(1e-6, lum[p])) / e / 255;
    const r = (gas[p * 4] * scale * tint[0]) / gain, g = (gas[p * 4 + 1] * scale * tint[1]) / gain, b = (gas[p * 4 + 2] * scale * tint[2]) / gain;
    maxC = Math.max(maxC, r, g, b);
    // Fewer points than pixels here: each spreads its light over the 1/e pixels it stands for.
    const wide = Math.round(((Math.min(SPREAD, Math.sqrt(Math.max(1, 1 / e))) - 1) / (SPREAD - 1)) * 255);
    for (let q = 0; q < n; q++, k++) {
      widths[k] = wide;
      const x = xs[p] + (rand() - 0.5) * pixel, y = ys[p] + (rand() - 0.5) * pixel;
      positions[k * 3] = x;
      positions[k * 3 + 1] = y;
      positions[k * 3 + 2] = depth(x, y, light[p]);
      rgb[k * 3] = r;
      rgb[k * 3 + 1] = g;
      rgb[k * 3 + 2] = b;
    }
  }
  const colorScale = maxC || 1;
  const colors = new Uint8Array(count * 4);
  for (let k = 0; k < count; k++) {
    for (let c = 0; c < 3; c++) colors[k * 4 + c] = Math.round((rgb[k * 3 + c] / colorScale) * 255);
    colors[k * 4 + 3] = widths[k];
  }
  const stars = frame ? { count: 0, positions: new Float32Array(0), colors: new Float32Array(0) } : placeStars(found, fit, opts, rand);
  return { count, positions, colors, colorScale, pixel, stars, fit, maxLight, model };
}

interface Star {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  /** Brightness (the light of this many full pixels). */
  f: number;
}

/**
 * The picture's stars: peaks at least 0.08 brighter than the star-free picture (starlessGas) and
 * compact (over half the light within 3×3 pixels of the 7×7 around them: a sharp filament spreads
 * along a line), each with the light around it (5×5 pixels, up to 9×9 for a bright one), brightest
 * first. And the gas: the picture itself, but star-free around those stars, so filaments keep
 * their sharpness and all their light.
 */
function separateStars(pixels: Uint8ClampedArray, N: number, xs: Float32Array, ys: Float32Array, keep: Float32Array): { stars: Star[]; gas: Uint8ClampedArray } {
  const P = N * N;
  const starless = starlessGas(pixels, N, N);
  const res = new Float32Array(P * 3), rl = new Float32Array(P);
  for (let p = 0; p < P; p++) {
    for (let c = 0; c < 3; c++) res[p * 3 + c] = Math.max(0, pixels[p * 4 + c] - starless[p * 4 + c]) / 255;
    rl[p] = 0.3 * res[p * 3] + 0.5 * res[p * 3 + 1] + 0.2 * res[p * 3 + 2];
  }
  const box = (p: number, h: number) => {
    let sum = 0;
    for (let dj = -h; dj <= h; dj++) for (let di = -h; di <= h; di++) sum += rl[p + dj * N + di];
    return sum;
  };
  const gas = Uint8ClampedArray.from(pixels);
  const stars: Star[] = [];
  for (let j = 4; j < N - 4; j++) {
    for (let i = 4; i < N - 4; i++) {
      const p = j * N + i;
      if (rl[p] < 0.08 || keep[p] <= 0) continue;
      let peak = true;
      for (let dj = -1; dj <= 1 && peak; dj++) {
        for (let di = -1; di <= 1; di++) {
          const q = p + dj * N + di;
          if (q !== p && (rl[q] > rl[p] || (rl[q] === rl[p] && q < p))) {
            peak = false;
            break;
          }
        }
      }
      if (!peak || box(p, 1) < 0.5 * box(p, 3)) continue;
      const h = rl[p] > 0.6 ? 4 : rl[p] > 0.3 ? 3 : 2;
      let r = 0, g = 0, b = 0, f = 0, sx = 0, sy = 0;
      for (let dj = -h; dj <= h; dj++) {
        for (let di = -h; di <= h; di++) {
          const q = p + dj * N + di;
          r += res[q * 3];
          g += res[q * 3 + 1];
          b += res[q * 3 + 2];
          f += rl[q];
          sx += rl[q] * xs[q];
          sy += rl[q] * ys[q];
          for (let c = 0; c < 3; c++) gas[q * 4 + c] = Math.min(gas[q * 4 + c], starless[q * 4 + c]);
        }
      }
      const k = keep[p];
      stars.push({ x: sx / f, y: sy / f, r: r * k, g: g * k, b: b * k, f: f * k });
    }
  }
  stars.sort((a, b) => b.f - a.f);
  return { stars, gas };
}

/**
 * The stars in 3D, at their places on the sky: in front of, inside and behind the nebula; a
 * planetary nebula's central star at its centre. Colours in pixel units.
 */
function placeStars(found: Star[], fit: ShapeFit, opts: PointOptions, rand: Rng): PointCloud['stars'] {
  const list = found.slice(0, opts.maxStars ?? 4000);
  // A planetary nebula's central star: the brightest near the centre of its light.
  const centre = opts.centralStar ? list.findIndex((s) => Math.hypot(s.x - fit.cx, s.y - fit.cy) < Math.max(0.03, 0.25 * Math.min(fit.a, fit.b))) : -1;
  const S = Math.min(1, Math.sqrt(fit.a * fit.b));
  const positions = new Float32Array(list.length * 3), colors = new Float32Array(list.length * 3);
  list.forEach((s, k) => {
    const pick = rand();
    // A fifth in front, a third among the gas, the rest behind (towards the far side of the Galaxy).
    const z = k === centre ? 0 : pick < 0.2 ? -(0.8 + rand() * 1.7) : pick < 0.55 ? (2 * rand() - 1) * 0.7 * S : 0.8 + rand() * 3.2;
    positions.set([s.x, s.y, z], k * 3);
    colors.set([s.r, s.g, s.b], k * 3);
  });
  return { count: list.length, positions, colors };
}
