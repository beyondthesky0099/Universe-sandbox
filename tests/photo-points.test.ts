import { describe, expect, it } from 'vitest';
import { BIPOLAR_ELONGATION, fitShape, makePointCloud, peel } from '../src/render/photoPoints';

/** A square RGBA picture from a brightness function of local (x, y), x right and y up in −1…1. */
function picture(N: number, f: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const px = new Uint8ClampedArray(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const [r, g, b] = f((2 * (i + 0.5)) / N - 1, 1 - (2 * (j + 0.5)) / N);
      px.set([r * 255, g * 255, b * 255, 255], (j * N + i) * 4);
    }
  }
  return px;
}

/** A limb-brightened ring: a hollow shell of radius 0.5 seen in projection. */
const ring = (x: number, y: number): [number, number, number] => {
  const r = Math.hypot(x, y);
  const v = r < 0.5 ? 0.25 / Math.sqrt(Math.max(0.02, 1 - (r / 0.5) ** 2)) : 0;
  return [Math.min(1, v * 0.8), Math.min(1, v), Math.min(1, v * 0.9)];
};

describe('Nebula point clouds (photoPoints)', () => {
  it('onion peeling finds a uniform sphere uniform, and a projected shell hollow', () => {
    const K = 32, dr = 1 / K;
    // A uniform sphere of radius 1: brightness ∝ chord length 2√(1 − ρ²).
    const uniform = Float64Array.from({ length: K }, (_, i) => 2 * Math.sqrt(1 - ((i + 0.5) * dr) ** 2));
    const cdfU = peel(uniform, dr);
    // Seen through the centre, light comes from every shell in proportion to its thickness.
    const half = cdfU.slice(0, K).findIndex((c) => c >= 0.5);
    expect(half).toBeGreaterThan(K * 0.35);
    expect(half).toBeLessThan(K * 0.65);
    // A thin shell at 0.8–0.9: seen through the centre, all its light comes from there.
    const shell = Float64Array.from({ length: K }, (_, i) => {
      const rho = (i + 0.5) * dr;
      const chord = (r: number) => (r > rho ? 2 * Math.sqrt(r * r - rho * rho) : 0);
      return chord(0.9) - chord(0.8);
    });
    const cdfS = peel(shell, dr);
    expect(cdfS[Math.floor(0.75 * K)]).toBeLessThan(0.1);
    expect(cdfS[K - 1]).toBeCloseTo(1, 5);
  });

  it('keeps the picture’s light and the point budget', () => {
    const N = 128;
    const px = picture(N, ring);
    const cloud = makePointCloud(px, N, { model: 'shell', budget: 50_000, seed: 1 });
    expect(Math.abs(cloud.count - 50_000)).toBeLessThan(500);
    // The points' light, summed, is the picture's (above its sky, inside the soft edge).
    let points = 0;
    for (let k = 0; k < cloud.count; k++) points += 0.3 * cloud.colors[k * 4] + 0.5 * cloud.colors[k * 4 + 1] + 0.2 * cloud.colors[k * 4 + 2];
    points *= cloud.colorScale / 255;
    let pic = 0;
    for (let p = 0; p < N * N; p++) pic += (0.3 * px[p * 4] + 0.5 * px[p * 4 + 1] + 0.2 * px[p * 4 + 2]) / 255;
    expect(points / pic).toBeGreaterThan(0.85);
    expect(points / pic).toBeLessThan(1.1);
  });

  it('puts a ring’s light on a hollow shell, in front and behind', () => {
    const N = 128;
    const cloud = makePointCloud(picture(N, ring), N, { model: 'shell', budget: 40_000, seed: 2 });
    expect(cloud.model).toBe('shell');
    expect(cloud.fit.a / cloud.fit.b).toBeLessThan(1.1);
    let inner = 0, innerDeep = 0, front = 0;
    for (let k = 0; k < cloud.count; k++) {
      const [x, y, z] = [cloud.positions[k * 3], cloud.positions[k * 3 + 1], cloud.positions[k * 3 + 2]];
      // Every point lies near a shell of radius 0.5 (in 3D, not just on the sky).
      expect(Math.hypot(x, y, z)).toBeLessThan(0.62);
      if (z < 0) front++;
      if (Math.hypot(x, y) < 0.2) {
        inner++;
        if (Math.abs(z) > 0.3) innerDeep++;
      }
    }
    // Seen through the middle, the light comes from the shell's front and back walls.
    expect(innerDeep / inner).toBeGreaterThan(0.8);
    expect(front / cloud.count).toBeGreaterThan(0.45);
    expect(front / cloud.count).toBeLessThan(0.55);
  });

  it('turns a long shell into two lobes along its axis', () => {
    const N = 128;
    // Two lobes along a line 30° above the x axis.
    const t = Math.PI / 6;
    const lobes = (x: number, y: number): [number, number, number] => {
      const u = x * Math.cos(t) + y * Math.sin(t), v = -x * Math.sin(t) + y * Math.cos(t);
      const w = 0.08 + 0.25 * Math.abs(u);
      const lit = Math.abs(u) < 0.75 && Math.abs(v) < w ? 0.6 : 0;
      return [lit, lit * 0.5, lit * 0.6];
    };
    const cloud = makePointCloud(picture(N, lobes), N, { model: 'shell', budget: 30_000, seed: 3 });
    expect(cloud.fit.a / cloud.fit.b).toBeGreaterThan(BIPOLAR_ELONGATION);
    expect(cloud.model).toBe('bipolar');
    expect(Math.abs(cloud.fit.angle - t)).toBeLessThan(0.05);
    // Round in cross-section: as deep as it is wide at each point along the axis.
    let z2 = 0, v2 = 0;
    for (let k = 0; k < cloud.count; k++) {
      const x = cloud.positions[k * 3], y = cloud.positions[k * 3 + 1];
      v2 += (-x * Math.sin(t) + y * Math.cos(t)) ** 2;
      z2 += cloud.positions[k * 3 + 2] ** 2;
    }
    expect(Math.sqrt(z2 / v2)).toBeGreaterThan(0.6);
    expect(Math.sqrt(z2 / v2)).toBeLessThan(1.6);
  });

  it('measures a picture’s shape from its light', () => {
    const N = 96;
    const xs = new Float32Array(N * N), ys = new Float32Array(N * N), light = new Float32Array(N * N);
    for (let p = 0; p < N * N; p++) {
      xs[p] = (2 * ((p % N) + 0.5)) / N - 1;
      ys[p] = 1 - (2 * (Math.floor(p / N) + 0.5)) / N;
      // An ellipse 0.6 × 0.3, long axis vertical, centred at (0.1, −0.2).
      light[p] = ((xs[p] - 0.1) / 0.3) ** 2 + ((ys[p] + 0.2) / 0.6) ** 2 < 1 ? 1 : 0;
    }
    const fit = fitShape(light, xs, ys);
    expect(fit.cx).toBeCloseTo(0.1, 1);
    expect(fit.cy).toBeCloseTo(-0.2, 1);
    expect(Math.abs(Math.cos(fit.angle))).toBeLessThan(0.05);
    expect(fit.a / fit.b).toBeGreaterThan(1.8);
    expect(fit.a).toBeGreaterThan(0.5);
    expect(fit.a).toBeLessThan(0.7);
  });

  it('takes compact stars (not filaments) out of the gas, keeping their light; a planetary nebula’s at its centre', () => {
    const N = 128;
    const dots = [[0, 0], [0.3, 0.2], [-0.7, -0.2], [0.2, -0.65]];
    const px = picture(N, (x, y) => {
      const [r, g, b] = ring(x, y);
      const star = dots.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 0.012) ? 0.9 : 0;
      return [Math.min(1, r * 0.5 + star), Math.min(1, g * 0.5 + star), Math.min(1, b * 0.5 + star)];
    });
    const cloud = makePointCloud(px, N, { model: 'shell', budget: 20_000, seed: 4, centralStar: true });
    expect(cloud.stars.count).toBe(dots.length);
    for (const [sx, sy] of dots) {
      let best = Infinity, at = -1;
      for (let k = 0; k < cloud.stars.count; k++) {
        const d = Math.hypot(cloud.stars.positions[k * 3] - sx, cloud.stars.positions[k * 3 + 1] - sy);
        if (d < best) [best, at] = [d, k];
      }
      expect(best).toBeLessThan(2 / N);
      // Each keeps its light: a dot about 1.5 pixels across, 0.9 above the gas.
      expect(cloud.stars.colors[at * 3 + 1]).toBeGreaterThan(0.8);
      if (sx === 0 && sy === 0) expect(cloud.stars.positions[at * 3 + 2]).toBe(0);
    }
  });

  it('maps a close-up into its square of the parent picture', () => {
    const N = 64;
    const rect: [number, number, number, number] = [0.5, 0.25, 0.25, 0.25];
    const cover: [number, number, number, number, number, number] = [0.5, 0.5, 0.4, 0, 0, 0.4];
    const cloud = makePointCloud(picture(N, () => [0.5, 0.5, 0.5]), N, { model: 'cloud', budget: 5000, seed: 5, frame: { rect, cover }, fit: { cx: 0, cy: 0, angle: 0, a: 0.8, b: 0.8 } });
    expect(cloud.count).toBeGreaterThan(4000);
    expect(cloud.stars.count).toBe(0);
    expect(cloud.pixel).toBeCloseTo((2 * 0.25) / N, 6);
    for (let k = 0; k < cloud.count; k++) {
      // Within the footprint: 0.4 of the square's half-width each way from its centre.
      const u = (cloud.positions[k * 3] * 0.5 + 0.5 - rect[0]) / rect[2], v = (cloud.positions[k * 3 + 1] * 0.5 + 0.5 - rect[1]) / rect[3];
      expect(Math.abs(u - 0.5)).toBeLessThan(0.41);
      expect(Math.abs(v - 0.5)).toBeLessThan(0.41);
    }
  });
});
