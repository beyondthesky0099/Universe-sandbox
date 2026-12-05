import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type JwstGalaxies, type LittleRedDots, redshiftColour } from '../src/sim/jwstGalaxies';

const data = JSON.parse(readFileSync('public/data/jwst-galaxies.json', 'utf8')) as JwstGalaxies;

describe('galaxies with Webb redshifts (DJA v4.4)', () => {
  it('has the secure NIRSpec redshifts of the public deep fields', () => {
    expect(data.galaxies.length).toBeGreaterThan(18000);
    expect(data.source).toContain('CC BY 4.0');
    const field = (name: string) => data.fields.find((f) => f[0].startsWith(name))!;
    for (const name of ['GOODS-South', 'GOODS-North', 'Extended Groth Strip', 'Abell 2744', 'COSMOS']) expect(field(name)[3]).toBeGreaterThan(500);
    // Every galaxy belongs to a field, and the fields' counts add up.
    expect(data.fields.reduce((s, f) => s + f[3], 0)).toBe(data.galaxies.length);
    for (const g of data.galaxies) {
      expect(g[2]).toBeGreaterThan(0.01); // no stars
      expect(data.fields[g[3]]).toBeDefined();
    }
  });

  it('reaches JADES-GS-z14-0 in GOODS-South', () => {
    const far = data.galaxies.reduce((a, b) => (b[2] > a[2] ? b : a));
    expect(far[2]).toBeGreaterThan(14);
    // Carniani et al. 2024: RA 03h32m19.905s, Dec −27°51′20.27″.
    expect(far[0]).toBeCloseTo(53.0829, 1);
    expect(far[1]).toBeCloseTo(-27.8890, 1);
    expect(data.fields[far[3]][0]).toContain('GOODS-South');
  });

  it('colours by redshift, blue nearby and red far away', () => {
    const [r0, , b0] = redshiftColour(0.2);
    const [r1, , b1] = redshiftColour(12);
    expect(b0).toBeGreaterThan(r0 * 0.8);
    expect(r1).toBeGreaterThan(b1);
  });
});

describe('Webb exoplanet atmospheres', () => {
  it('names planets that are in the NASA catalogue, each with its paper', async () => {
    const { WEBB_ATMOSPHERES } = await import('../src/sim/jwstAtmospheres');
    const cat = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8')) as { systems: [string, ...unknown[]][] };
    const names = new Set(cat.systems.flatMap((h) => (h[9] as [string][]).map((p) => `${h[0]} ${p[0]}`)));
    const entries = Object.entries(WEBB_ATMOSPHERES);
    expect(entries.length).toBeGreaterThanOrEqual(15);
    for (const [name, a] of entries) {
      expect(names.has(name), name).toBe(true);
      expect(a.ref).toMatch(/20(2[2-9])/);
      expect(a.found.length).toBeGreaterThan(2);
    }
    expect(WEBB_ATMOSPHERES['WASP-39 b'].found).toContain('CO₂');
  });
});

describe('little red dots (Kocevski et al. 2024)', () => {
  const lrd = JSON.parse(readFileSync('public/data/little-red-dots.json', 'utf8')) as LittleRedDots;
  it('has the 341 of Table 3, in Webb deep fields that have spectra too', () => {
    expect(lrd.dots.length).toBe(341);
    expect(lrd.dots.filter((d) => d[4] === 1).length).toBe(39);
    const DEG = Math.PI / 180;
    const sep = (ra1: number, d1: number, ra2: number, d2: number) =>
      Math.acos(Math.min(1, Math.sin(d1 * DEG) * Math.sin(d2 * DEG) + Math.cos(d1 * DEG) * Math.cos(d2 * DEG) * Math.cos((ra1 - ra2) * DEG))) / DEG;
    for (const [name, ra, dec, z, , mag] of lrd.dots) {
      expect(z).toBeGreaterThan(2);
      expect(z).toBeLessThan(12.5);
      expect(mag).toBeGreaterThan(18);
      // Each lies within a degree of one of the Webb fields with NIRSpec redshifts.
      expect(data.fields.some((f) => sep(ra, dec, f[1], f[2]) < 1), name).toBe(true);
    }
  });
});

describe('the Pillars of Creation close-up', () => {
  it('sits inside the Eagle Nebula photograph, with Webb footprint inside its square', () => {
    const index = JSON.parse(readFileSync('public/data/nebula-images.json', 'utf8')) as { images: { name: string; inset?: { rect: number[]; cover: number[]; credit: string } }[] };
    const eagle = index.images.find((e) => e.name === 'Eagle Nebula (M16)' && e.inset)!;
    const { rect, cover, credit } = eagle.inset!;
    expect(credit).toContain('STScI');
    expect(rect[0]).toBeGreaterThan(0);
    expect(rect[0] + rect[2]).toBeLessThan(1);
    expect(rect[1] + rect[3]).toBeLessThan(1);
    const [cx, cy, ax, ay, bx, by] = cover;
    expect(Math.abs(cx - 0.5)).toBeLessThan(0.1);
    expect(Math.abs(cy - 0.5)).toBeLessThan(0.1);
    // A rectangle (perpendicular half-axes), its longer side the square's width.
    expect(Math.abs(ax * bx + ay * by)).toBeLessThan(1e-3);
    expect(Math.max(Math.hypot(ax, ay), Math.hypot(bx, by))).toBeCloseTo(0.5, 1);
  });
});
