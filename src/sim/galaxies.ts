/**
 * Real galaxies beyond the Milky Way (built by scripts/build-galaxies.mjs):
 *  - the Local Volume, from the Updated Nearby Galaxy Catalog (Karachentsev et al. 2013), and
 *  - the cosmic web, from the 2MASS Redshift Survey (Huchra et al. 2012).
 *
 * Map coordinates are megaparsecs with the Milky Way at the origin, the galactic plane
 * horizontal (scene x, z) and the north galactic pole up (+y):
 * galactic (x toward l = 0, y toward l = 90°, z north) → scene (x, z, −y).
 */

import { CMB_DISTANCE_MPC, comovingDistance, H0 } from './cosmology';

export const LY_PER_MPC = 3.2616e6;

/** What a Universe map entry is: a galaxy unless said otherwise. */
export type CosmosKind = 'galaxy' | 'cluster' | 'quasar' | 'seyfert' | 'blazar';

/** Véron-Cetty & Véron class: quasar, Seyfert galaxy or LINER, BL Lac object. */
export type AgnClass = 'Q' | 'A' | 'B';

/** An active nucleus: the Véron class and spectrum code, with the catalogue's magnitude and 5 GHz flux (Jy). */
export interface ActiveNucleus {
  name: string;
  cl: AgnClass;
  sp: string;
  vmag?: number;
  radio?: number;
}

/** A measured central black hole: mass (M☉), how it was measured, and the paper. */
export interface BlackHoleMass {
  mass: number;
  method: string;
  ref: string;
  /** A model estimate, not a measurement (Phoenix A): said so wherever the mass is shown. */
  estimate?: boolean;
}

export interface LocalGalaxy {
  name: string;
  kind?: CosmosKind;
  /** A familiar name (Sombrero Galaxy, Coma Cluster) from the catalogue. */
  common?: string;
  /** Redshift, for objects placed by it. */
  z?: number;
  /** Rich clusters: Abell richness class (0–5), member count and Bautz–Morgan type. */
  rich?: number;
  count?: number;
  bm?: string;
  /** Quasars, Seyferts and blazars: V magnitude, Véron class and spectrum code, 5 GHz flux (Jy). */
  vmag?: number;
  cl?: AgnClass;
  sp?: string;
  radio?: number;
  /** A galaxy whose nucleus is in the Véron catalogue carries it here (markActiveHosts). */
  agn?: ActiveNucleus;
  /** The measured mass of its central black hole, where a paper has one. */
  bh?: BlackHoleMass;
  /** Radio galaxies: the size of their radio lobes (sim/radioLobes.ts). */
  radioLobes?: { sizeKpc: number; lasDeg: number; survey: string; measured?: string; fr?: 'I' | 'II'; ref?: string };
  /** Record holders: why they matter, and the paper. */
  note?: string;
  ref?: string;
  /** A named galaxy listed under another name in the 2MASS Redshift Survey (AGN hosts use it). */
  surveyName?: string;
  /** Famous objects (sim/famous.ts): what it is, in words; other names; not a galaxy to enter. */
  label?: string;
  aliases?: string[];
  noVisit?: boolean;
  /** Galactic longitude and latitude (degrees) and distance from the Sun (Mpc). */
  l: number;
  b: number;
  d: number;
  /** de Vaucouleurs T-type: ≤ −1 elliptical/lenticular, 0–8 spiral, 9–10 irregular. */
  t?: number;
  /** Dwarf morphology (Sph, Im, Ir, dE, BCD, ...). */
  m?: string;
  /** Major linear diameter (kpc). */
  size?: number;
  /** Axis ratio and inclination (degrees from face-on). */
  ba?: number;
  inc?: number;
  /** Position angle of the major axis on the sky (degrees, north through east), from HyperLEDA. */
  pa?: number;
  /** log10 Ks-band luminosity, total mass within the Holmberg radius, and HI gas mass (solar units). */
  lk?: number;
  mass?: number;
  hi?: number;
  /** Heliocentric radial velocity (km/s): negative means approaching. */
  v?: number;
  /** The neighbour that disturbs it most. */
  md?: string;
  /** Distance from redshift (Hubble's law) rather than a direct measurement. */
  zd?: boolean;
}

/** [galactic l, b (degrees), cz (km/s), total Ks magnitude] */
export type WebGalaxy = [number, number, number, number];

export interface WebCatalog {
  H0: number;
  galaxies: WebGalaxy[];
}

export type GalaxyForm = 'spiral' | 'elliptical' | 'lenticular' | 'irregular' | 'dwarf spheroidal';

/** Galactic (l, b, d) → map position (Mpc). */
export function galacticToCosmos(lDeg: number, bDeg: number, dMpc: number): [number, number, number] {
  const l = (lDeg * Math.PI) / 180;
  const b = (bDeg * Math.PI) / 180;
  const x = dMpc * Math.cos(b) * Math.cos(l);
  const y = dMpc * Math.cos(b) * Math.sin(l);
  const z = dMpc * Math.sin(b);
  return [x, z, -y];
}

export function localPosition(g: LocalGalaxy): [number, number, number] {
  return g.name === 'Milky Way' ? [0, 0, 0] : galacticToCosmos(g.l, g.b, g.d);
}

/** Distance from redshift (Hubble's law). */
export function webPosition(w: WebGalaxy, H0: number): [number, number, number] {
  return galacticToCosmos(w[0], w[1], w[2] / H0);
}

export function galaxyForm(g: Pick<LocalGalaxy, 't' | 'm'>): GalaxyForm {
  // Dwarf morphology codes from the catalogue take precedence over the T-type.
  if (g.m === 'Sph' || g.m === 'Tr') return 'dwarf spheroidal';
  if (g.m?.startsWith('dE')) return 'elliptical'; // dE, dEem: dwarf ellipticals such as M32
  if (g.m?.startsWith('dS0')) return 'lenticular';
  const t = g.t ?? 9;
  if (t <= -3) return 'elliptical';
  if (t <= 0) return 'lenticular';
  if (t <= 8) return 'spiral';
  return 'irregular';
}

/** Well-known names for catalogue entries. */
const COMMON: Record<string, string> = {
  'Milky Way': 'Milky Way',
  MESSIER031: 'Andromeda Galaxy (M31)',
  MESSIER033: 'Triangulum Galaxy (M33)',
  MESSIER032: 'M32',
  NGC0205: 'M110',
  LMC: 'Large Magellanic Cloud',
  SMC: 'Small Magellanic Cloud',
  'Sag dSph': 'Sagittarius Dwarf',
  NGC5128: 'Centaurus A',
  MESSIER081: "Bode's Galaxy (M81)",
  MESSIER082: 'Cigar Galaxy (M82)',
  NGC5194: 'Whirlpool Galaxy (M51)',
  NGC5195: 'NGC 5195 (M51b)',
  MESSIER101: 'Pinwheel Galaxy (M101)',
  MESSIER083: 'Southern Pinwheel (M83)',
  NGC0253: 'Sculptor Galaxy',
  MESSIER094: 'M94',
  MESSIER063: 'Sunflower Galaxy (M63)',
  MESSIER064: 'Black Eye Galaxy (M64)',
  MESSIER106: 'M106',
  NGC4594: 'Sombrero Galaxy (M104)',
  MESSIER104: 'Sombrero Galaxy (M104)',
  NGC6822: "Barnard's Galaxy",
  IC0342: 'IC 342 (hidden galaxy)',
  'Maffei 1': 'Maffei 1',
  'Maffei 2': 'Maffei 2',
  NGC0300: 'NGC 300',
  NGC0055: 'NGC 55',
  NGC2403: 'NGC 2403',
  NGC4945: 'NGC 4945',
  IC1613: 'IC 1613',
  WLM: 'Wolf–Lundmark–Melotte',
  MESSIER087: 'M87 (Virgo A)',
  MESSIER049: 'M49',
  MESSIER060: 'M60',
  MESSIER084: 'M84',
  MESSIER086: 'M86',
  MESSIER077: 'M77 (Cetus A)',
  NGC1316: 'Fornax A',
  // Messier galaxies of the Local Volume, which its catalogue lists by NGC number.
  NGC5055: 'Sunflower Galaxy (M63)',
  NGC4826: 'Black Eye Galaxy (M64)',
  NGC3627: 'M66 (Leo Triplet)',
  NGC0628: 'Phantom Galaxy (M74)',
  NGC5236: 'Southern Pinwheel (M83)',
  NGC4736: 'M94',
  NGC3351: 'M95',
  NGC3368: 'M96',
  NGC4258: 'M106',
  NGC3556: 'Surfboard Galaxy (M108)',
  NGC3379: 'M105',
  // Famous galaxies that the catalogues list only by number.
  NGC3628: 'Hamburger Galaxy (NGC 3628)',
  NGC6946: 'Fireworks Galaxy (NGC 6946)',
  NGC4676A: 'Mice Galaxies (NGC 4676)',
  UGC10214: 'Tadpole Galaxy (UGC 10214)',
  UGC02885: 'Rubin’s Galaxy (UGC 2885)',
  NGC6872: 'Condor Galaxy (NGC 6872)',
  UGC01810: 'Arp 273, the “Rose” (UGC 1810)',
  NGC6027: 'Seyfert’s Sextet (NGC 6027)',
  'H 1413+117': 'Cloverleaf Quasar (H1413+117)',
  'Q 0957+561A': 'Twin Quasar (Q0957+561)',
  NGC1399: 'NGC 1399 (Fornax Cluster centre)',
};

/** The catalogue name made readable: "M31", "NGC 253", "Abell 1656". */
export function catalogueName(name: string): string {
  const n = name.trim();
  const messier = n.match(/^MESSIER0*(\d+)$/);
  if (messier) return `M${messier[1]}`;
  const cat = n.match(/^(NGC|IC|UGC|UGCA|PGC|ESO|DDO|KK|KKH|KKs|MCG|MRK|CGCG|KUG|ARK|AM|WKK)0*(\d.*)$/);
  if (cat) return `${cat[1]} ${cat[2]}`;
  return n.replace(/\.0$/, '');
}

/** Readable name: well-known names, then catalogue common names, then "M31"/"NGC 253"-style numbers. */
export function displayName(g: Pick<LocalGalaxy, 'name' | 'common'>): string {
  const n = g.name.trim();
  if (COMMON[n]) return COMMON[n];
  const cat = catalogueName(n);
  if (g.common) return g.common.includes(cat) ? g.common : `${g.common} (${cat})`;
  return cat;
}

/** True for objects worth a permanent label on the map. */
export function isFamous(g: Pick<LocalGalaxy, 'name' | 'common' | 'note' | 'bh'>): boolean {
  return !!COMMON[g.name.trim()] || !!g.common || !!g.note || !!g.bh;
}

/** What Véron's spectrum codes mean (its ReadMe, note 3). */
const SPECTRA: Record<string, string> = {
  S1: 'Seyfert 1',
  'S1.0': 'Seyfert 1.0',
  'S1.2': 'Seyfert 1.2',
  'S1.5': 'Seyfert 1.5',
  'S1.8': 'Seyfert 1.8',
  'S1.9': 'Seyfert 1.9',
  S1n: 'narrow-line Seyfert 1',
  S1h: 'Seyfert 2 with hidden broad lines (seen in polarized light)',
  S1i: 'Seyfert with broad infrared lines',
  S2: 'Seyfert 2',
  'S2?': 'probable Seyfert 2',
  S3: 'LINER',
  S3b: 'LINER with broad lines',
  S3h: 'LINER with hidden broad lines',
  S: 'Seyfert',
  'S?': 'possible Seyfert',
  H2: 'nuclear H II region',
  Q2: 'type-2 (obscured) quasar',
  HP: 'highly polarized',
  BL: 'BL Lac object',
  'BL?': 'probable BL Lac object',
  '?': 'questionable BL Lac object',
};

/** One line for a Véron class and spectrum code: "Seyfert 2 galaxy", "Quasar (highly polarized: a blazar)". */
export function agnTypeLabel(cl: AgnClass, sp: string): string {
  const code = sp.trim();
  if (cl === 'B') return code === 'HP' ? 'BL Lac object (blazar, highly polarized)' : code && SPECTRA[code] ? `${SPECTRA[code]} (blazar)` : 'BL Lac object (blazar)';
  if (cl === 'Q') {
    if (code === 'HP') return 'Quasar (highly polarized: a blazar)';
    if (code === 'Q2') return 'Type-2 (obscured) quasar';
    if (code.startsWith('S1n')) return 'Narrow-line quasar';
    if (code === 'S2') return 'Type-2 quasar';
    if (code.startsWith('S3')) return `Quasar with a ${SPECTRA[code] ?? 'LINER'} spectrum`;
    return 'Quasar';
  }
  const what = SPECTRA[code] ?? 'active';
  return code === 'H2' ? 'Galaxy with a nuclear starburst (H II spectrum)' : /LINER|hidden|infrared|possible|probable/.test(what) ? `${what[0].toUpperCase()}${what.slice(1)}` : `${what[0].toUpperCase()}${what.slice(1)} galaxy`;
}

/** The short form of a spectrum code: S1h is a Seyfert 2 (its broad lines show only in polarized light), S3b a LINER. */
function shortSpectrum(code: string): string | undefined {
  if (code === 'S1h') return 'Seyfert 2';
  if (code === 'S1i') return 'Seyfert 1';
  if (code.startsWith('S3')) return 'LINER';
  if (code === 'H2') return 'starburst';
  return SPECTRA[code];
}

/** The nucleus of a host galaxy, in a few words: "Seyfert 2 nucleus", "LINER nucleus", "BL Lac nucleus (blazar)". */
export function agnNucleusLabel(a: ActiveNucleus): string {
  const code = a.sp.trim();
  // Centaurus A is filed as a questionable BL Lac: a radio galaxy, not a jet aimed at us.
  if (a.cl === 'B') return code === '?' || code === 'BL?' ? 'radio-loud nucleus (BL Lac candidate)' : 'BL Lac nucleus (blazar)';
  // M81 is filed under Q by its luminosity, but its spectrum (a LINER) says what the nucleus is.
  if (a.cl === 'Q' && !code.startsWith('S')) return 'quasar nucleus';
  return `${shortSpectrum(code) ?? 'active'} nucleus`;
}

/** Why this kind of nucleus looks the way it does, for the panel and search. */
export function agnDescription(cl: AgnClass, sp: string): string {
  const code = sp.trim();
  if (cl === 'B' && (code === '?' || code === 'BL?')) return 'A radio galaxy with jets from its central black hole; the catalogue lists it as a possible BL Lac object, though its jets are not aimed at us.';
  if (cl === 'B') return 'A jet from the central black hole points almost straight at us, so its beamed, flickering, polarized light outshines the galaxy and shows almost no spectral lines.';
  if (code.startsWith('S3')) return 'A low-ionization nucleus: a black hole feeding slowly, or a starved disc, lighting the gas weakly.';
  if (cl === 'Q') return 'A supermassive black hole swallowing gas so fast that its disc outshines the whole galaxy around it.';
  if (code === 'H2') return 'The nucleus is dominated by a burst of star formation rather than a feeding black hole.';
  if (code === 'S2' || code === 'S1h' || code === 'S2?') return 'A feeding black hole seen through its dusty torus: only the narrow lines of distant gas show, the fast broad-line gas being hidden (polarized light reveals it in some).';
  if (code.startsWith('S1')) return 'A feeding black hole seen past its dusty torus: broad lines from gas whirling thousands of km/s near the hole.';
  return 'A galaxy whose nucleus is lit by gas falling onto a supermassive black hole.';
}

/**
 * Well-known clusters and superclusters, at approximate galactic coordinates and distances
 * (Mpc) from the literature. They are labels only; the galaxies around them are real data.
 * `size` is the published size (Mpc across); `viewMpc` how far out the view goes to show it.
 * `kind` and `note` (what it is, why it matters) are for the ones that aren't clusters or
 * superclusters.
 */
export const COSMIC_STRUCTURES: { name: string; l: number; b: number; d: number; size?: number; viewMpc?: number; aliases?: string[]; kind?: string; note?: string }[] = [
  { name: 'Local Group', l: 0, b: 0, d: 0.4 },
  // Near the Milky Way (render/localStructures.ts): its dark-matter halo, labelled at its top
  // (r200 = 217 kpc; Cautun et al. 2020), and the Magellanic Stream, labelled halfway along its tail.
  { name: 'Milky Way’s dark matter halo', l: 0, b: 90, d: 0.217, viewMpc: 0.9 },
  { name: 'Magellanic Stream', l: 68.5, b: -75.3, d: 0.075, viewMpc: 0.35 },
  // The Sagittarius Stream (Majewski et al. 2003, ApJ 599, 1082; Belokurov et al. 2006, ApJL 642,
  // L137): labelled on its bright leading arm across the northern sky (RA 210°, Dec +10°), 40–50 kpc out.
  { name: 'Sagittarius Stream', l: 349.5, b: 66.5, d: 0.045, viewMpc: 0.3, kind: 'Stellar stream', note: 'Streams of stars torn from the Sagittarius Dwarf Galaxy by the Milky Way’s tides, wrapped all the way around the galaxy.' },
  // Gaia–Enceladus (Helmi et al. 2018, Nature 563, 85; Belokurov et al. 2018, MNRAS 478, 611):
  // its stars fill the inner halo within about 30 kpc; labelled below the disc.
  { name: 'Gaia–Enceladus', l: 180, b: -45, d: 0.015, viewMpc: 0.12, aliases: ['Gaia-Sausage-Enceladus', 'Gaia Sausage'], kind: 'Merged galaxy (debris)', note: 'The remains of a galaxy that merged with the Milky Way 8 to 11 billion years ago. Its stars now fill the inner halo on long, plunging orbits.' },
  // In the Large Magellanic Cloud (distance 49.6 kpc, Pietrzyński et al. 2019, Nature 567, 200).
  // The Tarantula: RA 84.65°, Dec −69.09° (SIMBAD); Crowther et al. 2010, MNRAS 408, 731.
  { name: 'Tarantula Nebula', l: 279.45, b: -31.68, d: 0.0496, viewMpc: 0.03, aliases: ['30 Doradus', 'NGC 2070'], kind: 'Nebula (in the Large Magellanic Cloud)', note: 'The most active star-forming region in the Local Group, lit by the cluster R136, home of the most massive stars known.' },
  // WOH G64: RA 73.79°, Dec −68.34° (SIMBAD); Ohnaka et al. 2024, A&A 691, L15; Muñoz-Sanchez et al. 2024.
  // R136a1 (RA 05h38m42.39s, Dec −69°06′02.9″; Crowther et al. 2010, MNRAS 408, 731; mass revised
  // to about 200 M☉ by Kalari et al. 2022, ApJ 935, 162), in the Tarantula's central cluster.
  { name: 'R136a1', l: 279.47, b: -31.67, d: 0.0496, viewMpc: 0.03, kind: 'Wolf–Rayet star (in the Large Magellanic Cloud)', note: 'The most massive star known, about 200 times the Sun’s mass and millions of times as luminous, in the cluster R136 at the heart of the Tarantula Nebula.' },
  { name: 'WOH G64', l: 279.53, b: -35.69, d: 0.0496, viewMpc: 0.03, kind: 'Red supergiant (in the Large Magellanic Cloud)', note: 'One of the largest stars known, about 1,500 times the width of the Sun, and the first star in another galaxy imaged up close (2024). It seems to be turning into a yellow hypergiant.' },
  // The Bullet Cluster (render/bulletCluster.ts): dark matter seen apart from the gas.
  { name: 'Bullet Cluster: dark matter', l: 266.0, b: -21.2, d: comovingDistance(0.296), viewMpc: 3.5 },
  // Our home supercluster (Tully, Courtois, Hoffman & Pomarède 2014, Nature 513, 71), defined by
  // where galaxies' peculiar motions flow: about 160 Mpc (520 million light-years) across, some
  // 100,000 galaxies, the Milky Way near its edge. Labelled at its attractor in CosmicFlows-4
  // (Dupuy & Courtois 2023, A&A 678, A176: RA 263°, Dec −39°, 73.7 h⁻¹ Mpc, so l 350.0°,
  // b −2.8°, 109 Mpc with h = 0.6766), in the direction of the Great Attractor. Its flows and real
  // shape are drawn from public/data/laniakea.bin (sim/laniakea.ts), which reaches ~170 Mpc
  // from its middle in CosmicFlows-4: `viewMpc` is far enough out to see all of it.
  { name: 'Laniakea Supercluster (our home)', l: 350.0, b: -2.8, d: 109, size: 160, viewMpc: 520 },
  { name: 'Virgo Cluster', l: 283.8, b: 74.5, d: 16.5 },
  { name: 'Fornax Cluster', l: 236.7, b: -53.6, d: 19 },
  { name: 'Local Void', l: 33.9, b: -1.9, d: 25 },
  { name: 'Perseus–Pisces Supercluster', l: 132.8, b: -32.1, d: 70 },
  { name: 'CfA2 Great Wall', l: 241.4, b: 76.2, d: 95 },
  { name: 'Hercules Superclusters', l: 31.2, b: 44.5, d: 155 },
  { name: 'Shapley Supercluster', l: 311.5, b: 32.3, d: 200 },
  // The Boötes Void (sim/voids.ts, render/cosmicShapes.ts): RA 14h50m, Dec +46°, 15,500 km/s.
  { name: 'Boötes Void', l: 79.7, b: 59.9, d: 229, viewMpc: 260, aliases: ['Great Void', 'Bootes void', 'the Great Nothing'] },
  { name: 'Horologium–Reticulum Supercluster', l: 262.2, b: -53.8, d: 265, viewMpc: 350 },
  { name: 'Sloan Great Wall', l: 332.7, b: 59.4, d: 330, viewMpc: 550 },
  // Quipu (Böhringer et al. 2025, A&A 695, A59): 428 Mpc of galaxy clusters at z ≈ 0.043, the largest
  // structure known in the nearby universe; labelled near the middle of its run (RA ~60°, Dec ~−5°).
  { name: 'Quipu superstructure', l: 195.3, b: -40.0, d: 189, viewMpc: 700 },
  // Deep fields (render/cosmicShapes.ts draws the HUDF sightline): the Hubble Ultra Deep Field
  // (Beckwith et al. 2006; RA 53.16°, Dec −27.79°), labelled at z ≈ 4, and Webb's First Deep Field,
  // the cluster SMACS 0723 (z = 0.39) whose lensing magnifies galaxies far behind it (July 2022).
  { name: 'Hubble Ultra Deep Field', l: 223.55, b: -54.39, d: 7331, viewMpc: 5000, aliases: ['HUDF', 'Hubble Deep Field', 'eXtreme Deep Field', 'JADES', 'deep field'] },
  { name: 'Webb’s First Deep Field (SMACS 0723)', l: 284.99, b: -23.7, d: 1564, viewMpc: 60, aliases: ['JWST deep field', 'SMACS J0723', 'Webb deep field'] },
  // Claimed structures at z ≈ 0.80 near Boötes, traced by Mg II absorbers (Lopez et al. 2022, 2024),
  // positions read off the papers' figures (render/cosmicShapes.ts draws them); debated.
  { name: 'Giant Arc (claimed)', l: 73.8, b: 69.8, d: 2873, viewMpc: 2600 },
  { name: 'Big Ring (claimed)', l: 101.3, b: 63.5, d: 2873, viewMpc: 1800 },
  // Claimed from a clustering of gamma-ray bursts at z ≈ 1.6–2.1 (Horváth, Hakkila & Bagoly 2014,
  // A&A 561, L12) at RA 17h, Dec +27.75°: perhaps 10 billion light-years long; debated.
  { name: 'Hercules–Corona Borealis Great Wall (claimed)', l: 49.0, b: 35.5, d: 5080, viewMpc: 11000, aliases: ['HCB Great Wall', 'Her–CrB Great Wall', 'largest structure in the universe'] },
  // Saraswati (Bagchi et al. 2017, ApJ 844, 25): a wall-like supercluster at least 200 Mpc across
  // at z ≈ 0.28 in SDSS Stripe 82, found by Indian astronomers; labelled at its core cluster
  // Abell 2631 (RA 354.42°, Dec +0.28°).
  // Its member clusters are drawn from public/data/saraswati.json (sim/saraswati.ts); the view
  // stops 400 Mpc away, so the whole wall of clusters fills it.
  { name: 'Saraswati Supercluster', l: 87.03, b: -57.36, d: comovingDistance(0.28), viewMpc: 400, kind: 'Supercluster', note: 'One of the largest and most massive superclusters known, at least 650 million light-years across with some 20 million billion suns’ worth of matter, in 43 or more galaxy clusters. Discovered in 2017 by astronomers at IUCAA and IISER Pune, India.' },
  // The Dipole Repeller (Hoffman et al. 2017, Nature Astronomy 1, 0036): an underdensity about
  // 16,000 km/s away, opposite the direction of our motion against the CMB (l 276°, b +30°).
  { name: 'Dipole Repeller', l: 96, b: -30, d: 16000 / 67.66, viewMpc: 600, kind: 'Void (repeller)', note: 'A region nearly empty of galaxies that pushes the Local Group away as strongly as the Shapley Concentration pulls it: the two together explain our 630 km/s motion. Direction approximate.' },
  // The KBC Void (Keenan, Barger & Cowie 2013, ApJ 775, 62): we sit near the middle of an
  // underdensity about 300 Mpc in radius.
  { name: 'KBC Void', l: 0, b: -90, d: 150, size: 600, viewMpc: 1200, aliases: ['Local Hole'], kind: 'Void', note: 'We seem to sit near the middle of a region about 2 billion light-years across with fewer galaxies than average.' },
  // The South Pole Wall (Pomarède et al. 2020, ApJ 897, 133): a filament across ~0.11c whose
  // density peaks at the celestial South Pole (l 302.9°, b −27.1°) at about 12,000 km/s.
  { name: 'South Pole Wall', l: 302.93, b: -27.13, d: 12000 / 67.66, viewMpc: 600, kind: 'Galaxy wall', note: 'A wall of galaxies about 1.4 billion light-years long, the largest connected structure in the nearby universe, hidden partly behind the Milky Way. Its densest part lies toward the celestial South Pole.' },
  // The Eridanus supervoid (Szapudi et al. 2015, MNRAS 450, 288): R ≈ 220 h⁻¹ Mpc at z ≈ 0.22, in
  // front of the CMB Cold Spot.
  { name: 'Eridanus Supervoid', l: 209, b: -57, d: comovingDistance(0.22), viewMpc: 2500, aliases: ['Cold Spot supervoid'], kind: 'Void', note: 'A vast underdense region in front of the CMB Cold Spot, about 1.8 billion light-years across; it may explain part of the Cold Spot.' },
  // The Huge-LQG (Clowes et al. 2013, MNRAS 429, 2910): 73 quasars at mean z = 1.27, 8.8° north of
  // the Clowes–Campusano LQG (centre about RA 10h50m, Dec +14°).
  { name: 'Huge-LQG', l: 231.68, b: 58.81, d: comovingDistance(1.27), viewMpc: 9000, aliases: ['Huge Large Quasar Group', 'U1.27'], kind: 'Large quasar group', note: 'A group of 73 quasars about 4 billion light-years long, among the largest structures claimed in the universe; whether it is a real structure is debated.' },
  // The CMB Cold Spot (Vielva et al. 2004, ApJ 609, 22; Cruz et al. 2005, MNRAS 356, 29), centred
  // at l = 209°, b = −57°, about 10° across, on the sphere of the cosmic microwave background.
  { name: 'CMB Cold Spot', l: 209, b: -57, d: CMB_DISTANCE_MPC * 0.995, viewMpc: 20000, aliases: ['Cold Spot', 'WMAP Cold Spot'], kind: 'Feature of the cosmic microwave background', note: 'An unusually large, cold patch of the cosmic microwave background, about 10° across. A giant void in front of it, a statistical fluke or something stranger: it is still debated.' },
];

/** Familiar names of Abell clusters. */
export const ABELL_NAMES: Record<number, string> = {
  1656: 'Coma Cluster',
  426: 'Perseus Cluster',
  1367: 'Leo Cluster',
  2151: 'Hercules Cluster',
  3526: 'Centaurus Cluster',
  1060: 'Hydra Cluster',
  3627: 'Norma Cluster (Great Attractor)',
  3558: 'Shapley Supercluster core',
  2199: 'Abell 2199 (Hercules)',
  1689: 'Abell 1689 (gravitational lens)',
  2218: 'Abell 2218 (gravitational lens)',
  370: 'Abell 370 (gravitational lens)',
  2744: "Pandora's Cluster",
  2029: 'Abell 2029 (giant cD galaxy)',
  262: 'Abell 262 (Perseus–Pisces)',
  85: 'Abell 85',
  2256: 'Abell 2256 (merging cluster)',
};

/** [name, l, b, cz (km/s), total Ks magnitude, T-type, position angle (degrees), axis ratio] */
type NamedRow = [string, number, number, number, number, number | null, (number | null)?, (number | null)?, (string | null)?, string?];

/**
 * The brightest galaxies beyond the Local Volume (2MRS), as clickable map entries. Distances
 * are from redshift; luminosities and sizes are estimated from the Ks magnitude.
 */
export function namedFromSurvey(rows: NamedRow[], H0: number): LocalGalaxy[] {
  return rows.map(([name, l, b, cz, kt, t, pa, ba, common, surveyName]) => {
    const d = cz / H0;
    const absK = kt - 5 * Math.log10(d * 1e6) + 5;
    const lk = (3.28 - absK) / 2.5; // log10 Ks luminosity, solar units
    return {
      name,
      l,
      b,
      d,
      t: t ?? undefined,
      lk: Number(lk.toFixed(2)),
      size: Number((30 * Math.pow(10, (lk - 10.7) / 2.5)).toFixed(1)), // rough diameter (kpc) from luminosity
      v: cz,
      zd: true,
      ...(pa !== null && pa !== undefined ? { pa } : {}),
      ...(ba !== null && ba !== undefined ? { ba } : {}),
      ...(common ? { common } : {}),
      // The 2MRS name of a galaxy the build named after its NGC/IC entry (2MASX numbers get the prefix).
      ...(surveyName ? { aliases: [/^\d/.test(surveyName) ? `2MASX J${surveyName}` : surveyName], surveyName } : {}),
    };
  });
}

let namedPromise: Promise<LocalGalaxy[]> | undefined;
export function loadNamedGalaxies(baseUrl = import.meta.env.BASE_URL): Promise<LocalGalaxy[]> {
  namedPromise ??= fetch(`${baseUrl}data/galaxies-named.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ H0: number; galaxies: NamedRow[] }>) : { H0: 70, galaxies: [] }))
    // Placed with the map's Hubble constant (Planck 2018), like everything else placed by redshift.
    .then((d) => namedFromSurvey(d.galaxies, H0))
    .catch(() => []);
  return namedPromise;
}

/** Raw rows of public/data/universe-objects.json (scripts/build-deep-universe.mjs). */
export interface UniverseObjects {
  /** [Abell number, l, b, z, richness class, member count, Bautz–Morgan type] */
  clusters: [number, number, number, number, number | null, number | null, string | null][];
  /** [name, l, b, z, V magnitude, class, spectrum code, 5 GHz flux (Jy)] */
  agn: [string, number, number, number, number | null, AgnClass, string, number | null][];
  /** [catalogue name of the host galaxy, Véron name, class, spectrum code, V magnitude, 5 GHz flux] */
  hosts: [string, string, AgnClass, string, number | null, number | null][];
  /** [Véron name, mass (M☉), method, paper] */
  blackHoles: [string, number, string, string][];
  records: { name: string; l: number; b: number; z: number; kind: 'galaxy' | 'quasar'; note: string; ref: string }[];
}

const normName = (n: string) => n.replace(/\.0$/, '').replace(/[\s_−-]/g, '').toUpperCase();

function blackHoleTable(u: UniverseObjects): Map<string, BlackHoleMass> {
  return new Map((u.blackHoles ?? []).map(([name, mass, method, ref]) => [normName(name), { mass, method, ref }]));
}

/** True when the entry has a catalogued active nucleus to visit: an AGN point, or a galaxy that hosts one. */
export function isActiveGalaxy(g: Pick<LocalGalaxy, 'kind' | 'agn' | 'bh'>): boolean {
  return g.kind === 'quasar' || g.kind === 'seyfert' || g.kind === 'blazar' || !!g.agn || !!g.bh;
}

/** The map kind of a Véron class. */
export function agnKind(cl: AgnClass): CosmosKind {
  return cl === 'A' ? 'seyfert' : cl === 'B' ? 'blazar' : 'quasar';
}

/**
 * Rich clusters, active nuclei (quasars, Seyferts, blazars) and record holders as map entries,
 * placed at the comoving distance for their redshift. A record holder replaces a catalogue
 * quasar of the same name.
 */
export function universeEntries(u: UniverseObjects): LocalGalaxy[] {
  const out: LocalGalaxy[] = [];
  const holes = blackHoleTable(u);
  for (const [n, l, b, z, rich, count, bm] of u.clusters) {
    const g: LocalGalaxy = { name: `Abell ${n}`, kind: 'cluster', l, b, d: comovingDistance(z), z, zd: true, size: 4000, lk: 11.5 + (rich ?? 0) * 0.5 };
    if (rich !== null) g.rich = rich;
    if (count !== null) g.count = count;
    if (bm) g.bm = bm;
    if (ABELL_NAMES[n]) g.common = ABELL_NAMES[n];
    out.push(g);
  }
  const recordNames = new Set(u.records.map((r) => normName(r.name)));
  // A record holder replaces its catalogue row but keeps the row's magnitude, class and radio flux.
  const replaced = new Map<string, { vmag: number | null; cl: AgnClass; sp: string; radio: number | null }>();
  for (const [name, l, b, z, vmag, cl, sp, radio] of u.agn ?? []) {
    if (recordNames.has(normName(name))) {
      replaced.set(normName(name), { vmag, cl, sp, radio });
      continue;
    }
    const kind = agnKind(cl);
    // Seyferts live mostly in spirals, quasars and blazars mostly in ellipticals: the stand-in host follows.
    const g: LocalGalaxy = { name, kind, cl, sp, l, b, d: comovingDistance(z), z, zd: true, size: 30, t: kind === 'seyfert' && !sp.startsWith('S3') ? 3 : -5, lk: vmag !== null ? 12.5 - vmag * 0.15 : 10 };
    if (vmag !== null) g.vmag = vmag;
    if (radio !== null) g.radio = radio;
    const bh = holes.get(normName(name));
    if (bh) g.bh = bh;
    out.push(g);
  }
  for (const r of u.records) {
    const g: LocalGalaxy = { name: r.name, kind: r.kind === 'quasar' ? 'quasar' : 'galaxy', l: r.l, b: r.b, d: comovingDistance(r.z), z: r.z, zd: true, size: r.kind === 'quasar' ? 30 : 2, t: r.kind === 'quasar' ? -5 : 9, lk: 11, note: r.note, ref: r.ref };
    if (r.kind === 'quasar') g.cl = 'Q';
    const row = replaced.get(normName(r.name));
    if (row) {
      g.cl = row.cl;
      g.sp = row.sp;
      if (row.vmag !== null) g.vmag = row.vmag;
      if (row.radio !== null) g.radio = row.radio;
    }
    const bh = holes.get(normName(r.name));
    if (bh) g.bh = bh;
    out.push(g);
  }
  return out;
}

/** Give the named galaxies that host a catalogued active nucleus their `agn` (and black hole). */
export function markActiveHosts(galaxies: LocalGalaxy[], u: Pick<UniverseObjects, 'hosts' | 'blackHoles'>): number {
  const holes = blackHoleTable(u as UniverseObjects);
  const byName = new Map(galaxies.flatMap((g) => [[g.name, g] as const, ...(g.surveyName ? [[g.surveyName, g] as const] : [])]));
  let n = 0;
  for (const [host, name, cl, sp, vmag, radio] of u.hosts ?? []) {
    const g = byName.get(host);
    if (!g) continue;
    g.agn = { name, cl, sp, ...(vmag !== null ? { vmag } : {}), ...(radio !== null ? { radio } : {}) };
    const bh = holes.get(normName(name)) ?? holes.get(normName(host));
    if (bh) g.bh = bh;
    n++;
  }
  return n;
}

const EMPTY_UNIVERSE: UniverseObjects = { clusters: [], agn: [], hosts: [], blackHoles: [], records: [] };
let universeRaw: Promise<UniverseObjects> | undefined;
export function loadUniverseRaw(baseUrl = import.meta.env.BASE_URL): Promise<UniverseObjects> {
  universeRaw ??= fetch(`${baseUrl}data/universe-objects.json`)
    .then((r) => (r.ok ? (r.json() as Promise<UniverseObjects>) : EMPTY_UNIVERSE))
    .catch(() => EMPTY_UNIVERSE);
  return universeRaw;
}

let universePromise: Promise<LocalGalaxy[]> | undefined;
export function loadUniverseObjects(baseUrl = import.meta.env.BASE_URL): Promise<LocalGalaxy[]> {
  universePromise ??= loadUniverseRaw(baseUrl).then(universeEntries).catch(() => []);
  return universePromise;
}

let localPromise: Promise<LocalGalaxy[]> | undefined;
let webPromise: Promise<WebCatalog> | undefined;

export function loadLocalGalaxies(baseUrl = import.meta.env.BASE_URL): Promise<LocalGalaxy[]> {
  localPromise ??= fetch(`${baseUrl}data/galaxies-local.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn't load the galaxy catalogue (${r.status})`);
      return r.json() as Promise<{ galaxies: LocalGalaxy[] }>;
    })
    .then((d) => d.galaxies);
  return localPromise;
}

export function loadWebGalaxies(baseUrl = import.meta.env.BASE_URL): Promise<WebCatalog> {
  webPromise ??= fetch(`${baseUrl}data/galaxies-2mrs.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the redshift survey (${r.status})`);
    return r.json() as Promise<WebCatalog>;
  });
  return webPromise;
}

export const GALAXY_CREDIT =
  'Galaxy data: Updated Nearby Galaxy Catalog (Karachentsev, Makarov & Kaisina 2013), the 2MASS Redshift Survey (Huchra et al. 2012), HyperLEDA position angles (Paturel et al. 2003), OpenNGC (Mattia Verga, CC BY-SA 4.0), the Abell cluster catalogue (Abell, Corwin & Olowin 1989) and the Véron-Cetty & Véron catalogue of quasars and active galactic nuclei (2010), via VizieR (CDS). Black-hole masses from the papers named in each panel.';
