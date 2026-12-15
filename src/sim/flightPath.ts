/**
 * One unbroken camera shot through a list of places (the Webb flight, app/webbFlight.ts): at each,
 * the camera arrives on the Sun's side (where a nebula's volume looks like its picture), pushes in
 * and swings a little to one side to show its depth; then it pulls back, crosses to the next and
 * dives in. Plain math on [x, y, z] arrays in map units, with y up (out of the Galaxy's plane).
 */

export type Vec3 = [number, number, number];

export interface FlightStop {
  center: Vec3;
  /** Size of what is there (its volume's radius): the camera stops a few of these away. */
  radius: number;
}

export interface FlightFrame {
  position: Vec3;
  target: Vec3;
  /** The stop the camera is at (pushing in), or -1 on the way between stops. */
  stop: number;
  /** How far through that stop (0–1), or through the leg on the way. */
  progress: number;
  /** The leg on the way: the stop it is heading for (0 for the opening leg). */
  heading: number;
  done: boolean;
}

/** Seconds at each stop. */
export const DWELL = 10;
/** Camera distance from a stop's centre, in its radii: arriving, and at the end of the push-in (far enough that the cloud's depth reads as depth, not as streaks). */
const FAR = 4.2, NEAR = 2.6;
/** How far the camera swings around a stop (radians, each side of the Sun's direction). */
const SWING = 0.5;

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1));
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Smooth start and stop. */
export const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** Rotate about the y (up) axis. */
const turn = (a: Vec3, angle: number): Vec3 => [a[0] * Math.cos(angle) + a[2] * Math.sin(angle), a[1], -a[0] * Math.sin(angle) + a[2] * Math.cos(angle)];

/**
 * The smoothest zoom-and-pan between two views (van Wijk & Nuij 2003): pull back, cross, close in,
 * at an even pace on screen. `w0`, `w1`: camera distances at the ends; `u1`: how far apart they look
 * at. Returns the path's length S (in its own units) and, for 0 ≤ s ≤ S, how far across (0–1) and
 * the camera distance.
 */
export function zoomPan(w0: number, w1: number, u1: number): { S: number; at: (s: number) => { across: number; distance: number } } {
  const rho = Math.SQRT2;
  if (u1 < 1e-6 * Math.max(w0, w1)) {
    const k = Math.log(w1 / w0) / rho;
    const S = Math.abs(k);
    return { S, at: (s) => ({ across: S ? s / S : 1, distance: w0 * Math.exp(rho * Math.sign(k) * s) }) };
  }
  const b = (i: 0 | 1) => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho ** 4 * u1 * u1) / (2 * (i ? w1 : w0) * rho * rho * u1);
  const r = (i: 0 | 1) => {
    const bi = b(i);
    // ln(−b + √(b² + 1)), written to keep its precision when b is large.
    return bi > 0 ? -Math.log(bi + Math.sqrt(bi * bi + 1)) : Math.log(-bi + Math.sqrt(bi * bi + 1));
  };
  const r0 = r(0), r1 = r(1);
  const S = (r1 - r0) / rho;
  return {
    S,
    at: (s) => {
      const u = (w0 / (rho * rho)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { across: Math.min(1, Math.max(0, u / u1)), distance: (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0) };
    },
  };
}

/** How long a leg takes, from its zoom-and-pan length: 6–11 s. */
export function legSeconds(S: number): number {
  return Math.min(11, Math.max(6, 2 + 0.6 * S));
}

/** The camera at a stop, `u` (0–1) of the way through it. */
function dwellPose(stop: FlightStop, sun: Vec3, u: number): { position: Vec3; target: Vec3 } {
  const toSun = norm(sub(sun, stop.center));
  const e = ease(u);
  const dir = norm(add(turn(toSun, SWING * (2 * e - 1)), [0, 0.12, 0]));
  return { position: add(stop.center, scale(dir, stop.radius * (FAR + (NEAR - FAR) * e))), target: stop.center };
}

/** A leg between two poses: pull back, cross, close in; the camera rises out of the plane on the way. */
function leg(a: { position: Vec3; target: Vec3 }, b: { position: Vec3; target: Vec3 }) {
  const dA = Math.max(1e-9, len(sub(a.position, a.target))), dB = Math.max(1e-9, len(sub(b.position, b.target)));
  const span = len(sub(b.target, a.target));
  const zp = zoomPan(dA, dB, span);
  const dirA = norm(sub(a.position, a.target)), dirB = norm(sub(b.position, b.target));
  return {
    S: zp.S,
    pose(t: number): { position: Vec3; target: Vec3 } {
      const { across, distance } = zp.at(zp.S * ease(t));
      // Up out of the plane in proportion to how far back the camera is.
      const lift = Math.min(1.2, Math.max(0, Math.log(distance / Math.max(dA, dB)) / 4));
      const dir = norm(add(lerp(dirA, dirB, ease(Math.min(1, Math.max(0, (across - 0.1) / 0.8)))), [0, lift, 0]));
      const target = lerp(a.target, b.target, across);
      return { position: add(target, scale(dir, distance)), target };
    },
  };
}

/** The whole shot, from where the camera is now. */
export class FlightPath {
  readonly legs: number[];
  private readonly paths: ReturnType<typeof leg>[];
  readonly duration: number;

  constructor(
    private readonly stops: FlightStop[],
    private readonly sun: Vec3,
    start: { position: Vec3; target: Vec3 },
  ) {
    this.paths = stops.map((s, i) => leg(i === 0 ? start : dwellPose(stops[i - 1], sun, 1), dwellPose(s, sun, 0)));
    this.legs = this.paths.map((p) => legSeconds(p.S));
    this.duration = this.legs.reduce((sum, t) => sum + t, 0) + stops.length * DWELL;
  }

  /** The camera `t` seconds into the shot. */
  at(t: number): FlightFrame {
    let time = Math.max(0, t);
    for (let i = 0; i < this.stops.length; i++) {
      const leg = this.legs[i];
      if (time < leg) {
        const s = time / leg;
        return { ...this.paths[i].pose(s), stop: -1, progress: s, heading: i, done: false };
      }
      time -= leg;
      if (time < DWELL) return { ...dwellPose(this.stops[i], this.sun, time / DWELL), stop: i, progress: time / DWELL, heading: i, done: false };
      time -= DWELL;
    }
    const last = this.stops.length - 1;
    return { ...dwellPose(this.stops[last], this.sun, 1), stop: last, progress: 1, heading: last, done: true };
  }
}
