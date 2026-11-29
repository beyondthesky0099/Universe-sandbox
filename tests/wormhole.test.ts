import { describe, expect, it } from 'vitest';
import { apparentRadius, INTERSTELLAR, rayTable, traceRay, wormholeRadius, wormholeSlope } from '../src/sim/wormhole';

const w = INTERSTELLAR;

describe('the Interstellar wormhole (James et al. 2015)', () => {
  it('has a throat of radius 1 that eases smoothly into flat space', () => {
    expect(wormholeRadius(0, w)).toBe(1);
    expect(wormholeRadius(w.a, w)).toBe(1);
    expect(wormholeRadius(w.a + 1e-9, w)).toBeCloseTo(1, 6);
    // Symmetric, never narrower than the throat, and r ≈ |ℓ| far away (flat space).
    for (const l of [0.01, 0.3, 2, 10]) {
      expect(wormholeRadius(-l, w)).toBe(wormholeRadius(l, w));
      expect(wormholeRadius(l, w)).toBeGreaterThanOrEqual(1);
    }
    expect(wormholeRadius(1000, w) / 1000).toBeCloseTo(1, 2);
    // The slope matches the radius's numerical derivative.
    const l = 0.2, e = 1e-6;
    expect(wormholeSlope(l, w)).toBeCloseTo((wormholeRadius(l + e, w) - wormholeRadius(l - e, w)) / (2 * e), 5);
  });

  it('sends a ray looking away from it straight out, and one looking into it straight through', () => {
    const out = traceRay(10, 0, w);
    expect(out.side).toBe(1);
    expect(out.phi).toBeCloseTo(0, 6);
    const through = traceRay(10, Math.PI, w);
    expect(through.side).toBe(-1);
    expect(through.phi).toBeCloseTo(0, 6);
  });

  it('lets through only rays that pass within the throat (impact parameter below ρ)', () => {
    const l0 = 100;
    const r0 = wormholeRadius(l0, w);
    // ψ for impact parameter b, looking inward.
    const psi = (b: number) => Math.PI - Math.asin(b / r0);
    expect(traceRay(l0, psi(0.9), w).side).toBe(-1);
    expect(traceRay(l0, psi(1.1), w).side).toBe(1);
    expect(apparentRadius(l0, w)).toBeCloseTo(Math.asin(1 / r0), 10);
  });

  it('bends a ray passing far from the throat only slightly', () => {
    const end = traceRay(1000, Math.PI / 2, w);
    expect(end.side).toBe(1);
    // Undeflected, a ray ends where it was heading: φ = ψ. Here it bends by about 2ρ/ℓ or less.
    expect(Math.abs(end.phi - Math.PI / 2)).toBeLessThan(0.01);
  });

  it('builds a table over the whole sky', () => {
    const t = rayTable(5, w, 128);
    expect(t.length).toBe(256);
    expect(t[1]).toBe(1); // looking out
    expect(t[255]).toBe(-1); // looking in
  });
});

describe('finding the wormhole', () => {
  it('is in search, going to Andromeda', async () => {
    const { wormholeEntry } = await import('../src/ui/searchSources');
    const e = wormholeEntry();
    expect(e.name).toBe('Wormhole');
    expect(e.action).toEqual({ type: 'wormhole', galaxy: 'MESSIER031' });
  });
});
