import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ehtImageFor, shadowDiameterKm, shadowMicroArcsec, type EhtData } from '../src/sim/eht';

const data: EhtData = JSON.parse(readFileSync(new URL('../public/data/eht.json', import.meta.url), 'utf8'));

describe("the Event Horizon Telescope's pictures", () => {
  it('has both black holes, in light and polarised light, credited', () => {
    expect(data.credit).toMatch(/EHT Collaboration.*CC BY 4\.0/);
    expect(data.images.map((i) => i.target).sort()).toEqual(['M87*', 'M87*', 'Sgr A*', 'Sgr A*']);
    for (const im of data.images) {
      expect(existsSync(new URL(`../public/${im.file}`, import.meta.url)), im.file).toBe(true);
      expect(im.paper).toMatch(/ApJL/);
    }
  });

  it('matches general relativity: each ring is just outside the shadow predicted from the mass', () => {
    for (const t of Object.values(data.targets)) {
      const predicted = shadowMicroArcsec(t.massSuns, t.distanceLy);
      // The bright ring is a little bigger than the shadow (about 5–10%), within the errors.
      expect(t.ringMicroArcsec / predicted).toBeGreaterThan(1);
      expect(t.ringMicroArcsec / predicted).toBeLessThan(1.15);
    }
    // A 10 M☉ hole's shadow: 2√27 GM/c² ≈ 153 km across.
    expect(shadowDiameterKm(10)).toBeCloseTo(153.4, 0);
  });

  it("shows Sgr A*'s own picture first for Sgr A*, M87*'s for any other", () => {
    expect(ehtImageFor('Sgr A*', data.images)?.target).toBe('Sgr A*');
    expect(ehtImageFor('Black hole', data.images)?.slug).toBe('m87');
  });
});
