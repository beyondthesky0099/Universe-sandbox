import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blackHoleFacts, companionTrueAnomaly, mergeCompactObjects, type CompactObject } from '../src/sim/compactObjects';
import { julianDate } from '../src/sim/ephemeris';
import { loadBlackHoleSystem } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';
import { SearchIndex } from '../src/ui/search';
import { compactEntries } from '../src/ui/searchSources';

const read = (file: string) => (JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), 'utf8')) as { objects: CompactObject[] }).objects;
const gaia = read('gaia-black-holes.json');
const famous = read('compact-objects.json');
const all = mergeCompactObjects(famous, gaia);
const find = (list: CompactObject[], name: string) => list.find((o) => o.name === name)!;
const JD_UNIX_EPOCH = 2440587.5;
const dateOf = (jd: number) => new Date((jd - JD_UNIX_EPOCH) * 86400000);

describe('Gaia DR4 black holes', () => {
  it('has all 26 named ones, dormant, each with an orbit and a periastron time', () => {
    expect(gaia).toHaveLength(26);
    for (let n = 1; n <= 26; n++) expect(find(gaia, `Gaia BH${n}`), `Gaia BH${n}`).toBeDefined();
    for (const o of gaia) {
      expect(o.catalog).toBe('Gaia DR4');
      expect(o.mass, o.name).toBeGreaterThan(5);
      expect(o.massRange![0]).toBeLessThanOrEqual(o.mass!);
      expect(o.massRange![1]).toBeGreaterThanOrEqual(o.mass!);
      expect(o.companion!.dormant).toBe(true);
      expect(o.companion!.ecc).toBeLessThan(1);
      expect(o.companion!.tPeriJd).toBeGreaterThan(2450000);
      expect(o.sourceId).toMatch(/^\d{15,20}$/);
    }
  });

  it('matches what Gaia DR4 says about the record holders', () => {
    const bh21 = find(gaia, 'Gaia BH21');
    expect(bh21.distanceKpc).toBeLessThan(0.21); // ~650 light-years
    expect(bh21.companion!.kind).toBe('whitedwarf');
    expect(Math.min(...gaia.map((o) => o.distanceKpc))).toBe(bh21.distanceKpc);
    expect(find(gaia, 'Gaia BH15').mass).toBeGreaterThan(35);
    expect(find(gaia, 'Gaia BH15').companion!.kind).toBe('giant');
    expect(find(gaia, 'Gaia BH4').companion!.periodDays).toBeLessThan(2);
    expect(find(gaia, 'Gaia BH6').companion!.kind).toBe('subdwarf');
    expect(find(gaia, 'Gaia BH2').companion!.kind).toBe('giant');
    // Gaia BH1 in DR4 agrees with its discovery paper (185.6 days, e 0.45, 480 pc).
    const bh1 = find(gaia, 'Gaia BH1');
    expect(bh1.companion!.periodDays).toBeCloseTo(185.6, 0);
    expect(bh1.companion!.ecc).toBeCloseTo(0.45, 1);
    expect(bh1.distanceKpc).toBeCloseTo(0.48, 1);
  });

  it('dates periastron from J2017.5: Gaia BH2 agrees with DR3 (J2016.0 + 52.79 days)', () => {
    const c = find(gaia, 'Gaia BH2').companion!;
    const dr3 = 2457389.0 + 52.79;
    const offset = Math.abs(((c.tPeriJd! - dr3 + c.periodDays / 2) % c.periodDays) - c.periodDays / 2);
    expect(offset).toBeLessThan(10); // days, on a 1,277-day orbit
  });

  it('keeps the papers for Gaia BH1–3 and adds Gaia DR4 phase and mass', () => {
    expect(all.filter((o) => o.kind === 'blackhole')).toHaveLength(famous.filter((o) => o.kind === 'blackhole').length + 23);
    expect(new Set(all.map((o) => o.name)).size).toBe(all.length);
    const bh1 = find(all, 'Gaia BH1');
    expect(bh1.mass).toBe(9.62);
    expect(bh1.arxiv).toBe('2209.06833');
    expect(bh1.gaiaMass).toBeCloseTo(8.69, 1);
    expect(bh1.companion!.periodDays).toBe(185.6);
    expect(bh1.companion!.tPeriJd).toBe(find(gaia, 'Gaia BH1').companion!.tPeriJd);
    expect(blackHoleFacts(bh1).find(([k]) => k === 'Mass')![1]).toContain('Gaia DR4: 8.69');
    const card = Object.fromEntries(blackHoleFacts(find(all, 'Gaia BH21')));
    expect(card.Companion).toMatch(/^white dwarf, 0\.370? M☉$/);
    expect(card.Source).toMatch(/^Gaia DR4 \(source \d+\)$/);
    expect(card.Mass).toMatch(/^10\.\d+ M☉ \(9\.\d+–11\.\d+\)$/);
  });

  it('puts the star where Gaia says it is on its orbit', () => {
    const c = { mass: 1, periodDays: 100, ecc: 0.5, kind: 'star' as const, tPeriJd: 2460000.5 };
    expect(companionTrueAnomaly(c, dateOf(2460000.5))).toBeCloseTo(0, 6);
    expect(Math.abs(companionTrueAnomaly(c, dateOf(2460050.5))!)).toBeCloseTo(Math.PI, 6);
    expect(companionTrueAnomaly(c, dateOf(2460000.5 + 7 * 100))).toBeCloseTo(0, 6);
    expect(julianDate(dateOf(2460123.25))).toBeCloseTo(2460123.25, 6);
    // At periastron the star is a(1 − e) from the hole; at apastron a(1 + e).
    const bh = find(gaia, 'Gaia BH16');
    const cc = bh.companion!;
    for (const [jd, factor] of [[cc.tPeriJd!, 1 - cc.ecc], [cc.tPeriJd! + cc.periodDays / 2, 1 + cc.ecc]] as const) {
      const sim = new Simulation();
      loadBlackHoleSystem(sim, bh, dateOf(jd));
      const [hole, star] = sim.bodies;
      const years = cc.periodDays / 365.25;
      const a = Math.cbrt(years * years * (hole.mass + star.mass));
      expect(Math.hypot(star.x - hole.x, star.y - hole.y, star.z - hole.z) / a).toBeCloseTo(factor, 4);
    }
  });

  for (const o of gaia) {
    it(`${o.name}: the companion stays on Gaia's orbit`, () => {
      const sim = new Simulation();
      loadBlackHoleSystem(sim, o, new Date('2026-12-04T00:00:00Z'));
      const [hole, star] = sim.bodies;
      expect(hole.tag).toBe('dormant');
      expect(star.kind).toBe(o.companion!.kind === 'subdwarf' ? 'star' : o.companion!.kind);
      const years = o.companion!.periodDays / 365.25;
      const a = Math.cbrt(years * years * (hole.mass + star.mass));
      const dist = () => Math.hypot(star.x - hole.x, star.y - hole.y, star.z - hole.z);
      let min = Infinity, max = 0;
      for (let k = 0; k < 40; k++) {
        sim.advance((2 * years) / 40, 1e6, 1e9);
        min = Math.min(min, dist());
        max = Math.max(max, dist());
      }
      expect(sim.bodies).toHaveLength(2);
      expect(max).toBeLessThanOrEqual(a * (1 + o.companion!.ecc) * 1.01);
      expect(min).toBeGreaterThanOrEqual(a * (1 - o.companion!.ecc) * 0.99);
    });
  }

  it('finds them in search, by Gaia spelling and source id', () => {
    const index = new SearchIndex();
    index.add(compactEntries(all));
    expect(index.search('Gaia-BH21')[0].name).toBe('Gaia BH21');
    expect(index.search('gaia bh 15')[0].name).toBe('Gaia BH15');
    const bh4 = find(gaia, 'Gaia BH4');
    expect(index.search(bh4.sourceId!)[0].name).toBe('Gaia BH4');
    expect(index.search('Gaia BH1')[0].name).toBe('Gaia BH1');
  });
});
