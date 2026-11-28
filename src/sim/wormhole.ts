/**
 * Light through a wormhole: the "Dneg" wormhole of the film Interstellar (James, von Tunzelmann,
 * Franklin & Thorne 2015, "Visualizing Interstellar's Wormhole", Am. J. Phys. 83, 486).
 *
 * Space near it is ds² = −dt² + dℓ² + r(ℓ)²(dθ² + sin²θ dφ²). ℓ runs from −∞ (the far side)
 * through the throat at ℓ = 0 to +∞ (our side). The throat is a cylinder of radius ρ and length
 * 2a, and outside it the shape eases into flat space over a lensing width set by M (eq. 5 of the
 * paper):
 *
 *   |ℓ| ≤ a:  r = ρ
 *   |ℓ| > a:  r = ρ + M (x atan x − ½ ln(1 + x²)),  x = 2(|ℓ| − a) / (πM)
 *
 * Every light ray stays in a plane through the wormhole's axis. With φ the angle around it, a ray
 * of impact parameter b obeys dℓ/dλ = p, dp/dλ = b² r′/r³, dφ/dλ = b/r² (eqs. A.7). Because the
 * wormhole is spherically symmetric, what a camera on the axis sees depends only on the angle ψ
 * between a ray and the outward direction. One table over ψ (which side the ray ends on and in
 * which direction) is enough to draw the whole picture (render/wormholeView.ts).
 *
 * Distances are in units of the throat radius ρ = 1. No wormhole is known to exist: general
 * relativity allows them only with "exotic" matter that holds the throat open.
 */

export interface WormholeShape {
  /** Half-length of the throat (units of ρ). */
  a: number;
  /** Lensing width (units of ρ). */
  M: number;
}

/** Interstellar's wormhole: a short throat with a gentle lensing width (James et al. 2015, §IV). */
export const INTERSTELLAR: WormholeShape = { a: 0.005, M: 0.05 };

/** The radius r(ℓ) of the sphere at ℓ (units of ρ). */
export function wormholeRadius(l: number, w: WormholeShape): number {
  const d = Math.abs(l) - w.a;
  if (d <= 0) return 1;
  const x = (2 * d) / (Math.PI * w.M);
  return 1 + w.M * (x * Math.atan(x) - 0.5 * Math.log1p(x * x));
}

/** dr/dℓ. */
export function wormholeSlope(l: number, w: WormholeShape): number {
  const d = Math.abs(l) - w.a;
  if (d <= 0) return 0;
  return Math.sign(l) * (2 / Math.PI) * Math.atan((2 * d) / (Math.PI * w.M));
}

export interface RayEnd {
  /** +1: back out on the camera's side; −1: through to the other side; 0: caught circling the throat. */
  side: number;
  /** Where on that side's sky it ends: the angle around the axis from the camera's own direction. */
  phi: number;
}

/**
 * Follow a light ray backwards from a camera at ℓ0 ≥ 0 (on the axis), leaving at angle ψ from
 * the outward direction, until it is far from the wormhole.
 */
export function traceRay(l0: number, psi: number, w: WormholeShape, far = Math.max(30, 2 * l0)): RayEnd {
  let l = l0;
  let p = Math.cos(psi);
  const b = wormholeRadius(l0, w) * Math.sin(psi);
  let phi = 0;
  const f = (ll: number, pp: number): [number, number, number] => {
    const r = wormholeRadius(ll, w);
    return [pp, (b * b * wormholeSlope(ll, w)) / (r * r * r), b / (r * r)];
  };
  for (let i = 0; i < 20000; i++) {
    const r = wormholeRadius(l, w);
    if (Math.abs(l) > far && l * p > 0) {
      // Far out it runs straight: add the last bend still to come, asin(b/r).
      return { side: Math.sign(l), phi: phi + Math.asin(Math.min(1, b / r)) };
    }
    // Small steps near the throat, where the shape changes over the lensing width; longer far out.
    const h = Math.min(0.02 * Math.min(1, w.M * 4) + 0.03 * Math.abs(l), 0.25 * r);
    const k1 = f(l, p);
    const k2 = f(l + (h / 2) * k1[0], p + (h / 2) * k1[1]);
    const k3 = f(l + (h / 2) * k2[0], p + (h / 2) * k2[1]);
    const k4 = f(l + h * k3[0], p + h * k3[1]);
    l += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    p += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    phi += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
  }
  return { side: 0, phi };
}

/** The table the renderer reads: for n angles ψ from 0 to π, [phi, side] pairs. */
export function rayTable(l0: number, w: WormholeShape, n = 1024): Float32Array {
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const { side, phi } = traceRay(Math.abs(l0), (i / (n - 1)) * Math.PI, w);
    out[i * 2] = phi;
    out[i * 2 + 1] = side;
  }
  return out;
}

/** How wide the hole looks from ℓ (radians, its angular radius): rays with b < ρ pass through. */
export function apparentRadius(l: number, w: WormholeShape): number {
  return Math.asin(Math.min(1, 1 / wormholeRadius(l, w)));
}
