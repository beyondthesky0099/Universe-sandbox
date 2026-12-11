import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { comovingDistance } from '../src/sim/cosmology';
import { euclidWidth, type EuclidPhotoSet } from '../src/sim/euclidPhotos';
import { euclidEntries } from '../src/ui/searchSources';

const set: EuclidPhotoSet = JSON.parse(readFileSync(new URL('../public/data/euclid-photos.json', import.meta.url), 'utf8'));
const local: { name: string; l: number; b: number; d: number }[] = JSON.parse(readFileSync(new URL('../public/data/galaxies-local.json', import.meta.url), 'utf8')).galaxies;
const named: [string, number, number][] = JSON.parse(readFileSync(new URL('../public/data/galaxies-named.json', import.meta.url), 'utf8')).galaxies;

describe("Euclid's pictures", () => {
  it('has each picture, credited, under a licence that allows it', () => {
    expect(set.photos.length).toBeGreaterThanOrEqual(10);
    expect(set.credit).toMatch(/CC BY-SA 3\.0 IGO/);
    for (const p of set.photos) {
      expect(existsSync(new URL(`../public/data/euclid/${p.slug}.jpg`, import.meta.url))).toBe(true);
      expect(p.fov).toBeGreaterThan(0.005);
      expect(p.fov).toBeLessThan(1);
      expect(p.at !== null || p.z !== undefined).toBe(true);
    }
  });

  it('centres each galaxy picture on its galaxy', () => {
    const where = new Map<string, number[]>([...local.map((g): [string, number[]] => [g.name, [g.l, g.b]]), ...named.map((g): [string, number[]] => [g[0], [g[1], g[2]]])]);
    for (const p of set.photos) {
      for (const name of p.dims) {
        const g = where.get(name);
        expect(g, name).toBeDefined();
        // Within the picture (galactic degrees; cos b for longitude).
        const dl = (((g![0] - p.l + 540) % 360) - 180) * Math.cos((p.b * Math.PI) / 180);
        expect(Math.hypot(dl, g![1] - p.b), `${p.name}: ${name}`).toBeLessThan(p.fov * 0.45);
      }
    }
  });

  it('has the Einstein ring and a lensing cluster, and finds them in search', () => {
    const ring = set.photos.find((p) => /Einstein ring/.test(p.name))!;
    expect(ring.at).toBe('NGC6505');
    const a2390 = set.photos.find((p) => p.name === 'Abell 2390')!;
    expect(a2390.z).toBeCloseTo(0.228, 3);
    // 0.08° at its distance is about 1.3 Mpc (comoving), the cluster's core.
    expect(euclidWidth(a2390, comovingDistance(a2390.z!))).toBeGreaterThan(1);
    const entries = euclidEntries(set.photos);
    expect(entries.find((e) => e.name === 'Abell 2390')?.action.type).toBe('cosmos');
    expect(entries.find((e) => e.name === ring.name)?.aliases).toContain('Einstein ring');
    expect(entries.find((e) => e.name === 'Dorado Group')?.aliases).toEqual(['NGC 1549', 'NGC 1553']);
  });
});
