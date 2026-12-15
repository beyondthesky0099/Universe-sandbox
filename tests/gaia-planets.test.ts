import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { candidateFacts, candidateMass, candidateName, describeCandidate, loadCandidateSystem, parseCandidates, type GaiaCandidate } from '../src/sim/gaiaPlanets';
import { Simulation } from '../src/sim/simulation';
import { JUPITER_MASS } from '../src/sim/units';
import { SearchIndex } from '../src/ui/search';
import { candidateEntries } from '../src/ui/searchSources';

const all = parseCandidates(JSON.parse(readFileSync(new URL('../public/data/gaia-planets.json', import.meta.url), 'utf8')));
const named = (name: string) => all.find((c) => c.confirmed === name)!;

describe('Gaia DR4 planet candidates', () => {
  it('has the whole list, one entry per star, none of them rejected ones', () => {
    expect(all.length).toBeGreaterThan(9000);
    expect(new Set(all.map((c) => c.sourceId)).size).toBe(all.length);
    for (const c of all) {
      expect(c.ids.length, c.sourceId).toBeGreaterThan(0);
      for (const id of c.ids) expect(id).toMatch(/^Gaia-(ASOI|TROI|RVOI)-\d{5}$/);
      expect(c.sourceId).toMatch(/^\d{6,20}$/);
      expect(c.methods.length).toBeGreaterThan(0);
    }
    // Most are placed at a distance; the planets far outnumber the unmeasured ones.
    expect(all.filter((c) => c.distancePc).length / all.length).toBeGreaterThan(0.98);
    expect(all.filter((c) => c.kind === 'planet').length).toBeGreaterThan(2000);
  });

  it('calls each companion by its mass: planet below 13 Jupiters, brown dwarf to 80', () => {
    for (const c of all) {
      const mJ = c.massMj ?? c.minMassMj;
      if (mJ === undefined) continue;
      expect(c.kind, c.ids[0]).toBe(mJ < 13 ? 'planet' : mJ < 80 ? 'browndwarf' : 'star');
      if (c.massRangeMj) expect(c.massRangeMj[0]).toBeLessThanOrEqual(c.massRangeMj[1]);
    }
  });

  it('matches the published Gaia planets', () => {
    // Gaia-4b (Stefansson et al. 2025): 571 days, 11.8 Jupiter masses, e 0.34.
    const g4 = named('Gaia-4b');
    expect(g4.methods).toContain('astrometry');
    expect(g4.periodDays!).toBeGreaterThan(550);
    expect(g4.periodDays!).toBeLessThan(600);
    expect(g4.massMj!).toBeGreaterThan(10);
    expect(g4.massMj!).toBeLessThan(14);
    expect(g4.kind).toBe('planet');
    // Gaia-1b and Gaia-2b (Panahi et al. 2022): hot Jupiters on 3.05- and 3.69-day transits.
    for (const [name, period] of [['Gaia-1b', 3.0526], ['Gaia-2b', 3.6915]] as const) {
      const c = named(name);
      expect(c.methods).toContain('transit');
      expect(c.periodDays!).toBeCloseTo(period, 2);
      expect(c.radiusRj!).toBeGreaterThan(0.9);
      expect(c.radiusRj!).toBeLessThan(1.6);
    }
    // Gaia-5b's candidate comes from its DR3 orbit (Stefansson et al. 2025: 358.6 days, e 0.64,
    // tilted 129.7°, 20.9 Jupiter masses); DR3's Thiele–Innes constants give the tilt.
    const g5 = named('Gaia-5b');
    expect(g5.solution).toBe('DR3 Orbital');
    expect(g5.periodDays!).toBeCloseTo(358, -1);
    expect(g5.incDeg!).toBeCloseTo(129.7, 0);
    expect(g5.massMj!).toBeGreaterThan(18);
    expect(g5.massMj!).toBeLessThan(26);
    // Every confirmed one has an orbit (the two-orbit fits included).
    for (const c of all.filter((x) => x.confirmed)) expect(c.periodDays, c.confirmed).toBeGreaterThan(0);
  });

  it('opens a star with its companion on the orbit Gaia measured', () => {
    const g4 = named('Gaia-4b');
    const sim = new Simulation();
    loadCandidateSystem(sim, g4);
    expect(sim.bodies).toHaveLength(2);
    const [star, planet] = sim.bodies;
    expect(planet.mass).toBeCloseTo(g4.massMj! * JUPITER_MASS, 6);
    expect(planet.name).toBe('Gaia-4b');
    const r = Math.hypot(planet.x - star.x, planet.y - star.y, planet.z - star.z);
    expect(r).toBeGreaterThan(g4.aAu! * (1 - g4.ecc!) * 0.99);
    expect(r).toBeLessThan(g4.aAu! * (1 + g4.ecc!) * 1.01);
    // Without an orbit, only the star.
    const drift = { ...g4, periodDays: undefined } as GaiaCandidate;
    const sim2 = new Simulation();
    loadCandidateSystem(sim2, drift);
    expect(sim2.bodies).toHaveLength(1);
    // A transit-only planet takes a mass from its size.
    expect(candidateMass({ ...named('Gaia-1b') })).toBeCloseTo(JUPITER_MASS, 6);
  });

  it('says how it was found and what is measured', () => {
    const facts = Object.fromEntries(candidateFacts(named('Gaia-4b')));
    expect(facts['Status']).toContain('Gaia-4b');
    expect(facts['Found by']).toContain('astrometry');
    expect(facts['Mass']).toContain('Jupiter masses');
    expect(facts['Source']).toContain('Gaia DR4');
    expect(describeCandidate(named('Gaia-1b'))).toContain('dimming');
    expect(candidateName(all.find((c) => !c.confirmed)!)).toMatch(/^Gaia-/);
  });

  it('can be found by Gaia id, confirmed name and known system', () => {
    const index = new SearchIndex();
    index.add(candidateEntries(all));
    expect(index.search('Gaia-4b')[0].name).toBe('Gaia-4b');
    const g4 = named('Gaia-4b');
    expect(index.search(g4.ids[0])[0].name).toBe('Gaia-4b');
    expect(index.search(`Gaia DR4 ${g4.sourceId}`)[0].name).toBe('Gaia-4b');
    const known = all.find((c) => c.known && !c.confirmed)!;
    expect(index.search(`${known.known} (Gaia)`).map((r) => r.name)).toContain(candidateName(known));
  });
});
