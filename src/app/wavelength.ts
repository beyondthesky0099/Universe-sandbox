import type { App } from '../app';
import { COSMOS_BANDS, cosmosLayerShown, GALAXY_BANDS, galaxyLayerShown, VISIBLE_GALAXY, type CosmosLayer, type GalaxyLayer } from '../sim/bandLayers';
import { loadSkyBands } from '../sim/skyBands';
import { $ } from '../ui/dom';

/** Each Galaxy Map layer and its checkbox. */
const GALAXY_CHECKS: [GalaxyLayer, string][] = [
  ['nebulae', 'opt-real-nebulae'],
  ['clusters', 'opt-real-clusters'],
  ['bubbles', 'opt-real-bubbles'],
  ['neighbourhood', 'opt-real-neighbourhood'],
  ['hypervelocity', 'opt-real-hvs'],
  ['nanograv', 'opt-real-nanograv'],
  ['pulsars', 'opt-real-pulsars'],
  ['xray', 'opt-real-xray'],
  ['wr', 'opt-real-wr'],
  ['novae', 'opt-real-novae'],
  ['cepheids', 'opt-real-cepheids'],
  ['masers', 'opt-real-masers'],
  ['gaia', 'opt-gaia-stars'],
];

/** Each Universe map layer and its checkbox. */
const COSMOS_CHECKS: [CosmosLayer, string][] = [
  ['web', 'opt-cosmic-web'],
  ['cluster', 'opt-cosmos-clusters'],
  ['quasar', 'opt-cosmos-quasars'],
  ['seyfert', 'opt-cosmos-seyferts'],
  ['blazar', 'opt-cosmos-blazars'],
  ['radio', 'opt-cosmos-radio'],
  ['laniakea', 'opt-cosmos-laniakea'],
  ['zoa', 'opt-cosmos-zoa'],
  ['dark', 'opt-cosmos-dark'],
  ['grbs', 'opt-cosmos-grbs'],
  ['jwst', 'opt-cosmos-jwst'],
  ['lrd', 'opt-cosmos-lrd'],
  ['frbs', 'opt-cosmos-frbs'],
  ['cmb', 'opt-cmb'],
];

/**
 * The Wavelength menus of the Galaxy Map and the Universe map (sim/bandLayers.ts): in each band only
 * the layers that shine in it stay (each still following its checkbox), and the Galaxy's stars,
 * glow and dust, or the Universe's galaxies, take that light's look. While a band is chosen the
 * layers are applied again every so often, so ones that finish loading later obey it too.
 */
export class WavelengthUI {
  galaxyBand = '';
  cosmosBand = '';
  private timer = 0;

  constructor(private readonly app: App) {}

  wire(): void {
    void loadSkyBands()
      .then((data) => {
        for (const [id, table] of [
          ['galaxy-band', GALAXY_BANDS],
          ['cosmos-band', COSMOS_BANDS],
        ] as const) {
          const select = $<HTMLSelectElement>(id);
          for (const b of data.bands) if (table[b.key]) select.add(new Option(`${b.name} (${b.wavelength})`, b.key));
        }
      })
      .catch(() => undefined);
    $<HTMLSelectElement>('galaxy-band').addEventListener('change', (e) => this.setGalaxyBand((e.target as HTMLSelectElement).value));
    $<HTMLSelectElement>('cosmos-band').addEventListener('change', (e) => this.setCosmosBand((e.target as HTMLSelectElement).value));
    // A checkbox changed while a band is chosen: its own listener (input.ts) ran first; apply the band on top.
    for (const [, id] of GALAXY_CHECKS) $<HTMLInputElement>(id).addEventListener('change', () => this.galaxyBand && this.applyGalaxy());
    for (const [, id] of COSMOS_CHECKS) $<HTMLInputElement>(id).addEventListener('change', () => this.cosmosBand && this.applyCosmos());
  }

  setGalaxyBand(key: string): void {
    this.galaxyBand = GALAXY_BANDS[key] ? key : '';
    $<HTMLSelectElement>('galaxy-band').value = this.galaxyBand;
    $('galaxy-band-info').textContent = GALAXY_BANDS[this.galaxyBand]?.note ?? '';
    this.applyGalaxy();
  }

  setCosmosBand(key: string): void {
    this.cosmosBand = COSMOS_BANDS[key] ? key : '';
    $<HTMLSelectElement>('cosmos-band').value = this.cosmosBand;
    $('cosmos-band-info').textContent = COSMOS_BANDS[this.cosmosBand]?.note ?? '';
    this.applyCosmos();
  }

  /** From the frame loop: keep late-loading layers in step with the chosen band. */
  tick(dt: number): void {
    if (!this.galaxyBand && !this.cosmosBand) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    if (this.galaxyBand && this.app.view === 'galaxy') this.applyGalaxy();
    // Not while cosmic history has hidden everything before the first stars (CosmosView.setScaleFactor).
    if (this.cosmosBand && this.app.view === 'cosmos' && this.app.cosmos.scaleFactor === undefined) this.applyCosmos();
  }

  private applyGalaxy(): void {
    const g = this.app.galaxy;
    const band = this.galaxyBand;
    g.bandLook = GALAXY_BANDS[band] ?? VISIBLE_GALAXY;
    g.bubbles.only = GALAXY_BANDS[band]?.bubbles;
    for (const [layer, id] of GALAXY_CHECKS) {
      const on = $<HTMLInputElement>(id).checked && galaxyLayerShown(band, layer);
      if (layer === 'gaia') g.setGaiaVisible(on);
      else if (layer === 'bubbles') g.bubblesOn = on;
      else if (layer === 'neighbourhood' || layer === 'hypervelocity' || layer === 'nanograv') g.extras.setVisible(layer, on);
      else g.setRealLayerVisible(layer, on);
    }
  }

  private applyCosmos(): void {
    const c = this.app.cosmos;
    const band = this.cosmosBand;
    c.setGalaxyBrightness(COSMOS_BANDS[band]?.galaxies ?? 1);
    c.cmbGlow = COSMOS_BANDS[band]?.cmb ?? 1;
    for (const [layer, id] of COSMOS_CHECKS) {
      const on = $<HTMLInputElement>(id).checked && cosmosLayerShown(band, layer);
      switch (layer) {
        case 'web':
          c.setWebVisible(on);
          break;
        case 'cluster':
        case 'quasar':
        case 'seyfert':
        case 'blazar':
          c.setKindVisible(layer, on);
          break;
        case 'radio':
          c.setRadioLobesVisible(on);
          break;
        case 'laniakea':
          c.setLaniakeaVisible(on);
          break;
        case 'zoa':
          c.setZoneOfAvoidanceVisible(on);
          break;
        case 'dark':
          c.setDarkMatterVisible(on);
          break;
        case 'grbs':
          c.setGrbsVisible(on);
          break;
        case 'jwst':
          c.setJwstVisible(on);
          break;
        case 'lrd':
          c.setLittleRedDotsVisible(on);
          break;
        case 'frbs':
          c.setFrbsVisible(on);
          break;
        case 'cmb':
          c.setCmbVisible(on);
          break;
      }
    }
  }
}
