import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agnParams, describeAgn } from '../src/sim/agn';
import { famousGalaxies, type FamousObjects } from '../src/sim/famous';
import { isActiveGalaxy } from '../src/sim/galaxies';
import { loadActiveNucleus } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { SearchIndex } from '../src/ui/search';
import { galaxyEntries } from '../src/ui/searchSources';

const famous = JSON.parse(readFileSync(new URL('../public/data/famous-objects.json', import.meta.url), 'utf8')) as FamousObjects;
const galaxies = famousGalaxies(famous.cosmos);
const phoenix = galaxies.find((g) => g.name === 'Phoenix A')!;

describe('Phoenix A', () => {
  it('sits at the heart of the Phoenix Cluster, with its black hole flagged as an estimate', () => {
    const cluster = galaxies.find((g) => g.name === 'Phoenix Cluster')!;
    expect(Math.hypot(phoenix.l - cluster.l, phoenix.b - cluster.b)).toBeLessThan(0.01);
    expect(phoenix.z).toBe(cluster.z);
    expect(phoenix.bh).toMatchObject({ mass: 1e11, estimate: true, ref: 'Brockamp et al. 2016, A&A 585, A153' });
    expect(phoenix.bh!.method).toMatch(/not a measurement/);
    expect(phoenix.cl).toBe('Q');
    expect(phoenix.sp).toBe('Q2');
    expect(isActiveGalaxy(phoenix)).toBe(true);
  });

  it('is a type 2 quasar whose mass is never called measured', () => {
    const p = agnParams(phoenix);
    expect(p.mass).toBe(1e11);
    expect(p.massMeasured).toBe(false);
    expect(p.massEstimate).toBe(true);
    expect(p.quasar2).toBe(true);
    expect(p.lbol).toBe(1e46); // quasar-bright behind its dust
    expect(p.blrAu).toBeGreaterThan(5 * p.rsAu); // the broad-line clouds sit well outside the horizon
    const text = describeAgn(p);
    expect(text).toContain('Phoenix A as a type 2 quasar');
    expect(text).toContain('100 billion');
    expect(text).toContain('orbit about 120 light-days out'); // not "1.2e+2"
    expect(text).toContain('model estimate, not a measurement');
    expect(text).not.toMatch(/typical values are used for the black-hole mass/);
  });

  it('opens as a nucleus whose stars stay in orbit', () => {
    const sim = new Simulation();
    loadActiveNucleus(sim, phoenix);
    const n = sim.bodies.length;
    expect(sim.bodies[0].mass).toBe(1e11);
    sim.advance(50, 1e6, 1e9);
    expect(sim.bodies).toHaveLength(n);
  });

  it('is found in search, as the heaviest black hole candidate', () => {
    const index = new SearchIndex();
    index.add(galaxyEntries(galaxies));
    const hit = index.search('Phoenix A')[0];
    expect(hit.name).toBe('Phoenix A');
    expect(hit.detail).toMatch(/^black hole of perhaps 100 billion M☉/);
    expect(index.search('phoenix black hole')[0].name).toBe('Phoenix A');
  });
});
