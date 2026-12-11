import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COSMOS_BANDS, cosmosLayerShown, GALAXY_BANDS, galaxyLayerShown } from '../src/sim/bandLayers';
import type { SkyBands } from '../src/sim/skyBands';

const manifest = JSON.parse(readFileSync(new URL('../public/data/sky-bands.json', import.meta.url), 'utf8')) as SkyBands;

describe('wavelength views of the Galaxy Map and the Universe map', () => {
  it('cover every band of the sky surveys, each with a note', () => {
    const bands = manifest.bands.filter((b) => !b.skyOnly);
    for (const b of bands) {
      expect(GALAXY_BANDS[b.key]?.note.length, b.key).toBeGreaterThan(40);
      expect(COSMOS_BANDS[b.key]?.note.length, b.key).toBeGreaterThan(40);
    }
    expect(Object.keys(GALAXY_BANDS).sort()).toEqual(bands.map((b) => b.key).sort());
    expect(Object.keys(COSMOS_BANDS).sort()).toEqual(bands.map((b) => b.key).sort());
    // A Sky-tab-only map is a second look at a band the maps have.
    expect(manifest.bands.find((b) => b.key === 'xray-erosita')?.skyOnly).toBe(true);
  });

  it('show everything in visible light', () => {
    expect(galaxyLayerShown('', 'pulsars')).toBe(true);
    expect(galaxyLayerShown('', 'gaia')).toBe(true);
    expect(cosmosLayerShown('', 'zoa')).toBe(true);
    expect(cosmosLayerShown('', 'cmb')).toBe(true);
  });

  it('keep what shines in each band and drop what does not', () => {
    expect(galaxyLayerShown('radio', 'pulsars')).toBe(true);
    expect(galaxyLayerShown('radio', 'gaia')).toBe(false);
    expect(galaxyLayerShown('xray', 'xray')).toBe(true);
    expect(galaxyLayerShown('xray', 'cepheids')).toBe(false);
    expect(galaxyLayerShown('gamma', 'bubbles')).toBe(true);
    expect(galaxyLayerShown('nearir', 'gaia')).toBe(true);
    expect(galaxyLayerShown('halpha', 'nebulae')).toBe(true);
    expect(cosmosLayerShown('microwave', 'cmb')).toBe(true);
    expect(cosmosLayerShown('nearir', 'cmb')).toBe(false);
    expect(cosmosLayerShown('xray', 'cluster')).toBe(true);
    expect(cosmosLayerShown('gamma', 'blazar')).toBe(true);
    expect(cosmosLayerShown('gamma', 'web')).toBe(false);
    expect(cosmosLayerShown('radio', 'radio')).toBe(true);
    expect(cosmosLayerShown('radio', 'frbs')).toBe(true);
    // Radio and the infrared see through the Milky Way's dust: no Zone of Avoidance.
    for (const b of ['radio', 'hydrogen', 'farir', 'nearir', 'xray', 'gamma']) expect(cosmosLayerShown(b, 'zoa'), b).toBe(false);
  });

  it('make the dust glow where it shines and dim the stars where they do not', () => {
    for (const b of ['farir', 'midir', 'co']) expect(GALAXY_BANDS[b].dustGlow, b).toBeDefined();
    expect(GALAXY_BANDS.nearir.stars).toBeGreaterThanOrEqual(1);
    expect(GALAXY_BANDS.nearir.dust).toBeLessThan(0.5);
    expect(GALAXY_BANDS.uv.dust).toBeGreaterThan(1);
    for (const b of ['radio', 'xray', 'gamma']) expect(GALAXY_BANDS[b].stars, b).toBeLessThan(0.1);
    expect(COSMOS_BANDS.gamma.galaxies).toBeLessThan(COSMOS_BANDS.nearir.galaxies);
  });
});

describe('the giant bubbles by wavelength', () => {
  it('are eROSITA in X-rays and Fermi in gamma rays', () => {
    expect(GALAXY_BANDS.xray.bubbles).toBe('erosita');
    expect(GALAXY_BANDS.gamma.bubbles).toBe('fermi');
    expect(GALAXY_BANDS.radio.bubbles).toBeUndefined();
  });
});
