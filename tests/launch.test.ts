import { describe, expect, it } from 'vitest';
import { SMALL_BODY_MASS, type Body } from '../src/sim/body';
import { approachDirection, describeImpact, LAUNCHABLES, planLaunch, targetFrame, type LaunchFrom, type LaunchProjectile } from '../src/sim/launch';
import { addOrbiting, loadSolarSystemOnDate } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { setTrueScale } from '../src/sim/trueScale';
import { EARTH_MASS } from '../src/sim/units';

const DAY = 1 / 365.25;

function solar(trueScale = false): Simulation {
  const sim = new Simulation();
  loadSolarSystemOnDate(sim, new Date('2026-12-04T00:00:00Z'));
  if (trueScale) setTrueScale(sim, true);
  return sim;
}
const named = (sim: Simulation, name: string) => sim.bodies.find((b) => b.name === name)!;
const impactor = (sim: Simulation, id: string, name = 'Impactor'): LaunchProjectile => {
  const l = LAUNCHABLES.find((x) => x.id === id)!;
  return { name, kind: l.kind, mass: l.mass, radius: sim.bodyRadius(l.kind, l.mass), tag: l.tag };
};

/** Fly the live simulation until `body` is gone or the time is up; the time it went (years) and the closest it came to `target`. */
function fly(sim: Simulation, body: Body, target: Body, years: number, steps = 400): { goneAt?: number; closest: number } {
  let closest = Infinity;
  for (let i = 0; i < steps; i++) {
    sim.advance(years / steps, 1e6, 1e9);
    if (!sim.bodies.includes(body) || !sim.bodies.includes(target)) return { goneAt: sim.time, closest };
    closest = Math.min(closest, Math.hypot(body.x - target.x, body.y - target.y, body.z - target.z));
  }
  return { closest };
}

describe('Launch at…', () => {
  it("frames the target's orbit: forward along its motion, up on the +y side, toward its parent", () => {
    const sim = solar();
    const earth = named(sim, 'Earth');
    const f = targetFrame(sim, earth);
    expect(f.parent?.name).toBe('Sun');
    const sun = named(sim, 'Sun');
    const v: [number, number, number] = [earth.vx - sun.vx, earth.vy - sun.vy, earth.vz - sun.vz];
    expect(f.forward[0] * v[0] + f.forward[1] * v[1] + f.forward[2] * v[2]).toBeGreaterThan(0.99 * Math.hypot(...v));
    expect(f.up[1]).toBeGreaterThan(0.9);
    const toSun = approachDirection(f, 'parent');
    const r = [sun.x - earth.x, sun.y - earth.y, sun.z - earth.z];
    expect((toSun[0] * r[0] + toSun[1] * r[1] + toSun[2] * r[2]) / Math.hypot(...r)).toBeGreaterThan(0.99);
  });

  for (const from of ['ahead', 'behind', 'parent', 'outside', 'above', 'below'] as LaunchFrom[]) {
    it(`a 10 km asteroid launched ${from} hits Earth when the plan says`, () => {
      const sim = solar();
      const earth = named(sim, 'Earth');
      const plan = planLaunch(sim, earth, impactor(sim, 'chicxulub', 'Rock'), { speedKms: 20, from, aim: 0, leadYears: 3 * DAY });
      expect(plan.hit).toBe(true);
      expect(plan.arrivalYears / DAY).toBeCloseTo(3, 0);
      // 20 km/s far out, a little faster after falling in: v² = 20² + 11.2² (Earth's escape speed).
      expect(plan.impactSpeedKms).toBeGreaterThan(20);
      expect(plan.impactSpeedKms).toBeLessThan(24);
      const rock = sim.addBody(plan.init);
      const result = fly(sim, rock, earth, plan.arrivalYears * 1.5);
      expect(result.goneAt, 'it hits').toBeDefined();
      expect(Math.abs(result.goneAt! - plan.arrivalYears)).toBeLessThan(0.05 * plan.arrivalYears + 0.1 * DAY);
      expect(sim.events.some((e) => e.type === 'merge' && /Rock collided with Earth/.test(e.message))).toBe(true);
    });
  }

  it('aims a near miss at real sizes, past the Sun’s tide over a month', () => {
    const sim = solar(true);
    const earth = named(sim, 'Earth');
    const plan = planLaunch(sim, earth, impactor(sim, 'apophis', 'Apophis-like'), { speedKms: 7, from: 'outside', aim: 5, leadYears: 30 * DAY });
    expect(plan.hit).toBe(false);
    expect(plan.closest / plan.contact).toBeCloseTo(5, 1);
    const rock = sim.addBody(plan.init);
    // Fine steps: at 7 km/s it crosses Earth's width in half an hour.
    const result = fly(sim, rock, earth, plan.arrivalYears * 1.3, 20000);
    expect(result.goneAt).toBeUndefined();
    expect(result.closest / plan.contact).toBeGreaterThan(4.5);
    expect(result.closest / plan.contact).toBeLessThan(5.5);
  });

  it('hits the Sun, which orbits nothing, at about its escape speed', () => {
    const sim = solar(true);
    const sun = named(sim, 'Sun');
    const plan = planLaunch(sim, sun, impactor(sim, 'comet', 'Comet'), { speedKms: 50, from: 'above', aim: 0, leadYears: 10 * DAY });
    expect(plan.hit).toBe(true);
    expect(plan.impactSpeedKms).toBeGreaterThan(600); // 618 km/s escape speed, plus the 50
    const comet = sim.addBody(plan.init);
    expect(fly(sim, comet, sun, plan.arrivalYears * 1.5).goneAt).toBeDefined();
  });

  it('forecasts a tidal disruption: a copy of Jupiter tears Earth apart before they touch', () => {
    const sim = solar();
    const earth = named(sim, 'Earth');
    const plan = planLaunch(sim, earth, { name: 'Jupiter (copy)', kind: 'gas', mass: 9.546e-4, radius: sim.bodyRadius('gas', 9.546e-4) }, { speedKms: 20, from: 'ahead', aim: 0, leadYears: 10 * DAY });
    expect(plan.torn).toBe('target');
    const jupiter = sim.addBody(plan.init);
    const result = fly(sim, jupiter, earth, plan.arrivalYears * 1.5);
    expect(result.goneAt).toBeDefined();
    expect(Math.abs(result.goneAt! - plan.arrivalYears)).toBeLessThan(0.5 * DAY);
    expect(sim.events.some((e) => e.type === 'disrupt' || /Earth was torn apart/.test(e.message))).toBe(true);
  });

  it('launches the real Mars at Earth, leaving its old place out of the plan', () => {
    const sim = solar();
    const earth = named(sim, 'Earth');
    const mars = named(sim, 'Mars');
    const plan = planLaunch(sim, earth, { name: 'Mars', kind: mars.kind, mass: mars.mass, radius: mars.radius }, { speedKms: 15, from: 'parent', aim: 0.5, leadYears: 5 * DAY, movingId: mars.id });
    expect(plan.hit).toBe(true);
    Object.assign(mars, { x: plan.init.x, y: plan.init.y, z: plan.init.z, vx: plan.init.vx, vy: plan.init.vy, vz: plan.init.vz });
    const result = fly(sim, mars, earth, plan.arrivalYears * 1.5);
    expect(result.goneAt).toBeDefined();
  });

  it('works for a moon, coming from outside its orbit', () => {
    const sim = new Simulation();
    const star = sim.addBody({ name: 'Star', kind: 'star', mass: 1 });
    const planet = addOrbiting(sim, star, { name: 'Planet', kind: 'gas', mass: 9.5e-4 }, { a: 5 });
    const moon = addOrbiting(sim, planet, { name: 'Moon', kind: 'rocky', mass: 2.5e-8 }, { a: 0.0028 });
    setTrueScale(sim, true);
    expect(sim.parentOf(moon)?.name).toBe('Planet');
    const plan = planLaunch(sim, moon, impactor(sim, 'km', 'Rock'), { speedKms: 15, from: 'outside', aim: 0, leadYears: 0.25 * DAY });
    expect(plan.hit).toBe(true);
    const rock = sim.addBody(plan.init);
    expect(fly(sim, rock, moon, plan.arrivalYears * 1.5).goneAt).toBeDefined();
  });

  it('describes the energy against familiar impacts and the target’s binding energy', () => {
    expect(describeImpact(1e8)).toBe('about as much as the Chicxulub impact that ended the dinosaurs');
    expect(describeImpact(12)).toMatch(/^about as much as the Tunguska/);
    expect(describeImpact(36)).toMatch(/Tsar Bomba/);
    expect(describeImpact(0.5)).toMatch(/Chelyabinsk/);
    expect(describeImpact(3e8)).toBe('about 3 times the Chicxulub impact that ended the dinosaurs');
    // An Earth-size planet into the Moon at 20 km/s: far more than holds the Moon together.
    const mt = (0.5 * EARTH_MASS * 1.98847e30 * 20000 ** 2) / 4.184e15;
    expect(describeImpact(mt, { name: 'the Moon', kind: 'rocky', mass: 3.69e-8 })).toMatch(/enough to blow it apart/);
  });

  it('offers real-size impactors that meet planets at their real surfaces', () => {
    const chicxulub = LAUNCHABLES.find((l) => l.id === 'chicxulub')!;
    expect(chicxulub.mass * 1.98847e30).toBeCloseTo(1.57e15, -13); // 10 km of rock at 3 g/cm³
    for (const l of LAUNCHABLES.filter((x) => x.group === 'Impactors')) expect(l.mass, l.id).toBeLessThan(SMALL_BODY_MASS);
  });
});

describe('energy in words', () => {
  it('reads large numbers and energies', async () => {
    const { bigNumber, formatEnergy } = await import('../src/sim/launch');
    expect(bigNumber(97e6)).toBe('97 million');
    expect(bigNumber(3.1e8)).toBe('310 million');
    expect(bigNumber(3.06e16)).toBe('3.1 × 10¹⁶');
    expect(bigNumber(1234)).toBe('1,200');
    expect(formatEnergy(9.7e7)).toBe('97 million megatons of TNT');
    expect(formatEnergy(0.5)).toBe('500 kilotons of TNT');
    expect(formatEnergy(3.06e16)).toBe('3.1 × 10¹⁶ megatons of TNT');
  });
});
