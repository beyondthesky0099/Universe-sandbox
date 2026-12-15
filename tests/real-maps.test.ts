import { existsSync, readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import { REAL_MAPS, sized, useSmallMaps } from '../src/render/realMaps';
import { REAL_COLORS } from '../src/sim/solarSystemData';

const dir = new URL('../public/textures/', import.meta.url);

/** Width and height of a baseline or progressive JPEG, from its SOF marker. */
function jpegSize(file: string): [number, number] {
  const b = readFileSync(new URL(file, dir));
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error(`${file}: no SOF marker`);
}

describe('real surface maps', () => {
  it('every map, relief map and phone copy exists, at the right size', () => {
    for (const [name, m] of Object.entries(REAL_MAPS)) {
      for (const f of [m.map, m.clouds, m.night, m.normal]) {
        if (!f) continue;
        expect(existsSync(new URL(f, dir)), `${name}: ${f}`).toBe(true);
        const [w, h] = jpegSize(f);
        expect(w, f).toBe(2 * h);
        if (m.hd) {
          expect(w, f).toBe(4096);
          const small = f.replace(/\.jpg$/, '-2k.jpg');
          expect(existsSync(new URL(small, dir)), small).toBe(true);
          expect(jpegSize(small)).toEqual([2048, 1024]);
        }
      }
    }
  });

  it('greyscale maps have a real colour to tint them with', () => {
    for (const [name, m] of Object.entries(REAL_MAPS)) if (m.grey) expect(REAL_COLORS[name], name).toBeDefined();
  });

  it('every map is credited', () => {
    const credits = readFileSync(new URL('CREDITS.md', dir), 'utf8');
    for (const m of Object.values(REAL_MAPS)) for (const f of [m.map, m.normal]) if (f) expect(credits, f).toContain(f);
  });

  it('phones get the 2048-wide copies of the big maps only', () => {
    useSmallMaps(true);
    expect(sized('moon.jpg', true)).toBe('moon-2k.jpg');
    expect(sized('earth.jpg', false)).toBe('earth.jpg');
    useSmallMaps(false);
    expect(sized('moon-normal.jpg', true)).toBe('moon-normal.jpg');
  });

  it('relief maps hold normals that mostly point up, with the relief in them', () => {
    for (const m of Object.values(REAL_MAPS)) {
      if (!m.normal) continue;
      const img = jpeg.decode(readFileSync(new URL(m.normal.replace(/\.jpg$/, '-2k.jpg'), dir)), { useTArray: true });
      let sumZ = 0, sumTilt = 0, bad = 0;
      const n = img.width * img.height;
      for (let i = 0; i < n; i++) {
        const x = img.data[i * 4] / 127.5 - 1, y = img.data[i * 4 + 1] / 127.5 - 1, z = img.data[i * 4 + 2] / 127.5 - 1;
        const len = Math.hypot(x, y, z);
        // JPEG nudges lengths on the steepest slopes; three.js renormalises, so only the direction matters.
        if (Math.abs(len - 1) > 0.3 || z <= 0.05) bad++;
        sumZ += z;
        sumTilt += Math.hypot(x, y);
      }
      expect(bad / n, m.normal).toBeLessThan(0.001);
      expect(sumZ / n, m.normal).toBeGreaterThan(0.9);
      // Not flat: craters and slopes tilt the normals by a few degrees on average.
      expect(sumTilt / n, m.normal).toBeGreaterThan(0.01);
    }
  });
});
