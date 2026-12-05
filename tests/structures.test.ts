import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equatorialToGalactic } from '../src/procgen/galaxy';
import { COSMIC_STRUCTURES, universeEntries } from '../src/sim/galaxies';
import { galacticToEquatorial, type LqgQuasar, VOIDS, WALLS, wallMembers } from '../src/sim/structures';
import { SGR_APOCENTRES, sagittariusDistance, sagittariusToGalactic } from '../src/render/localStructures';
import { loadRealCluster } from '../src/sim/presets';
import { Simulation } from '../src/sim/simulation';

const data = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'));
const clusters = universeEntries(data('universe-objects.json')).filter((g) => g.kind === 'cluster');

describe('the Huge-LQG (Clowes et al. 2013)', () => {
  const members = (data('huge-lqg.json') as { members: LqgQuasar[] }).members;
  it('is the paper’s 73 quasars, found again by linking SDSS DR7 quasars at 100 Mpc', () => {
    expect(members.length).toBe(73);
    // Quasars of the paper's Table 1.
    const names = members.map((m) => m.name);
    expect(names).toContain('SDSS J104139.15+143530.2');
    expect(names).toContain('SDSS J112109.76+075958.6');
    for (const m of members) {
      expect(m.z, m.name).toBeGreaterThanOrEqual(1);
      expect(m.z, m.name).toBeLessThanOrEqual(1.8);
    }
    // Its mean redshift is the 1.27 of its name.
    expect(members.reduce((t, m) => t + m.z, 0) / members.length).toBeCloseTo(1.27, 2);
  });
});

describe('walls of galaxy clusters', () => {
  it('finds the famous clusters of each wall', () => {
    const names = (wall: string) => wallMembers(WALLS.find((w) => w.name === wall)!, clusters).map((g) => g.name);
    expect(names('Sloan Great Wall')).toEqual(expect.arrayContaining(['Abell 1650', 'Abell 1651', 'Abell 1750']));
    expect(names('Horologium–Reticulum Supercluster')).toEqual(expect.arrayContaining(['Abell 3128', 'Abell 3158', 'Abell 3266']));
    for (const w of WALLS) expect(names(w.name).length, w.name).toBeGreaterThanOrEqual(10);
  });

  it('converts galactic to equatorial coordinates and back', () => {
    for (const [ra, dec] of [[10, 20], [200, -60], [354.4, 0.27], [83.6, 22]]) {
      const [l, b] = equatorialToGalactic(ra, dec);
      const [ra2, dec2] = galacticToEquatorial(l, b);
      expect(ra2).toBeCloseTo(ra, 3);
      expect(dec2).toBeCloseTo(dec, 3);
    }
  });
});

describe('voids and streams', () => {
  it('places every void bubble at its structure’s label', () => {
    for (const v of VOIDS) {
      const s = COSMIC_STRUCTURES.find((x) => x.name === v.name)!;
      expect(s, v.name).toBeDefined();
      if (v.name !== 'KBC Void') expect(Math.abs(s.d - v.d)).toBeLessThan(1);
    }
  });

  it('runs the Sagittarius Stream from the dwarf, its leading arm over the north Galactic pole', () => {
    // The dwarf sits about 1.5° off the stream's great circle.
    const [l, b] = sagittariusToGalactic(0, 0);
    expect(Math.hypot(l - 5.57, b + 14.17)).toBeLessThan(2);
    expect(sagittariusToGalactic(90, 0)[1]).toBeGreaterThan(60);
    expect(sagittariusDistance(0)).toBe(28);
  });

  it('puts the Sagittarius apocentres where Belokurov et al. 2014 measure them', () => {
    const DEG = Math.PI / 180;
    // Position (kpc, Sun at the origin, x towards the Galactic Centre) at stream longitude L.
    const at = (L: number) => {
      const [l, b] = sagittariusToGalactic(L, 0);
      const d = sagittariusDistance(L);
      return [d * Math.cos(b * DEG) * Math.cos(l * DEG), d * Math.cos(b * DEG) * Math.sin(l * DEG), d * Math.sin(b * DEG)];
    };
    const fromCentre = (v: number[]) => [v[0] - 8.2, v[1], v[2]];
    const angle = (a: number[], c: number[]) => Math.acos((a[0] * c[0] + a[1] * c[1] + a[2] * c[2]) / Math.hypot(...a) / Math.hypot(...c)) / DEG;
    const lead = at(SGR_APOCENTRES.leading.L), trail = at(SGR_APOCENTRES.trailing.L);
    // 47.8 and 102.5 kpc from the Galactic Centre.
    expect(Math.hypot(...fromCentre(lead))).toBeCloseTo(47.8, 1);
    expect(Math.hypot(...fromCentre(trail))).toBeCloseTo(102.5, 1);
    // 93.2 ± 3.5° apart seen from the Centre (99.3° from the Sun).
    expect(Math.abs(angle(fromCentre(lead), fromCentre(trail)) - 93.2)).toBeLessThan(3.5);
    expect(Math.abs(angle(lead, trail) - 99.3)).toBeLessThan(3.5);
    // Both in the northern sky, and each the farthest point of its arm.
    expect(lead[2]).toBeGreaterThan(0);
    expect(trail[2]).toBeGreaterThan(0);
    for (const dL of [-15, 15]) {
      expect(sagittariusDistance(SGR_APOCENTRES.leading.L + dL)).toBeLessThan(sagittariusDistance(SGR_APOCENTRES.leading.L));
      expect(sagittariusDistance(SGR_APOCENTRES.trailing.L + dL)).toBeLessThan(sagittariusDistance(SGR_APOCENTRES.trailing.L));
    }
  });
});

describe('R136, the Tarantula’s cluster', () => {
  it('scales gravity to its published mass and reaches heavier stars than the Gaia clusters', () => {
    const sim = new Simulation();
    loadRealCluster(sim, { id: 'R136', name: 'R136', kind: 'open', members: 2000, logAge: Math.log10(1.5e6), radiusPc: 1.5, totalMass: 1e5, maxStarMass: 30 });
    const shown = sim.bodies.reduce((t, b) => t + b.mass, 0);
    expect(sim.gravityScale * shown).toBeCloseTo(1e5, -2);
    expect(Math.max(...sim.bodies.map((b) => b.mass))).toBeGreaterThan(20); // up to the 30 M☉ cap; Gaia-era clusters stop at 20
    expect(sim.bodies.every((b) => b.kind === 'star')).toBe(true); // 1.5 million years: none has died yet
  });
});
