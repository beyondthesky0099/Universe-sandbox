import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isRealMoon, parseSolarData, relativeState, type SolarData } from '../src/sim/solarSystemData';
import { loadMoonSystem } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { SearchIndex } from '../src/ui/search';
import { moonEntries, moonGroup, moonSize } from '../src/ui/searchSources';
import { wikipediaUrl } from '../src/sim/planetFacts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const solar = read('solar-system.json');
const moonsFile = read('moons.json');
const data: SolarData = parseSolarData(solar, read('small-bodies.json'), read('saturn-rings.json'), undefined, undefined, moonsFile);
const moonsOf = (planet: string) => data.bodies.filter((b) => b.kind === 'moon' && b.parent === planet);
const KM_PER_AU = 149597870.7;

describe('every known moon (scripts/build-moons.mjs)', () => {
  it('has every moon JPL Horizons lists, once', () => {
    // Horizons on 2026-12-04: 1 + 2 + 115 + 292 + 29 + 16 + 5 = 460.
    const counts = Object.fromEntries(['Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].map((p) => [p, moonsOf(p).length]));
    expect(counts).toEqual({ Earth: 1, Mars: 2, Jupiter: 115, Saturn: 292, Uranus: 29, Neptune: 16, Pluto: 5 });
    const names = data.bodies.map((b) => b.name);
    expect(new Set(names).size).toBe(names.length);
    // The large moons keep their full records from solar-system.json.
    expect(data.byName.get('Titan')!.radiusKm).toBeCloseTo(2575, -1);
  });

  it('gives every moon a bound orbit and a size', () => {
    for (const m of moonsFile.bodies as SolarData['bodies']) {
      expect(m.elements.e, m.name).toBeLessThan(1);
      expect(m.elements.a, m.name).toBeGreaterThan(0);
      if (m.radiusKm) expect(m.mass, m.name).toBeGreaterThan(0);
    }
    const unsized = (moonsFile.bodies as SolarData['bodies']).filter((m) => !m.radiusKm).map((m) => m.name);
    expect(unsized.length).toBeLessThanOrEqual(2);
  });

  it('matches published orbits and sizes', () => {
    const km = (name: string) => data.byName.get(name)!.elements.a * KM_PER_AU;
    // JPL mean elements (ssd.jpl.nasa.gov/sats/elem): Pan 133,584 km; Himalia 11.46 million km;
    // Kerberos 57,783 km. Horizons' osculating elements of an inner moon include the planet's
    // oblateness, so Pan's fitted a sits ~0.5% above JPL's mean value.
    expect(Math.abs(km('Pan') / 133584 - 1)).toBeLessThan(0.01);
    expect(km('Himalia') / 11.46e6).toBeCloseTo(1, 1);
    expect(km('Kerberos') / 57783).toBeCloseTo(1, 1);
    // Himalia's period: 250.6 days.
    expect(360 / data.byName.get('Himalia')!.elements.n).toBeCloseTo(250.6, -1);
    // Measured sizes come from JPL's physical-parameters table, not estimates.
    expect(data.byName.get('Pan')!.radiusKm).toBeCloseTo(14, 0);
    expect(data.byName.get('Pan')!.radiusEstimated).toBeUndefined();
    expect(data.byName.get('Himalia')!.radiusKm).toBeGreaterThan(60);
    // Most of Saturn's small outer moons orbit backwards (inclination over 90°).
    const outer = moonsOf('Saturn').filter((m) => m.elements.a > 0.07);
    expect(outer.length).toBeGreaterThan(240);
    expect(outer.filter((m) => m.elements.i > 90).length / outer.length).toBeGreaterThan(0.7);
    // The unresolved ones carry sizes estimated from brightness, and say so.
    const s = data.byName.get('S/2023 S 60')!;
    expect(s.radiusEstimated).toBe(true);
    expect(s.radiusKm).toBeGreaterThan(0.5);
    expect(s.radiusKm).toBeLessThan(5);
  });

  it('places the moons where Horizons has them', () => {
    // Mean elements at the epoch put each moon within a few percent of its orbit's size of the
    // Horizons osculating position.
    for (const name of ['Pan', 'Himalia', 'S/2023 S 60', 'Kerberos']) {
      const b = data.byName.get(name)!;
      const s = relativeState(b, b.elements.epochJd);
      const r = Math.hypot(...s.pos);
      expect(r / b.elements.a, name).toBeGreaterThan(1 - b.elements.e - 0.05);
      expect(r / b.elements.a, name).toBeLessThan(1 + b.elements.e + 0.05);
    }
  });
});

describe('moon systems with every moon', () => {
  for (const planet of ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']) {
    it(`keeps all of ${planet}'s moons on their orbits`, () => {
      const sim = new Simulation();
      const setup = loadMoonSystem(sim, planet, new Date('2026-11-01T00:00:00Z'), data);
      const moons = moonsOf(planet);
      expect(sim.bodies.length).toBe(moons.length + 2); // + the planet and the Sun
      expect(setup.tip).toContain(`all ${moons.length} of its known moons`);
      const p = sim.bodies.find((b) => b.name === planet)!;
      // Ten orbits of the innermost moon (setup.timeScale is a sixth of its period).
      sim.advance(setup.timeScale * 60, 1e7, 1e9);
      expect(sim.bodies.length).toBe(moons.length + 2);
      for (const m of moons) {
        const b = sim.bodies.find((x) => x.name === m.name)!;
        const r = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
        expect(r, m.name).toBeGreaterThan(m.elements.a * (1 - m.elements.e) * 0.8);
        expect(r, m.name).toBeLessThan(m.elements.a * (1 + m.elements.e) * 1.25);
      }
    }, 120000);
  }
});

describe('finding moons', () => {
  const index = new SearchIndex();
  index.add(moonEntries(data.bodies.filter((b) => b.kind === 'moon')));

  it('finds any moon by name or designation and opens its planet system', () => {
    const himalia = index.search('himalia')[0];
    expect(himalia.name).toBe('Himalia');
    expect(himalia.kind).toBe('Moon of Jupiter');
    expect(himalia.action).toEqual({ type: 'preset', id: 'jupiter-moons', focus: 'Himalia' });
    expect(index.search('S/2023 S 60')[0].name).toBe('S/2023 S 60');
    expect(index.search('s2023s60')[0].name).toBe('S/2023 S 60');
    // A named moon is also found by its old provisional designation.
    const eupheme = data.byName.get('Eupheme')!;
    expect(eupheme.designation).toBe('S/2003 J 3');
    expect(index.search('S/2003 J 3')[0].name).toBe('Eupheme');
    expect(index.search('kerberos')[0].action).toEqual({ type: 'preset', id: 'pluto-charon', focus: 'Kerberos' });
  });

  it('lists a planet’s moons, big ones first', () => {
    const list = index.search('moons of saturn', 40);
    expect(list.length).toBe(40);
    expect(list.every((e) => e.kind === 'Moon of Saturn')).toBe(true);
    expect(list[0].name).toBe('Titan');
  });

  it('describes size, group and discovery', () => {
    expect(moonGroup('Himalia')).toBe('Himalia group');
    expect(moonGroup('Norse group (Phoebe)')).toBe('Norse group (Phoebe)');
    expect(moonGroup('inner ring')).toBe('inner ring');
    expect(moonSize({ radiusKm: 1.5, radiusEstimated: true })).toBe('about 3 km across');
    expect(moonSize({ radiusKm: 0.15, radiusEstimated: true })).toBe('about 0.3 km across');
    expect(moonSize({ radiusKm: 2575 })).toBe('5,150 km across');
    expect(index.search('himalia')[0].detail).toMatch(/^Himalia group · .* km across · found 1904$/);
  });

  it('links provisional moons to their planet’s list of moons', () => {
    expect(wikipediaUrl('S/2023 S 60', true, 'Saturn')).toBe('https://en.wikipedia.org/wiki/Moons_of_Saturn');
    expect(wikipediaUrl('Himalia', true, 'Jupiter')).toBe('https://en.wikipedia.org/wiki/Himalia_(moon)');
  });
});

describe('test bodies (Simulation.testMass)', () => {
  it('lets light bodies feel heavy ones without pulling on anything', async () => {
    const { captureState, restoreState } = await import('../src/sim/state');
    const sim = new Simulation();
    sim.collisions = false;
    sim.tidal = false;
    sim.softening = 1e-9;
    sim.testMass = 1e-9;
    const heavy = sim.addBody({ name: 'Planet', kind: 'rocky', mass: 1e-6, x: 0 });
    const a = sim.addBody({ name: 'A', kind: 'rocky', mass: 1e-10, x: 0.01 });
    const b = sim.addBody({ name: 'B', kind: 'rocky', mass: 1e-10, x: 0.01, y: 1e-4 });
    sim.particles.add(-0.01, 0, 0, 0, 0, 0, [1, 1, 1]);
    sim.computeForces();
    // A feels the planet (G M / r² towards it), not B, though B is very close.
    const g = sim.effectiveG;
    expect(a.ax).toBeCloseTo((-g * 1e-6) / 1e-4, 6);
    expect(a.ay).toBeCloseTo(0, 9);
    // The planet feels neither light body.
    expect(heavy.ax).toBe(0);
    expect(heavy.ay).toBe(0);
    // B feels only the planet too (its pull points a little off-axis), not A beside it.
    const rb = Math.hypot(0.01, 1e-4);
    expect(b.ay).toBeCloseTo((-g * 1e-6 * 1e-4) / rb ** 3, 9);
    // Particles feel only the planet.
    expect(sim.particles.acc[0]).toBeCloseTo((g * 1e-6) / 1e-4, 6);
    // Without it, every body pulls on every other.
    sim.testMass = 0;
    sim.computeForces();
    expect(heavy.ax).toBeGreaterThan(0);
    expect(a.ay).toBeCloseTo((g * 1e-10) / 1e-8, 3); // B pulls A
    // Saved with the scene.
    sim.testMass = 1e-9;
    const copy = new Simulation();
    restoreState(copy, captureState(sim));
    expect(copy.testMass).toBe(1e-9);
    // Older scenes have no testMass: every body acts in full.
    const old = captureState(sim);
    delete old.settings.testMass;
    restoreState(copy, old);
    expect(copy.testMass).toBe(0);
  });
});

describe('moon labels', () => {
  it('knows a real moon, until its mass is changed', () => {
    const titan = data.byName.get('Titan')!.mass!;
    expect(isRealMoon('Titan', titan, data)).toBe(true);
    expect(isRealMoon('S/2009 S 2', 1e-15, data)).toBe(true); // no published mass
    expect(isRealMoon('Titan', titan * 2, data)).toBe(false);
    expect(isRealMoon('Ceres', data.byName.get('Ceres')!.mass!, data)).toBe(false);
  });
});
