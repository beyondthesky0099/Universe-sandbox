import * as THREE from 'three';
import { nicerFor } from '../sim/nicer';
import { loadFermi, type FermiPulsar } from '../sim/fermi';
import { FEATURE, systemFeatures, type FeatureName } from '../procgen/galaxy';
import { BHANU_PRAKASH_SEED, generateStarSystem, starSummary } from '../procgen/starSystem';
import { type GalaxyTarget, type VolumeItem } from '../render/galaxyView';
import { equatorialToGalactic, galacticToMap, MILKY_WAY_SEED, MW_CLUSTERS, pictureAxes, UNITS_PER_KPC, type GalaxyOptions } from '../procgen/galaxy';
import { CLUSTER_COLORS, loadClusters } from '../sim/clusters';
import { clusterSwarms } from '../procgen/clusterStars';
import { diameterPc, eclipticToGalactic, loadNebulae, NEBULA_COLORS } from '../sim/nebulae';
import { loadBrightStars, temperatureFromBV } from '../sim/stars';
import { loadGalacticExtras } from '../sim/galacticExtras';
import { loadFamous } from '../sim/famous';
import { loadRealCluster, loadStarToScale } from '../sim/presets';
import { estimateStar } from '../sim/starSize';
import type { UpCloseVisit } from '../sim/famous';

/** "2,150 times", "1.7 times", "0.15 times". */
function sizeText(r: number): string {
  return `${r >= 10 ? Math.round(r).toLocaleString('en-US') : r >= 1 ? r.toFixed(1) : r.toFixed(2)} times`;
}
import { kelvinToRgb } from '../sim/color';
import { loadNebulaImages, NEBULA_IMAGE_CREDIT, nebulaAtlasUrl, nebulaHdUrl, nebulaKey, tileRect, type NebulaImageAtlas } from '../sim/nebulaImages';
import type { Cloud } from '../render/nebulaClouds';
import { lightYearsText, loadWebbViews, webbViewKey, type WebbView } from '../sim/webbViews';
import { gaiaPoints, loadGaiaBright } from '../sim/gaiaBright';
import { isMillisecond, loadPulsars, pulsarName } from '../sim/pulsars';
import { loadGalacticObjects, objectFacts, objectKindLabel, type GalacticObject } from '../sim/galacticObjects';
import type { SearchEntry } from '../ui/search';
import { blackHoleFacts, loadCompactObjects, type CompactObject } from '../sim/compactObjects';
import { candidateFacts, candidateName, GAIA_PLANET_CREDIT, KIND_LABEL, loadGaiaPlanets, type GaiaCandidate } from '../sim/gaiaPlanets';
import { characteristicAge, dipoleField, formatYears, sci } from '../sim/neutronStar';
import { fmt } from '../sim/units';
import { $, escapeHtml, setFacts, toast } from '../ui/dom';
import { LOW_POWER, sleep } from './shared';
import type { App } from '../app';

/** The Galaxy Map: building galaxies, real-data layers (nebulae, clusters, Gaia stars, exoplanet hosts), bookmarks, star search and filters. */
/** The Galaxy Map layer (checkbox) an object belongs to. */
function objectLayer(o: GalacticObject): 'xray' | 'wr' | 'novae' | 'cepheids' | 'masers' {
  switch (o.kind) {
    case 'wr':
      return 'wr';
    case 'nova':
    case 'cv':
      return 'novae';
    case 'cep':
      return 'cepheids';
    case 'maser':
      return 'masers';
    default:
      return 'xray';
  }
}

function objectColor(o: GalacticObject): [number, number, number] {
  switch (o.kind) {
    case 'wr':
      return [0.8, 0.9, 1];
    case 'nova':
      return o.recurrent ? [1, 0.35, 0.15] : [1, 0.55, 0.3];
    case 'cv':
      return o.magnetic ? [1, 0.55, 0.75] : [0.95, 0.7, 0.72];
    case 'cep':
      return [1, 0.93, 0.5];
    case 'maser':
      return o.evolved ? [0.7, 1, 0.6] : [0.45, 1, 0.55];
    default:
      return o.compact === 'BH' ? [0.95, 0.55, 1] : o.compact === 'NS' ? [0.5, 0.95, 1] : [0.7, 0.8, 0.95];
  }
}

function objectLabelColor(o: GalacticObject): string {
  switch (o.kind) {
    case 'wr':
      return '#d8ecff';
    case 'nova':
      return '#ffc0a0';
    case 'cv':
      return '#ffc8d4';
    case 'cep':
      return '#fff0b0';
    case 'maser':
      return '#c0ffc8';
    default:
      return o.compact === 'BH' ? '#f0b8ff' : '#b8f4ff';
  }
}

const FAMOUS_WR = /^(WR 104|WR 140|WR 25|WR 102|WR 124|WR 134|WR 136|WR 11|Ve2-45)/;
const FAMOUS_XRB = /X-[1-9]\b|^(SS 433|Her X-1|Sco X-1|V404|GRS 1915|A0620|GX 339|4U 1820|Cir X-1|XTE J1118|GRO J1655)/;
const FAMOUS_NOVAE = /^(V1500 Cyg|GK Per|DQ Her|V603 Aql|CP Pup|V1974 Cyg|V339 Del|V1668 Cyg|V1494 Aql|V382 Vel|V5668 Sgr|HR Del|FH Ser|V533 Her|RR Pic|CP Lac|V446 Her|QU Vul|V1324 Sco|V392 Per|V1405 Cas|V1716 Sco|V1369 Cen)$/;
const FAMOUS_CVS = /^(SS Cyg|U Gem|AM Her|WZ Sge|AE Aqr|Z Cam|IP Peg|EX Hya|OY Car|TT Ari|V Sge|GP Com|HT Cas|VW Hyi|Z Cha|SU UMa|AR Sco|V455 And|BW Scl|GW Lib|AM CVn|HU Aqr|EF Eri|V834 Cen|RX And|SS Aur|DO Dra|V1223 Sgr|FO Aqr|TV Col|BG CMi|RW Tri|UX UMa|QZ Vir|ES Cet|HM Cnc|V407 Vul|MV Lyr|KR Aur)$/;
const FAMOUS_CEPHEIDS = /^(η Aql|ζ Gem|RS Pup|l Car|β Dor|SU Cas|X Sgr|W Sgr|T Mon|S Nor|Y Oph|U Sgr|FF Aql|RT Aur|T Vul|Y Sgr|SV Vul|S Mus|U Aql|AW Per|V Cen|κ Pav|BG Cru|RY Sco|WZ Sgr|SZ Tau|DT Cyg|V1334 Cyg|GH Lup|ER Car|U Car|AQ Pup|VY Car|XY Car|KN Cen|V340 Ara)$/;
const FAMOUS_MASERS = /^(W49 N|Sgr B2|Orion KL|W3\(OH\)|W51 Main|W51 IRS2|NGC 6334|NGC 7538|W75 N|VY CMa|S Per|NML Cyg|VX Sgr|W43 Main|W33 Main|DR 21A|ON 1|Sh2-252|Sh2-255|NGC 281|G009\.62\+00\.19|G023\.01-00\.41|G034\.26\+00\.15|G012\.81-00\.20|G035\.20-00\.74|Cep A|AFGL 2591|PZ Cas|V838 Mon)$/;

/** Objects worth a label on the Galaxy Map (every one is still selectable and searchable). */
function isFamousObject(o: GalacticObject): boolean {
  switch (o.kind) {
    case 'wr':
      return FAMOUS_WR.test(o.name) || ['104', '140', '25', '102', '124', '134', '136', '11'].includes(o.wr);
    case 'nova':
      // Recurrent novae, naked-eye novae and the textbook ones.
      return !!o.recurrent || (o.vpeak !== undefined && o.vpeak <= 2.5) || FAMOUS_NOVAE.test(o.name);
    case 'cv':
      return FAMOUS_CVS.test(o.name);
    case 'cep':
      return !!o.common || FAMOUS_CEPHEIDS.test(o.name);
    case 'maser':
      return FAMOUS_MASERS.test(o.name);
    default:
      return o.compact === 'BH' || FAMOUS_XRB.test(o.name);
  }
}

export class GalaxyMapUI {
  /** Fermi's gamma-ray pulsars by J name (sim/fermi.ts), for the pulsar card. */
  private fermiPulsars = new Map<string, FermiPulsar>();
  constructor(private readonly app: App) {}

  /**
   * Real black holes (the famous ones from the discovery papers, plus Gaia DR4's dormant ones):
   * selectable, and zooming in (or Enter) opens one in the Sandbox. The famous pulsars are in the
   * pulsar layer.
   */
  async showCompactObjectsOnMap(seed: number): Promise<void> {
    const objects = await loadCompactObjects().catch(() => undefined);
    if (!objects || this.app.galaxySeed !== seed) return;
    const holes = objects.filter((o) => o.kind === 'blackhole');
    this.app.blackHoleList = holes;
    this.app.galaxy.blackHolePositions = holes.map((o) => {
      const [l, b] = equatorialToGalactic(o.raDeg, o.decDeg);
      return galacticToMap(l, b, o.distanceKpc);
    });
    this.app.galaxy.addCompactObjects(
      holes.map((o, i) => {
        const ly = Math.round((o.distanceKpc * 3261.6) / 10) * 10;
        return { label: `${o.name} · black hole${o.mass ? ` · ${o.mass} M☉` : ''} · ${ly.toLocaleString('en-US')} ly`, pos: this.app.galaxy.blackHolePositions[i], kind: 'blackhole' as const, target: { bh: i } };
      }),
    );
  }

  /**
   * Every Milky Way pulsar in the ATNF catalogue at its distance: young pulsars pale blue,
   * millisecond pulsars white, magnetars magenta. The famous ones are named.
   */
  async showPulsarsOnMap(seed: number): Promise<void> {
    const all = await loadPulsars().catch(() => undefined);
    if (!all || this.app.galaxySeed !== seed) return;
    this.app.pulsarMapList = all;
    this.app.galaxy.extras.setPulsars(all);
    this.app.galaxy.pulsarPositions = all.map((p) => {
      const [l, b] = equatorialToGalactic(p.raDeg, p.decDeg);
      return galacticToMap(l, b, p.distanceKpc);
    });
    this.app.galaxy.setRealLayer(
      'pulsars',
      all.map((p, index) => {
        const [l, b] = equatorialToGalactic(p.raDeg, p.decDeg);
        const named = p.magnetar || !!p.snr || ['B0531+21', 'B1257+12', 'B1913+16', 'B1937+21'].includes(p.bname ?? '') || p.jname === 'J0437-4715';
        const ly = Math.round((p.distanceKpc * 3261.6) / 10) * 10;
        const what = p.magnetar ? 'magnetar' : isMillisecond(p) ? 'millisecond pulsar' : 'pulsar';
        const per = p.period < 1 ? `${(p.period * 1000).toPrecision(3)} ms` : `${p.period.toPrecision(3)} s`;
        return {
          pos: galacticToMap(l, b, p.distanceKpc),
          color: (p.magnetar ? [1, 0.45, 0.9] : isMillisecond(p) ? [0.9, 0.95, 1] : [0.55, 0.85, 1]) as [number, number, number],
          // A point source: a few pixels across from a few kiloparsecs away.
          size: 0.08,
          label: named ? `${pulsarName(p)}${p.snr ? ` (${p.snr})` : ''} · ${what} · ${per} · ${ly.toLocaleString('en-US')} ly` : undefined,
          labelColor: p.magnetar ? '#ff9de3' : '#b8f4ff',
          // Stop a little way off; zooming in from there (or Enter) opens it in the Sandbox.
          distance: 1,
          target: { psr: index },
        };
      }),
    );
    this.app.galaxy.setRealLayerVisible('pulsars', $<HTMLInputElement>('opt-real-pulsars').checked);
    const magnetars = all.filter((p) => p.magnetar).length;
    const msp = all.filter((p) => isMillisecond(p)).length;
    $('galaxy-info').textContent += ` ${all.length.toLocaleString('en-US')} real pulsars from the ATNF Pulsar Catalogue (blue; ${msp.toLocaleString('en-US')} millisecond pulsars in white, ${magnetars} magnetars in magenta) at their estimated distances, most from how much their radio pulses are smeared by free electrons on the way.`;
  }

  /**
   * Every X-ray binary, Wolf–Rayet star, nova, cataclysmic variable, classical Cepheid and maser
   * with a measured distance: black-hole binaries violet, neutron-star ones cyan, Wolf–Rayet stars
   * white-blue, novae orange-red, other cataclysmic variables rose, Cepheids yellow, masers green.
   * Famous ones are named; all are selectable, and zooming in (or Enter) opens one in the Sandbox.
   */
  async showGalacticObjectsOnMap(seed: number): Promise<void> {
    const [loaded, known] = await Promise.all([loadGalacticObjects().catch(() => undefined), loadCompactObjects().catch(() => [] as CompactObject[])]);
    if (!loaded || this.app.galaxySeed !== seed) return;
    // The famous black holes already have their own markers, with companions from the papers.
    const taken = known.filter((o) => o.kind === 'blackhole').map((o) => equatorialToGalactic(o.raDeg, o.decDeg));
    const all = loaded.filter((o) => (o.kind !== 'hmxb' && o.kind !== 'lmxb') || !taken.some(([l, b]) => Math.hypot((l - o.l) * Math.cos((b * Math.PI) / 180), b - o.b) < 0.05));
    this.app.galacticObjectList = all;
    this.app.galaxy.objectPositions = all.map((o) => galacticToMap(o.l, o.b, o.d));
    this.app.galaxy.objectLayers = all.map(objectLayer);
    const item = (o: GalacticObject, index: number) => {
      const ly = Math.round((o.d * 3261.6) / 10) * 10;
      return {
        pos: this.app.galaxy.objectPositions[index],
        color: objectColor(o),
        size: o.kind === 'cv' || o.kind === 'cep' ? 0.07 : 0.09,
        label: isFamousObject(o) ? `${o.kind === 'cep' && o.common ? `${o.name} (${o.common})` : o.name} · ${objectKindLabel(o)} · ${ly.toLocaleString('en-US')} ly` : undefined,
        labelColor: objectLabelColor(o),
        distance: 1,
        target: { obj: index } as GalaxyTarget,
      };
    };
    for (const layer of ['xray', 'wr', 'novae', 'cepheids', 'masers'] as const) {
      this.app.galaxy.setRealLayer(layer, all.map((o, i) => ({ o, i })).filter(({ o }) => objectLayer(o) === layer).map(({ o, i }) => item(o, i)));
      this.app.galaxy.setRealLayerVisible(layer, $<HTMLInputElement>(`opt-real-${layer}`).checked);
    }
    const count = (kind: GalacticObject['kind'] | GalacticObject['kind'][]) => all.filter((o) => (Array.isArray(kind) ? kind.includes(o.kind) : o.kind === kind)).length;
    const bh = all.filter((o) => (o.kind === 'hmxb' || o.kind === 'lmxb') && o.compact === 'BH').length;
    $('galaxy-info').textContent += ` ${count(['hmxb', 'lmxb'])} X-ray binaries with measured distances (${bh} with black holes, in violet; neutron stars in cyan) and ${count('wr')} Wolf–Rayet stars (white-blue). All ${count('nova')} known Galactic novae (orange-red, Schaefer 2022) and ${count('cv').toLocaleString('en-US')} other cataclysmic variables with Gaia distances (rose). ${count('cep').toLocaleString('en-US')} classical Cepheids (yellow) at their period–luminosity distances, and ${count('maser')} maser sources (green) with radio parallaxes, the most precise distances across the disc.`;
  }

  /**
   * Gaia DR4's exoplanet candidates at their stars' distances: planets green, brown dwarfs amber,
   * heavier or unmeasured companions grey. Gaia's confirmed planets and the 40 nearest candidate
   * planets are named.
   */
  async showGaiaPlanetsOnMap(seed: number): Promise<void> {
    const all = await loadGaiaPlanets().catch(() => undefined);
    if (!all || this.app.galaxySeed !== seed) return;
    const placed = all.filter((c) => c.distancePc && c.distancePc > 0);
    this.app.gaiaCandidateList = placed;
    this.app.galaxy.candidatePositions = placed.map((c) => {
      const [l, b] = equatorialToGalactic(c.ra, c.dec);
      return galacticToMap(l, b, c.distancePc! / 1000);
    });
    const nearestPlanets = new Set(placed.filter((c) => c.kind === 'planet').slice(0, 40));
    const colour = (c: GaiaCandidate): [number, number, number] => (c.kind === 'planet' ? [0.45, 1, 0.55] : c.kind === 'browndwarf' ? [1, 0.7, 0.3] : [0.65, 0.65, 0.7]);
    this.app.galaxy.setRealLayer(
      'candidates',
      placed.map((c, i) => {
        const ly = Math.round(c.distancePc! * 3.2616).toLocaleString('en-US');
        return {
          pos: this.app.galaxy.candidatePositions[i],
          color: colour(c),
          size: c.confirmed ? 0.08 : 0.05,
          label: c.confirmed || nearestPlanets.has(c) ? `${candidateName(c)} · ${c.confirmed ? 'Gaia planet' : `${KIND_LABEL[c.kind]} candidate`} · ${ly} ly` : undefined,
          labelColor: c.kind === 'planet' ? '#9dffb0' : '#ffd29a',
          // Stop a little way off, like the pulsars; zooming in from there (or Enter) opens it.
          distance: 1,
          target: { cand: i } as GalaxyTarget,
        };
      }),
    );
    this.app.galaxy.setRealLayerVisible('candidates', $<HTMLInputElement>('opt-real-candidates').checked);
    const count = (k: GaiaCandidate['kind']) => placed.filter((c) => c.kind === k).length.toLocaleString('en-US');
    $('galaxy-info').textContent += ` Gaia DR4's ${placed.length.toLocaleString('en-US')} exoplanet candidates: ${count('planet')} planets (green), ${count('browndwarf')} brown dwarfs (amber) and ${(placed.length - placed.filter((c) => c.kind === 'planet' || c.kind === 'browndwarf').length).toLocaleString('en-US')} heavier or unmeasured companions (grey), from the wobble of their stars, transits and radial velocities. Most are still to be confirmed. ${GAIA_PLANET_CREDIT}`;
  }

  /** Real stars from Gaia DR4 around the Sun, at their measured distances (Milky Way only). */
  async showGaiaOnMap(seed: number): Promise<void> {
    const stars = await loadGaiaBright().catch(() => undefined);
    if (!stars || this.app.galaxySeed !== seed) return;
    this.app.galaxy.setGaiaStars(gaiaPoints(stars, galacticToMap, 0.012));
    this.app.galaxy.setGaiaVisible($<HTMLInputElement>('opt-gaia-stars').checked);
    $('galaxy-info').textContent += ` Around the Sun, ${stars.count.toLocaleString('en-US')} real stars from Gaia DR4 (every star brighter than magnitude 8 with a good parallax) sit at their measured distances.`;
  }

  /** The named bright stars (Sirius, Betelgeuse, Deneb, …) at their distances, labelled (Milky Way only). */
  async showNamedStarsOnMap(seed: number): Promise<void> {
    const stars = await loadBrightStars().catch(() => undefined);
    if (!stars || this.app.galaxySeed !== seed) return;
    this.app.galaxy.setRealLayer(
      'named-stars',
      stars
        .filter((s) => s[5] && (s[6] ?? 0) > 0)
        .map(([x, y, z, , bv, name, pc]) => {
          const [l, b] = eclipticToGalactic([x, y, z]);
          const ly = pc! * 3.2616;
          return {
            pos: galacticToMap(l, b, pc! / 1000),
            color: kelvinToRgb(temperatureFromBV(bv)),
            size: 0.012,
            label: `${name} · ${ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')} ly`,
            labelColor: '#fff0c8',
            distance: 0.02,
          };
        }),
    );
  }

  /** Famous stars and objects (sim/famous.ts), labelled at their distances (Milky Way only). */
  async showFamousOnMap(seed: number): Promise<void> {
    const famous = await loadFamous();
    if (this.app.galaxySeed !== seed) return;
    this.app.galaxy.setRealLayer(
      'famous',
      famous.map.map((f) => {
        const ly = f.d * 3261.56;
        return {
          pos: galacticToMap(f.l, f.b, f.d),
          color: [1, 0.85, 0.55] as [number, number, number],
          size: 0.016,
          label: `${f.name} · ${f.approx ? '~' : ''}${ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')} ly`,
          labelColor: '#ffd9a0',
          distance: 0.02,
        };
      }),
    );
  }

  /** What the open card's main button does ("See it up close", "Enter the cluster"), if anything. */
  cardAction?: () => Promise<void>;

  /** The card of a famous object: what it is, how far, why it matters and the paper. */
  async showFamousCard(name: string): Promise<void> {
    const f = (await loadFamous()).map.find((o) => o.name === name);
    if (!f) return;
    const ly = f.d * 3261.56;
    // A measured size, or one estimated from its brightness, colour and distance.
    const est = !f.visit && f.vmag !== undefined && f.bv !== undefined ? estimateStar(f.vmag, f.bv, f.d * 1000) : undefined;
    const visit: UpCloseVisit | undefined = f.visit ?? (est && { radiusSun: Math.round(est.radius * 100) / 100, temperature: Math.round(est.temperature), mass: Math.round(est.mass * 10) / 10, ref: 'Size estimated from its brightness, colour and distance (SIMBAD photometry), not measured' });
    $('star-name').textContent = f.name;
    setFacts($('star-facts'), [
      ['Type', f.kind],
      ['Distance', `${f.approx ? 'about ' : ''}${ly < 100 ? ly.toFixed(2) : Math.round(ly).toLocaleString('en-US')} light-years`],
      ...(visit ? ([['Size', `about ${sizeText(visit.radiusSun)} the Sun’s width${f.visit ? '' : ' (estimated)'}`], ['Temperature', `${visit.temperature.toLocaleString('en-US')} K`]] as [string, string][]) : []),
      ['Why it matters', f.note],
      ['Source', f.ref],
    ]);
    this.showCardButton(visit && 'See it up close →', visit && (() => this.visitUpClose({ name: f.name, note: f.note, visit })));
  }

  /**
   * The card of a named star (Betelgeuse, Vega, …): its size, temperature and luminosity estimated
   * from its catalogued brightness, colour and distance (sim/starSize.ts), and "See it up close".
   */
  showStarCard(name: string, p: { vmag: number; bv: number; pc: number }): void {
    const e = estimateStar(p.vmag, p.bv, p.pc);
    const ly = p.pc * 3.26156;
    const visit: UpCloseVisit = { radiusSun: Math.round(e.radius * 100) / 100, temperature: Math.round(e.temperature), mass: Math.round(e.mass * 10) / 10, ref: 'Size, temperature and luminosity estimated from its catalogued brightness, colour and distance (HYG v4.1); mass typical for its kind' };
    $('star-name').textContent = name;
    setFacts($('star-facts'), [
      ['Type', `${e.type} (estimated)`],
      ['Distance', `${ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')} light-years`],
      ['Brightness', `magnitude ${p.vmag.toFixed(2)}`],
      ['Temperature', `about ${(Math.round(e.temperature / 50) * 50).toLocaleString('en-US')} K`],
      ['Size', `about ${sizeText(e.radius)} the Sun’s width`],
      ['Luminosity', `about ${Number(e.luminosity.toPrecision(2)).toLocaleString('en-US')} times the Sun’s`],
      ['Source', 'HYG v4.1 (brightness, colour, distance); size from the Flower/Torres bolometric correction'],
    ]);
    const note = `A ${e.type.toLowerCase()} ${Math.round(ly).toLocaleString('en-US')} light-years away.`;
    this.showCardButton('See it up close →', () => this.visitUpClose({ name, note, visit }));
  }

  /** A real star cluster's card: its kind, distance, size, members and age, and "Enter the cluster". */
  async showClusterCard(index: number): Promise<void> {
    const c = (await loadClusters())[index];
    if (!c) return;
    const name = c.name ?? c.id;
    const ly = (pc: number) => Math.round(pc * 3.26156).toLocaleString('en-US');
    const age = c.kind === 'globular' ? 12e9 : c.logAge !== undefined ? 10 ** c.logAge : undefined;
    $('star-name').textContent = name;
    setFacts($('star-facts'), [
      ['Type', c.kind === 'globular' ? 'Globular cluster' : c.kind === 'group' ? 'Moving group' : 'Open cluster'],
      ...(c.distancePc ? ([['Distance', `${ly(c.distancePc)} light-years`]] as [string, string][]) : []),
      ...(c.radiusPc ? ([['Size', `${ly(2 * c.radiusPc)} light-years across (half its ${c.kind === 'globular' ? 'light' : 'members'})`]] as [string, string][]) : []),
      ...(c.members ? ([['Members', `${c.members.toLocaleString('en-US')} stars found by Gaia`]] as [string, string][]) : []),
      ...(c.absMag !== undefined ? ([['Brightness', `about ${Number((10 ** (-0.4 * (c.absMag - 4.83))).toPrecision(2)).toLocaleString('en-US')} times the Sun`]] as [string, string][]) : []),
      ...(age ? ([['Age', age >= 1e9 ? `about ${(age / 1e9).toFixed(1)} billion years` : `about ${Math.round(age / 1e6).toLocaleString('en-US')} million years`]] as [string, string][]) : []),
      ['Source', c.kind === 'globular' ? 'Harris catalogue (VII/202)' : 'Hunt & Reffert 2023 (Gaia DR3)'],
    ]);
    this.showCardButton(
      c.radiusPc ? 'Enter the cluster →' : undefined,
      c.radiusPc ? () => this.enterScene(name, `A real ${c.kind === 'globular' ? 'globular' : 'open'} cluster.`, () => loadRealCluster(this.app.sim, c)) : undefined,
    );
  }

  private showCardButton(label: string | undefined, action: (() => Promise<void>) | undefined): void {
    for (const id of ['btn-star-bookmark', 'btn-star-hear', 'btn-star-neighbourhood', 'btn-star-enter', 'btn-star-fly']) $(id).classList.add('hidden');
    this.cardAction = label ? action : undefined;
    if (label && action) {
      $('btn-star-enter').textContent = label;
      $('btn-star-enter').classList.remove('hidden');
    }
    $('star-panel').classList.remove('hidden');
  }

  /** Into the Sandbox: the star of the open card at its real size, with the Sun beside it to scale. */
  visitUpClose(target: { name: string; note: string; visit: UpCloseVisit }): Promise<void> {
    return this.enterScene(target.name, target.note, () => loadStarToScale(this.app.sim, target));
  }

  /** Fade from the Galaxy Map into a Sandbox scene. */
  private async enterScene(name: string, description: string, load: () => ReturnType<typeof loadStarToScale>): Promise<void> {
    if (this.app.transitioning) return;
    this.app.transitioning = true;
    try {
      await this.app.fade(true);
      this.app.loadScenario({ name, description, load }, { zoomFrom: 30 });
      this.app.setView('system');
      await sleep(60);
      await this.app.fade(false);
      toast(`Arrived at ${name}`);
    } finally {
      this.app.transitioning = false;
    }
  }

  /** Real open and globular star clusters at their measured distances (Milky Way only). */
  async showClustersOnMap(seed: number): Promise<void> {
    const all = await loadClusters().catch(() => undefined);
    if (!all || this.app.galaxySeed !== seed) return;
    // The hand-placed showpiece clusters already carry labels; don't name them twice.
    const shown = MW_CLUSTERS.map((c) => c.name.split(' (')[0].toLowerCase());
    this.app.galaxy.setRealLayer(
      'clusters',
      all.filter((c) => c.distancePc).map((c) => {
        const pc = 2 * (c.radiusPc ?? 2);
        const size = Math.max(c.kind === 'globular' ? 0.3 : 0.1, (pc / 1000) * UNITS_PER_KPC * 6);
        const named = c.name && !shown.some((s) => c.name!.toLowerCase().startsWith(s));
        const ly = Math.round((c.distancePc! * 3.2616) / 10) * 10;
        return {
          pos: galacticToMap(c.l, c.b, c.distancePc! / 1000),
          color: CLUSTER_COLORS[c.kind],
          size,
          label: named ? `${c.name} · ${ly.toLocaleString('en-US')} ly` : undefined,
          labelColor: '#ffe3a3',
          // Close enough for the cluster's stars to fill a good part of the view.
          distance: Math.max(0.22, ((c.radiusPc ?? 3) / 1000) * UNITS_PER_KPC * 15),
        };
      }),
    );
    this.app.galaxy.setRealLayerVisible('clusters', $<HTMLInputElement>('opt-real-clusters').checked);
    // The globulars and the larger open clusters as balls of stars at their real sizes (always shown).
    this.app.galaxy.setClusterSwarms(clusterSwarms(all, LOW_POWER ? 0.5 : 1));
    const count = (k: string) => all.filter((c) => c.kind === k).length.toLocaleString('en-US');
    $('galaxy-info').textContent += ` ${count('open')} open clusters and ${count('group')} moving groups from Gaia (gold), and ${count('globular')} globular clusters (orange), at their measured distances.`;
  }

  /**
   * Real nebulae with measured distances (Milky Way only), as clouds at their true size. Those the
   * survey plates capture show their real photographs (the named ones, and about 200 more on
   * desktops); the rest glow in their emission-line colours; dark nebulae dim the light
   * behind them.
   */
  /** Webb's views on the map (sim/webbViews.ts), where the Webb flight goes: centre and volume radius. */
  webbStops: { view: WebbView; center: [number, number, number]; radius: number; url: string }[] = [];

  /** A Webb view's volume: its picture as the nebula's gas up close (the depth a model, see webbViews.ts). */
  private webbVolume(v: WebbView, k: number, fade: [number, number][]): VolumeItem {
    const center = galacticToMap(v.l, v.b, v.distanceKpc);
    const radius = ((v.distanceKpc * Math.tan((v.fieldDeg * Math.PI) / 180)) * UNITS_PER_KPC) / 2;
    const url = nebulaHdUrl(v.file);
    this.webbStops.push({ view: v, center, radius, url });
    return {
      center,
      radius,
      shape: v.kind === 'yso' ? 'refl' : v.kind,
      seed: k,
      photo: { rect: [0, 0, 1, 1], hdUrl: url },
      axes: pictureAxes(v.l, v.b, v.distanceKpc),
      centralStar: v.kind === 'pn',
      depth: v.depth,
      fade,
      credit: `${v.credit} (James Webb Space Telescope)`,
    };
  }

  async showNebulaeOnMap(seed: number): Promise<void> {
    const [all, images, webb] = await Promise.all([loadNebulae().catch(() => undefined), loadNebulaImages().catch(() => undefined), loadWebbViews().catch(() => undefined)]);
    if (!all || this.app.galaxySeed !== seed) return;
    // Phones load only the named nebulae's page (1 MB); desktops all of them.
    const pageCount = images ? (LOW_POWER ? 1 : images.pages.length) : 0;
    const atlases = await Promise.all(Array.from({ length: pageCount }, (_, p) => this.nebulaAtlas(images!, p).catch(() => undefined)));
    if (this.app.galaxySeed !== seed) return;
    const placed = all.filter((n) => n.distanceKpc);
    const imageOf = new Map((images?.images ?? []).filter((im) => atlases[im.page]).map((im) => [nebulaKey(im), im]));
    const perPage: Cloud[][] = atlases.map(() => []);
    const glow: Cloud[] = [];
    const dust: Cloud[] = [];
    const labels: { pos: [number, number, number]; label: string; color: string; size: number }[] = [];
    // Each nebula also becomes a ray-marched volume up close; the sets are [dust, glow, ...pages].
    const volumes: VolumeItem[] = [];
    // Webb's views take the place of their nebula's volume up close; the others are added after.
    this.webbStops = [];
    const webbOf = new Map((webb?.views ?? []).map((v) => [webbViewKey(v) ?? `webb:${v.name}`, v]));
    let k = 0;
    for (const n of placed) {
      const pc = diameterPc(n) ?? (n.kind === 'pn' ? 0.5 : n.kind === 'snr' ? 20 : n.kind === 'refl' ? 1 : 5);
      const size = (pc / 1000) * UNITS_PER_KPC;
      const pos = galacticToMap(n.l, n.b, n.distanceKpc!);
      const color = NEBULA_COLORS[n.kind];
      const image = n.kind === 'dark' ? undefined : imageOf.get(nebulaKey(n));
      k++;
      if (image) {
        // The image spans 2.6 catalogue radii, but never less than 3 arcminutes: a small nebula
        // fills only the middle of its picture, so the picture is drawn at its true field.
        // A soft glow in the nebula's colour gives it depth.
        const named = image.page === 0;
        const page = images!.pages[image.page];
        const rect = tileRect(page, image.tile);
        const fieldSize = ((n.distanceKpc! * 1000 * Math.tan((image.fieldDeg * Math.PI) / 180)) / 1000) * UNITS_PER_KPC;
        const photoSize = Math.max(size * 1.3, fieldSize);
        // Up close it becomes a volume that looks like the photograph from Earth's direction.
        // A nebula only a few dozen pixels across in its picture is a burnt-out blob; up close it
        // becomes its modelled shape instead. A named nebula's own 512-pixel picture (desktop) is
        // four times sharper than its atlas tile, so far fewer are too small; the best-known ones
        // have an observatory photograph (1024 pixels), sharper still. Phones load them too: one
        // file, only when flying up to it.
        const sharp = image.photo ?? image.hd;
        const hdUrl = sharp ? nebulaHdUrl(sharp) : undefined;
        const pixelsAcross = ((image.photo ? 1024 : hdUrl ? 512 : page.tile) * size * 1.3) / fieldSize;
        // A planetary nebula under 1.5′ in radius (the Ring, the Cat's Eye) burns out the plate to
        // a white disc: without a photograph, its modelled shell ([O III] inside, an Hα rim, the
        // white dwarf) is truer.
        const tiny = !image.photo && (pixelsAcross < 80 || (n.kind === 'pn' && n.radiusDeg < 0.025));
        volumes.push({
          center: pos,
          radius: tiny ? size * 0.6 : photoSize / 2,
          shape: tiny ? n.kind : 'photo',
          seed: k,
          photo: tiny ? undefined : { set: 2 + image.page, rect, hdUrl, inset: image.inset && image.photo ? { url: nebulaHdUrl(image.inset.file), rect: image.inset.rect, cover: image.inset.cover } : undefined },
          axes: pictureAxes(n.l, n.b, n.distanceKpc!),
          centralStar: n.kind === 'pn',
          // With its own sharp picture, up close it becomes glowing points at modelled depths.
          depth: tiny || !hdUrl ? undefined : n.kind === 'pn' || n.kind === 'snr' ? 'shell' : 'cloud',
          fade: [[2 + image.page, perPage[image.page].length], [1, glow.length]],
          credit: image.photo ? (image.inset ? `${image.photoCredit}; ${image.inset.name}: ${image.inset.credit}` : image.photoCredit) : undefined,
        });
        perPage[image.page].push({ pos, size: photoSize, color, tile: rect, minPx: named ? 40 : 14, brightness: 1.1, rotation: 0, puff: 0 });
        glow.push({ pos, size: size * 1.6, color, minPx: named ? 50 : 18, brightness: 0.3, rotation: k, puff: k });
      } else {
        // A few overlapping puffs spread through the nebula's volume.
        const puffs = n.kind === 'pn' ? 1 : 3;
        const set = n.kind === 'dark' ? 0 : 1;
        const first = (n.kind === 'dark' ? dust : glow).length;
        // A dark cloud with a picture is drawn from it up close when glowing gas lies behind it
        // (the Horsehead against IC 434): a silhouette. Otherwise it is modelled dust.
        const darkImage = n.kind === 'dark' ? imageOf.get(nebulaKey(n)) : undefined;
        const darkPage = darkImage ? images!.pages[darkImage.page] : undefined;
        const darkField = darkImage ? ((n.distanceKpc! * 1000 * Math.tan((darkImage.fieldDeg * Math.PI) / 180)) / 1000) * UNITS_PER_KPC : 0;
        volumes.push({
          center: pos,
          radius: darkImage ? Math.max(size * 0.6, darkField / 2) : size * 0.6,
          shape: n.kind,
          seed: k,
          photo: darkImage && darkPage ? { set: 2 + darkImage.page, rect: tileRect(darkPage, darkImage.tile), hdUrl: darkImage.photo || darkImage.hd ? nebulaHdUrl((darkImage.photo ?? darkImage.hd)!) : undefined } : undefined,
          credit: darkImage?.photo ? darkImage.photoCredit : undefined,
          backlitOnly: !!darkImage,
          axes: darkImage ? pictureAxes(n.l, n.b, n.distanceKpc!) : undefined,
          centralStar: n.kind === 'pn',
          fade: Array.from({ length: puffs }, (_, p): [number, number] => [set, first + p]),
        });
        for (let p = 0; p < puffs; p++) {
          const h = Math.sin(k * 12.9898 + p * 78.233) * 43758.5453;
          const r = (h - Math.floor(h)) * 0.3 * size;
          const a = k * 2.399 + p * 2.1, e = (p - 1) * 0.7;
          const off: [number, number, number] = puffs > 1 ? [r * Math.cos(a) * Math.cos(e), r * Math.sin(e), r * Math.sin(a) * Math.cos(e)] : [0, 0, 0];
          (n.kind === 'dark' ? dust : glow).push({
            pos: [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]],
            size: size * (puffs > 1 ? 0.75 : 1),
            color,
            minPx: n.kind === 'pn' ? 3 : 4,
            // Lynds opacity class 6 is the darkest.
            brightness: n.kind === 'dark' ? 0.35 + 0.1 * (n.opacity ?? 3) : n.kind === 'hii' ? 0.8 : 0.9,
            rotation: k * 1.7 + p,
            puff: k + p,
          });
        }
      }
      const view = webbOf.get(nebulaKey(n));
      if (view) {
        volumes[volumes.length - 1] = this.webbVolume(view, k, volumes[volumes.length - 1].fade);
        webbOf.delete(nebulaKey(n));
      }
      if (n.name) {
        const ly = Math.round((n.distanceKpc! * 3261.6) / 10) * 10;
        labels.push({ pos, label: `${n.name} · ${ly.toLocaleString('en-US')} ly`, color: n.kind === 'dark' ? '#d9b99a' : '#ffb3c8', size });
      }
    }
    for (const view of webbOf.values()) {
      k++;
      const vol = this.webbVolume(view, k, [[1, glow.length]]);
      glow.push({ pos: vol.center, size: vol.radius * 1.6, color: view.kind === 'yso' ? [1, 0.7, 0.48] : NEBULA_COLORS[view.kind], minPx: 4, brightness: 0.8, rotation: k, puff: k });
      volumes.push(vol);
      labels.push({ pos: vol.center, label: `${view.name} · ${lightYearsText(view.distanceKpc)} ly`, color: '#ffb3c8', size: vol.radius * 2 });
    }
    // In the order the Webb flight visits them.
    const order = (webb?.views ?? []).map((v) => v.name);
    this.webbStops.sort((a, b) => order.indexOf(a.view.name) - order.indexOf(b.view.name));
    this.app.galaxy.setCloudLayer(
      'nebulae',
      [{ clouds: dust, absorb: true }, { clouds: glow }, ...perPage.map((clouds, p) => ({ clouds, atlas: atlases[p] }))],
      labels,
      volumes,
    );
    this.app.galaxy.setRealLayerVisible('nebulae', $<HTMLInputElement>('opt-real-nebulae').checked);
    const count = (kind: string) => placed.filter((n) => n.kind === kind).length.toLocaleString('en-US');
    const imaged = perPage.reduce((sum, list) => sum + list.length, 0);
    $('galaxy-info').textContent += ` ${count('hii')} real HII regions (pink: hydrogen-alpha), ${count('pn')} planetary nebulae (teal: oxygen III), ${count('snr')} supernova remnants, ${count('refl')} reflection nebulae (blue: scattered starlight) and ${count('dark')} dark dust clouds (at Gaia distances of their molecular clouds) sit at their measured distances and true sizes; ${imaged.toLocaleString('en-US')} of them show their real Digitized Sky Survey photographs. Star-forming regions trace the spiral arms. ${imaged ? NEBULA_IMAGE_CREDIT : ''}`;
  }

  /** A page of the nebula-image atlas as a texture (loaded once, shared by the galaxy map and the Sky tab). */
  nebulaAtlas(images: NebulaImageAtlas, page: number): Promise<THREE.Texture> {
    let p = this.app.atlasPromises.get(page);
    if (!p) {
      p = new THREE.TextureLoader().loadAsync(nebulaAtlasUrl(images.pages[page])).then((tex) => {
        tex.anisotropy = 4;
        return tex;
      });
      this.app.atlasPromises.set(page, p);
    }
    return p;
  }

  async showExoHostsOnMap(seed: number): Promise<void> {
    const catalog = await this.app.realDataUI.getCatalog().catch(() => undefined);
    if (!catalog || this.app.galaxySeed !== seed) return;
    const hosts = catalog.hosts.filter((h) => Number.isFinite(h.distancePc) && h.distancePc > 0);
    this.app.exoMapHosts = hosts;
    this.app.galaxy.setExoHosts(
      hosts.map((h) => {
        const [l, b] = equatorialToGalactic(h.raDeg, h.decDeg);
        return { name: h.name, pos: galacticToMap(l, b, h.distancePc / 1000), temperate: h.planets.some((p) => p.habitable) };
      }),
    );
    $('galaxy-info').textContent += ` Rings near the Sun mark ${hosts.length.toLocaleString('en-US')} real stars with known exoplanets (green: has a temperate planet); click one to visit it.`;
  }

  buildGalaxy(seed: number, opts: GalaxyOptions & { origin?: string } = {}): void {
    this.app.galaxySeed = seed;
    this.app.galaxyOrigin = seed === MILKY_WAY_SEED ? 'Milky Way' : (opts.origin ?? '');
    this.app.galaxy.isMilkyWay = seed === MILKY_WAY_SEED;
    const data = this.app.galaxy.build(seed, opts);
    this.app.galaxyBuilt = true;
    this.app.features = undefined;
    this.app.scanToken++;
    this.app.store.load(seed);
    $('galaxy-name').textContent = data.name;
    $('galaxy-info').textContent =
      data.name === 'Milky Way'
        ? `Our galaxy: real structure (4 spiral arms, the Local Spur, the central bar, Sgr A*) and the real clusters and nebulae listed below at their true positions. The ${data.stars.count.toLocaleString()} explorable systems are procedural stand-ins for the ~100 billion real stars.`
        : opts.origin
          ? `A procedural stand-in for the real ${data.form} galaxy ${data.name}: its overall shape follows the real galaxy's type, but its ${data.stars.count.toLocaleString()} stars are invented. Zoom out to return to the Universe map.`
          : `${data.arms}-armed spiral · ${data.stars.count.toLocaleString()} explorable systems · ${data.clusters.length} star clusters (a procedural galaxy)`;
    this.app.exoMapHosts = [];
    if (data.name === 'Milky Way') {
      void this.showExoHostsOnMap(seed);
      void this.showCompactObjectsOnMap(seed);
      void this.showNebulaeOnMap(seed);
      void this.showClustersOnMap(seed);
      void this.showPulsarsOnMap(seed);
      void this.showGalacticObjectsOnMap(seed);
      void this.showFamousOnMap(seed);
      void this.showGaiaOnMap(seed);
      void this.showGaiaPlanetsOnMap(seed);
      void this.showNamedStarsOnMap(seed);
      void loadGalacticExtras().then((d) => this.app.galaxy.extras.setData(d)).catch(() => undefined);
      // The pulsars Fermi sees in gamma rays (sim/fermi.ts).
      void loadFermi()
        .then((f) => {
          this.fermiPulsars = new Map(f.pulsars.map((p) => [p[0], p]));
          this.app.galaxy.extras.setFermiPulsars(f.pulsars, f.counts.pulsars);
          this.app.galaxy.extras.setVisible('fermi', $<HTMLInputElement>('opt-real-fermi').checked);
        })
        .catch(() => undefined);
    }
    $<HTMLInputElement>('galaxy-seed').value = String(seed);
    $('star-panel').classList.add('hidden');
    $<HTMLSelectElement>('star-filter').value = '';
    $('filter-status').textContent = '';
    $('search-results').innerHTML = '';
    $<HTMLInputElement>('star-search').value = '';
    this.refreshMarkers();
    history.replaceState(null, '', `#galaxy=${seed}`);
  }

  refreshMarkers(): void {
    if (!this.app.galaxyBuilt) return;
    this.app.galaxy.setMarkers(this.app.store.bookmarkList, this.app.store.visitedList);
    this.renderBookmarks();
  }

  renderBookmarks(): void {
    const items = this.app.store.bookmarkList;
    $('bookmark-list').innerHTML = items
      .map((i) => `<li tabindex="0" data-index="${i}"><span>★ ${escapeHtml(this.app.galaxy.data.names[i])}</span><span class="muted">${starSummary(this.app.galaxy.data.stars.seeds[i]).spectralClass}-type</span></li>`)
      .join('');
  }

  selectTarget(target: GalaxyTarget | -1): void {
    this.app.galaxy.select(target);
    const panel = $('star-panel');
    $('btn-star-hear').classList.toggle('hidden', !(typeof target === 'object' && 'psr' in target));
    // (A famous object's card hides these, or renames Enter; every real target has them.)
    this.cardAction = undefined;
    $('btn-star-enter').textContent = 'Enter system →';
    $('btn-star-enter').classList.remove('hidden');
    $('btn-star-fly').classList.remove('hidden');
    if (target === -1) {
      panel.classList.add('hidden');
      return;
    }
    const bookmarkBtn = $('btn-star-bookmark');
    $('btn-star-neighbourhood').classList.toggle('hidden', target !== 'sol');
    if (target === 'sol') {
      $('star-name').textContent = 'The Sun · you are here';
      setFacts($('star-facts'), [
        ['Class', 'G-type star'],
        ['Mass', '1 M☉'],
        ['Age', '4.6 Gyr'],
        ['Planets', '8 (real positions today)'],
        ['Neighbours', 'Thousands of known exoplanet systems'],
      ]);
      bookmarkBtn.classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (typeof target === 'object' && 'bh' in target) {
      const o = this.app.blackHoleList[target.bh];
      $('star-name').textContent = o.name;
      setFacts($('star-facts'), blackHoleFacts(o));
      $('btn-star-bookmark').classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (typeof target === 'object' && 'cand' in target) {
      const c = this.app.gaiaCandidateList[target.cand];
      $('star-name').textContent = candidateName(c);
      setFacts($('star-facts'), candidateFacts(c));
      bookmarkBtn.classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (typeof target === 'object' && 'obj' in target) {
      const o = this.app.galacticObjectList[target.obj];
      $('star-name').textContent = o.name;
      setFacts($('star-facts'), objectFacts(o));
      bookmarkBtn.classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (typeof target === 'object' && 'psr' in target) {
      const p = this.app.pulsarMapList[target.psr];
      const gamma = this.fermiPulsars.get(p.jname);
      const nicer = nicerFor(p.jname);
      const companion = p.pbDays && p.companionMass >= 1e-3
        ? `${p.companionMass >= 1.2 ? 'neutron star' : p.companionMass >= 0.08 ? 'white dwarf' : 'evaporating star'} (~${fmt(p.companionMass)} M☉), orbit ${p.pbDays < 2 ? `${fmt(p.pbDays * 24)} hours` : `${fmt(p.pbDays)} days`}`
        : p.pbDays ? 'planets' : 'none';
      $('star-name').textContent = `${pulsarName(p)}${p.snr ? ` (${p.snr})` : ''}`;
      setFacts($('star-facts'), [
        ['Type', p.magnetar ? 'Magnetar' : isMillisecond(p) ? 'Millisecond pulsar' : 'Pulsar'],
        ['Spin period', p.period < 1 ? `${fmt(p.period * 1000)} ms` : `${fmt(p.period)} s`],
        ...(p.pdot > 0 ? ([['Magnetic field', sci(dipoleField(p.period, p.pdot), 'G')], ['Characteristic age', formatYears(characteristicAge(p.period, p.pdot))]] as [string, string][]) : []),
        ['Companion', companion],
        ['Distance', `${fmt(p.distanceKpc * 3261.6)} light-years`],
        ...(nicer ? ([['Mass and size (NICER)', `${nicer.mass} M☉ in a ball ${nicer.radius} km in radius, from the bending of its X-ray pulses (${nicer.paper})`]] as [string, string][]) : []),
        ...(gamma ? ([['Gamma rays', `Fermi sees it pulse${gamma[4] ? `: ${fmt(gamma[4] / 3.828e33)} times the Sun's whole output in gamma rays alone` : ''}${gamma[6] ? '' : ' (silent in radio)'}`]] as [string, string][]) : []),
        ['Source', ['ATNF Pulsar Catalogue', ...(gamma ? ['Fermi LAT (3PC)'] : []), ...(nicer ? ['NASA NICER'] : [])].join('; ')],
      ]);
      bookmarkBtn.classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (typeof target === 'object') {
      const host = this.app.exoMapHosts[target.exo];
      const temperate = host.planets.filter((p) => p.habitable).length;
      $('star-name').textContent = host.name;
      setFacts($('star-facts'), [
        ['Type', 'Real star with known exoplanets'],
        ['Distance', `${fmt(host.distancePc * 3.2616)} light-years`],
        ['Star mass', Number.isFinite(host.massSun) ? `${fmt(host.massSun)} M☉` : 'unknown'],
        ['Temperature', host.teffK ? `${Math.round(host.teffK).toLocaleString()} K` : 'unknown'],
        ['Confirmed planets', String(host.planets.length)],
        ['Temperate planets', String(temperate)],
        ['Source', 'NASA Exoplanet Archive'],
      ]);
      bookmarkBtn.classList.add('hidden');
      panel.classList.remove('hidden');
      return;
    }
    if (target === 'core') {
      $('star-name').textContent = 'Heart of the Galaxy';
      setFacts($('star-facts'), [
        ['Type', 'Supermassive black hole'],
        ['Mass', '400,000 M☉'],
        ['Event horizon (game)', '~6 AU'],
        ['Orbiting stars', '29'],
        ['Also', 'An infalling gas cloud, and one star on a disruption course'],
      ]);
      bookmarkBtn.classList.add('hidden');
    } else {
      const spec = generateStarSystem(this.app.galaxy.data.stars.seeds[target]);
      $('star-name').textContent = spec.star.name;
      const moons = spec.planets.reduce((n, p) => n + p.moons.length, 0);
      // The Easter egg: the hidden star named for the maker of Astrarium.
      const secret = spec.seed === BHANU_PRAKASH_SEED;
      if (secret) toast('✨ You found the hidden star. Bhanu Prakash means "light of the Sun".');
      setFacts($('star-facts'), [
        ...(secret ? ([['Name', '"Light of the Sun" (Sanskrit)'], ['Named for', 'Bhanu Prakash, who made Astrarium']] as [string, string][]) : []),
        ['Class', `${spec.star.spectralClass}-type star`],
        ['Mass', `${fmt(spec.star.mass)} M☉`],
        ['Temperature', `${Math.round(spec.star.temperature).toLocaleString()} K`],
        ['Planets', String(spec.planets.length)],
        ['Gas giants', String(spec.planets.filter((p) => p.kind === 'gas').length)],
        ['Habitable worlds', String(spec.habitableCount)],
        ['Moons', String(moons)],
        ['Asteroid belt', spec.belt ? 'Yes' : 'No'],
        ['Companion', spec.companion ? `${spec.companion.spectralClass}-type at ${fmt(spec.companion.a)} AU` : 'None'],
        ['Visited', this.app.store.isVisited(target) ? 'Yes' : 'Not yet'],
      ]);
      bookmarkBtn.classList.remove('hidden');
      bookmarkBtn.textContent = this.app.store.isBookmarked(target) ? '★ Bookmarked' : '☆ Bookmark';
    }
    panel.classList.remove('hidden');
  }

  toggleBookmark(): void {
    const t = this.app.galaxy.selected;
    if (typeof t !== 'number' || t === -1) return;
    const on = this.app.store.toggleBookmark(t);
    toast(on ? `Bookmarked ${this.app.galaxy.data.names[t]}` : 'Bookmark removed');
    this.refreshMarkers();
    this.selectTarget(t);
    if ($<HTMLSelectElement>('star-filter').value === 'bookmarked') void this.applyFilter();
  }

  /** Real objects on the map that matched the last search (by name or kind), in the order shown. */
  mapSearchHits: SearchEntry[] = [];

  search(query: string): void {
    const list = $('search-results');
    const q = query.trim().toLowerCase();
    if (q.length < 2 || !this.app.galaxyBuilt) {
      list.innerHTML = '';
      this.mapSearchHits = [];
      return;
    }
    const names = this.app.galaxy.data.names;
    const starts: number[] = [];
    const contains: number[] = [];
    for (let i = 0; i < names.length && starts.length < 8; i++) {
      const n = names[i].toLowerCase();
      if (n.startsWith(q)) starts.push(i);
      else if (contains.length < 8 && n.includes(q)) contains.push(i);
    }
    const hits = [...starts, ...contains].slice(0, 8);
    const starRows = hits.map((i) => `<li tabindex="0" data-index="${i}"><span>${escapeHtml(names[i])}</span><span class="muted">${starSummary(this.app.galaxy.data.stars.seeds[i]).spectralClass}-type</span></li>`);
    list.innerHTML = starRows.join('') || '<li class="muted">No matches</li>';
    this.mapSearchHits = [];
    // The real objects on the Milky Way map too, by name or by kind ("pulsars", "novae", "black holes"), famous first.
    if (this.app.galaxySeed !== MILKY_WAY_SEED) return;
    void this.app.searchUI.buildSearchIndex().then((index) => {
      if ($<HTMLInputElement>('star-search').value.trim().toLowerCase() !== q) return;
      this.mapSearchHits = index.search(q, 60).filter((r) => r.action.type === 'map').slice(0, 10);
      const realRows = this.mapSearchHits.map((r, k) => `<li tabindex="0" data-global="${k}"><span>${escapeHtml(r.name)}</span><span class="muted">${escapeHtml(r.kind)}</span></li>`);
      list.innerHTML = [...starRows, ...realRows].join('') || '<li class="muted">No matches</li>';
    });
  }

  /** Compute feature flags for every star, in chunks so the UI stays responsive. */
  async ensureFeatures(): Promise<Uint8Array | undefined> {
    if (this.app.features) return this.app.features;
    const token = ++this.app.scanToken;
    const seeds = this.app.galaxy.data.stars.seeds;
    const out = new Uint8Array(seeds.length);
    const status = $('filter-status');
    for (let start = 0; start < seeds.length; start += 1500) {
      if (token !== this.app.scanToken) return undefined;
      const end = Math.min(seeds.length, start + 1500);
      for (let i = start; i < end; i++) out[i] = systemFeatures(seeds[i]);
      status.textContent = `Surveying systems… ${Math.round((end / seeds.length) * 100)}%`;
      await sleep(0);
    }
    this.app.features = out;
    return out;
  }

  async applyFilter(): Promise<void> {
    const value = $<HTMLSelectElement>('star-filter').value;
    const status = $('filter-status');
    if (!value) {
      this.app.galaxy.setFilter(null);
      status.textContent = '';
      return;
    }
    let match: (i: number) => boolean;
    if (value === 'bookmarked') match = (i) => this.app.store.isBookmarked(i);
    else if (value === 'visited') match = (i) => this.app.store.isVisited(i);
    else {
      const features = await this.ensureFeatures();
      if (!features || $<HTMLSelectElement>('star-filter').value !== value) return;
      const flag = FEATURE[value as FeatureName];
      match = (i) => (features[i] & flag) !== 0;
    }
    let count = 0;
    for (let i = 0; i < this.app.galaxy.data.stars.count; i++) if (match(i)) count++;
    this.app.galaxy.setFilter(match);
    status.textContent = `${count.toLocaleString()} matching systems highlighted.`;
  }
}
