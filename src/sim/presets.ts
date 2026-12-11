import type { StarSystemSpec } from '../procgen/starSystem';
import { mainSequenceLifetime, physicalRadius, radiusFor, type Body } from './body';
import { kelvinToRgb, rgbToHex, starColor } from './color';
import { keplerToState, OrbitalElements } from './orbits';
import type { Simulation } from './simulation';
import { EARTH_MASS, G, JUPITER_MASS } from './units';
import { mulberry32 } from '../procgen/rng';
import type { StarCluster } from './clusters';
import { rememberPulsar, spinDownPower } from './neutronStar';
import { nicerFor } from './nicer';
import { HULSE_TAYLOR } from './binaryPulsar';
import { companionTrueAnomaly, type CompactObject } from './compactObjects';
import { ARMS, cepheidMass, describeObject, whiteDwarfMasses, whiteDwarfPeriodDays, xrayFeed, xrayMasses, xrayPeriodDays, type CataclysmicVariable, type Cepheid, type GalacticObject, type Maser, type Nova, type WolfRayet, type XrayBinary } from './galacticObjects';
import { describePulsar, pulsarName, type PulsarRecord } from './pulsars';
import { GAS_DISC_LIFETIME, planetesimals } from './planetFormation';
import { julianDate, planetStates, type PlanetName } from './ephemeris';
import { setTrueScale } from './trueScale';
import { agnLocalToScene, agnParams, describeAgn, DISC_TILT, rememberAgn } from './agn';
import { auPerMas, earthDirection, skyPosition, skyToLocal, skyVelocity, type MaserDisc } from './maserDisc';
import { binaryTransfer, describeTransfer, rememberTransfer } from './massTransfer';
import { describeDwarfNova, describeNovaEruption, dwarfNovaCycle, dwarfNovaKind, novaEruption } from './binaryCycles';
import type { LocalGalaxy } from './galaxies';
import { SPACECRAFT_COLOR, spacecraftState } from './spacecraft';
import { loadMilkyWayAndromeda } from './localGroup';
import { hyperbolicState, INTERSTELLAR_SHOW_AU } from './interstellar';
import { REAL_BINARY_PRESETS } from './realBinaries';
import { chicxulub, shoemakerLevy9 } from './impacts';
import { getGalacticExtras } from './galacticExtras';
import { loadSStars } from './sStars';
import { NEO_CLASSES, notableRubin, rubinSmallBody, type RubinAsteroids } from './rubinAsteroids';
import { getSolarData, KM_PER_AU, poleScene, realRadiusAu, REAL_COLORS, relativeState, sampleRingRadii, smallBodyState, toScene, type SolarBodyData, type SolarData } from './solarSystemData';

export interface SceneSetup {
  /** Suggested camera distance from the origin (AU). */
  cameraDistance: number;
  /** Suggested simulation speed (years per real second). */
  timeScale: number;
  /** Optional camera elevation angle (rad above the ecliptic). */
  elevation?: number;
  /** Name of a body to select and follow after loading (at `cameraDistance` from it). */
  focus?: string;
  /** Short tip shown after loading. */
  tip?: string;
  /** Fastest simulation speed the slider allows (time units per second; default 100). */
  maxTimeScale?: number;
  /** Direction from the target to the camera (scene axes), overriding `elevation`. */
  viewFrom?: [number, number, number];
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  load(sim: Simulation): SceneSetup;
}

/** Add a body on a Keplerian orbit around `parent`. */
export function addOrbiting(
  sim: Simulation,
  parent: Body,
  init: { name: string; mass: number; color?: number; kind?: Body['kind']; tag?: string; fuel?: number; age?: number },
  el: OrbitalElements,
): Body {
  const { pos, vel } = keplerToState(G * sim.gravityScale * (parent.mass + init.mass), el);
  return sim.addBody({
    ...init,
    x: parent.x + pos.x,
    y: parent.y + pos.y,
    z: parent.z + pos.z,
    vx: parent.vx + vel.x,
    vy: parent.vy + vel.y,
    vz: parent.vz + vel.z,
  });
}

/** Ring of massless particles on near-circular orbits around `parent`. */
export function addParticleDisk(
  sim: Simulation,
  parent: Body,
  opts: { count: number; inner: number; outer: number; thickness?: number; color: [number, number, number]; tilt?: number; jitter?: number },
): void {
  const { count, inner, outer, thickness = 0.02, color, tilt = 0, jitter = 0.15 } = opts;
  const mu = G * sim.gravityScale * parent.mass;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(inner * inner + Math.random() * (outer * outer - inner * inner));
    const th = Math.random() * Math.PI * 2;
    const h = (Math.random() - 0.5) * 2 * thickness * r;
    const v = Math.sqrt(mu / r) * (1 + (Math.random() - 0.5) * 0.04);
    // Local frame: disk in XZ, prograde about +Y.
    const x = Math.cos(th) * r;
    let y = h;
    let z = Math.sin(th) * r;
    const vx = Math.sin(th) * v;
    let vy = 0;
    let vz = -Math.cos(th) * v;
    // Tilt about the X axis.
    [y, z] = [y * ct - z * st, y * st + z * ct];
    [vy, vz] = [vy * ct - vz * st, vy * st + vz * ct];
    const shade = 1 - jitter + Math.random() * jitter * 2;
    sim.particles.add(
      parent.x + x,
      parent.y + y,
      parent.z + z,
      parent.vx + vx,
      parent.vy + vy,
      parent.vz + vz,
      [Math.min(1, color[0] * shade), Math.min(1, color[1] * shade), Math.min(1, color[2] * shade)],
    );
  }
}

const deg = Math.PI / 180;

/** name, mass (M⊕), a (AU), e, inc (deg), colour, kind */
/** Display colour and kind of a planet (for scenes that add one on its own). */
export function planetAppearance(name: string): { color: number; kind: Body['kind'] } {
  const p = SOLAR_PLANETS.find((x) => x[0] === name);
  return { color: p?.[5] ?? REAL_COLORS[name] ?? 0x9a9088, kind: p?.[6] ?? 'rocky' };
}

const SOLAR_PLANETS: [string, number, number, number, number, number, Body['kind']][] = [
  // name, mass (M⊕), a (AU), e, inc (deg), color
  ['Mercury', 0.055, 0.387, 0.206, 7.0, 0x9a8f86, 'rocky'],
  ['Venus', 0.815, 0.723, 0.007, 3.4, 0xe3c58a, 'rocky'],
  ['Earth', 1.0, 1.0, 0.017, 0.0, 0x3f78c8, 'rocky'],
  ['Mars', 0.107, 1.524, 0.093, 1.85, 0xc1440e, 'rocky'],
  ['Jupiter', 317.8, 5.203, 0.049, 1.3, 0xd8b48a, 'gas'],
  ['Saturn', 95.2, 9.537, 0.054, 2.5, 0xe3d2a8, 'gas'],
  ['Uranus', 14.5, 19.19, 0.047, 0.8, 0x9fd6e0, 'gas'],
  ['Neptune', 17.1, 30.07, 0.009, 1.8, 0x4b70dd, 'gas'],
];


const solarSystem: Preset = {
  id: 'solar',
  name: 'Solar System (today)',
  description:
    'The real Solar System today: planets (JPL ephemerides), Pluto and the dwarf planets, large asteroids, famous comets, and the 4,000 brightest real asteroids, Trojans and Kuiper belt objects (JPL Small-Body Database).',
  load(sim) {
    const setup = loadSolarSystemOnDate(sim, new Date());
    return { ...setup, timeScale: 0.25, elevation: 0.6, tip: undefined };
  },
};

const binaryStar: Preset = {
  id: 'binary',
  name: 'Binary Star',
  description: 'Two stars locked in a tight orbit, with circumbinary planets and a debris ring.',
  load(sim) {
    const a = sim.addBody({ name: 'Duo A', kind: 'star', mass: 0.9 });
    const b = addOrbiting(sim, a, { name: 'Duo B', mass: 0.55, kind: 'star' }, { a: 0.7, e: 0.2 });
    sim.recenter();
    const barycenter = { ...a, mass: a.mass + b.mass, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 } as Body;
    addOrbiting(sim, barycenter, { name: 'Duo b', mass: 0.8 * EARTH_MASS, color: 0xb8a58c }, { a: 2.6, nu: 1 });
    addOrbiting(sim, barycenter, { name: 'Duo c', mass: 60 * EARTH_MASS, color: 0x6fa8c9 }, { a: 4.6, nu: 4 });
    addParticleDisk(sim, barycenter, { count: 1200, inner: 6.5, outer: 8.5, thickness: 0.02, color: [0.75, 0.72, 0.68] });
    return { cameraDistance: 14, timeScale: 0.5, elevation: 0.7 };
  },
};

const figureEight: Preset = {
  id: 'figure8',
  name: 'Figure-8 Three-Body',
  description: 'Three equal stars chasing each other along a figure-eight: a famous periodic solution.',
  load(sim) {
    // Chenciner–Montgomery solution (G = m = 1), rescaled to our units.
    const L = 3; // length scale (AU)
    const m = 1;
    const vScale = Math.sqrt((G * m) / L);
    const p1 = [0.97000436, -0.24308753];
    const v3 = [-0.93240737, -0.86473146];
    const init = [
      { p: p1, v: [-v3[0] / 2, -v3[1] / 2] },
      { p: [-p1[0], -p1[1]], v: [-v3[0] / 2, -v3[1] / 2] },
      { p: [0, 0], v: v3 },
    ];
    const names = ['Trio A', 'Trio B', 'Trio C'];
    init.forEach(({ p, v }, i) => {
      sim.addBody({
        name: names[i],
        kind: 'star',
        mass: m,
        x: p[0] * L,
        z: p[1] * L,
        vx: v[0] * vScale,
        vz: v[1] * vScale,
      });
    });
    return { cameraDistance: 9, timeScale: 0.25, elevation: 1.2 };
  },
};

const galaxyCollision: Preset = {
  id: 'galaxies',
  name: 'Galaxy Collision',
  description: 'Two black-hole-anchored disks of stars pass through each other, throwing out tidal tails.',
  load(sim) {
    sim.dtMax = 0.003;
    const mass = 1500;
    const a = sim.addBody({ name: 'Core Alpha', kind: 'blackhole', mass, x: -70, z: -40, vx: 8 });
    const b = sim.addBody({ name: 'Core Beta', kind: 'blackhole', mass, x: 70, z: 40, vx: -8 });
    addParticleDisk(sim, a, { count: 3000, inner: 4, outer: 32, thickness: 0.03, color: kelvinToRgb(9000) });
    addParticleDisk(sim, b, { count: 3000, inner: 4, outer: 32, thickness: 0.03, color: kelvinToRgb(4800), tilt: 50 * deg });
    return { cameraDistance: 200, timeScale: 1.2, elevation: 0.9 };
  },
};

/** Planet formation: speedup of growth and gas clock, to match the enlarged collision radii. */
export const FORMATION_SPEEDUP = 3000;

const protoDisk: Preset = {
  id: 'proto',
  name: 'Planet Formation',
  description:
    'A young Sun-like star in its disc of gas and dust. 80 planetary embryos carry the solids of a disc six times the minimum-mass solar nebula, with ice beyond the snow line at 2.7 AU. They collide and grow; cores past ten Earth masses pull in gas and become giants, until the star blows the gas away after 3 million years. Growth runs 3,000× faster than in nature.',
  load(sim) {
    const rand = mulberry32(2026);
    const star = sim.addBody({ name: 'Young Sun', kind: 'star', mass: 1 });
    // Six times the minimum-mass nebula: young discs observed in the millimetre range from well
    // below to well above this. Less, and the cores here stop short of ten Earth masses.
    const enhancement = 6;
    planetesimals(rand, 80, 0.4, 8, enhancement).forEach((p, i) => {
      // Rocky inside the snow line, icy beyond it.
      const color = p.icy ? [0xb8c8d8, 0xa8b8c8, 0xc8d0dc][i % 3] : [0x8a8f99, 0xa0785a, 0xb8a58c, 0x7d6e63][i % 4];
      addOrbiting(sim, star, { name: `${p.icy ? 'Icy' : 'Rocky'} embryo ${i + 1}`, mass: p.mass, kind: 'rocky', color }, {
        a: p.a,
        e: rand() * 0.05,
        inc: (rand() - 0.5) * 0.01,
        lan: rand() * Math.PI * 2,
        argp: rand() * Math.PI * 2,
        nu: rand() * Math.PI * 2,
      });
    });
    // (The gas disc itself is drawn by the view, not simulated: dust particles would make every
    // step ~20× slower.)
    // Bodies that touch merge whole, as in N-body studies of planet formation (no debris).
    sim.debris = false;
    sim.shatter = false;
    sim.formation = { starId: star.id, enhancement, speedup: FORMATION_SPEEDUP, gasUntil: sim.time + GAS_DISC_LIFETIME / FORMATION_SPEEDUP };
    sim.recenter();
    return {
      cameraDistance: 14,
      timeScale: 3,
      elevation: 0.8,
      maxTimeScale: 40,
      tip: `Planets grow by collisions; cores past 10 Earth masses swallow gas and become giants until the star clears its gas disc (in ${GAS_DISC_LIFETIME / FORMATION_SPEEDUP} years here, 3 million in nature).`,
    };
  },
};

const rogueStar: Preset = {
  id: 'rogue',
  name: 'Rogue Star Flyby',
  description: 'A wandering star dives through the outer Solar System. Who stays bound?',
  load(sim) {
    solarSystem.load(sim);
    sim.addBody({ name: 'Wanderer', kind: 'star', mass: 0.7, x: -60, y: 2, z: 14, vx: 6.5, vz: -0.4 });
    return { cameraDistance: 45, timeScale: 1.5, elevation: 0.9 };
  },
};

const blackHoleFeast: Preset = {
  id: 'feast',
  name: 'Black Hole Feast',
  description: 'A black hole falls toward a star and its planets.',
  load(sim) {
    solarSystem.load(sim);
    for (const b of [...sim.bodies]) if (b.kind === 'gas') sim.removeBody(b.id);
    sim.particles.clear();
    sim.addBody({ name: 'Maw', kind: 'blackhole', mass: 8, spin: 0.9, x: 18, y: 0.5, z: 18, vx: -1.6, vz: -2.2 });
    return { cameraDistance: 28, timeScale: 0.4, elevation: 0.9 };
  },
};

const empty: Preset = {
  id: 'empty',
  name: 'Empty Space',
  description: 'A lone Sun-like star. Build your own system with the spawn tool.',
  load(sim) {
    sim.addBody({ name: 'Sol Nova', kind: 'star', mass: 1 });
    return { cameraDistance: 8, timeScale: 0.3, elevation: 0.9 };
  },
};

/** Nothing at all: build a scene from scratch with the Add tool (B). */
const voidSpace: Preset = {
  id: 'void',
  name: 'Empty space (nothing)',
  description: 'Nothing at all. Pick Add (B) and click to place real bodies (Earth, the Moon, the Sun…) or any kind of object, then select one and launch something at it (🎯 in its panel).',
  load() {
    return {
      cameraDistance: 0.25,
      timeScale: 0.003,
      elevation: 0.9,
      tip: 'Empty space. Press Add (B), pick Earth or the Moon under "Real bodies" and click to place it (drag to give it a speed). Select a body to launch something at it.',
    };
  },
};

/** Earth alone in empty space, ready for 🎯 Launch something at Earth. */
const impactLab: Preset = {
  id: 'impact-lab',
  name: 'Impact lab (Earth in empty space)',
  description: 'Earth alone in empty space, with no Sun to pull things off course. Open 🎯 Launch something at Earth in its panel and throw asteroids, comets, planets or stars at it. Add more bodies with Add (B).',
  load(sim) {
    sim.addBody({ name: 'Earth', kind: 'rocky', mass: EARTH_MASS, color: 0x3f78c8 });
    return {
      cameraDistance: 0.12,
      timeScale: 0.003,
      elevation: 0.6,
      focus: 'Earth',
      tip: 'Earth alone in empty space. In its panel, open 🎯 Launch something at Earth: pick an impactor, its speed, direction and aim, and launch. Add more bodies with Add (B), under "Real bodies".',
    };
  },
};

const supernova: Preset = {
  id: 'supernova',
  name: 'Supernova',
  description:
    'A 15 M☉ red supergiant with planets, a debris belt and a distant companion explodes as a Type II supernova. The ejecta, blast wave and light curve follow the published models: 10⁵¹ erg, 3,500 km/s, a 4-month plateau.',
  load(sim) {
    const star = sim.addBody({ name: 'Kessra', kind: 'giant', mass: 15 });
    const planets: [string, number, number, Body['kind'], number][] = [
      ['Kessra b', 2 * EARTH_MASS, 8, 'rocky', 0xa0785a],
      ['Kessra c', 300 * EARTH_MASS, 25, 'gas', 0x6fa8c9],
      ['Kessra d', 60 * EARTH_MASS, 50, 'gas', 0x7fb0d0],
    ];
    for (const [name, mass, a, kind, color] of planets) {
      addOrbiting(sim, star, { name, mass, kind, color }, { a, nu: Math.random() * Math.PI * 2 });
    }
    addParticleDisk(sim, star, { count: 3000, inner: 100, outer: 130, thickness: 0.03, color: [0.62, 0.58, 0.52] });
    addOrbiting(sim, star, { name: 'Kessra B', mass: 0.9, kind: 'star' }, { a: 400, e: 0.1, nu: 2 });
    sim.recenter();
    // The ejecta travel 10⁴ AU in about 14 years: keep them in the scene.
    sim.particleCullDistance = 3e4;
    // It explodes ten days in.
    sim.scheduleSupernova(star.id, 10 / 365.25);
    return {
      cameraDistance: 420,
      // About two days per second, so the light curve and the blast wave play out over minutes.
      timeScale: 2 / 365.25,
      elevation: 0.8,
      tip:
        'Kessra explodes ten days in. Time runs at about two days per second: the ejecta leave at up to 3,500 km/s and reach the belt in seven weeks while the light stays on a ~4-month plateau (Kasen & Woosley 2009) and then fades on the radioactive cobalt tail. The inner rocky planet is blown apart; the gas giants survive the blast but, with 90% of the star’s mass gone, are no longer bound. Speed time up to watch the system fly apart.',
    };
  },
};

const supernovaZoo: Preset = {
  id: 'supernova-zoo',
  name: 'Supernova Zoo',
  description:
    'Six massive stars that die six different ways, set by their mass and metallicity: an electron-capture supernova, a red supergiant’s Type II-P, a blue supergiant like SN 1987A’s, a Wolf–Rayet star’s Type Ib, a metal-poor giant that collapses without a supernova, and a 200 M☉ pair-instability explosion that leaves nothing behind.',
  load(sim) {
    // [name, initial mass (M☉), metallicity (Z/Z☉)]: one of each fate in stellarFate.ts.
    const stars: [string, number, number][] = [
      ['Eight-Eight', 8.8, 1],
      ['Ruby (red supergiant)', 15, 1],
      ['Sapphire (blue supergiant)', 20, 0.5],
      ['Wolf (Wolf–Rayet)', 26, 1],
      ['Quiet (metal-poor)', 60, 0.1],
      ['Titan (pair instability)', 200, 0.05],
    ];
    stars.forEach(([name, mass, metallicity], i) => {
      const a = (i / stars.length) * Math.PI * 2;
      const star = sim.addBody({ name, kind: 'giant', mass, metallicity, x: Math.cos(a) * 3000, z: Math.sin(a) * 3000 });
      // One every eight days, so each one's light and debris can be told apart.
      sim.scheduleSupernova(star.id, (6 + 8 * i) / 365.25);
    });
    sim.particleCullDistance = 3e5;
    return {
      cameraDistance: 11000,
      timeScale: 4 / 365.25,
      elevation: 1.1,
      tip:
        'Each star dies differently because of its mass and metallicity (select one to see its forecast, and try the metallicity slider on it before it goes). Watch the colours and speeds of the debris: red hydrogen from the supergiants, none from the Wolf–Rayet star, almost nothing from the star that collapses quietly into a black hole, and a huge, fast, oxygen- and iron-rich cloud from the pair-instability explosion.',
    };
  },
};

const giantImpact: Preset = {
  id: 'impact',
  name: 'Giant Impact',
  description: 'A Mars-sized protoplanet on a collision course with a young Earth. High-speed rocky impacts shatter into fragments, and some may become moons.',
  load(sim) {
    const sun = sim.addBody({ name: 'Sun', kind: 'star', mass: 1 });
    const earth = addOrbiting(sim, sun, { name: 'Proto-Earth', mass: 0.9 * EARTH_MASS, kind: 'rocky', color: 0x9a5a3a }, { a: 1 });
    // Theia trails Earth on a slightly different orbit and closes in fast.
    sim.addBody({
      name: 'Theia',
      kind: 'rocky',
      mass: 0.12 * EARTH_MASS,
      color: 0x8a8f99,
      x: earth.x - 0.004,
      y: earth.y + 0.002,
      z: earth.z + 0.035,
      vx: earth.vx + 0.02,
      vy: earth.vy - 0.01,
      vz: earth.vz - 0.2,
    });
    return { cameraDistance: 0.35, timeScale: 0.02, elevation: 0.7, focus: 'Proto-Earth' };
  },
};

const ringmaker: Preset = {
  id: 'rings',
  name: 'Ring Maker',
  description: 'A moon on an eccentric orbit dips inside its gas giant’s Roche limit and is torn into a ring.',
  load(sim) {
    const sun = sim.addBody({ name: 'Helion', kind: 'star', mass: 1 });
    const giant = addOrbiting(sim, sun, { name: 'Colossus', mass: 1.2 * JUPITER_MASS, kind: 'gas', color: 0xc99e6b }, { a: 20 });
    addOrbiting(sim, giant, { name: 'Doomed Moon', mass: 0.02 * EARTH_MASS, kind: 'rocky', color: 0xb8a58c }, { a: 0.16, e: 0.45, nu: Math.PI * 1.55 });
    addOrbiting(sim, giant, { name: 'Safe Moon', mass: 0.03 * EARTH_MASS, kind: 'rocky', color: 0x7d6e63 }, { a: 0.6, nu: 1 });
    return { cameraDistance: 1.6, timeScale: 0.1, elevation: 0.5, focus: 'Colossus' };
  },
};

const starCluster: Preset = {
  id: 'cluster',
  name: 'Star Cluster Collapse',
  description: '2,000 stars that all attract each other, using the Barnes–Hut tree. A cold cloud collapses and settles into a cluster.',
  load(sim) {
    sim.softening = 0.6;
    sim.dtMax = 0.05;
    // Stars in clusters essentially never collide; this is pure stellar dynamics.
    sim.collisions = false;
    const n = 2000;
    const R = 150;
    let totalMass = 0;
    const masses: number[] = [];
    for (let i = 0; i < n; i++) {
      // Rough initial mass function: mostly small stars.
      const m = 0.1 + Math.pow(Math.random(), 3) * 4;
      masses.push(m);
      totalMass += m;
    }
    const sigma = 0.35 * Math.sqrt((G * totalMass) / (2 * R)) / Math.sqrt(3);
    for (let i = 0; i < n; i++) {
      // Uniform sphere.
      let x, y, z;
      do {
        x = Math.random() * 2 - 1;
        y = Math.random() * 2 - 1;
        z = Math.random() * 2 - 1;
      } while (x * x + y * y + z * z > 1);
      sim.addBody({
        name: `Cluster star ${i + 1}`,
        kind: 'star',
        mass: masses[i],
        x: x * R,
        y: y * R,
        z: z * R,
        vx: gauss() * sigma,
        vy: gauss() * sigma,
        vz: gauss() * sigma,
      });
    }
    sim.recenter();
    return { cameraDistance: 520, timeScale: 0.6, elevation: 0.5 };
  },
};

const selfGravitatingGalaxy: Preset = {
  id: 'spiral',
  name: 'Self-Gravitating Disk',
  description: '2,500 stars orbit a black hole and pull on one another. The cold disk breaks up into spiral arms and clumps.',
  load(sim) {
    sim.softening = 1.2;
    sim.dtMax = 0.03;
    sim.collisions = false;
    const core = sim.addBody({ name: 'Hub', kind: 'blackhole', mass: 400 });
    const n = 2000;
    const starMass = 0.6;
    const rMin = 6;
    const rMax = 100;
    const radii: number[] = [];
    for (let i = 0; i < n; i++) radii.push(rMin + (rMax - rMin) * Math.sqrt(Math.random()));
    radii.sort((a, b) => a - b);
    for (let i = 0; i < n; i++) {
      const r = radii[i];
      const enclosed = core.mass + i * starMass;
      const v = Math.sqrt((G * enclosed) / r);
      const th = Math.random() * Math.PI * 2;
      sim.addBody({
        name: `Disk star ${i + 1}`,
        kind: 'star',
        mass: starMass,
        x: Math.cos(th) * r,
        y: gauss() * 0.8,
        z: Math.sin(th) * r,
        vx: Math.sin(th) * v + gauss() * v * 0.1,
        vy: gauss() * v * 0.03,
        vz: -Math.cos(th) * v + gauss() * v * 0.1,
      });
    }
    return { cameraDistance: 230, timeScale: 0.5, elevation: 1.0 };
  },
};

/** Central supermassive black hole with stars on eccentric orbits; also reached from the galaxy map. */
/** The real S-stars round Sgr A* (sim/sStars.ts); the illustrative core if the data hasn't loaded. */
export const sgrAStars: Preset = {
  id: 'sgr-a-stars',
  name: 'Sgr A* and the S-stars',
  description: 'The Milky Way’s central black hole with the real stars orbiting it, on the orbits measured over 25 years. S2 comes round every 16 years.',
  load(sim) {
    const d = getGalacticExtras();
    return d ? loadSStars(sim, d) : galacticCore.load(sim);
  },
};

export const galacticCore: Preset = {
  id: 'core',
  name: 'Galactic Core (illustrative)',
  description: 'A supermassive black hole with stars on wild, eccentric orbits and an infalling gas cloud. One star is on a path to be torn apart.',
  load(sim) {
    sim.dtMax = 0.02;
    const M = 4e5;
    // Sgr A*: the Event Horizon Telescope's favoured models spin fast (a* = 0.5–0.94; EHT 2022, paper V).
    const bh = sim.addBody({ name: 'Heart of the Galaxy', kind: 'blackhole', mass: M, spin: 0.94 });
    for (let i = 0; i < 28; i++) {
      addOrbiting(sim, bh, { name: `S${i + 1}`, mass: 1 + Math.pow(Math.random(), 2) * 14, kind: 'star' }, {
        a: 250 + Math.random() * 1300,
        e: 0.3 + Math.random() * 0.6,
        inc: Math.random() * Math.PI,
        lan: Math.random() * Math.PI * 2,
        argp: Math.random() * Math.PI * 2,
        nu: Math.PI * (0.6 + Math.random() * 0.8),
      });
    }
    // On course for a tidal disruption: periapsis inside the tidal radius but outside the horizon.
    addOrbiting(sim, bh, { name: 'Unlucky Star', mass: 1, kind: 'star' }, { a: 400, e: 0.98, inc: 0.4, argp: 1, nu: Math.PI });
    // Infalling gas cloud.
    const cloud = { x: 900, y: 40, z: -300 };
    const vIn = Math.sqrt((G * M) / 950) * 0.35;
    for (let i = 0; i < 1500; i++) {
      sim.particles.add(
        cloud.x + gauss() * 25,
        cloud.y + gauss() * 10,
        cloud.z + gauss() * 25,
        -vIn * 0.9 + gauss() * 0.5,
        0,
        vIn * 0.6 + gauss() * 0.5,
        [0.85, 0.45 + Math.random() * 0.2, 0.5],
      );
    }
    return { cameraDistance: 2600, timeScale: 2, elevation: 0.9 };
  },
};

const precession: Preset = {
  id: 'precession',
  name: 'Relativistic Precession',
  description:
    'General relativity makes Mercury\u2019s orbit slowly rotate (43\u2033 per century in reality). Here the speed of light is lowered 600\u00d7 so the orbit traces a rosette.',
  load(sim) {
    sim.relativity = true;
    sim.lightSpeedScale = 0.0017;
    sim.collisions = false;
    const sun = sim.addBody({ name: 'Sun', kind: 'star', mass: 1, age: 4.6e9 });
    addOrbiting(sim, sun, { name: 'Mercury', mass: 0.055 * EARTH_MASS, kind: 'rocky', color: 0x9a8f86 }, { a: 0.387, e: 0.206 });
    sim.recenter();
    return { cameraDistance: 1.6, timeScale: 0.4, elevation: 1.4, tip: 'Watch the orbit swing around: each loop starts a little further along.' };
  },
};

const inspiral: Preset = {
  id: 'inspiral',
  name: 'Black Hole Inspiral',
  description:
    'Two 10 M\u2609 black holes radiate gravitational waves, spiral together and merge. The speed of light is lowered so it happens in seconds, not millions of years.',
  load(sim) {
    sim.relativity = true;
    sim.lightSpeedScale = 0.0016;
    // Circular orbit including the 1PN correction (which weakens the pull at high speed):
    // v² = GM/r / (1 + 3GM/(r c²)).
    const r = 2;
    const gm = G * 20;
    const c2 = sim.lightSpeed ** 2;
    const v = Math.sqrt(gm / r / (1 + (3 * gm) / (r * c2)));
    sim.addBody({ name: 'Black Hole A', kind: 'blackhole', mass: 10, x: -r / 2, vz: v / 2 });
    sim.addBody({ name: 'Black Hole B', kind: 'blackhole', mass: 10, x: r / 2, vz: -v / 2 });
    const centre = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: 20 } as Body;
    addParticleDisk(sim, centre, { count: 600, inner: 5, outer: 12, thickness: 0.02, color: [0.9, 0.7, 0.5] });
    return { cameraDistance: 9, timeScale: 0.8, elevation: 1.1, tip: 'Turn on sound to hear the merger chirp.' };
  },
};

/**
 * PSR B1257+12 (Lich) and the first planets found outside the Solar System (Wolszczan & Frail
 * 1992). Orbits from the ATNF Pulsar Catalogue (pulse-timing fit of Konacki & Wolszczan 2003):
 * periods 25.262, 66.5419 and 98.2114 days, eccentricities 0, 0.0186 and 0.0252, arguments of
 * periastron 250.4° and 108.3°, masses 0.020, 4.3 and 3.9 Earth masses (6.0 × 10⁻⁸,
 * 1.29 × 10⁻⁵ and 1.17 × 10⁻⁵ M☉). Pulsar mass 1.4 M☉ (assumed). The two big planets'
 * orbits are tilted 53° and 47° to the sky and close to one plane; here all three share one.
 * Names: IAU NameExoWorlds 2015.
 */
export const pulsarPlanets: Preset = {
  id: 'pulsar-planets',
  name: 'Pulsar Planets (PSR B1257+12)',
  description:
    'The first planets ever found beyond the Sun, in 1992, circle a dead star: the pulsar Lich, spinning 161 times a second. Its pulses arrive up to 1.3 milliseconds early or late as three planets tug it about.',
  load(sim) {
    const mass = 1.4;
    const lich = sim.addBody({ name: 'Lich (PSR B1257+12)', kind: 'neutron', mass });
    const deg = Math.PI / 180;
    const planets = [
      { name: 'Draugr', mEarth: 0.02, days: 25.262, e: 0, w: 0, color: 0x8a8580 },
      { name: 'Poltergeist', mEarth: 4.3, days: 66.5419, e: 0.0186, w: 250.4, color: 0x7d6f66 },
      { name: 'Phobetor', mEarth: 3.9, days: 98.2114, e: 0.0252, w: 108.3, color: 0x6c7480 },
    ];
    for (const p of planets) {
      const years = p.days / 365.25;
      const a = Math.cbrt(years * years * (mass + p.mEarth * EARTH_MASS));
      addOrbiting(sim, lich, { name: p.name, mass: p.mEarth * EARTH_MASS, kind: 'rocky', color: p.color }, { a, e: p.e, argp: p.w * deg, nu: p.w * deg + 1 });
    }
    sim.recenter();
    return { cameraDistance: 1.4, timeScale: 0.03, elevation: 0.9, tip: 'Click Lich and zoom in: its magnetic field, its beams, and a flash each time a beam sweeps past you.' };
  },
};

/**
 * A pulsar from the ATNF catalogue (Galaxy Map → visit): the neutron star, with its measured spin,
 * and for a binary its companion on the catalogued orbit (period, eccentricity, and the median
 * companion mass for a 60° tilt). The companion is a neutron star above 1.2 M☉, a white dwarf
 * above 0.08 M☉, and below that the stripped remnant of a star that the pulsar's wind is
 * eating away (a "black widow"), drawn as a small gas giant. Tight binaries use real sizes.
 */
export function loadPulsarSystem(sim: Simulation, p: PulsarRecord): SceneSetup {
  const name = pulsarName(p);
  rememberPulsar(name, p.period, p.pdot);
  // NICER weighed a few millisecond pulsars; the rest get the typical 1.4 M☉.
  const mass = nicerFor(name)?.mass ?? 1.4;
  const ns = sim.addBody({ name, kind: 'neutron', mass });
  if (!p.pbDays || p.companionMass < 1e-3) {
    sim.recenter();
    // A powerful young pulsar sits in its wind nebula: stand back far enough to see it.
    const nebula = p.pdot > 0 && spinDownPower(p.period, p.pdot) > 1e29;
    return { cameraDistance: nebula ? 2.4 : 0.6, timeScale: 0.05, elevation: nebula ? 0.35 : 0.5, tip: describePulsar(p) };
  }
  const mc = p.companionMass;
  const kind: Body['kind'] = mc >= 1.2 ? 'neutron' : mc >= 0.08 ? 'whitedwarf' : 'gas';
  const years = p.pbDays / 365.25;
  const a = Math.cbrt(years * years * (mass + mc));
  const companion = addOrbiting(
    sim,
    ns,
    { name: kind === 'neutron' ? 'Companion neutron star' : kind === 'whitedwarf' ? 'White dwarf companion' : 'Companion (being evaporated)', mass: mc, kind, color: kind === 'gas' ? 0x8a4a3a : undefined },
    { a, e: Math.min(p.ecc, 0.95), nu: 1 },
  );
  // The Double Pulsar: its companion is a pulsar too (PSR J0737−3039B, 2.77 s; ATNF).
  if (p.jname === 'J0737-3039A') rememberPulsar(companion.name, 2.773, 8.9e-16);
  // Tighter than the enlarged bodies allow: show them at their real sizes.
  if (a < 0.2) setTrueScale(sim, true);
  if (kind === 'neutron') sim.relativity = true;
  sim.recenter();
  return { cameraDistance: Math.max(a * 4, 2e-4), timeScale: years / 5, elevation: 0.6, tip: describePulsar(p) };
}

/**
 * The Hulse–Taylor binary pulsar, PSR B1913+16, on its measured orbit (Weisberg & Huang 2016):
 * period 7.75 hours, eccentricity 0.617, masses 1.438 and 1.390 M☉, at real sizes and with
 * general relativity at the real speed of light. Its periastron advances 4.2° a year.
 */
export const hulseTaylor: Preset = {
  id: 'hulse-taylor',
  name: 'Hulse–Taylor Binary Pulsar',
  description:
    'Two neutron stars, 1.4 times the Sun’s mass each, whirl round each other every 7¾ hours. The orbit is shrinking, by 3.5 m a year, exactly as Einstein predicted for an orbit that radiates gravitational waves: the first evidence for them (Nobel Prize 1993). They will merge in 300 million years.',
  load(sim) {
    const H = HULSE_TAYLOR;
    sim.relativity = true;
    sim.lightSpeedScale = 1;
    const psr = sim.addBody({ name: 'PSR B1913+16', kind: 'neutron', mass: H.mp });
    const years = H.pbDays / 365.25;
    const a = Math.cbrt(years * years * (H.mp + H.mc));
    addOrbiting(sim, psr, { name: 'Companion neutron star (not seen as a pulsar)', kind: 'neutron', mass: H.mc }, { a, e: H.e, argp: (292.5 * Math.PI) / 180, nu: Math.PI });
    setTrueScale(sim, true);
    sim.recenter();
    return {
      cameraDistance: a * 3.5,
      timeScale: years / 4,
      elevation: 1.1,
      tip: 'Speed time up and open the graph (Periapsis direction) to watch the orbit turn 4.2° a year.',
    };
  },
};

/**
 * A real black hole and its companion star (Galaxy Map → visit), on the orbit from the discovery
 * paper or Gaia DR4: period, eccentricity, companion mass. With Gaia's periastron time the star
 * starts where it really is on `date`. Dormant black holes (the Gaia ones) have no accretion
 * disc; X-ray binaries do. Tight binaries use real sizes.
 */
export function loadBlackHoleSystem(sim: Simulation, o: CompactObject, date = new Date()): SceneSetup {
  const hole = sim.addBody({ name: o.name, kind: 'blackhole', mass: o.mass ?? 10, tag: o.companion?.dormant ? 'dormant' : undefined });
  const c = o.companion;
  if (!c) {
    sim.recenter();
    return { cameraDistance: 3, timeScale: 0.1, elevation: 0.5, tip: o.about };
  }
  const years = c.periodDays / 365.25;
  const a = Math.cbrt(years * years * (hole.mass + c.mass));
  // A white dwarf or hot subdwarf is an old star's core; a main-sequence star or giant is taken
  // halfway through its life (a 40 M☉ supergiant lives a few million years, a Sun-like star ten billion).
  const kind = c.kind === 'subdwarf' ? 'star' : c.kind;
  const age = c.kind === 'whitedwarf' || c.kind === 'subdwarf' ? 5e9 : Math.min(4e9, 0.5 * mainSequenceLifetime(c.mass));
  const name = c.kind === 'giant' ? 'Companion giant star' : c.kind === 'whitedwarf' ? 'Companion white dwarf' : c.kind === 'subdwarf' ? 'Companion hot subdwarf' : 'Companion star';
  // Where Gaia's orbit puts the star today (or a fixed point on the orbit without a periastron time).
  const nu = companionTrueAnomaly(c, date) ?? Math.PI * 0.6;
  // A hot subdwarf is a helium core of about 0.5 M☉ at ~30,000 K: blue-white, not a red dwarf.
  const color = c.kind === 'subdwarf' ? 0xb4c8ff : undefined;
  addOrbiting(sim, hole, { name, kind, mass: c.mass, age, color }, { a, e: c.ecc, nu });
  if (a < 0.5) setTrueScale(sim, true);
  sim.recenter();
  return { cameraDistance: a * 3.2, timeScale: years / 6, elevation: 0.7, tip: o.about };
}

/**
 * A real X-ray binary from the Galaxy Map: the compact object (black hole or neutron star) with its
 * donor star on the catalogued orbit. Unknown masses and periods take typical values for the
 * class, and the tip says so.
 */
export function loadXrayBinary(sim: Simulation, o: XrayBinary & { kind: 'hmxb' | 'lmxb' }): SceneSetup {
  const { compact, companion, isBlackHole } = xrayMasses(o);
  const period = xrayPeriodDays(o);
  const primary = sim.addBody({ name: o.name, kind: isBlackHole ? 'blackhole' : 'neutron', mass: compact });
  if (!isBlackHole && o.spin) rememberPulsar(o.name, o.spin, 0);
  const years = period.days / 365.25;
  const a = Math.cbrt(years * years * (compact + companion));
  const ecc = Math.min(o.ecc ?? 0, 0.9);
  // A massive donor is partway through its short life; a low-mass one is old.
  const age = o.kind === 'hmxb' ? Math.min(4e9, 0.5 * mainSequenceLifetime(companion)) : Math.min(8e9, 0.6 * mainSequenceLifetime(companion));
  const giant = o.kind === 'lmxb' && !!o.sptype && /III/.test(o.sptype);
  const feed = xrayFeed(o);
  const donorName = o.kind === 'lmxb' ? 'Donor star' : feed.mode === 'be' ? 'Be star' : 'Donor supergiant';
  const donor = addOrbiting(sim, primary, { name: donorName, kind: giant ? 'giant' : 'star', mass: companion, age }, { a, e: ecc, nu: Math.PI * 0.6 });
  if (a < 0.5) setTrueScale(sim, true);
  if (!isBlackHole) sim.relativity = true;
  const transfer = binaryTransfer({
    accretor: o.name,
    donor: donorName,
    accretorKind: isBlackHole ? 'blackhole' : 'neutron',
    // Subgiant donors (Sco X-1's K4 IV) are evolved too: their transfer follows their expansion.
    donorKind: giant || /IV/.test(o.sptype ?? '') ? 'giant' : 'star',
    m1: compact,
    m2: companion,
    aAu: a,
    periodDays: period.days,
    eccentricity: ecc,
    accretorRadiusAu: physicalRadius(primary.kind, compact),
    donorRadiusAu: physicalRadius('star', companion),
    donorFill: feed.fill,
    mode: feed.mode,
  });
  // The donor's size: its Roche lobe when it overflows, else a fraction of it (supergiants) or its own.
  if (sim.trueScale) donor.radius = transfer.donorRadius * a;
  rememberTransfer(transfer);
  sim.recenter();
  const assumed = [o.mx ? '' : `the ${isBlackHole ? 'black hole' : 'neutron star'} mass`, o.mo ? '' : 'the companion mass', period.assumed ? 'the orbit' : ''].filter(Boolean);
  const tip = `${describeObject(o)} ${describeTransfer(transfer)}${assumed.length ? ` Not measured, so typical values are shown for ${assumed.join(', ')}.` : ''}`;
  return { cameraDistance: Math.max(a * 3.2, 2e-4), timeScale: years / 6, elevation: 0.7, tip };
}

/** A real Wolf–Rayet star: a massive, hot, stripped star. Its mass follows its subtype (WN ~16, WC ~12, WO ~10 M☉). */
export function loadWolfRayet(sim: Simulation, o: WolfRayet): SceneSetup {
  const mass = o.sptype.startsWith('WO') ? 10 : o.sptype.startsWith('WC') ? 12 : 16;
  // Almost at the end of its life: evolved far enough to be bright and hot.
  sim.addBody({ name: o.name, kind: 'star', mass, age: 0.85 * mainSequenceLifetime(mass) });
  sim.recenter();
  return { cameraDistance: 1.2, timeScale: 0.05, elevation: 0.45, tip: describeObject({ kind: 'wr', ...o }) };
}

/**
 * A real nova or cataclysmic variable from the Galaxy Map: the white dwarf, with its accretion
 * disc unless it is magnetic, and the donor star on the catalogued orbit at real sizes. Masses
 * the catalogue lacks take typical values (whiteDwarfMasses), and the tip says so.
 */
export function loadWhiteDwarfBinary(sim: Simulation, o: ({ kind: 'nova' } & Nova) | ({ kind: 'cv' } & CataclysmicVariable)): SceneSetup {
  const { wd, donor, donorKind, assumed } = whiteDwarfMasses(o);
  const period = whiteDwarfPeriodDays(o);
  const magnetic = (o.kind === 'cv' && !!o.magnetic) || !!o.types?.some((t) => t === 'AM' || t === 'IP' || t === 'DQ');
  // Polars have no disc: the field channels the gas straight onto the poles.
  // Intermediate polars (IP, also called DQ Her stars) keep a disc; polars (AM Her stars) don't. A
  // magnetic system whose other subtypes imply a disc (dwarf-nova outbursts, AM CVn) counts as an
  // intermediate polar.
  const intermediate = magnetic && !o.types?.includes('AM') && (!!o.types?.some((t) => t === 'IP' || t === 'DQ') || !!o.types?.some((t) => t === 'DN' || t === 'AC' || t === 'SU' || t === 'UG'));
  const primary = sim.addBody({ name: o.name, kind: 'whitedwarf', mass: wd, tag: magnetic && !intermediate ? 'magnetic' : 'accreting' });
  const years = period.days / 365.25;
  const a = Math.cbrt(years * years * (wd + donor));
  const donorName = donorKind === 'whitedwarf' ? 'Helium white dwarf donor' : donorKind === 'giant' ? 'Red giant donor' : 'Donor star';
  // The donor is old: a red dwarf is ageless on this clock, a giant donor has left the main sequence.
  const age = donorKind === 'giant' ? 1.02 * mainSequenceLifetime(donor) : Math.min(5e9, 0.5 * mainSequenceLifetime(donor));
  const donorBody = addOrbiting(sim, primary, { name: donorName, kind: donorKind, mass: donor, age, color: donorKind === 'star' && donor < 0.6 ? rgbToHex(kelvinToRgb(3300)) : undefined }, { a, e: 0, nu: Math.PI * 0.6 });
  setTrueScale(sim, true);
  // The donor fills its Roche lobe and spills gas onto the white dwarf (sim/massTransfer.ts).
  const transfer = binaryTransfer({
    accretor: o.name,
    donor: donorName,
    accretorKind: 'whitedwarf',
    donorKind,
    m1: wd,
    m2: donor,
    aAu: a,
    periodDays: period.days,
    accretorRadiusAu: primary.radius,
    mode: 'roche',
    magnetic: magnetic ? (intermediate ? 'ip' : 'polar') : undefined,
  });
  donorBody.radius = transfer.lobe * a;
  // How it changes: a nova replays its eruption half an orbit in; a dwarf nova's next outburst
  // starts one orbit in (an orbit takes 6 s at the scene's speed). Polars have no disc to flare.
  const dnKind = o.kind === 'cv' && transfer.magnetic !== 'polar' ? dwarfNovaKind(o.types, o.per) : undefined;
  const cycle = dnKind ? dwarfNovaCycle(dnKind, transfer.rate, years) : undefined;
  const eruption = o.kind === 'nova' ? novaEruption(o, wd, transfer.rate, years / 2) : undefined;
  // Eclipsing systems are seen from Earth close to edge-on: at the catalogued inclination, else 82°.
  const eclipsing = (o.kind === 'cv' && !!o.eclipsing) || (o.kind === 'nova' && /\bEcl\b/.test(o.prop ?? ''));
  const inclination = o.incl ?? (eclipsing ? 82 : undefined);
  rememberTransfer({ ...transfer, dwarfNova: cycle, nova: eruption, inclination });
  sim.recenter();
  const notes = [...assumed, period.assumed ? 'the orbit' : ''].filter(Boolean);
  const changes = cycle ? ` ${describeDwarfNova(cycle)}` : eruption ? ` ${describeNovaEruption(eruption)}` : '';
  const view =
    inclination !== undefined
      ? ` The camera starts where Earth sees it, ${Math.round(inclination)}° from face-on${eclipsing ? `${o.incl === undefined ? ' (typical for an eclipsing system)' : ''}: once an orbit the donor passes in front of the white dwarf and its disc, and the live graph's Brightness shows the eclipse` : ''}.`
      : '';
  const tip = `${describeObject(o)} ${describeTransfer(transfer)}${changes}${view}${notes.length ? ` Not measured, so typical values are shown for ${notes.join(', ')}.` : ''}`;
  return { cameraDistance: Math.max(a * 3.2, 2e-4), timeScale: years / 6, elevation: inclination !== undefined ? Math.PI / 2 - (inclination * Math.PI) / 180 : 0.5, tip };
}

/**
 * A real star cluster from the catalogues (sim/clusters.ts), entered from the Galaxy Map: its
 * stars in a Plummer sphere with the measured half-member (or half-light) radius, in virial
 * equilibrium. Open clusters get as many stars as Gaia found members (up to 2,000) at the
 * cluster's age, so the most massive have already become giants or white dwarfs; globular
 * clusters are 12 billion years old and far too rich to draw, so 2,000 of their stars are shown
 * and gravity is scaled up to the whole cluster's mass (from its luminosity, M/L ≈ 2).
 */
export function loadRealCluster(
  sim: Simulation,
  c: Pick<StarCluster, 'kind' | 'members' | 'logAge' | 'absMag' | 'radiusPc' | 'name' | 'id'> & {
    /** The whole cluster's mass (M☉), where a paper gives it (else from Gaia's count or the light). */
    totalMass?: number;
    /** The heaviest star the mass function reaches (M☉; default 20). */
    maxStarMass?: number;
    /** What the cluster is, for the tip. */
    about?: string;
  },
): SceneSetup {
  const AU_PER_PC = 206264.8;
  const name = c.name ?? c.id;
  const short = name.replace(/\s*\(.*\)$/, '');
  const globular = c.kind === 'globular';
  const age = globular ? 12e9 : 10 ** (c.logAge ?? 8.5);
  const shown = Math.max(60, Math.min(2000, globular ? 2000 : c.members ?? 200));
  const rand = mulberry32(name.split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 5));
  const mMax = c.maxStarMass ?? 20;
  // Masses from a Kroupa-like initial mass function, 0.1–20 M☉ (or the given upper end): proposed evenly in log m, kept with
  // probability (m/0.5)^−1.3 above 0.5 M☉, so dN/dm ∝ m^−2.3 there and ∝ m^−1 below.
  const imf = () => {
    for (;;) {
      const m = 0.1 * Math.pow(mMax / 0.1, rand());
      if (m < 0.5 || rand() < Math.pow(m / 0.5, -1.3)) return m;
    }
  };
  const stars: { mass: number; kind: Body['kind'] }[] = [];
  for (let i = 0; i < shown; i++) {
    const m = imf();
    const life = mainSequenceLifetime(m);
    // Past its main sequence: a giant for a short while, then a white dwarf.
    stars.push(life > age ? { mass: m, kind: 'star' } : life > age * 0.9 ? { mass: m, kind: 'giant' } : { mass: Math.min(1.3, 0.5 + 0.08 * (m - 1)), kind: 'whitedwarf' });
  }
  const shownMass = stars.reduce((t, s) => t + s.mass, 0);
  // The whole cluster's mass: Gaia's members (each about 0.6 M☉ on average, with as much again
  // unseen) or, for a globular, twice its luminosity in V.
  const totalMass = c.totalMass ?? (globular ? 2 * 10 ** (-0.4 * ((c.absMag ?? -7.5) - 4.83)) : Math.max(shownMass, 1.2 * (c.members ?? shown)));
  sim.gravityScale = totalMass / shownMass;
  sim.collisions = false;
  const a = ((c.radiusPc ?? 2) / 1.305) * AU_PER_PC; // Plummer scale radius from the half-mass radius
  sim.softening = a * 0.02;
  const g = G * sim.gravityScale;
  for (let i = 0; i < shown; i++) {
    // Plummer radius (cut at 10 a), isotropic direction; speed from the local escape speed
    // with the Aarseth–Hénon–Wielen rejection method.
    let r: number;
    do r = a / Math.sqrt(Math.pow(rand() * 0.999 + 1e-6, -2 / 3) - 1);
    while (r > 10 * a);
    const u = 2 * rand() - 1, phi = 2 * Math.PI * rand(), s = Math.sqrt(1 - u * u);
    const vesc = Math.sqrt((2 * g * shownMass) / Math.sqrt(r * r + a * a));
    let q: number;
    for (;;) {
      q = rand();
      if (0.1 * rand() < q * q * Math.pow(1 - q * q, 3.5)) break;
    }
    const v = q * vesc;
    const u2 = 2 * rand() - 1, phi2 = 2 * Math.PI * rand(), s2 = Math.sqrt(1 - u2 * u2);
    sim.addBody({
      name: `${short} star ${i + 1}`,
      kind: stars[i].kind,
      mass: stars[i].mass,
      age,
      x: r * s * Math.cos(phi),
      y: r * u,
      z: r * s * Math.sin(phi),
      vx: v * s2 * Math.cos(phi2),
      vy: v * u2,
      vz: v * s2 * Math.sin(phi2),
    });
  }
  sim.recenter();
  const ly = (x: number) => Math.round(x * 3.2616).toLocaleString('en-US');
  const crossing = (2 * a) / Math.sqrt((g * shownMass) / a); // years
  const evolved = stars.filter((s) => s.kind !== 'star').length;
  const ageText = age >= 1e9 ? `${(age / 1e9).toFixed(age >= 1e10 ? 0 : 1)} billion` : `${Math.round(age / 1e6).toLocaleString('en-US')} million`;
  return {
    cameraDistance: a * 9,
    timeScale: crossing / 40,
    elevation: 0.5,
    tip: `${name}: ${c.about ? `${c.about} ` : ''}${globular || c.totalMass ? `${shown.toLocaleString('en-US')} of its stars, with gravity scaled up to the whole cluster’s ${Math.round(totalMass).toLocaleString('en-US')} solar masses` : `${shown.toLocaleString('en-US')} stars, as many as Gaia found`}, in a sphere ${ly(2 * (c.radiusPc ?? 2))} light-years across holding half of them. At ${ageText} years old${evolved ? `, ${evolved} of these have already become giants or white dwarfs` : ', every star is still young'}. The real size, ${c.totalMass ? 'mass' : 'star count'} and age; the stars' places are drawn from those, not measured one by one.`,
  };
}

/**
 * A famous star at its real size (sim/famous.ts), with the Sun to scale on a wide orbit just
 * outside it. The giant keeps the given radius: it is not recomputed unless the viewer toggles
 * Real sizes.
 */
export function loadStarToScale(sim: Simulation, f: { name: string; note: string; visit: { radiusSun: number; temperature: number; mass: number; ref: string } }): SceneSetup {
  const R_SUN = 695700 / 149597870.7;
  const { radiusSun, temperature, mass, ref } = f.visit;
  setTrueScale(sim, true);
  const radius = radiusSun * R_SUN;
  const giant = radiusSun >= 10;
  // A giant well into its supergiant phase, far from exploding (giants go at 1.1 × the
  // main-sequence life); a smaller star halfway through its main sequence.
  const star = sim.addBody({ name: f.name, kind: giant ? 'giant' : 'star', mass, radius, age: (giant ? 1.02 : 0.5) * mainSequenceLifetime(mass), color: rgbToHex(kelvinToRgb(temperature)) });
  // The Sun on a circle clear of both surfaces.
  const a = 1.6 * (radius + R_SUN);
  addOrbiting(sim, star, { name: 'The Sun (to scale)', kind: 'star', mass: 1, age: 4.6e9 }, { a, e: 0, inc: 0, lan: 0, argp: 0, nu: 0 });
  const sun = sim.bodies.find((b) => b.name === 'The Sun (to scale)');
  if (sun) sun.radius = R_SUN;
  sim.recenter();
  const across = 2 * radius >= 0.5 ? `${(2 * radius).toFixed(2 * radius < 5 ? 1 : 0)} AU across` : `${Math.round(2 * radiusSun * 695700).toLocaleString('en-US')} km across`;
  const period = Math.sqrt(a ** 3 / (mass + 1));
  const size = radiusSun >= 10 ? Math.round(radiusSun).toLocaleString('en-US') : radiusSun >= 1 ? radiusSun.toFixed(1) : radiusSun.toFixed(2);
  const sunNote = radiusSun > 3 ? 'The tiny dot circling it is the Sun, to the same scale.' : 'The star circling it is the Sun, to the same scale.';
  return {
    cameraDistance: a * 2.6,
    timeScale: period / 30,
    elevation: 0.35,
    tip: `${f.name} at its real size: about ${size} times the Sun’s width, ${across}. ${sunNote} ${f.note} (${ref}.)`,
  };
}

/**
 * A real classical Cepheid: a yellow supergiant whose mass follows its age, pulsing at its
 * catalogued period (BodyVisual reads the `cepheid:<days>` tag). One pulse takes about four
 * seconds at the scene's speed.
 */
export function loadCepheid(sim: Simulation, o: Cepheid): SceneSetup {
  const mass = cepheidMass(o);
  // Just past the main sequence, crossing the instability strip as a yellow (≈5,900 K) supergiant.
  sim.addBody({ name: o.common ? `${o.name} (${o.common})` : o.name, kind: 'giant', mass, age: 1.01 * mainSequenceLifetime(mass), color: rgbToHex(kelvinToRgb(5900)), tag: `cepheid:${o.per}` });
  sim.recenter();
  const years = o.per / 365.25;
  return { cameraDistance: radiusFor('giant', mass) * 7, timeScale: years / 4, elevation: 0.4, tip: describeObject({ kind: 'cep', ...o }) };
}

/**
 * A real maser source: a massive protostar still in its gas disc, with a few young neighbours
 * (seeded by its name; the catalogue places only the maser spots), or a red supergiant for the
 * evolved sources. The masers themselves are smaller than the Solar System and are not drawn.
 */
export function loadMaser(sim: Simulation, o: Maser): SceneSetup {
  const rand = mulberry32(o.gname.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  if (o.evolved) {
    sim.addBody({ name: o.name, kind: 'giant', mass: 20, age: 1.05 * mainSequenceLifetime(20) });
    sim.recenter();
    return { cameraDistance: 12, timeScale: 0.05, elevation: 0.4, tip: describeObject({ kind: 'maser', ...o }) };
  }
  const star = sim.addBody({ name: `${o.name} protostar`, kind: 'star', mass: 20, age: 0 });
  for (let i = 0; i < 6; i++) {
    const mass = 0.4 + rand() * 3;
    addOrbiting(sim, star, { name: `Young star ${i + 1}`, kind: 'star', mass, age: 0 }, { a: 60 + rand() * 240, e: rand() * 0.5, inc: (rand() - 0.5) * 1.2, lan: rand() * Math.PI * 2, argp: rand() * Math.PI * 2, nu: rand() * Math.PI * 2 });
  }
  // The protostar's gas disc stays for the whole scene.
  sim.formation = { starId: star.id, enhancement: 10, speedup: FORMATION_SPEEDUP, gasUntil: sim.time + 1e9 };
  sim.recenter();
  const where = o.arm && ARMS[o.arm] ? ` in ${ARMS[o.arm]}` : '';
  return { cameraDistance: 30, focus: star.name, timeScale: 2, elevation: 0.5, tip: `${describeObject({ kind: 'maser', ...o })} The 20 M☉ protostar, its disc and its six young neighbours${where} are illustrative, not measured.` };
}

/**
 * An active galactic nucleus from the Universe view (sim/agn.ts): the supermassive black hole with
 * its disc, the broad-line clouds as particles on Keplerian orbits, a nuclear star cluster, and
 * (drawn by BodyVisual from the registered parameters) the dusty torus and the jets. Everything is
 * to scale; the camera starts outside the torus, looking in at the angle the unified model gives
 * this type of nucleus.
 */
export function loadActiveNucleus(sim: Simulation, g: Pick<LocalGalaxy, 'name' | 'kind' | 'cl' | 'sp' | 'vmag' | 'radio' | 'agn' | 'bh' | 'd' | 'z' | 'radioLobes'>, name = g.name): SceneSetup {
  const p = agnParams(g, name);
  rememberAgn(p);
  const rand = mulberry32(name.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11));
  const hole = sim.addBody({ name, kind: 'blackhole', mass: p.mass, spin: p.spin });
  // The nuclear star cluster: stars on eccentric orbits between the broad-line region and the torus.
  const aMin = Math.log(p.blrAu * 3), aMax = Math.log(p.torusInnerAu * 1.6);
  for (let i = 0; i < 16; i++) {
    const a = Math.exp(aMin + (aMax - aMin) * rand());
    const mass = 2 + rand() * rand() * 25;
    addOrbiting(sim, hole, { name: `Nuclear star ${i + 1}`, kind: 'star', mass, age: 0.3 * mainSequenceLifetime(mass) }, {
      a,
      e: rand() * 0.8,
      inc: Math.acos(2 * rand() - 1),
      lan: rand() * Math.PI * 2,
      argp: rand() * Math.PI * 2,
      nu: rand() * Math.PI * 2,
    });
  }
  // The broad-line clouds: a thick ring of gas on orbits of weeks to years, in the disc's plane.
  addParticleDisk(sim, hole, { count: 700, inner: p.blrAu * 0.5, outer: p.blrAu * 2.2, thickness: 0.3, color: [0.62, 0.78, 1], tilt: DISC_TILT, jitter: 0.45 });
  if (p.maser) addMaserDiscGas(sim, hole, p.maser, rand);
  sim.particleCullDistance = p.torusOuterAu * 4;
  setTrueScale(sim, true);
  sim.recenter();
  // One orbit at the broad-line radius takes P = √(a³/M) years: a few seconds at the scene's speed.
  const years = Math.sqrt(Math.pow(p.blrAu, 3) / p.mass);
  return {
    cameraDistance: p.torusOuterAu * 2.4,
    elevation: Math.PI / 2 - DISC_TILT - p.viewAngle,
    // A measured disc is seen from where Earth really is.
    ...(p.maser ? { viewFrom: agnLocalToScene(earthDirection(p.maser)) } : {}),
    timeScale: Math.max(0.5, years / 8),
    maxTimeScale: Math.max(100, years * 20),
    tip: describeAgn(p),
  };
}

/**
 * The molecular gas of a maser disc (sim/maserDisc.ts): particles on circular orbits, each in the
 * plane of the warped disc at its radius, so the warp keeps its shape as they go round.
 */
function addMaserDiscGas(sim: Simulation, hole: Body, m: MaserDisc, rand: () => number, count = 1600): void {
  const au = auPerMas(m);
  const mu = G * sim.gravityScale * hole.mass;
  for (let k = 0; k < count; k++) {
    const r = Math.sqrt(m.innerMas ** 2 + rand() * (m.outerMas ** 2 - m.innerMas ** 2));
    const phi = rand() * Math.PI * 2;
    const sky = skyPosition(m, r, phi);
    const pos = agnLocalToScene(skyToLocal(m, [sky[0] * au, sky[1] * au, sky[2] * au]));
    const dir = agnLocalToScene(skyToLocal(m, skyVelocity(m, r, phi)));
    const v = Math.sqrt(mu / (r * au)) / Math.hypot(...dir);
    const shade = 0.7 + rand() * 0.5;
    sim.particles.add(hole.x + pos[0], hole.y + pos[1], hole.z + pos[2], hole.vx + dir[0] * v, hole.vy + dir[1] * v, hole.vz + dir[2] * v, [Math.min(1, 0.72 * shade), Math.min(1, 0.5 * shade), Math.min(1, 0.36 * shade)]);
  }
}

/** A Galaxy Map object of any kind, in the Sandbox. */
export function loadGalacticObject(sim: Simulation, o: GalacticObject): SceneSetup {
  switch (o.kind) {
    case 'wr':
      return loadWolfRayet(sim, o);
    case 'nova':
    case 'cv':
      return loadWhiteDwarfBinary(sim, o);
    case 'cep':
      return loadCepheid(sim, o);
    case 'maser':
      return loadMaser(sim, o);
    default:
      return loadXrayBinary(sim, o);
  }
}

const sunsFuture: Preset = {
  id: 'future',
  name: 'The Sun\u2019s Future',
  description:
    'Stellar evolution at 200 million years per simulated year: the Sun becomes a red giant, swallows the inner planets, then sheds a planetary nebula and leaves a white dwarf.',
  load(sim) {
    const setup = solarSystem.load(sim);
    sim.evolutionRate = 2e8;
    return { ...setup, cameraDistance: 7, timeScale: 1.5, tip: 'The Sun is 4.6 billion years old. Its red-giant phase begins in ~5 billion years (≈27 simulated years).' };
  },
};

/** The real Solar System on a given date, from JPL's approximate planetary elements. */
/** Particle colours for small-body orbit classes (JPL SBDB class codes). */
const SMALL_BODY_COLORS: Record<string, [number, number, number]> = {
  MBA: [0.62, 0.58, 0.52],
  IMB: [0.62, 0.58, 0.52],
  OMB: [0.58, 0.55, 0.5],
  MCA: [0.7, 0.55, 0.45],
  TJN: [0.78, 0.62, 0.45],
  CEN: [0.55, 0.7, 0.75],
  TNO: [0.55, 0.65, 0.85],
};

/** Real Solar System bodies added individually (beyond the eight planets). */
/** Interstellar visitors on their hyperbolic orbits (sim/interstellar.ts), when within ~the heliopause. */
export const INTERSTELLAR_COLOR = 0xff6ad5;
function addInterstellar(sim: Simulation, data: SolarData, jd: number): string[] {
  const added: string[] = [];
  for (const o of data.interstellar ?? []) {
    const s = hyperbolicState(o, jd);
    if (Math.hypot(...s.pos) > INTERSTELLAR_SHOW_AU) continue;
    const [x, y, z] = toScene(s.pos);
    const [vx, vy, vz] = toScene(s.vel);
    // ʻOumuamua showed no coma; Borisov and 3I/ATLAS are comets.
    sim.addBody({ name: o.name, mass: 1e-21, kind: 'rocky', color: INTERSTELLAR_COLOR, x, y, z, vx, vy, vz, tag: o.designation.startsWith('1I') ? undefined : 'comet' });
    added.push(o.name);
  }
  return added;
}

/** Dwarf planets, asteroids and comets added individually (with names) to the real Solar System. */
export const NAMED_SMALL_BODIES = [
  'Pluto', 'Ceres', 'Eris', 'Haumea', 'Makemake', 'Vesta', 'Pallas', 'Hygiea', 'Apophis', 'Bennu', 'Ryugu',
  'Kamoʻoalewa', '2010 TK7', '2020 XL5', 'Halley', 'Encke', 'Churyumov–Gerasimenko', 'Hale–Bopp', 'NEOWISE', 'Tsuchinshan–ATLAS',
];
/** "1 Ceres", "134340 Pluto (1930 BM)", "706765 (2010 TK7)" → "ceres", "pluto", "2010 tk7" (and no ʻokina). */
const smallBodyBase = (name: string) =>
  name.replace(/^\d+\s+/, '').replace(/^\((.*)\)$/, '$1').replace(/\s*\(.*\)$/, '').replace(/[ʻ`']/g, '').toLowerCase();

export function loadSolarSystemOnDate(sim: Simulation, date: Date, opts: { trueScale?: boolean; /** Leave out the bundled asteroids and Kuiper belt objects. */ noSmall?: boolean } = {}): SceneSetup {
  const data = getSolarData();
  const sun = sim.addBody({ name: 'Sun', kind: 'star', mass: 1, color: starColor(1), age: 4.6e9 });
  const states = new Map(planetStates(date).map((p) => [p.name, p]));
  for (const [name, m, , , , color, kind] of SOLAR_PLANETS) {
    const st = states.get(name as PlanetName)!;
    const mass = data?.byName.get(name)?.mass ?? m * EARTH_MASS;
    sim.addBody({ name, mass, kind, color, x: st.pos[0], y: st.pos[1], z: st.pos[2], vx: st.vel[0], vy: st.vel[1], vz: st.vel[2] });
  }
  if (!data) {
    // Data not loaded (offline or tests): keep an illustrative belt.
    if (!opts.noSmall) addParticleDisk(sim, sun, { count: 1500, inner: 2.2, outer: 3.3, thickness: 0.04, color: [0.62, 0.58, 0.52] });
    sim.recenter();
    return {
      cameraDistance: 9,
      timeScale: 0.1,
      elevation: 1.1,
      tip: `Planet positions for ${date.toISOString().slice(0, 10)} from JPL's approximate ephemerides. The asteroid belt is illustrative (real data didn't load).`,
    };
  }
  const jd = julianDate(date);
  for (const name of NAMED_SMALL_BODIES) {
    const b = data.byName.get(name);
    if (!b) continue;
    const mass = b.mass ?? 1e-15;
    const s = relativeState(b, jd, G * (1 + mass));
    const [x, y, z] = toScene(s.pos);
    const [vx, vy, vz] = toScene(s.vel);
    sim.addBody({ name, mass, kind: 'rocky', color: REAL_COLORS[name] ?? (b.kind === 'comet' ? 0xcfe6ff : 0x9a9088), x, y, z, vx, vy, vz, tag: b.kind === 'comet' ? 'comet' : undefined });
  }
  addSpacecraft(sim, data, jd, opts.trueScale ? 'true' : 'enlarged');
  const visitors = addInterstellar(sim, data, jd);
  const named = new Set(NAMED_SMALL_BODIES.map(smallBodyBase));
  for (const b of opts.noSmall ? [] : data.small) {
    // Skip bodies that are already added individually.
    if (named.has(smallBodyBase(b.name))) continue;
    const s = smallBodyState(b, jd);
    const [x, y, z] = toScene(s.pos);
    const [vx, vy, vz] = toScene(s.vel);
    const c = SMALL_BODY_COLORS[b.cls] ?? [0.6, 0.6, 0.6];
    const shade = 0.85 + Math.random() * 0.3;
    sim.particles.add(x, y, z, vx, vy, vz, [c[0] * shade, c[1] * shade, c[2] * shade]);
  }
  sim.recenter();
  return {
    cameraDistance: 9,
    timeScale: 0.1,
    elevation: 1.1,
    tip: `The real Solar System on ${date.toISOString().slice(0, 10)}: planets from JPL's ephemerides; dwarf planets, comets and ${data.small.length.toLocaleString('en-US')} asteroids and Kuiper belt objects from JPL Horizons and the Small-Body Database, and the spacecraft that were flying on that date (cyan diamonds)${visitors.length ? `; passing through from another star: ${visitors.join(', ')} (magenta)` : ''}. Body sizes are enlarged so you can see them.`,
  };
}

/** Rubin's named discoveries: near-Earth objects orange, the rest pale blue. */
export const RUBIN_NEO_COLOR = 0xffa45c;
export const RUBIN_COLOR = 0x9fd4ff;

/**
 * The real Solar System on `date` with the asteroids, Kuiper belt objects and near-Earth objects
 * the Rubin Observatory has discovered (sim/rubinAsteroids.ts), on their orbits from JPL: the
 * notable ones as named bodies, the rest as particles coloured by orbit class.
 */
export function loadRubinAsteroidsScene(sim: Simulation, data: RubinAsteroids, date: Date): SceneSetup {
  const base = loadSolarSystemOnDate(sim, date, { noSmall: true });
  const jd = julianDate(date);
  const notable = new Map<number, string[]>();
  for (const [i, note] of notableRubin(data)) notable.set(i, [...(notable.get(i) ?? []), note]);
  const counts = { neo: 0, belt: 0, kuiper: 0, other: 0 };
  data.bodies.forEach((r, i) => {
    const b = rubinSmallBody(r, data.classes);
    const s = smallBodyState(b, jd);
    const [x, y, z] = toScene(s.pos);
    const [vx, vy, vz] = toScene(s.vel);
    const neo = NEO_CLASSES.has(b.cls);
    if (neo) counts.neo++;
    else if (b.cls === 'TNO') counts.kuiper++;
    else if (['MBA', 'IMB', 'OMB', 'MCA'].includes(b.cls)) counts.belt++;
    else counts.other++;
    if (notable.has(i)) {
      sim.addBody({ name: r[0], mass: 1e-15, kind: 'rocky', color: neo ? RUBIN_NEO_COLOR : RUBIN_COLOR, x, y, z, vx, vy, vz });
      return;
    }
    const c = SMALL_BODY_COLORS[b.cls] ?? [0.6, 0.6, 0.6];
    const shade = 0.85 + Math.random() * 0.3;
    sim.particles.add(x, y, z, vx, vy, vz, [c[0] * shade, c[1] * shade, c[2] * shade]);
  });
  sim.recenter();
  const mn45 = data.bodies.findIndex((r) => r[0] === '2025 MN45');
  const big = notableRubin(data).find(([, n]) => n.startsWith('Kuiper belt'));
  const n = (k: number) => k.toLocaleString('en-US');
  return {
    ...base,
    cameraDistance: 70,
    timeScale: 0.5,
    elevation: 0.6,
    tip:
      `The Solar System on ${date.toISOString().slice(0, 10)} with ${n(data.bodies.length)} of the objects the Vera C. Rubin Observatory discovered up to ${data.asOf}: ` +
      `${n(counts.belt)} asteroids of the main belt, ${n(counts.kuiper)} Kuiper belt objects beyond Neptune, ${n(counts.neo)} near-Earth objects (orange, named) and ${n(counts.other)} others (Trojans, centaurs). ` +
      (big ? `The largest, ${data.bodies[big[0]][0]}, is ${big[1].replace('Kuiper belt object, ', '')}. ` : '') +
      (mn45 >= 0 ? '2025 MN45 spins once every 1.88 minutes. ' : '') +
      'Many orbits rest on only weeks of observations, so they will still change. Orbits from JPL; discoveries credited by the Minor Planet Center.',
  };
}

/**
 * Saturn's real rings as test particles on circular orbits in Saturn's true equatorial plane
 * (from its IAU pole), at the radii from NASA's ring fact sheet. Returns how many were added.
 */
export function addSaturnRings(sim: Simulation, saturn: Body, data: SolarData, count: number): number {
  const sd = data.byName.get('Saturn');
  const pole = sd && poleScene(sd);
  if (!data.rings?.length || !pole) return 0;
  const [px, py, pz] = pole;
  // Orthonormal basis (u, w) of the ring plane with w = pole × u.
  let ux = -pz, uy = 0, uz = px;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const wx = py * uz - pz * uy, wy = pz * ux - px * uz, wz = px * uy - py * ux;
  const mu = G * sim.gravityScale * saturn.mass;
  let added = 0;
  for (const { r: rKm, ring } of sampleRingRadii(data.rings, count, Math.random, data.ringGaps)) {
    const r = rKm / KM_PER_AU;
    const th = Math.random() * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const v = Math.sqrt(mu / r);
    const shade = (0.45 + (ring.albedo ?? 0.4)) * (0.85 + Math.random() * 0.3);
    const grey = ring.name.startsWith('C') ? 0.9 : 1; // the C ring is greyer
    const ok = sim.particles.add(
      saturn.x + r * (ux * c + wx * s),
      saturn.y + r * (uy * c + wy * s),
      saturn.z + r * (uz * c + wz * s),
      saturn.vx + v * (wx * c - ux * s),
      saturn.vy + v * (wy * c - uy * s),
      saturn.vz + v * (wz * c - uz * s),
      [0.86 * shade, 0.79 * shade * grey, 0.66 * shade * grey],
    );
    if (ok < 0) break;
    added++;
  }
  return added;
}

/** Moons shown in the true-scale Solar System: the large ones (with periods of 1.8 days or more). */
const TRUE_SCALE_MOONS = ['Moon', 'Io', 'Europa', 'Ganymede', 'Callisto', 'Titan', 'Rhea', 'Iapetus', 'Titania', 'Oberon', 'Triton', 'Charon'];

/**
 * The whole real Solar System at true scale: real radii, plus the major moons (which the
 * inflated game sizes would swallow). Moons are placed around their planet's position, which is
 * treated as the planet–moon barycentre.
 */
export function loadSolarSystemTrueScale(sim: Simulation, date: Date): SceneSetup {
  const base = loadSolarSystemOnDate(sim, date, { trueScale: true });
  const data = getSolarData();
  if (data) {
    const jd = julianDate(date);
    for (const name of TRUE_SCALE_MOONS) {
      const m = data.byName.get(name);
      const planet = m && sim.bodies.find((b) => b.name === m.parent);
      if (!m || !planet || !m.mass) continue;
      const s = relativeState(m, jd, G * (planet.mass + m.mass));
      const [x, y, z] = toScene(s.pos);
      const [vx, vy, vz] = toScene(s.vel);
      const f = m.mass / (planet.mass + m.mass);
      sim.addBody({
        name, kind: 'rocky', mass: m.mass, color: REAL_COLORS[name],
        x: planet.x + x * (1 - f), y: planet.y + y * (1 - f), z: planet.z + z * (1 - f),
        vx: planet.vx + vx * (1 - f), vy: planet.vy + vy * (1 - f), vz: planet.vz + vz * (1 - f),
      });
      planet.x -= x * f;
      planet.y -= y * f;
      planet.z -= z * f;
      planet.vx -= vx * f;
      planet.vy -= vy * f;
      planet.vz -= vz * f;
    }
  }
  const saturn = sim.bodies.find((b) => b.name === 'Saturn');
  if (data && saturn) addSaturnRings(sim, saturn, data, 3000);
  setTrueScale(sim, true);
  return {
    cameraDistance: 0.012,
    timeScale: 0.002,
    elevation: 0.5,
    focus: 'Earth',
    tip: `The real Solar System at true scale on ${date.toISOString().slice(0, 10)}, with its major moons. Everything is its real size, so planets are tiny dots. Zoom out to see how empty space is. ${
      data ? '' : base.tip ?? ''
    }`,
  };
}

const solarTrueScale: Preset = {
  id: 'solar-true',
  name: 'Solar System (true scale)',
  description: 'The real Solar System with real sizes and its 12 largest moons. Everything is tiny compared with the distances between them.',
  load: (sim) => loadSolarSystemTrueScale(sim, new Date()),
};

/**
 * Real spacecraft at their actual positions on this Julian date (JPL Horizons), as massless
 * probes. Craft orbiting a giant planet (Juno, Cassini, Galileo) are left out because their
 * tight orbits would force tiny timesteps. With enlarged sizes, craft that would sit inside a
 * planet's enlarged radius (JWST near Earth) are left out too. Returns how many were added.
 */
export function addSpacecraft(sim: Simulation, data: SolarData, jd: number, sizes: 'enlarged' | 'true'): number {
  let added = 0;
  const sun = sim.bodies.find((b) => b.name === 'Sun');
  const ox = sun?.x ?? 0, oy = sun?.y ?? 0, oz = sun?.z ?? 0;
  const others = sim.bodies.filter((b) => b.kind !== 'star');
  for (const c of data.spacecraft ?? []) {
    const st = spacecraftState(c, jd);
    if (!st) continue;
    const [x, y, z] = toScene(st.pos);
    const blocked = others.some((b) => {
      const d = Math.hypot(b.x - ox - x, b.y - oy - y, b.z - oz - z);
      if (b.kind === 'gas' && d < 0.06) return true; // in orbit around a giant planet
      return sizes === 'enlarged' && d < b.radius * 3;
    });
    if (blocked) continue;
    const [vx, vy, vz] = toScene(st.vel);
    sim.addBody({
      name: c.name, kind: 'rocky', mass: 1e-20, color: SPACECRAFT_COLOR, tag: 'probe',
      x: ox + x, y: oy + y, z: oz + z,
      vx: (sun?.vx ?? 0) + vx, vy: (sun?.vy ?? 0) + vy, vz: (sun?.vz ?? 0) + vz,
    });
    added++;
  }
  return added;
}

/**
 * A moon's display colour: its own if known, otherwise neutral grey. Moons sized only from their
 * brightness are nearly all dark captured irregulars (albedo ~0.04), so they are drawn darker.
 */
const moonColor = (m: SolarBodyData): number => REAL_COLORS[m.name] ?? (m.radiusEstimated ? 0x6e6862 : 0xaaa69e);

/** Planet + real moons, at true scale (real radii), positioned for `date` from JPL data. */
export function loadMoonSystem(sim: Simulation, planetName: string, date: Date, data: SolarData | undefined = getSolarData()): SceneSetup {
  const planetData = data?.byName.get(planetName);
  if (!data || !planetData?.mass) {
    sim.addBody({ name: planetName, kind: 'rocky', mass: EARTH_MASS });
    return { cameraDistance: 0.05, timeScale: 0.01, tip: 'Real moon data could not be loaded.' };
  }
  const planetColor = SOLAR_PLANETS.find((p) => p[0] === planetName)?.[5] ?? REAL_COLORS[planetName] ?? 0x9a9088;
  const planetKind = SOLAR_PLANETS.find((p) => p[0] === planetName)?.[6] ?? 'rocky';
  // Real sizes: soften gravity only at ~1.5 km instead of the default 15,000 km, which is larger
  // than Phobos's whole orbit.
  sim.softening = 1e-8;
  // The hundreds of small moons (under 2 × 10¹⁸ kg: Janus, Phobos, the ring moons and the
  // irregulars; every large moon and Himalia stay above it) feel the planet, the big moons and the
  // Sun but pull on nothing. Their pull is negligible, and it keeps a scene of 300 moons cheap.
  sim.testMass = 1e-12;
  const planet = sim.addBody({ name: planetName, kind: planetKind, mass: planetData.mass, radius: realRadiusAu(planetData), color: planetColor });
  const jd = julianDate(date);
  const moons = data.bodies.filter((b) => b.parent === planetName && b.kind === 'moon');
  // Moons orbiting the parent itself first, so barycentric ones (Nix, Hydra) can use them.
  moons.sort((a, b) => Number(!!a.barycentric) - Number(!!b.barycentric));
  let innerPeriod = Infinity;
  let regularExtent = 0;
  for (const m of moons) {
    const mass = m.mass ?? 1e-15;
    let cx = planet.x, cy = planet.y, cz = planet.z, cvx = planet.vx, cvy = planet.vy, cvz = planet.vz;
    let centralMass = planet.mass;
    if (m.barycentric) {
      // Elements are relative to the barycentre of the planet and its big moon(s) added so far.
      const sys = sim.bodies;
      const M = sys.reduce((t, b) => t + b.mass, 0);
      cx = sys.reduce((t, b) => t + b.x * b.mass, 0) / M;
      cy = sys.reduce((t, b) => t + b.y * b.mass, 0) / M;
      cz = sys.reduce((t, b) => t + b.z * b.mass, 0) / M;
      cvx = sys.reduce((t, b) => t + b.vx * b.mass, 0) / M;
      cvy = sys.reduce((t, b) => t + b.vy * b.mass, 0) / M;
      cvz = sys.reduce((t, b) => t + b.vz * b.mass, 0) / M;
      centralMass = M;
    }
    const s = relativeState(m, jd, G * (centralMass + mass));
    const [x, y, z] = toScene(s.pos);
    const [vx, vy, vz] = toScene(s.vel);
    if (!m.barycentric && mass > 1e-3 * planet.mass) {
      // A heavy moon (Charon, ~12% of Pluto): place both around their common barycentre.
      const f = mass / (planet.mass + mass);
      sim.addBody({ name: m.name, kind: 'rocky', mass, radius: realRadiusAu(m), color: moonColor(m), x: planet.x + x * (1 - f), y: planet.y + y * (1 - f), z: planet.z + z * (1 - f), vx: planet.vx + vx * (1 - f), vy: planet.vy + vy * (1 - f), vz: planet.vz + vz * (1 - f) });
      planet.x -= x * f;
      planet.y -= y * f;
      planet.z -= z * f;
      planet.vx -= vx * f;
      planet.vy -= vy * f;
      planet.vz -= vz * f;
    } else {
      sim.addBody({ name: m.name, kind: 'rocky', mass, radius: realRadiusAu(m), color: moonColor(m), x: cx + x, y: cy + y, z: cz + z, vx: cvx + vx, vy: cvy + vy, vz: cvz + vz });
    }
    const period = 360 / m.elements.n / 365.25; // years
    innerPeriod = Math.min(innerPeriod, period);
  }
  // Frame the major moons: those with at least 5% of the largest moon's mass, on regular orbits.
  const biggest = Math.max(...moons.map((m) => m.mass ?? 0));
  for (const m of moons) {
    if ((m.mass ?? 0) >= 0.05 * biggest && m.elements.e < 0.3) regularExtent = Math.max(regularExtent, m.elements.a);
  }
  const ringCount = planetName === 'Saturn' ? addSaturnRings(sim, planet, data, 6000) : 0;
  // Moon systems are true scale: this also ticks "Real sizes" and keeps merged bodies real-sized.
  // The real Sun, at its true direction and distance from the planet on this date: it lights the
  // scene, sets real temperatures, and adds its pull on the moons. The planet's heliocentric
  // state is reversed, so nothing already placed needs to move.
  const helio = SOLAR_PLANETS.some((p) => p[0] === planetName)
    ? planetStates(date).find((p) => p.name === planetName)
    : (() => {
        const st = relativeState(planetData, jd, G * (1 + planetData.mass!));
        return { pos: toScene(st.pos), vel: toScene(st.vel) };
      })();
  if (helio) {
    sim.addBody({
      name: 'Sun', kind: 'star', mass: 1, color: starColor(1), age: 4.6e9,
      x: planet.x - helio.pos[0], y: planet.y - helio.pos[1], z: planet.z - helio.pos[2],
      vx: planet.vx - helio.vel[0], vy: planet.vy - helio.vel[1], vz: planet.vz - helio.vel[2],
    });
  }
  setTrueScale(sim, true, data);
  sim.recenter();
  const outer = regularExtent || Math.max(...moons.map((m) => m.elements.a));
  return {
    cameraDistance: outer * 2.6,
    focus: planetName,
    timeScale: Math.max(1e-5, innerPeriod / 6),
    elevation: 0.5,
    tip: `${planetName} and ${moons.length === 1 ? 'its moon' : `all ${moons.length} of its known moons`} on ${date.toISOString().slice(0, 10)}, at true scale, from JPL Horizons mean orbits.${
      moons.some((m) => m.radiusEstimated) ? ' Most small moons have never been resolved, so their sizes are estimated from their brightness.' : ''
    }${
      ringCount ? ` The rings are ${ringCount.toLocaleString('en-US')} particles at the real radii from NASA's ring fact sheet, in Saturn's true equatorial plane.` : ''
    } The Sun is at its real distance; the planet's oblateness is left out, so orbits slowly drift from reality.`,
  };
}

const milkyWayAndromeda: Preset = {
  id: 'mw-m31',
  name: 'Milky Way meets Andromeda (real)',
  description: 'The real collision ahead: Andromeda at its measured distance and HST-measured velocity, with both galaxies’ real masses and disk orientations. Time runs in millions of years.',
  load: (sim) => loadMilkyWayAndromeda(sim),
};

const moonSystem = (id: string, planet: string, name: string, description: string): Preset => ({
  id,
  name,
  description,
  load: (sim) => loadMoonSystem(sim, planet, new Date()),
});

const earthMoon = moonSystem('earth-moon', 'Earth', 'Earth & Moon (real)', 'The Earth and Moon at true scale and their real positions today.');
const marsMoons = moonSystem('mars-moons', 'Mars', 'Mars & moons (real)', 'Phobos and Deimos, Mars’s tiny captured-looking moons, at true scale.');
const jupiterMoons = moonSystem('jupiter-moons', 'Jupiter', 'Jupiter & moons (real)', 'All of Jupiter’s known moons at their real positions today: Io, Europa, Ganymede and Callisto in their 1:2:4 Laplace resonance, the small inner moons, and swarms of distant, mostly backwards irregular moons.');
const saturnMoons = moonSystem('saturn-moons', 'Saturn', 'Saturn & moons (real)', 'All of Saturn’s known moons at true scale: ring moonlets, shepherds, Titan, and some 250 tiny captured moons far out, most of them orbiting backwards.');
const uranusMoons = moonSystem('uranus-moons', 'Uranus', 'Uranus & moons (real)', 'All of Uranus’s known moons: the inner ring moons, the five major moons orbiting on their side like the planet itself, and the distant irregulars.');
const neptuneMoons = moonSystem('neptune-moons', 'Neptune', 'Neptune & moons (real)', 'All of Neptune’s known moons: the inner ring moons, Triton on its retrograde orbit, Nereid on a wildly eccentric one, and the distant irregulars.');
const plutoCharon = moonSystem('pluto-charon', 'Pluto', 'Pluto & Charon (real)', 'Pluto and Charon orbit a point in empty space between them; Styx, Nix, Kerberos and Hydra circle both.');

export const PRESETS: Preset[] = [
  solarSystem,
  solarTrueScale,
  earthMoon,
  marsMoons,
  jupiterMoons,
  saturnMoons,
  uranusMoons,
  neptuneMoons,
  plutoCharon,
  protoDisk,
  giantImpact,
  ringmaker,
  binaryStar,
  figureEight,
  rogueStar,
  blackHoleFeast,
  supernova,
  supernovaZoo,
  sunsFuture,
  precession,
  inspiral,
  pulsarPlanets,
  hulseTaylor,
  galacticCore,
  sgrAStars,
  starCluster,
  selfGravitatingGalaxy,
  milkyWayAndromeda,
  galaxyCollision,
  empty,
  voidSpace,
  impactLab,
  // Real double stars near the Sun on their measured orbits (sim/realBinaries.ts).
  ...REAL_BINARY_PRESETS,
  // Famous impacts (sim/impacts.ts).
  chicxulub,
  shoemakerLevy9,
];

function gauss(): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Populate the simulation from a procedurally generated star system. */
export function loadStarSystem(sim: Simulation, spec: StarSystemSpec): SceneSetup {
  const star = sim.addBody({ name: spec.star.name, kind: 'star', mass: spec.star.mass, color: spec.star.color, age: spec.star.age ?? 0 });
  let outermost = 2;
  for (const p of spec.planets) {
    const planet = addOrbiting(sim, star, { name: p.name, mass: p.mass, kind: p.kind, color: p.color }, p);
    outermost = Math.max(outermost, p.a);
    for (const m of p.moons) {
      addOrbiting(sim, planet, { name: m.name, mass: m.mass, kind: 'rocky', color: m.color }, { a: m.a, inc: m.inc, nu: m.nu });
    }
  }
  if (spec.belt) {
    addParticleDisk(sim, star, { count: spec.belt.count, inner: spec.belt.inner, outer: spec.belt.outer, thickness: 0.04, color: [0.62, 0.58, 0.52] });
  }
  if (spec.companion) {
    const c = spec.companion;
    addOrbiting(sim, star, { name: c.name, mass: c.mass, kind: 'star', color: c.color }, { a: c.a, e: c.e, nu: c.nu });
  }
  sim.recenter();
  const inner = spec.planets[0]?.a ?? 1;
  // Frame the inner system; slow enough to watch the innermost planet.
  const innerPeriod = Math.sqrt((inner * inner * inner) / spec.star.mass);
  return {
    cameraDistance: Math.min(outermost * 1.6, Math.max(6, inner * 12)),
    timeScale: Math.min(2, Math.max(0.02, innerPeriod / 3)),
    elevation: 0.7,
  };
}
