import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { comovingDistance } from '../src/sim/cosmology';
import { DESI_SLICE_DEC, fastComovingDistance, parseDesi } from '../src/sim/desi';
import { planckMassText, planckName, type PlanckCluster } from '../src/sim/planckClusters';

describe('DESI DR1 sample', () => {
  const file = readFileSync(new URL('../public/data/desi.bin', import.meta.url));
  const sample = parseDesi(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

  it('has all four tracers and the equatorial slice', () => {
    sample.counts.forEach((n, i) => expect(n).toBeGreaterThan([150000, 60000, 40000, 30000][i]));
    expect(sample.z.length).toBe(sample.counts.reduce((a, b) => a + b, 0));
    expect(sample.slice.counts[0]).toBeGreaterThan(200000);
    expect(sample.slice.counts[1]).toBeGreaterThan(150000);
    expect(sample.slice.positions.length).toBe(3 * sample.slice.z.length);
  });

  it('places each galaxy at the comoving distance for its redshift', () => {
    for (const z of [0.05, 0.5, 1, 2.5]) expect(fastComovingDistance(z)).toBeCloseTo(comovingDistance(z), 0);
    const { z, positions } = sample;
    for (let i = 0; i < z.length; i += 9973) {
      const d = Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      expect(d).toBeCloseTo(fastComovingDistance(z[i]), 0);
    }
    // Bright galaxies stay below z 0.6; quasars reach z 3.5 and beyond 6,000 Mpc.
    const bgsMax = z.subarray(0, sample.counts[0]).reduce((a, b) => Math.max(a, b), 0);
    expect(bgsMax).toBeLessThan(0.65);
    expect(z.subarray(z.length - sample.counts[3]).reduce((a, b) => Math.max(a, b), 0)).toBeGreaterThan(3);
  });

  it('keeps the slice within a degree of the celestial equator', () => {
    // The celestial north pole in the Universe frame: Dec = 90° (galactic l 122.93°, b 27.13°).
    const l = (122.93 * Math.PI) / 180;
    const b = (27.13 * Math.PI) / 180;
    const pole = [Math.cos(b) * Math.cos(l), Math.sin(b), -Math.cos(b) * Math.sin(l)];
    const { z, positions } = sample.slice;
    for (let i = 0; i < z.length; i += 4999) {
      const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
      const sinDec = (p[0] * pole[0] + p[1] * pole[1] + p[2] * pole[2]) / Math.hypot(...p);
      expect(Math.abs((Math.asin(sinDec) * 180) / Math.PI)).toBeLessThan(DESI_SLICE_DEC + 0.02);
    }
  });
});

describe('Planck SZ clusters (PSZ2)', () => {
  const clusters: PlanckCluster[] = JSON.parse(readFileSync(new URL('../public/data/planck-clusters.json', import.meta.url), 'utf8')).clusters;

  it('has every PSZ2 cluster with a redshift and mass', () => {
    expect(clusters.length).toBe(1094);
    for (const [name, l, b, z, m] of clusters) {
      expect(name).toMatch(/^PSZ2 G\d{3}\.\d\d[+-]\d\d\.\d\d$/);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(Math.abs(b)).toBeLessThanOrEqual(90);
      expect(z).toBeGreaterThan(0);
      expect(z).toBeLessThan(1.1);
      expect(m).toBeGreaterThan(0);
    }
  });

  it('names the famous ones', () => {
    const names = clusters.map(planckName);
    for (const n of ['Coma Cluster', 'Bullet Cluster', 'El Gordo', 'Abell 1689']) expect(names.some((x) => x.startsWith(n))).toBe(true);
    const gordo = clusters.find((c) => c[7] === 'El Gordo')!;
    expect(gordo[3]).toBeCloseTo(0.87, 1);
    expect(planckMassText(gordo[4])).toMatch(/quadrillion Suns/);
    expect(planckMassText(0.5)).toBe('50 trillion Suns');
  });
});
