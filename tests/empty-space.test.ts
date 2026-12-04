import { describe, expect, it } from 'vitest';
import { LAUNCHABLES, planLaunch, targetFrame, type LaunchFrom } from '../src/sim/launch';
import { PRESETS } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { kindForMass } from '../src/sim/body';
import { freeRealName, REAL_SPAWN_BODIES } from '../src/sim/realBodies';
import { realBaseName } from '../src/sim/solarSystemData';
import { setTrueScale } from '../src/sim/trueScale';
import { EARTH_MASS } from '../src/sim/units';

const DAY = 1 / 365.25;

describe('Empty space and real bodies', () => {
  it('has a truly empty scene and Earth alone in empty space', () => {
    const empty = new Simulation();
    const setup = PRESETS.find((p) => p.id === 'void')!.load(empty);
    expect(empty.bodies).toHaveLength(0);
    expect(setup.tip).toMatch(/Add \(B\)/);
    const lab = new Simulation();
    const labSetup = PRESETS.find((p) => p.id === 'impact-lab')!.load(lab);
    expect(lab.bodies.map((b) => b.name)).toEqual(['Earth']);
    expect(lab.bodies[0].mass).toBeCloseTo(EARTH_MASS, 12);
    expect(labSetup.focus).toBe('Earth');
    // It sits still: nothing to orbit.
    lab.advance(0.01, 1e6, 1e9);
    expect(Math.hypot(lab.bodies[0].x, lab.bodies[0].y, lab.bodies[0].z)).toBe(0);
  });

  it('places real bodies under their own names, then numbers the next ones', () => {
    const taken = new Set<string>();
    const place = () => {
      const n = freeRealName('Earth', (x) => taken.has(x));
      taken.add(n);
      return n;
    };
    expect([place(), place(), place()]).toEqual(['Earth', 'Earth 2', 'Earth 3']);
    expect(REAL_SPAWN_BODIES.map((r) => r.name)).toEqual(['Sun', 'Mercury', 'Venus', 'Earth', 'Moon', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']);
    // The Sun is one solar mass; each body has the kind its mass gives it.
    expect(REAL_SPAWN_BODIES[0].earthMasses * EARTH_MASS).toBeCloseTo(1, 3);
    for (const r of REAL_SPAWN_BODIES) expect(kindForMass(r.earthMasses * EARTH_MASS), r.name).toBe(r.kind);
  });

  it('dresses copies as the real body they stand for', () => {
    expect(realBaseName('Earth')).toBe('Earth');
    expect(realBaseName('Earth 2')).toBe('Earth');
    expect(realBaseName('Moon (copy)')).toBe('Moon');
    expect(realBaseName('Jupiter (copy) 3')).toBe('Jupiter');
    expect(realBaseName('HD 189733 b')).toBe('HD 189733 b');
  });

  for (const from of ['ahead', 'parent', 'above'] as LaunchFrom[]) {
    it(`hits a lone Earth in empty space from ${from}`, () => {
      const sim = new Simulation();
      PRESETS.find((p) => p.id === 'impact-lab')!.load(sim);
      const earth = sim.bodies[0];
      expect(targetFrame(sim, earth).parent).toBeUndefined();
      const l = LAUNCHABLES.find((x) => x.id === 'chicxulub')!;
      const plan = planLaunch(sim, earth, { name: 'Rock', kind: l.kind, mass: l.mass, radius: sim.bodyRadius(l.kind, l.mass) }, { speedKms: 20, from, aim: 0, leadYears: DAY });
      expect(plan.hit).toBe(true);
      expect(plan.arrivalYears / DAY).toBeCloseTo(1, 1);
      const rock = sim.addBody(plan.init);
      for (let i = 0; i < 400 && sim.bodies.includes(rock); i++) sim.advance((plan.arrivalYears * 1.5) / 400, 1e6, 1e9);
      expect(sim.bodies.includes(rock)).toBe(false);
    });
  }

  it('throws the Moon at Earth: a giant impact', () => {
    const sim = new Simulation();
    PRESETS.find((p) => p.id === 'impact-lab')!.load(sim);
    setTrueScale(sim, true);
    const earth = sim.bodies[0];
    const l = LAUNCHABLES.find((x) => x.id === 'moon')!;
    const plan = planLaunch(sim, earth, { name: 'Moon', kind: l.kind, mass: l.mass, radius: sim.bodyRadius(l.kind, l.mass) }, { speedKms: l.speedKms, from: 'ahead', aim: 0.5, leadYears: 3 * DAY });
    expect(plan.hit).toBe(true);
    // 5 km/s far out, sped up by the pair's pull: escape speed at the touching distance
    // (6,371 + 1,737 km) is 9.9 km/s, so they meet at √(5² + 9.9²) ≈ 11.1 km/s.
    expect(plan.impactSpeedKms).toBeGreaterThan(10.6);
    expect(plan.impactSpeedKms).toBeLessThan(11.6);
  });
});
