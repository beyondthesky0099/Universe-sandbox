/**
 * What the Galaxy Map and the Universe map show in each wavelength (the bands of
 * public/data/sky-bands.json): which layers shine in that light, how bright the Galaxy's stars, its
 * diffuse glow and its dust are, and what the view is showing you. A layer the band leaves out is
 * hidden; one it keeps still follows its own checkbox.
 */

/** Galaxy Map layers: the real-data checkboxes (opt-real-*, opt-gaia-stars). */
export type GalaxyLayer =
  | 'nebulae'
  | 'clusters'
  | 'bubbles'
  | 'neighbourhood'
  | 'hypervelocity'
  | 'nanograv'
  | 'fermi'
  | 'pulsars'
  | 'xray'
  | 'wr'
  | 'novae'
  | 'cepheids'
  | 'masers'
  | 'gaia'
  | 'candidates';

/** Universe map layers. */
export type CosmosLayer =
  | 'web'
  | 'cluster'
  | 'quasar'
  | 'seyfert'
  | 'blazar'
  | 'radio'
  | 'laniakea'
  | 'zoa'
  | 'dark'
  | 'grbs'
  | 'jwst'
  | 'lrd'
  | 'frbs'
  | 'planck'
  | 'erosita'
  | 'giantRadio'
  | 'desi'
  | 'euclid'
  | 'roman'
  | 'gammaAgn'
  | 'cmb';

type Rgb = [number, number, number];

export interface GalaxyBandLook {
  layers: GalaxyLayer[];
  /** Brightness of the Galaxy's stars, 1 as in visible light. */
  stars: number;
  /** The diffuse glow of the disc: brightness and colour. */
  glow: number;
  glowTint: Rgb;
  /** Tint of the stars. */
  starTint: Rgb;
  /** How much the dust lanes block, 1 as in visible light. */
  dust: number;
  /** Where the dust glows itself (the infrared and microwaves), the colour it glows. */
  dustGlow?: Rgb;
  /** Only one pair of the giant bubbles: the Fermi bubbles (gamma rays, the microwave haze) or eROSITA's (X-rays). */
  bubbles?: 'fermi' | 'erosita';
  note: string;
}

export interface CosmosBandLook {
  layers: CosmosLayer[];
  /** Brightness of the ordinary galaxies (the Local Volume and the cosmic web), 1 as in visible light. */
  galaxies: number;
  /** How much brighter the cosmic microwave background shows from inside it (microwaves). */
  cmb?: number;
  note: string;
}

const WHITE: Rgb = [1, 1, 1];

export const GALAXY_BANDS: Record<string, GalaxyBandLook> = {
  radio: {
    layers: ['pulsars', 'nanograv', 'masers', 'bubbles'],
    stars: 0.08,
    glow: 2.5,
    glowTint: [1, 0.45, 0.25],
    starTint: [1, 0.5, 0.35],
    dust: 0,
    note: 'Radio waves pass through the dust: the disc glows with electrons spiralling in its magnetic field. Pulsars flash here, masers mark where massive stars are forming, and the stars themselves are almost silent.',
  },
  hydrogen: {
    layers: ['neighbourhood', 'masers', 'nebulae'],
    stars: 0.06,
    glow: 2.8,
    glowTint: [0.45, 0.75, 1],
    starTint: [0.5, 0.75, 1],
    dust: 0,
    dustGlow: [0.12, 0.3, 0.55],
    note: 'The 21 cm line of cold hydrogen, the gas between the stars, which traces the whole disc and its spiral arms right through the dust.',
  },
  microwave: {
    layers: ['nebulae', 'neighbourhood', 'bubbles'],
    stars: 0.05,
    glow: 1.6,
    glowTint: [1, 0.75, 0.5],
    starTint: [1, 0.8, 0.6],
    dust: 0,
    dustGlow: [0.45, 0.3, 0.18],
    bubbles: 'fermi',
    note: 'In microwaves the Galaxy is a faint foreground: warm dust, electrons in the magnetic field and the "haze" around the centre, in front of the afterglow of the Big Bang.',
  },
  co: {
    layers: ['nebulae', 'neighbourhood', 'masers'],
    stars: 0.05,
    glow: 1.2,
    glowTint: [0.5, 1, 0.55],
    starTint: [0.6, 1, 0.6],
    dust: 0,
    dustGlow: [0.25, 0.6, 0.3],
    note: 'Carbon monoxide marks the cold, dense molecular clouds where stars are born: the dust lanes light up, and the Radcliffe Wave and the masers sit among them.',
  },
  farir: {
    layers: ['nebulae', 'clusters', 'neighbourhood', 'masers'],
    stars: 0.12,
    glow: 1.8,
    glowTint: [1, 0.65, 0.4],
    starTint: [1, 0.7, 0.45],
    dust: 0,
    dustGlow: [0.85, 0.42, 0.22],
    note: 'Far infrared is the glow of cold dust itself: the dark lanes of visible light become the brightest thing in the Galaxy, warmest around the young clusters and nebulae.',
  },
  midir: {
    layers: ['nebulae', 'clusters', 'wr', 'masers'],
    stars: 0.25,
    glow: 1.5,
    glowTint: [1, 0.8, 0.45],
    starTint: [1, 0.85, 0.55],
    dust: 0,
    dustGlow: [0.75, 0.55, 0.22],
    note: 'Mid infrared shows warm dust and the bubbles that hot young stars blow in it; the Wolf–Rayet stars sit in shells of their own dust.',
  },
  nearir: {
    layers: ['gaia', 'clusters', 'cepheids', 'hypervelocity', 'nebulae', 'novae'],
    stars: 1.15,
    glow: 1.6,
    glowTint: [1, 0.85, 0.65],
    starTint: [1, 0.88, 0.72],
    dust: 0.2,
    note: 'Near infrared sees through most of the dust: the Galaxy is its stars, old red giants above all, all the way to the bulge and the far side of the disc.',
  },
  halpha: {
    layers: ['nebulae', 'wr', 'novae', 'neighbourhood'],
    stars: 0.3,
    glow: 0.8,
    glowTint: [1, 0.4, 0.5],
    starTint: [1, 0.55, 0.6],
    dust: 1,
    note: 'Hydrogen-alpha, the red line of glowing hydrogen: the HII regions around hot young stars light up along the spiral arms, still behind the dust.',
  },
  uv: {
    layers: ['clusters', 'wr', 'novae', 'nebulae'],
    stars: 0.45,
    glow: 0.6,
    glowTint: [0.65, 0.7, 1],
    starTint: [0.65, 0.75, 1],
    dust: 1.4,
    note: 'Ultraviolet comes from the hottest stars only, young clusters, Wolf–Rayet stars and white dwarfs, and the dust blocks it even more than visible light.',
  },
  xray: {
    layers: ['xray', 'bubbles', 'neighbourhood', 'novae', 'pulsars', 'nebulae'],
    stars: 0.04,
    glow: 0.5,
    glowTint: [0.55, 0.75, 1],
    starTint: [0.6, 0.8, 1],
    dust: 0,
    bubbles: 'erosita',
    note: 'X-rays come from gas at millions of degrees: black holes and neutron stars feeding on a companion, supernova remnants, the hot Local Bubble around the Sun and the eROSITA bubbles above and below the centre.',
  },
  gamma: {
    layers: ['bubbles', 'fermi', 'xray', 'novae'],
    stars: 0.02,
    glow: 1.4,
    glowTint: [0.8, 0.5, 1],
    starTint: [0.85, 0.6, 1],
    dust: 0,
    bubbles: 'fermi',
    note: 'Gamma rays come from cosmic rays hitting the gas of the disc, from the Fermi bubbles and from pulsars: the dots are the ones Fermi sees pulsing in gamma rays. Novae flash in them too.',
  },
};

export const COSMOS_BANDS: Record<string, CosmosBandLook> = {
  radio: {
    layers: ['radio', 'giantRadio', 'quasar', 'blazar', 'seyfert', 'frbs', 'laniakea', 'dark'],
    galaxies: 0.25,
    note: 'In radio the ordinary galaxies fade: what shines are the jets and lobes of black holes, in radio galaxies (the giants LOFAR found among them, lobes millions of light-years long), quasars and blazars, and the fast radio bursts.',
  },
  hydrogen: {
    layers: ['web', 'laniakea', 'dark'],
    galaxies: 0.8,
    note: 'Hydrogen 21 cm traces the gas in spiral galaxies: radio telescopes map the cosmic web in it, and through the Milky Way, so the Zone of Avoidance closes.',
  },
  microwave: {
    layers: ['cmb', 'cluster', 'planck', 'laniakea', 'dark'],
    galaxies: 0.15,
    cmb: 4,
    note: 'Microwaves show the afterglow of the Big Bang at the edge of what we can see; galaxy clusters cast shadows in it where their hot gas scatters it (the Sunyaev–Zel\'dovich effect).',
  },
  co: {
    layers: ['web', 'jwst', 'laniakea', 'dark'],
    galaxies: 0.4,
    note: 'Carbon monoxide shows the molecular gas galaxies make stars from; at high redshift radio telescopes such as ALMA find it in the same early galaxies as Webb.',
  },
  farir: {
    layers: ['web', 'jwst', 'seyfert', 'laniakea', 'dark'],
    galaxies: 0.8,
    note: 'Far infrared is the dust warmed by young stars: dusty, star-forming galaxies, and much of all the starlight ever made, absorbed and glowing again.',
  },
  midir: {
    layers: ['seyfert', 'quasar', 'jwst', 'lrd', 'laniakea', 'dark'],
    galaxies: 0.5,
    note: 'Mid infrared picks out the hot dust around feeding black holes, in Seyferts and quasars, and Webb\'s MIRI sees the earliest galaxies and the little red dots in it.',
  },
  nearir: {
    layers: ['web', 'desi', 'euclid', 'roman', 'cluster', 'jwst', 'lrd', 'laniakea', 'dark', 'quasar'],
    galaxies: 1.1,
    note: 'Near infrared is the light of a galaxy\'s stars, little dimmed by dust: the redshift survey of the cosmic web (2MASS) was made in it, and Webb sees the first galaxies in it.',
  },
  halpha: {
    layers: ['web', 'desi', 'seyfert', 'laniakea', 'dark', 'zoa'],
    galaxies: 0.6,
    note: 'Hydrogen-alpha shows where galaxies are forming stars now, and the glowing gas around active nuclei.',
  },
  uv: {
    layers: ['web', 'desi', 'quasar', 'seyfert', 'laniakea', 'dark', 'zoa'],
    galaxies: 0.5,
    note: 'Ultraviolet comes from young, hot stars and from the discs around feeding black holes: quasars are bright in it, quiet old galaxies faint.',
  },
  xray: {
    layers: ['cluster', 'planck', 'erosita', 'quasar', 'seyfert', 'blazar', 'grbs', 'dark', 'laniakea'],
    galaxies: 0.1,
    note: 'In X-rays galaxy clusters are huge clouds of gas at 100 million degrees, more massive than all their galaxies: the gold dots are the 10,000 eROSITA found in its released half of the sky. Active nuclei and gamma-ray bursts shine too; ordinary galaxies are faint.',
  },
  gamma: {
    layers: ['gammaAgn', 'blazar', 'grbs', 'laniakea', 'dark'],
    galaxies: 0.05,
    note: 'In gamma rays the extragalactic sky is blazars, jets pointed right at us: the dots are the ones Fermi has seen with known distances. Gamma-ray bursts, the brightest explosions there are, flash in it too.',
  },
};

/** Whether a Galaxy Map layer shows in a band ('' is visible light: everything follows its checkbox). */
export function galaxyLayerShown(band: string, layer: GalaxyLayer): boolean {
  const look = GALAXY_BANDS[band];
  return !look || look.layers.includes(layer);
}

/** Whether a Universe map layer shows in a band. The galaxies themselves always do (dimmed). */
export function cosmosLayerShown(band: string, layer: CosmosLayer): boolean {
  const look = COSMOS_BANDS[band];
  return !look || look.layers.includes(layer);
}

/** The Galaxy Map's star, glow and dust look in visible light. */
export const VISIBLE_GALAXY: Omit<GalaxyBandLook, 'layers' | 'note'> = { stars: 1, glow: 1, glowTint: WHITE, starTint: WHITE, dust: 1 };
