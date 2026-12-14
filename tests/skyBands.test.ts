import { existsSync, readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import type { SkyBands } from '../src/sim/skyBands';

const data = JSON.parse(readFileSync('public/data/sky-bands.json', 'utf8')) as SkyBands;
const maps = new Map<string, { width: number; height: number; data: Uint8Array }>();
function map(key: string) {
  if (!maps.has(key)) maps.set(key, jpeg.decode(readFileSync(`public/${data.bands.find((b) => b.key === key)!.file}`), { useTArray: true }));
  return maps.get(key)!;
}
/** Mean brightness (0–255) within `r` degrees of galactic (l, b): u = l / 360°, b = +90° at the top. */
function brightness(key: string, l: number, b: number, r = 1.5): number {
  const m = map(key);
  let s = 0, n = 0;
  for (let db = -r; db <= r; db += 0.25)
    for (let dl = -r; dl <= r; dl += 0.25) {
      const x = Math.floor((((l + dl / Math.cos(((b + db) * Math.PI) / 180) + 360) % 360) / 360) * m.width);
      const y = Math.floor(((90 - (b + db)) / 180) * m.height);
      const i = (y * m.width + x) * 4;
      s += (m.data[i] + m.data[i + 1] + m.data[i + 2]) / 3;
      n++;
    }
  return s / n;
}

describe('the sky in other wavelengths', () => {
  it('has a survey for each part of the spectrum, from radio to gamma rays, each credited', () => {
    expect(data.bands.map((b) => b.key)).toEqual(['radio', 'hydrogen', 'microwave', 'co', 'farir', 'midir', 'nearir', 'halpha', 'uv', 'xray', 'xray-erosita', 'gamma']);
    for (const b of data.bands) {
      expect(existsSync(`public/${b.file}`), b.file).toBe(true);
      expect(b.credit.length).toBeGreaterThan(20);
      expect(b.what.length).toBeGreaterThan(40);
      const m = map(b.key);
      expect([m.width, m.height]).toEqual([2048, 1024]);
    }
  });

  it('puts the Galaxy where it is: the plane bright, the poles dark', () => {
    for (const key of ['radio', 'hydrogen', 'farir', 'midir', 'nearir', 'gamma']) {
      const plane = (brightness(key, 30, 0) + brightness(key, 330, 0)) / 2;
      expect(plane, key).toBeGreaterThan(3 * Math.max(brightness(key, 0, 85), brightness(key, 0, -85)));
    }
  });

  it('puts known sources where they are', () => {
    // The Large Magellanic Cloud (l 280.5°, b −32.9°) in hydrogen and starlight, against the sky beside it.
    for (const key of ['hydrogen', 'nearir', 'farir']) expect(brightness(key, 280.5, -32.9, 1), key).toBeGreaterThan(2 * brightness(key, 280.5, -45, 1));
    // Vela's supernova remnant (l 263.9°, b −3.3°) in X-rays, against the same latitude across the sky.
    expect(brightness('xray', 263.9, -3.3, 2)).toBeGreaterThan(1.5 * brightness('xray', 83.9, -3.3, 2));
    // eROSITA: Vela bright, and nothing in the half of the sky that isn't public (l 0–180°).
    expect(brightness('xray-erosita', 263.9, -3.3, 2)).toBeGreaterThan(2 * brightness('xray-erosita', 300, -60, 2));
    expect(brightness('xray-erosita', 90, 30, 5)).toBeLessThan(2);
    // Orion's HII regions in Hα (M42 at l 209.0°, b −19.4°), against the same latitude opposite.
    expect(brightness('halpha', 209.0, -19.4, 1)).toBeGreaterThan(3 * brightness('halpha', 29.0, -19.4, 1));
  });
});
