import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equatorialToGalactic } from '../src/procgen/galaxy';
import { equatorialToEcliptic } from '../src/sim/rubinAlerts';
import { offsetPoint, romanAsMapPhoto, romanSkyFrame, type RomanPhoto, type RomanPhotoSet } from '../src/sim/romanPhotos';
import { romanEntries } from '../src/ui/searchSources';

const set: RomanPhotoSet = JSON.parse(readFileSync(new URL('../public/data/roman-photos.json', import.meta.url), 'utf8'));
const named: [string, number, number][] = JSON.parse(readFileSync(new URL('../public/data/galaxies-named.json', import.meta.url), 'utf8')).galaxies;
const byName = (name: string) => set.photos.find((p) => p.name === name)!;

/** Angle between two sky positions (degrees). */
function sep(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const D = Math.PI / 180;
  const c = Math.sin(dec1 * D) * Math.sin(dec2 * D) + Math.cos(dec1 * D) * Math.cos(dec2 * D) * Math.cos((ra1 - ra2) * D);
  return Math.acos(Math.min(1, c)) / D;
}

describe("Roman's first pictures", () => {
  it('has each picture, credited and well matched to 2MASS', () => {
    expect(set.photos.length).toBeGreaterThanOrEqual(4);
    for (const p of set.photos) {
      expect(existsSync(new URL(`../public/data/roman/${p.slug}.jpg`, import.meta.url)), p.slug).toBe(true);
      expect(p.credit).toMatch(/^NASA/);
      expect(p.stars).toBeGreaterThanOrEqual(100);
      // A picture wider than tall, as NASA's are (16:9).
      expect(p.w / p.h).toBeCloseTo(2512 / 1413, 1);
      expect(p.w).toBeGreaterThan(0.2);
      expect(p.w).toBeLessThan(5);
      expect(p.local || p.at !== null || p.z !== undefined).toBe(true);
    }
  });

  it('places the pictures on their targets', () => {
    // NGC 1316 (Fornax A) and the Orion Nebula's Trapezium (θ¹ Ori C), J2000.
    const fornax = byName('Fornax A');
    expect(sep(fornax.ra, fornax.dec, 50.6738, -37.2083)).toBeLessThan(0.1);
    const orion = byName('Orion Nebula');
    expect(sep(orion.ra, orion.dec, 83.8186, -5.3897)).toBeLessThan(0.4);
    // The galaxies it is laid in at are inside the picture.
    for (const name of fornax.dims) {
      const g = named.find((x) => x[0] === name);
      expect(g, name).toBeDefined();
      const [l, b] = equatorialToGalactic(fornax.ra, fornax.dec);
      const dl = (((g![1] - l + 540) % 360) - 180) * Math.cos((b * Math.PI) / 180);
      expect(Math.hypot(dl, g![2] - b)).toBeLessThan(fornax.w / 2);
    }
  });

  it('offsets a point along a position angle', () => {
    const [ra1, dec1] = offsetPoint(10, 0, 0, 1);
    expect(ra1).toBeCloseTo(10, 6);
    expect(dec1).toBeCloseTo(1, 6);
    const [ra2, dec2] = offsetPoint(10, 0, 90, 1);
    expect(ra2).toBeCloseTo(11, 6);
    expect(dec2).toBeCloseTo(0, 6);
    const [ra3, dec3] = offsetPoint(200, 60, 45, 0.5);
    expect(sep(200, 60, ra3, dec3)).toBeCloseTo(0.5, 6);
    expect(ra3).toBeGreaterThan(200);
    expect(dec3).toBeGreaterThan(60);
  });

  it('pins each picture to the sky with its top edge where the match put it', () => {
    const p: RomanPhoto = { ...byName('Fornax A'), pa: 0 };
    const f = romanSkyFrame(p);
    const v = equatorialToEcliptic(p.ra, p.dec);
    f.v.forEach((x, i) => expect(x).toBeCloseTo(v[i], 9));
    // pa 0: up is north.
    const north = equatorialToEcliptic(p.ra, p.dec + 0.01);
    const n = north.map((x, i) => x - v[i]);
    const cos = (f.up[0] * n[0] + f.up[1] * n[1] + f.up[2] * n[2]) / (Math.hypot(...f.up) * Math.hypot(...n));
    expect(cos).toBeGreaterThan(0.9999);
    expect(f.aspect).toBeCloseTo(p.h / p.w, 9);
  });

  it('lays the galaxies into the Universe map and turns to the rest in the sky', () => {
    const fornax = romanAsMapPhoto(byName('Fornax A'));
    expect(fornax.by).toBe('Roman');
    expect(fornax.src).toBe('roman/fornax-a.jpg');
    expect(fornax.at).toBe('NGC1316');
    expect(fornax.h).toBeLessThan(fornax.fov);
    const entries = romanEntries(set.photos);
    expect(entries.find((e) => e.name === 'Fornax A')?.action.type).toBe('galaxy');
    expect(entries.find((e) => e.name === 'Orion Nebula (Roman)')?.action.type).toBe('sky');
  });
});
