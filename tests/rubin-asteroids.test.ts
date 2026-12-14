import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diameterRangeKm, NEO_CLASSES, notableRubin, rubinDiscoveryDate, rubinSmallBody, type RubinAsteroids } from '../src/sim/rubinAsteroids';
import { loadRubinAsteroidsScene } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { smallBodyState } from '../src/sim/solarSystemData';

const data: RubinAsteroids = JSON.parse(readFileSync(new URL('../public/data/rubin-asteroids.json', import.meta.url), 'utf8'));

describe("Rubin's discoveries (MPC X05 + JPL orbits)", () => {
  it('bundles over 20,000 objects with sane, bound orbits, by discovery date', () => {
    expect(data.bodies.length).toBeGreaterThan(20000);
    expect(data.discoveries).toBeGreaterThanOrEqual(data.bodies.length);
    expect(new Set(data.bodies.map((b) => b[0])).size).toBe(data.bodies.length);
    for (let k = 1; k < data.bodies.length; k++) expect(data.bodies[k][10]).toBeGreaterThanOrEqual(data.bodies[k - 1][10]);
    for (const b of data.bodies) {
      expect(b[1]).toBeGreaterThan(0.5);
      expect(b[2]).toBeGreaterThanOrEqual(0);
      expect(b[2]).toBeLessThan(1);
    }
    // Rubin's survey cameras started in 2024; the bundled export runs to its last credited discovery.
    expect(rubinDiscoveryDate(data.bodies[0]) >= '2024-11-01').toBe(true);
    expect(rubinDiscoveryDate(data.bodies.at(-1)!)).toBe(data.asOf);
    const cls = (c: string) => data.bodies.filter((b) => data.classes[b[8]] === c).length;
    expect(cls('MBA')).toBeGreaterThan(10000);
    expect(cls('TNO')).toBeGreaterThan(1000);
    expect(data.bodies.filter((b) => NEO_CLASSES.has(data.classes[b[8]])).length).toBeGreaterThan(30);
  });

  it('includes 2025 MN45 in the main belt', () => {
    const r = data.bodies.find((b) => b[0] === '2025 MN45')!;
    expect(data.classes[r[8]]).toBe('MBA');
    const s = smallBodyState(rubinSmallBody(r, data.classes), r[7]);
    const d = Math.hypot(...s.pos);
    expect(d).toBeGreaterThan(r[1] * (1 - r[2]) - 1e-6);
    expect(d).toBeLessThan(r[1] * (1 + r[2]) + 1e-6);
  });

  it('sizes from H: H 18 is roughly a kilometre', () => {
    const [lo, hi] = diameterRangeKm(18);
    expect(lo).toBeGreaterThan(0.5);
    expect(hi).toBeLessThan(2.5);
  });

  it('builds a scene with the notable ones named and the rest as particles', () => {
    const sim = new Simulation(50000);
    const setup = loadRubinAsteroidsScene(sim, data, new Date('2026-12-11T00:00:00Z'));
    const notable = new Set(notableRubin(data).map(([i]) => data.bodies[i][0]));
    for (const name of notable) expect(sim.bodies.some((b) => b.name === name)).toBe(true);
    expect(sim.particles.count).toBe(data.bodies.length - notable.size);
    expect(setup.tip).toMatch(/Rubin/);
  });
});
