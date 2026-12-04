/**
 * "Launch at…": aim a new body (an asteroid, a comet, a star, a copy of the Moon…) at any body in
 * the scene, at a chosen speed, from a chosen direction, to arrive after a chosen time.
 *
 * The aim is found by shooting: the scene's most influential bodies are copied into a ghost
 * simulation (the live one is untouched), the projectile is flown, and its start is moved
 * sideways until its closest approach lands where it was aimed. A straight-line guess alone
 * would miss: over three days the Sun's tide alone moves an asteroid aimed at Earth by more than
 * Earth's width, and the target's own gravity bends it in. Newton's method on the two sideways
 * coordinates (with a finite-difference Jacobian and Broyden updates) converges in a few flights.
 */
import type { Body, BodyInit, BodyKind } from './body';
import { contactDistance, physicalRadius } from './body';
import { Simulation, impactMegatons } from './simulation';
import { AU_PER_YEAR_IN_KMS, EARTH_MASS, JUPITER_MASS } from './units';

/** Where the projectile comes from, seen from the target and its orbit. */
export type LaunchFrom = 'ahead' | 'behind' | 'parent' | 'outside' | 'above' | 'below';

export interface LaunchProjectile {
  name: string;
  kind: BodyKind;
  mass: number;
  radius: number;
  /** 'comet' meets bodies at real sizes, like a small asteroid. */
  tag?: string;
  color?: number;
  age?: number;
  spin?: number;
  metallicity?: number;
}

export interface LaunchOptions {
  /** Speed relative to the target where it starts (km/s): what it would hit at without the target's pull. */
  speedKms: number;
  from: LaunchFrom;
  /** Where it is aimed: 0 dead centre, 1 grazing the edge, more is a miss by that many (summed) radii. */
  aim: number;
  /** About how long until it arrives (years). */
  leadYears: number;
  /** A real body that is being launched (so the ghost leaves it out where it was). */
  movingId?: number;
}

export interface LaunchPlan {
  /** The projectile's starting state. */
  init: BodyInit & { x: number; y: number; z: number; vx: number; vy: number; vz: number };
  /** The predicted path relative to the target, from the start to arrival: [x, y, z, …] (AU). */
  relPath: Float32Array;
  /** Whether it hits the target (their surfaces touch). */
  hit: boolean;
  /** Time to impact, or to closest approach on a miss (years). */
  arrivalYears: number;
  /** Centre-to-centre distance at closest approach (AU), and the summed radii it must beat. */
  closest: number;
  contact: number;
  /** Relative speed at impact or closest approach (km/s). */
  impactSpeedKms: number;
  /** Kinetic energy at impact (megatons of TNT), 0 on a miss. */
  megatons: number;
  /**
   * Torn apart by tides before they touch: the target by the projectile (a copy of Jupiter passing
   * Earth) or the projectile by the target (a comet grazing the Sun). The time is `arrivalYears`.
   */
  torn?: 'target' | 'projectile';
  /** A body it would hit first, on the way. */
  blockedBy?: string;
}

/** Ghost flights per plan, at most. */
const MAX_FLIGHTS = 10;
/** Samples along a flight. */
const SLICES = 500;
/** Bodies copied into the ghost: the strongest pulls at the target. */
const INFLUENCERS = 16;

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => scale(a, 1 / (len(a) || 1));
const pos = (b: Body): V3 => [b.x, b.y, b.z];
const vel = (b: Body): V3 => [b.vx, b.vy, b.vz];

/**
 * The target's orbital frame: `forward` along its motion around its parent, `toParent` toward the
 * parent, `up` the orbit's normal (on the scene's +y side). A body that orbits nothing (the Sun)
 * uses the scene's axes.
 */
export function targetFrame(sim: Simulation, target: Body): { forward: V3; toParent: V3; up: V3; parent?: Body } {
  const parent = sim.parentOf(target);
  if (parent) {
    const r = sub(pos(target), pos(parent));
    const v = sub(vel(target), vel(parent));
    let up = cross(r, v);
    if (len(up) > 0 && len(r) > 0) {
      if (up[1] < 0) up = scale(up, -1);
      up = unit(up);
      const toParent = unit(scale(r, -1));
      // Forward is the motion's direction within the orbit plane, square to the parent's direction.
      const forward = unit(cross(toParent, up));
      // Pick the sign that points along the motion.
      return { forward: dot(forward, v) >= 0 ? forward : scale(forward, -1), toParent, up, parent };
    }
  }
  return { forward: [1, 0, 0], toParent: [0, 0, 1], up: [0, 1, 0], parent };
}

/** The unit vector from the target toward where the projectile comes from. */
export function approachDirection(frame: ReturnType<typeof targetFrame>, from: LaunchFrom): V3 {
  switch (from) {
    case 'ahead':
      return frame.forward; // meets it head-on
    case 'behind':
      return scale(frame.forward, -1); // catches it up
    case 'parent':
      return frame.toParent; // out of the Sun (or the planet a moon orbits)
    case 'outside':
      return scale(frame.toParent, -1);
    case 'above':
      return frame.up;
    case 'below':
      return scale(frame.up, -1);
  }
}

interface Flight {
  /** Relative position at closest approach (AU) and when (years). */
  miss: V3;
  closest: number;
  time: number;
  /** Relative speed and distance at the start of the slice holding closest approach. */
  relSpeed: number;
  sampleDist: number;
  hit: boolean;
  torn?: 'target' | 'projectile';
  blockedBy?: string;
  relPath: Float32Array;
}

/** A ghost of the bodies that matter around the target. */
function ghostBodies(sim: Simulation, target: Body, movingId?: number): Body[] {
  const [x, y, z] = pos(target);
  const ranked = sim.bodies
    .filter((b) => b.id !== target.id && b.id !== movingId)
    .map((b) => ({ b, pull: b.mass / Math.max(1e-24, (b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2) }))
    .sort((p, q) => q.pull - p.pull)
    .slice(0, INFLUENCERS)
    .map((p) => p.b);
  const parent = sim.parentOf(target);
  if (parent && parent.id !== movingId && !ranked.includes(parent)) ranked.push(parent);
  return [target, ...ranked];
}

function fly(sim: Simulation, bodies: Body[], p: LaunchProjectile, start: V3, v0: V3, horizon: number, keepPath: boolean): Flight {
  const tides = sim.tidal;
  const ghost = new Simulation(0);
  ghost.gravityScale = sim.gravityScale;
  ghost.softening = sim.softening;
  ghost.collisions = false;
  ghost.dtMax = sim.dtMax;
  ghost.eta = Math.min(sim.eta, 0.02);
  const copies = bodies.map((b) => ghost.addBody({ name: b.name, kind: b.kind, mass: b.mass, radius: b.radius, tag: b.tag, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }));
  const target = copies[0];
  const probe = ghost.addBody({ name: p.name, kind: p.kind, mass: p.mass, radius: p.radius, tag: p.tag, x: start[0], y: start[1], z: start[2], vx: v0[0], vy: v0[1], vz: v0[2] });
  // What the simulation counts as touching: asteroids hit a planet's real surface, not its drawn one.
  const contact = contactDistance(target, probe);
  const path = keepPath ? new Float32Array((SLICES + 2) * 3) : new Float32Array(0);
  let n = 0;
  const record = (r: V3) => {
    if (!keepPath) return;
    path[n * 3] = r[0];
    path[n * 3 + 1] = r[1];
    path[n * 3 + 2] = r[2];
    n++;
  };
  const slice = horizon / SLICES;
  const mu = ghost.effectiveG * (target.mass + probe.mass);
  let blockedBy: string | undefined;
  let r = sub(pos(probe), pos(target));
  let rv = sub(vel(probe), vel(target));
  record(r);
  let best: Flight = { miss: r, closest: len(r), time: 0, relSpeed: len(rv), sampleDist: len(r), hit: false, relPath: path };
  for (let i = 0; i < SLICES; i++) {
    ghost.advance(slice, 4000, 1e9);
    const r2 = sub(pos(probe), pos(target));
    const v2 = sub(vel(probe), vel(target));
    record(r2);
    let cand: Flight;
    if (dot(r, rv) < 0 && dot(r2, v2) >= 0) {
      // Periapsis passed in this slice: take it from the two-body orbit about the target, from the
      // slice's start (exact for the target's pull; the rest barely acts in one slice).
      const h = cross(r, rv);
      const rr = len(r);
      const ev = scale(sub(scale(r, dot(rv, rv) - mu / rr), scale(rv, dot(r, rv))), 1 / mu);
      const e = len(ev);
      const rp = dot(h, h) / (mu * (1 + e));
      const dir = e > 1e-9 ? scale(ev, 1 / e) : unit(r);
      const tc = Math.min(slice, Math.max(0, -dot(r, rv) / Math.max(dot(rv, rv), 1e-30)));
      cand = { miss: scale(dir, rp), closest: rp, time: i * slice + tc, relSpeed: Math.sqrt(dot(h, h)) / rp, sampleDist: rr, hit: rp < contact, relPath: path };
      if (cand.hit) cand.relSpeed = Math.sqrt(dot(rv, rv) + 2 * mu * (1 / contact - 1 / rr));
    } else {
      const d2 = len(r2);
      cand = { miss: r2, closest: d2, time: (i + 1) * slice, relSpeed: len(v2), sampleDist: d2, hit: d2 < contact, relPath: path };
      if (cand.hit && len(r) > contact) cand.relSpeed = Math.sqrt(dot(rv, rv) + 2 * mu * (1 / contact - 1 / len(r)));
    }
    if (cand.closest < best.closest) best = cand;
    if (best.hit) break;
    // Something else in the way, before the target.
    if (!blockedBy) {
      for (const b of copies) {
        if (b === target) continue;
        if ((b.x - probe.x) ** 2 + (b.y - probe.y) ** 2 + (b.z - probe.z) ** 2 < contactDistance(b, probe) ** 2) {
          blockedBy = b.name;
          break;
        }
      }
    }
    // Tides first: the simulation tears a body apart at its Roche limit, before any contact.
    if (tides) {
      const torn = ghost.tearsApart(target, probe) ? 'projectile' : ghost.tearsApart(probe, target) ? 'target' : undefined;
      if (torn) {
        best = { miss: r2, closest: len(r2), time: (i + 1) * slice, relSpeed: len(v2), sampleDist: len(r2), hit: false, torn, relPath: path };
        break;
      }
    }
    r = r2;
    rv = v2;
    // Well past closest approach and heading away: done.
    if (len(r2) > 3 * best.closest && dot(r2, v2) > 0 && (i + 1) * slice > best.time) break;
  }
  return { ...best, blockedBy, relPath: keepPath ? path.subarray(0, n * 3) : path };
}

/** Plan a launch at `target`. */
export function planLaunch(sim: Simulation, target: Body, p: LaunchProjectile, o: LaunchOptions): LaunchPlan {
  const frame = targetFrame(sim, target);
  const d = approachDirection(frame, o.from);
  // The sideways directions of the aim: "up" (or forward, when coming from above) and the third.
  const ref = Math.abs(dot(frame.up, d)) > 0.9 ? frame.forward : frame.up;
  const pAxis = unit(sub(ref, scale(d, dot(ref, d))));
  const qAxis = cross(d, pAxis);
  const speed = Math.max(0.01, o.speedKms) / AU_PER_YEAR_IN_KMS;
  const contact = contactDistance(target, { kind: p.kind, mass: p.mass, radius: p.radius, tag: p.tag });
  // The lead time counts to the surface: bodies are drawn bigger than life unless at true scale.
  const distance = speed * o.leadYears + contact;
  const want = o.aim * contact;
  const bodies = ghostBodies(sim, target, o.movingId);
  const v0 = sub(vel(target), scale(d, speed));
  // Long enough to arrive and pass, whatever the target's pull does to it.
  const horizon = o.leadYears * 2.5;
  const startAt = (s: [number, number]): V3 => add(pos(target), add(scale(d, distance), add(scale(pAxis, s[0]), scale(qAxis, s[1]))));
  const run = (s: [number, number], keepPath = false) => fly(sim, bodies, p, startAt(s), v0, horizon, keepPath);
  // Torn apart on the way in counts as arriving, for an aim at the body (it never gets closer).
  // The miss is measured at closest approach, where the target's pull has bent the path: its
  // sideways direction says which way it passes, its full length how far.
  const error = (f: Flight): [number, number] => {
    if (f.torn && o.aim <= 1) return [0, 0];
    const mp = dot(f.miss, pAxis), mq = dot(f.miss, qAxis);
    const k = f.closest / (Math.hypot(mp, mq) || 1);
    return [mp * k - want, mq * k];
  };

  // Newton's method on the sideways offset; the Jacobian by finite differences, then Broyden.
  let s: [number, number] = [want, 0];
  let f = run(s);
  let e = error(f);
  let best = { s, f, size: Math.hypot(...e) };
  const tolerance = Math.max(0.02 * contact, 1e-12);
  let flights = 1;
  if (best.size > tolerance) {
    const h = Math.max(contact, 1e-6 * distance);
    const fp = run([s[0] + h, s[1]]);
    const fq = run([s[0], s[1] + h]);
    flights += 2;
    const ep = error(fp), eq = error(fq);
    // J = [[∂e0/∂s0, ∂e0/∂s1], [∂e1/∂s0, ∂e1/∂s1]]
    let J = [(ep[0] - e[0]) / h, (eq[0] - e[0]) / h, (ep[1] - e[1]) / h, (eq[1] - e[1]) / h];
    while (flights < MAX_FLIGHTS) {
      const det = J[0] * J[3] - J[1] * J[2];
      if (!Number.isFinite(det) || Math.abs(det) < 1e-12) break;
      let ds: [number, number] = [-(J[3] * e[0] - J[1] * e[1]) / det, -(-J[2] * e[0] + J[0] * e[1]) / det];
      // Don't leap further than the start's distance: the linear model is only good nearby.
      const step = Math.hypot(...ds);
      if (step > 0.5 * distance) ds = [(ds[0] * 0.5 * distance) / step, (ds[1] * 0.5 * distance) / step];
      const s2: [number, number] = [s[0] + ds[0], s[1] + ds[1]];
      const f2 = run(s2);
      flights++;
      const e2 = error(f2);
      const size = Math.hypot(...e2);
      if (size < best.size) best = { s: s2, f: f2, size };
      if (size <= tolerance) break;
      // Broyden: J += ((Δe − J Δs) Δsᵀ) / (Δsᵀ Δs)
      const de = [e2[0] - e[0], e2[1] - e[1]];
      const jds = [J[0] * ds[0] + J[1] * ds[1], J[2] * ds[0] + J[3] * ds[1]];
      const nn = ds[0] * ds[0] + ds[1] * ds[1] || 1;
      J = [J[0] + ((de[0] - jds[0]) * ds[0]) / nn, J[1] + ((de[0] - jds[0]) * ds[1]) / nn, J[2] + ((de[1] - jds[1]) * ds[0]) / nn, J[3] + ((de[1] - jds[1]) * ds[1]) / nn];
      s = s2;
      e = e2;
    }
  }
  // The chosen aim, flown once more for its path.
  const final = run(best.s, true);
  const start = startAt(best.s);
  const mt = final.hit ? impactMegatons(p.mass, final.relSpeed) : 0;
  return {
    init: {
      name: p.name,
      kind: p.kind,
      mass: p.mass,
      radius: p.radius,
      ...(p.tag ? { tag: p.tag } : {}),
      ...(p.color !== undefined ? { color: p.color } : {}),
      ...(p.age !== undefined ? { age: p.age } : {}),
      ...(p.spin !== undefined ? { spin: p.spin } : {}),
      ...(p.metallicity !== undefined ? { metallicity: p.metallicity } : {}),
      x: start[0],
      y: start[1],
      z: start[2],
      vx: v0[0],
      vy: v0[1],
      vz: v0[2],
    },
    relPath: final.relPath,
    hit: final.hit,
    arrivalYears: final.time,
    closest: final.closest,
    contact,
    impactSpeedKms: final.relSpeed * AU_PER_YEAR_IN_KMS,
    megatons: mt,
    ...(final.torn ? { torn: final.torn } : {}),
    ...(final.blockedBy ? { blockedBy: final.blockedBy } : {}),
  };
}

/** A body's gravitational binding energy (3GM²/5R, uniform sphere) in megatons, at its real size. */
export function bindingMegatons(kind: BodyKind, mass: number): number {
  const kg = mass * 1.98847e30;
  const m = physicalRadius(kind, mass) * 1.495978707e11;
  return (3 * 6.674e-11 * kg * kg) / (5 * m) / 4.184e15;
}

/** Yardsticks for an impact's energy (megatons of TNT). */
const YARDSTICKS: [number, string][] = [
  [0.015, 'the Hiroshima bomb'],
  [0.5, 'the Chelyabinsk meteor (2013)'],
  [12, 'the Tunguska blast (1908)'],
  [50, 'Tsar Bomba, the largest bomb ever tested'],
  [1e8, 'the Chicxulub impact that ended the dinosaurs'],
];

/**
 * The energy in words: the nearest yardstick ("about 3 times the Tunguska blast"), and whether it
 * outdoes the target's own binding energy (enough to blow it apart).
 */
export function describeImpact(megatons: number, target?: { name: string; kind: BodyKind; mass: number }): string {
  let best = YARDSTICKS[0];
  for (const y of YARDSTICKS) if (megatons >= y[0] * 0.3) best = y;
  const ratio = megatons / best[0];
  const times = ratio >= 0.8 && ratio <= 1.25 ? `about as much as ${best[1]}` : ratio < 1 ? `about ${fraction(ratio)} of ${best[1]}` : `about ${roundTimes(ratio)} times ${best[1]}`;
  if (target) {
    const bind = bindingMegatons(target.kind, target.mass);
    if (megatons >= bind) return `${times}: more than ${target.name}'s gravitational binding energy, enough to blow it apart`;
    if (megatons >= 0.01 * bind) return `${times}: ${Math.round((100 * megatons) / bind)}% of the energy holding ${target.name} together`;
  }
  return times;
}

function fraction(r: number): string {
  if (r >= 0.4) return 'half';
  if (r >= 0.2) return 'a third';
  if (r >= 0.15) return 'a fifth';
  return `1/${Math.round(1 / r)}`;
}

function roundTimes(r: number): string {
  if (r < 10) return r.toFixed(1).replace(/\.0$/, '');
  return bigNumber(r);
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** A large number to two significant figures, in words up to trillions, then as a power of ten. */
export function bigNumber(x: number): string {
  const two = (v: number) => (v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-US');
  if (x < 1e6) {
    const e = x >= 100 ? Math.pow(10, Math.floor(Math.log10(x)) - 1) : 1;
    return (Math.round(x / e) * e).toLocaleString('en-US');
  }
  if (x < 1e9) return `${two(x / 1e6)} million`;
  if (x < 1e12) return `${two(x / 1e9)} billion`;
  if (x < 1e15) return `${two(x / 1e12)} trillion`;
  const exp = Math.floor(Math.log10(x));
  const m = x / Math.pow(10, exp);
  return `${m.toFixed(1)} × 10${String(exp).split('').map((d) => SUPERSCRIPT[Number(d)]).join('')}`;
}

/** An energy in megatons of TNT, in words. */
export function formatEnergy(megatons: number): string {
  if (megatons < 0.001) return `${bigNumber(megatons * 1e6)} tons of TNT`;
  if (megatons < 1) return `${bigNumber(Math.round(megatons * 1000))} kilotons of TNT`;
  return `${bigNumber(megatons)} megatons of TNT`;
}

const KG_PER_MSUN = 1.98847e30;
/** A rock of this diameter (m) and density (kg/m³), in M☉. */
const rock = (diameterM: number, density: number) => (density * (4 / 3) * Math.PI * (diameterM / 2) ** 3) / KG_PER_MSUN;

/** Something to launch: an impactor of real size, or a body of a kind. `speedKms` is a typical arrival speed. */
export interface Launchable {
  id: string;
  label: string;
  group: 'Impactors' | 'Planets and stars';
  kind: BodyKind;
  mass: number;
  tag?: string;
  speedKms: number;
}

export const LAUNCHABLES: Launchable[] = [
  // Asteroids hit Earth at 11–30 km/s, about 20 on average; long-period comets at up to 72.
  { id: 'meteor', label: 'Meteor, 20 m (Chelyabinsk, 2013)', group: 'Impactors', kind: 'rocky', mass: rock(20, 3300), speedKms: 19 },
  { id: 'tunguska', label: 'Asteroid, 60 m (Tunguska, 1908)', group: 'Impactors', kind: 'rocky', mass: rock(60, 3000), speedKms: 20 },
  { id: 'apophis', label: 'Asteroid, 340 m (Apophis-size)', group: 'Impactors', kind: 'rocky', mass: rock(340, 3000), speedKms: 20 },
  { id: 'km', label: 'Asteroid, 1 km', group: 'Impactors', kind: 'rocky', mass: rock(1000, 3000), speedKms: 20 },
  { id: 'chicxulub', label: 'Asteroid, 10 km (Chicxulub, dinosaur killer)', group: 'Impactors', kind: 'rocky', mass: rock(10000, 3000), speedKms: 20 },
  { id: 'comet', label: 'Comet, 60 km nucleus (Hale–Bopp-size)', group: 'Impactors', kind: 'rocky', mass: rock(60000, 600), tag: 'comet', speedKms: 50 },
  { id: 'moon', label: 'Moon-size body', group: 'Planets and stars', kind: 'rocky', mass: 0.0123 * EARTH_MASS, speedKms: 5 },
  { id: 'theia', label: 'Mars-size planet (Theia, the Moon-forming impact)', group: 'Planets and stars', kind: 'rocky', mass: 0.107 * EARTH_MASS, speedKms: 10 },
  { id: 'earth', label: 'Earth-size planet', group: 'Planets and stars', kind: 'rocky', mass: EARTH_MASS, speedKms: 20 },
  { id: 'jupiter', label: 'Jupiter-size gas giant', group: 'Planets and stars', kind: 'gas', mass: JUPITER_MASS, speedKms: 20 },
  { id: 'reddwarf', label: 'Red dwarf star (0.2 M☉)', group: 'Planets and stars', kind: 'star', mass: 0.2, speedKms: 50 },
  { id: 'sun', label: 'Sun-like star', group: 'Planets and stars', kind: 'star', mass: 1, speedKms: 50 },
  { id: 'whitedwarf', label: 'White dwarf', group: 'Planets and stars', kind: 'whitedwarf', mass: 0.6, speedKms: 50 },
  { id: 'neutron', label: 'Neutron star', group: 'Planets and stars', kind: 'neutron', mass: 1.4, speedKms: 100 },
  { id: 'blackhole', label: 'Black hole (10 M☉)', group: 'Planets and stars', kind: 'blackhole', mass: 10, speedKms: 100 },
];
