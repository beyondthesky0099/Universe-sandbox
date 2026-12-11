import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { giantLengthText, type GiantRadioGalaxies } from '../src/sim/giantRadioGalaxies';

const data: GiantRadioGalaxies = JSON.parse(readFileSync(new URL('../public/data/giant-radio-galaxies.json', import.meta.url), 'utf8'));

describe('LOFAR giant radio galaxies (LoTSS-DR2, Oei et al. 2023)', () => {
  it('bundles all 2,060, longest first, every one over 0.7 Mpc', () => {
    expect(data.giants.length).toBe(2060);
    for (let i = 1; i < data.giants.length; i++) expect(data.giants[i][3]).toBeLessThanOrEqual(data.giants[i - 1][3]);
    for (const [ra, dec, z, len] of data.giants) {
      expect(ra).toBeGreaterThanOrEqual(0);
      expect(ra).toBeLessThan(360);
      // LoTSS-DR2 is a northern survey.
      expect(dec).toBeGreaterThan(-5);
      expect(z).toBeGreaterThan(0);
      expect(z).toBeLessThan(3);
      expect(len).toBeGreaterThanOrEqual(0.69);
    }
  });

  it('names Alcyoneus: 4.99 Mpc at redshift 0.247 (Oei et al. 2022)', () => {
    const [i] = data.named.find(([, n]) => n === 'Alcyoneus')!;
    const [ra, dec, z, len] = data.giants[i];
    expect(ra).toBeCloseTo(123.59, 1);
    expect(dec).toBeCloseTo(52.40, 1);
    expect(z).toBeCloseTo(0.2467, 3);
    expect(len).toBeCloseTo(4.99, 2);
    expect(giantLengthText(len)).toBe('5.0 Mpc (16 million light-years)');
  });
});
