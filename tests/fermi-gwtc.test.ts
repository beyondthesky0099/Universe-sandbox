import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FermiSky } from '../src/sim/fermi';
import { catalogEvents, GW_RUNS, type GwCatalogRow, type GwEvent } from '../src/sim/gwEvents';
import { synthesizeChirp } from '../src/sim/gwChirp';

const json = (p: string) => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const fermi: FermiSky = json('fermi.json');
const famous: GwEvent[] = json('gw-events.json').events;
const rows: GwCatalogRow[] = json('gw-catalog.json').events;

describe('Fermi gamma-ray sources', () => {
  it('has the catalogue counts and real blazars and pulsars', () => {
    expect(fermi.counts.sources).toBeGreaterThan(7000);
    expect(fermi.blazars.length).toBeGreaterThan(1500);
    expect(fermi.pulsars.length).toBeGreaterThan(200);
    // Brightest first: 3C 454.3, a famous flaring quasar, at z = 0.859.
    const [name, , , z, cls] = fermi.blazars[0];
    expect(name).toBe('3C 454.3');
    expect(z).toBeCloseTo(0.859, 2);
    expect(cls).toBe('fsrq');
    for (const [, l, b, z2, , flux] of fermi.blazars) {
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThan(360);
      expect(Math.abs(b)).toBeLessThanOrEqual(90);
      expect(z2).toBeGreaterThan(0);
      expect(flux).toBeGreaterThan(0);
    }
  });

  it('has Vela, Geminga (radio-quiet) and millisecond pulsars', () => {
    const vela = fermi.pulsars.find((p) => p[0] === 'J0835-4510');
    const geminga = fermi.pulsars.find((p) => p[0] === 'J0633+1746');
    expect(vela?.[3]).toBeGreaterThan(0.2);
    expect(vela?.[3]).toBeLessThan(0.35);
    expect(geminga?.[6]).toBe(0);
    expect(fermi.pulsars.filter((p) => p[5] === 1).length).toBeGreaterThan(50);
  });
});

describe('GWTC mergers', () => {
  const events = catalogEvents(rows, famous);

  it('adds every catalogued merger except the famous ones, newest run first', () => {
    expect(rows.length).toBeGreaterThan(250);
    expect(events.length).toBe(rows.length - 10); // GW200105 isn't in the confident catalogue
    for (const f of famous) expect(events.some((e) => e.name === f.name)).toBe(false);
    // The other GW190521 (a different, lighter pair that day) stays.
    expect(events.some((e) => e.name === 'GW190521_074359')).toBe(true);
    expect(events[0].group).toBe(GW_RUNS[0][1]);
    expect(events.filter((e) => e.group === 'O4b (2024–25)').length).toBeGreaterThan(100);
    const order = events.map((e) => GW_RUNS.findIndex(([, run]) => run === e.group));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('classifies and describes each merger', () => {
    const heavy = events.find((e) => e.name === 'GW231123_135430')!;
    expect(heavy.kind).toBe('BBH');
    expect(heavy.about).toMatch(/heaviest merger/);
    expect(heavy.about).toMatch(/O4a|fourth observing run/);
    for (const e of events) {
      expect(e.m1).toBeGreaterThanOrEqual(e.m2);
      if (e.kind === 'BNS') expect(e.m1).toBeLessThan(3);
      if (e.kind === 'NSBH') expect(e.m2).toBeLessThan(3);
      expect(e.about).toMatch(/billion years|million years/);
    }
  });

  it('chirps from the catalogue redshift', () => {
    const e = events.find((x) => x.z && x.z > 0.5)!;
    expect(synthesizeChirp(e).redshift).toBe(e.z);
  });
});

describe('eROSITA clusters', () => {
  const ero = json('erosita-clusters.json') as import('../src/sim/erositaClusters').ErositaClusters;
  // Galactic longitude (°) of a J2000 position.
  const galacticL = (ra: number, dec: number) => {
    const D = Math.PI / 180, a = ra * D - 192.85948 * D, d = dec * D, dG = 27.12825 * D;
    const l = 122.93192 - Math.atan2(Math.cos(d) * Math.sin(a), Math.sin(d) * Math.cos(dG) - Math.cos(d) * Math.sin(dG) * Math.cos(a)) / D;
    return ((l % 360) + 360) % 360;
  };
  it('has the eRASS1 clusters with redshifts and real masses, heaviest first, in the released half of the sky', () => {
    expect(ero.count).toBe(12247);
    expect(ero.clusters.length).toBeGreaterThan(10000);
    for (let i = 1; i < ero.clusters.length; i++) expect(ero.clusters[i][3]).toBeLessThanOrEqual(ero.clusters[i - 1][3]);
    expect(ero.clusters[0][3]).toBeLessThan(30); // no placeholder masses
    let west = 0;
    for (const [ra, dec, z] of ero.clusters) {
      expect(z).toBeGreaterThan(0);
      const l = galacticL(ra, dec);
      if (l >= 179 && l <= 360.5) west++;
    }
    expect(west / ero.clusters.length).toBeGreaterThan(0.99);
    expect(ero.named.map(([, n]) => n)).toContain('Bullet Cluster');
  });
});
