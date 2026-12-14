import { describe, expect, it } from 'vitest';
import { NICER, nicerFor } from '../src/sim/nicer';
import { compactness, NS_RADIUS_KM, neutronFacts } from '../src/sim/neutronStar';

describe('NICER neutron stars', () => {
  it('finds a pulsar by any spelling of its name', () => {
    expect(nicerFor('PSR J0437-4715')?.radius).toBe(11.36);
    expect(nicerFor('PSR J0437−4715')?.radius).toBe(11.36);
    expect(nicerFor('J0740+6620')?.mass).toBe(2.072);
    expect(nicerFor('Crab Pulsar')).toBeUndefined();
  });

  it('has physical masses and radii: every star well outside its own photon sphere', () => {
    for (const m of NICER) {
      expect(m.mass).toBeGreaterThan(1);
      expect(m.mass).toBeLessThan(2.3);
      expect(m.radius).toBeGreaterThan(9);
      expect(m.radius).toBeLessThan(15);
      // R_s/R below 2/3: the surface is outside the photon sphere (R > 3GM/c²).
      expect(compactness(m.mass, m.radius)).toBeLessThan(2 / 3);
    }
    // The heaviest is the most compact.
    const u = NICER.map((m) => compactness(m.mass, m.radius));
    expect(Math.max(...u)).toBe(compactness(2.072, 12.39));
  });

  it("puts NICER's numbers on the star's card and uses its radius", () => {
    const rows = new Map(neutronFacts({ name: 'PSR J0740+6620', id: 1, mass: 2.072 }));
    expect(rows.get('Radius (NICER)')).toMatch(/^12\.39 /);
    expect(rows.get('Measured by')).toMatch(/2105\.06980/);
    const plain = new Map(neutronFacts({ name: 'Neutron star', id: 1, mass: 1.4 }));
    expect(plain.get('Radius')).toMatch(new RegExp(`^${NS_RADIUS_KM} km`));
    expect(plain.has('Radius (NICER)')).toBe(false);
  });
});
