/**
 * Search entries (search.ts) for each of the app's catalogues. Pure functions of the loaded data.
 */
import { describePulsar, pulsarName, type PulsarRecord } from '../sim/pulsars';
import { cvTypeLabel, describeObject, type GalacticObject } from '../sim/galacticObjects';
import { equatorialToGalactic } from '../procgen/galaxy';
import type { StarCluster } from '../sim/clusters';
import type { Eclipse } from '../sim/eclipse';
import type { ExoCatalog } from '../sim/exoplanets';
import type { Flyby } from '../sim/flybys';
import { euclidWidth, type EuclidPhoto } from '../sim/euclidPhotos';
import { romanAsMapPhoto, romanSkyFrame, type RomanPhoto } from '../sim/romanPhotos';
import { comovingDistance } from '../sim/cosmology';
import { agnNucleusLabel, agnTypeLabel, COSMIC_STRUCTURES, displayName, isFamous, type LocalGalaxy } from '../sim/galaxies';
import type { GwEvent } from '../sim/gwEvents';
import { galacticToEcliptic, type Nebula } from '../sim/nebulae';
import type { BrightStar, NearStar } from '../sim/stars';
import { eclipticToGalactic } from '../sim/nebulae';
import type { VoyagerEncounter } from '../sim/voyager';
import { BHANU_PRAKASH_STAR } from '../procgen/galaxy';
import type { FamousMapObject, FamousSkyObject } from '../sim/famous';
import type { CompactObject } from '../sim/compactObjects';
import { viewWidthLy, LY_PER_KPC, type WebbView } from '../sim/webbViews';
import { candidateName, KIND_LABEL, type GaiaCandidate } from '../sim/gaiaPlanets';
import { lightYears, normalize, type SearchAction, type SearchEntry } from './search';

const NEBULA_KIND: Record<Nebula['kind'], string> = { hii: 'HII region', pn: 'Planetary nebula', snr: 'Supernova remnant', dark: 'Dark nebula', refl: 'Reflection nebula' };

/** Nebulae: to the Galaxy Map when the distance is known, otherwise to the Sky tab. */
/**
 * Famous features inside catalogued nebulae, with places of their own: search flies to them close
 * up, from Earth's side, so a Webb close-up there (scripts/build-webb-insets.mjs) fills the view.
 */
export const NEBULA_FEATURES: { name: string; nebula: string; l: number; b: number; sizePc: number; detail: string }[] = [
  // The Hubble (1995, 2014) and Webb (2022) pictures; the position is the centre of Webb's.
  { name: 'Pillars of Creation', nebula: 'Eagle Nebula (M16)', l: 16.9344, b: 0.7491, sizePc: 1, detail: 'columns of gas and dust in the Eagle Nebula, seen up close by Webb' },
];

export function nebulaEntries(list: Nebula[]): SearchEntry[] {
  const features: SearchEntry[] = NEBULA_FEATURES.flatMap((f) => {
    const n = list.find((x) => x.name === f.nebula);
    if (!n?.distanceKpc) return [];
    return [{ name: f.name, kind: 'Nebula', detail: `${f.detail}, ${lightYears(n.distanceKpc)} away`, rank: 70, action: { type: 'map', l: f.l, b: f.b, dKpc: n.distanceKpc, sizePc: f.sizePc } }];
  });
  return [...features, ...list.map((n): SearchEntry => ({
    name: n.name ?? n.id,
    aliases: n.name ? [n.id] : undefined,
    kind: NEBULA_KIND[n.kind],
    detail: n.distanceKpc ? `${lightYears(n.distanceKpc)} away${n.distanceNote ? `, the distance of its ${n.distanceNote.replace(/ \(.*$/, '')}` : ''}` : 'on the sky (distance unknown)',
    rank: n.name ? 60 : 0,
    action: n.distanceKpc
      ? { type: 'map', l: n.l, b: n.b, dKpc: n.distanceKpc, sizePc: n.radiusDeg > 0 ? n.distanceKpc * 1000 * Math.tan((n.radiusDeg * Math.PI) / 180) * 2 : undefined }
      : { type: 'sky', v: galacticToEcliptic(n.l, n.b), radiusDeg: n.radiusDeg },
  }))];
}

const CLUSTER_KIND: Record<StarCluster['kind'], string> = { open: 'Open cluster', group: 'Moving group', globular: 'Globular cluster' };

export function clusterEntries(list: StarCluster[]): SearchEntry[] {
  return list.map((c, i) => ({
    name: c.name ?? c.id,
    aliases: c.name ? [c.id] : undefined,
    kind: CLUSTER_KIND[c.kind],
    detail: [c.distancePc ? `${lightYears(c.distancePc / 1000)} away` : undefined, c.members ? `${c.members.toLocaleString('en-US')} Gaia members` : undefined].filter(Boolean).join(' · '),
    rank: c.name ? 50 : c.kind === 'globular' ? 10 : 0,
    action: c.distancePc
      ? { type: 'map', l: c.l, b: c.b, dKpc: c.distancePc / 1000, sizePc: c.radiusPc ? c.radiusPc * 2 : undefined, cluster: i }
      : { type: 'sky', v: galacticToEcliptic(c.l, c.b), radiusDeg: c.radiusDeg },
  }));
}

/** Exoplanet systems and each planet in them: load the system in the Sandbox. */
export function exoplanetEntries(cat: ExoCatalog): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const h of cat.hosts) {
    const away = Number.isFinite(h.distancePc) ? ` · ${lightYears(h.distancePc / 1000)}` : '';
    out.push({ name: h.name, kind: 'Planetary system', detail: `${h.planets.length} planet${h.planets.length === 1 ? '' : 's'}${away}`, rank: 20 + Math.min(20, h.planets.length * 3), action: { type: 'exo', host: h.name } });
    for (const p of h.planets) {
      out.push({
        name: p.name,
        kind: 'Exoplanet',
        detail: `${p.massEarth >= 30 ? `${(p.massEarth / 317.8).toFixed(1)} Jupiter masses` : `${p.massEarth.toFixed(1)} Earth masses`}${p.habitable ? ' · temperate' : ''} · around ${h.name}`,
        rank: p.habitable ? 15 : 5,
        action: { type: 'exo', host: h.name },
      });
    }
  }
  return out;
}

/**
 * Named stars: the bright ones and those within 20 parsecs, flown to on the galaxy map at their
 * real place near the Sun (a star without a distance turns to it in the Sky tab instead).
 */
export function starEntries(bright: BrightStar[], near: NearStar[]): SearchEntry[] {
  const out = new Map<string, SearchEntry>();
  const onMap = (v: [number, number, number], pc: number): Extract<SearchAction, { type: 'map' }> => {
    const [l, b] = eclipticToGalactic(v);
    return { type: 'map', l, b, dKpc: pc / 1000, sizePc: 1 };
  };
  for (const [x, y, z, mag, bv, name, pc] of bright) {
    if (!name) continue;
    const detail = `${pc ? `${lightYears(pc / 1000)} away · ` : ''}magnitude ${mag.toFixed(1)}`;
    // Named stars with a distance carry their photometry, so their card can say how big they are.
    const action: SearchAction = pc ? { ...onMap([x, y, z], pc), star: { vmag: mag, bv, pc } } : { type: 'sky', v: [x, y, z] };
    out.set(name, { name, kind: 'Star', detail, rank: Math.max(0, 70 - mag * 10), action });
  }
  for (const s of near) {
    if (!s.name || s.name === 'Sol' || s.name === 'Sun') continue;
    const d = Math.hypot(...s.xyz);
    if (d <= 0) continue;
    const prev = out.get(s.name);
    const detail = `${lightYears(d / 1000)} away${s.spect ? ` · ${s.spect}` : ''} · magnitude ${s.mag.toFixed(1)}`;
    out.set(s.name, { name: s.name, kind: 'Star', detail, rank: prev?.rank ?? 30, action: { ...onMap([s.xyz[0] / d, s.xyz[1] / d, s.xyz[2] / d], d), star: { vmag: s.mag, bv: s.ci ?? 0.65, pc: d } } });
  }
  return [...out.values()];
}

/**
 * A Milky Way object found while the Sky tab is open: turn the sky to where it is from here
 * instead of leaving for the Galaxy map. Stars get the sky's default zoom; nebulae and clusters
 * are framed by their angular size. Anything else stays as it is.
 */
export function inSkyAction(a: SearchAction, star: boolean): SearchAction {
  // A star of the Galaxy map alone (the Easter egg) isn't in the real sky: it stays a map trip.
  if (a.type !== 'map' || a.starSeed !== undefined) return a;
  const radiusDeg = !star && a.sizePc && a.dKpc > 0 ? (Math.atan(a.sizePc / 2 / (a.dKpc * 1000)) * 180) / Math.PI : undefined;
  return { type: 'sky', v: galacticToEcliptic(a.l, a.b), ...(radiusDeg ? { radiusDeg } : {}) };
}

/**
 * The Easter egg: a hidden Sun-like star named for Bhanu Prakash, who made Astrarium. It is in no
 * catalogue and no list; it appears only when the search starts with "bhanu" or "prakash".
 */
/** The wormhole (app/wormhole.ts): to Andromeda from search; to any galaxy from its card. */
export function wormholeEntry(): SearchEntry {
  return {
    name: 'Wormhole',
    aliases: ['wormhole to Andromeda', 'Einstein–Rosen bridge', 'Interstellar wormhole'],
    kind: 'Experience',
    detail: 'Fly through a wormhole to Andromeda (open one to any galaxy from its card in the Universe tab)',
    rank: 90,
    action: { type: 'wormhole', galaxy: 'MESSIER031' },
  };
}

export function secretStarEntry(query: string): SearchEntry | undefined {
  const q = normalize(query);
  if (!/^(bhanu|prakash)/.test(q)) return undefined;
  const { l, b, dKpc, seed } = BHANU_PRAKASH_STAR;
  return {
    name: 'Bhanu Prakash',
    kind: '✨ Hidden star',
    detail: `108 light-years away · "light of the Sun"`,
    rank: 1000,
    action: { type: 'map', l, b, dKpc, sizePc: 1, starSeed: seed },
  };
}

/** Asterisms (sim/famous.ts): chance alignments of stars, so they turn the Sky tab to them. */
export function famousSkyEntries(list: FamousSkyObject[]): SearchEntry[] {
  return list.map((f) => ({
    name: f.name,
    aliases: f.aliases,
    kind: f.kind,
    detail: `in the sky · ${f.note}`,
    rank: 70,
    action: { type: 'sky', v: galacticToEcliptic(f.l, f.b), radiusDeg: f.radiusDeg },
  }));
}

/** Famous single objects on the Galaxy Map (sim/famous.ts): flying there opens their card. */
export function famousMapEntries(list: FamousMapObject[]): SearchEntry[] {
  return list.map((f) => ({
    name: f.name,
    aliases: f.aliases,
    kind: f.kind,
    detail: `${f.approx ? 'about ' : ''}${lightYears(f.d)} away`,
    rank: 85,
    action: { type: 'map', l: f.l, b: f.b, dKpc: f.d, sizePc: 1, famous: f.name },
  }));
}

/** Other names of the Solar System's named small bodies, and what they are. */
const SMALL_BODY_INFO: Record<string, { aliases?: string[]; kind?: string }> = {
  Ryugu: { aliases: ['162173 Ryugu', 'Hayabusa2'] },
  Bennu: { aliases: ['101955 Bennu', 'OSIRIS-REx'] },
  Apophis: { aliases: ['99942 Apophis'] },
  Kamoʻoalewa: { aliases: ['2016 HO3', '469219'], kind: 'Asteroid (Earth’s quasi-satellite)' },
  '2010 TK7': { aliases: ['Earth Trojan'], kind: 'Asteroid (Earth Trojan)' },
  '2020 XL5': { aliases: ['Earth Trojan'], kind: 'Asteroid (Earth Trojan)' },
  NEOWISE: { aliases: ['C/2020 F3', 'Comet NEOWISE'] },
  'Tsuchinshan–ATLAS': { aliases: ['C/2023 A3', 'Tsuchinshan-ATLAS', 'Comet Tsuchinshan'] },
  'Churyumov–Gerasimenko': { aliases: ['67P', 'Rosetta'] },
  'Hale–Bopp': { aliases: ['C/1995 O1'] },
  Halley: { aliases: ['1P/Halley', "Halley's Comet"] },
};

/** The named dwarf planets, asteroids and comets: found from anywhere, they open the real Solar System today. */
export function smallBodyEntries(bodies: { name: string; kind: 'dwarf' | 'asteroid' | 'comet' }[]): SearchEntry[] {
  return bodies.map((b) => ({
    name: b.name,
    aliases: SMALL_BODY_INFO[b.name]?.aliases,
    kind: SMALL_BODY_INFO[b.name]?.kind ?? (b.kind === 'dwarf' ? 'Dwarf planet' : b.kind === 'comet' ? 'Comet' : 'Asteroid'),
    detail: 'in the real Solar System today',
    rank: 60,
    action: { type: 'preset', id: 'solar', focus: b.name },
  }));
}

/** Each planet's real moon-system scenario (presets.ts). */
const MOON_PRESET: Record<string, string> = { Earth: 'earth-moon', Mars: 'mars-moons', Jupiter: 'jupiter-moons', Saturn: 'saturn-moons', Uranus: 'uranus-moons', Neptune: 'neptune-moons', Pluto: 'pluto-charon' };

export interface MoonInfo {
  name: string;
  parent: string;
  radiusKm?: number;
  radiusEstimated?: boolean;
  designation?: string;
  roman?: string;
  group?: string;
  discovered?: number;
}

/** "14 km across", "about 3 km across", "under 1 km across". */
export function moonSize(m: Pick<MoonInfo, 'radiusKm' | 'radiusEstimated'>): string | undefined {
  if (!m.radiusKm) return undefined;
  const d = 2 * m.radiusKm;
  if (d < 1) return `${m.radiusEstimated ? 'about' : ''} ${+d.toPrecision(1)} km across`.trim();
  return `${m.radiusEstimated ? 'about ' : ''}${Math.round(d).toLocaleString('en-US')} km across`;
}

/** "Norse group (Phoebe)", "inner ring", "Himalia" → "Himalia group". */
export const moonGroup = (group: string): string => (/^[A-Z][a-z]+$/.test(group) ? `${group} group` : group);

/** Every known moon (Earth's Moon has its own Sky entry): found from anywhere, it opens its planet's real moon system, following the moon. */
export function moonEntries(moons: MoonInfo[]): SearchEntry[] {
  return moons.flatMap((m) => {
    const preset = MOON_PRESET[m.parent];
    if (!preset || m.name === 'Moon') return [];
    // The IAU label ("JLVII") but not "Jupiter LVII": the planet's name in every moon's name
    // would outrank the big moons when listing "moons of Jupiter".
    const aliases = [m.designation, m.roman].filter((a): a is string => !!a);
    const provisional = /^S\/\d{4}/.test(m.name);
    const size = moonSize(m);
    const detail = [m.group ? moonGroup(m.group) : undefined, size, m.discovered ? `found ${m.discovered}` : undefined].filter(Boolean).join(' · ');
    return [
      {
        name: m.name,
        aliases: aliases.length ? aliases : undefined,
        kind: `Moon of ${m.parent}`,
        detail: detail || 'in its planet\u2019s system at true scale',
        // Big moons first, largest first (Titan 73, Mimas 61), then the other named ones, then the
        // provisional designations.
        rank: (m.radiusKm ?? 0) > 150 ? 60 + Math.min(15, m.radiusKm! / 200) : provisional ? 8 : 30,
        action: { type: 'preset', id: preset, focus: m.name },
      },
    ];
  });
}

/** Galaxies in the Universe tab. */
export function galaxyEntries(list: LocalGalaxy[]): SearchEntry[] {
  return list.map((g) => {
    const shown = displayName(g);
    const kind = g.kind ?? 'galaxy';
    const active = kind === 'quasar' || kind === 'seyfert' || kind === 'blazar';
    const label = g.label ?? (kind === 'cluster' ? 'Galaxy cluster' : active ? agnTypeLabel(g.cl ?? 'Q', g.sp ?? '').split(' (')[0] : g.agn ? `Galaxy (${agnNucleusLabel(g.agn)})` : 'Galaxy');
    const aliases = [...(shown !== g.name ? [g.name] : []), ...(g.agn && g.agn.name !== g.name ? [g.agn.name] : []), ...(g.aliases ?? [])];
    return {
      name: shown,
      aliases: aliases.length ? aliases : undefined,
      kind: label,
      detail: g.name === 'Milky Way' ? 'our galaxy' : `${g.bh ? `black hole of ${g.bh.estimate ? 'perhaps ' : ''}${g.bh.mass >= 1e9 ? `${+(g.bh.mass / 1e9).toPrecision(2)} billion` : `${+(g.bh.mass / 1e6).toPrecision(2)} million`} M☉ · ` : ''}${lightYears(g.d * 1000)} away`,
      rank: isFamous(g) ? 80 + (g.note ? 10 : 0) + (g.bh ? 5 : 0) : active ? (g.vmag !== undefined ? Math.max(0, 17.5 - g.vmag) * 4 : 5) : Math.max(0, (g.lk ?? 8) - 8) * 5,
      action: { type: 'galaxy', name: g.name },
    };
  });
}

/**
 * Euclid's pictures (sim/euclidPhotos.ts): one laid into a galaxy on the map flies to that galaxy;
 * one of something the map doesn't hold (Abell 2390) flies to its place.
 */
export function euclidEntries(photos: EuclidPhoto[]): SearchEntry[] {
  return photos.map((p) => {
    const d = comovingDistance(p.z ?? 0);
    return {
      name: p.name,
      aliases: p.dims.length > 1 ? p.dims.map((n) => n.replace(/^([A-Z]+)0*(\d)/, '$1 $2')) : /Einstein/.test(p.name) ? ['Einstein ring'] : undefined,
      kind: `${p.by ?? 'Euclid'} picture`,
      detail: p.what,
      rank: 75,
      // Close enough that the picture fills most of the view.
      action: p.at ? { type: 'galaxy', name: p.at } : { type: 'cosmos', l: p.l, b: p.b, dMpc: d, viewMpc: euclidWidth(p, d) * 1.15 },
    };
  });
}

/**
 * Roman's first pictures (sim/romanPhotos.ts): the galaxies fly to them in the Universe map, the
 * Milky Way's own (Orion, Carina, the Galactic centre, the LMC) turn to them in the Sky view.
 */
export function romanEntries(photos: RomanPhoto[]): SearchEntry[] {
  const local = photos.filter((p) => p.local);
  return [
    ...euclidEntries(photos.filter((p) => !p.local).map(romanAsMapPhoto)),
    ...local.map((p) => ({
      name: `${p.name} (Roman)`,
      kind: 'Roman picture',
      detail: p.what,
      rank: 70,
      action: { type: 'sky' as const, v: romanSkyFrame(p).v, radiusDeg: Math.max(p.w, p.h) / 2 },
    })),
  ];
}

/**
 * Webb's nebula views (sim/webbViews.ts): each flies to its picture on the Galaxy Map, close enough
 * that it fills the view; and the Webb flight through all of them.
 */
export function webbEntries(views: WebbView[]): SearchEntry[] {
  return [
    ...views.map((v): SearchEntry => ({
      name: `${v.name} (Webb)`,
      aliases: [v.name, ...(v.aliases ?? [])],
      kind: 'Webb picture',
      detail: `${v.subtitle}, ${lightYears(v.distanceKpc)} away`,
      rank: 72,
      // The traveller stops three of these away: about a picture-width and a half.
      action: { type: 'map', l: v.l, b: v.b, dKpc: v.distanceKpc, sizePc: (viewWidthLy(v) / LY_PER_KPC) * 1000 * 0.5 },
    })),
    { name: 'Webb flight', aliases: ['Webb tour', 'JWST flight', 'James Webb flight'], kind: 'Tour', detail: `fly through ${views.length} nebulae Webb photographed, in one shot`, rank: 60, action: { type: 'webbFlight' } },
  ];
}

export function structureEntries(): SearchEntry[] {
  const kind = (n: string) => (n === 'Local Group' ? 'Galaxy group' : /dark matter/.test(n) ? 'Dark matter' : /Stream/.test(n) ? 'Gas stream' : /Supercluster|superstructure/.test(n) ? 'Supercluster' : /Void/.test(n) ? 'Void' : /Wall/.test(n) ? 'Galaxy wall' : /Arc|Ring/.test(n) ? 'Large-scale structure' : 'Galaxy cluster');
  return COSMIC_STRUCTURES.map((s) => ({
    name: s.name,
    aliases: s.aliases,
    kind: s.kind ?? kind(s.name),
    // Laniakea holds the Milky Way: say how big it is, not how far.
    detail: s.size ? `${lightYears(s.size * 1000)} across; the Milky Way is inside it` : `${lightYears(s.d * 1000)} away${s.note ? ` · ${s.note}` : ''}`,
    rank: s.size ? 85 : 70,
    action: { type: 'cosmos', l: s.l, b: s.b, dMpc: s.d, ...(s.viewMpc ? { viewMpc: s.viewMpc } : {}) },
  }));
}

/** Gaia DR4's planet candidates: by Gaia's ids, its confirmed name and the known system's name. */
export function candidateEntries(list: GaiaCandidate[]): SearchEntry[] {
  return list
    .filter((c) => c.distancePc && c.distancePc > 0)
    .map((c) => {
      const [l, b] = equatorialToGalactic(c.ra, c.dec);
      const name = candidateName(c);
      return {
        name,
        aliases: [...c.ids.filter((id) => id !== name), ...(c.known ? [`${c.known} (Gaia)`] : []), `Gaia DR4 ${c.sourceId}`],
        kind: c.confirmed ? 'Exoplanet' : 'Planet candidate',
        detail: `${c.confirmed ? 'Gaia planet' : `Gaia ${KIND_LABEL[c.kind]} candidate`}${c.known ? ` around ${c.known}` : ''} · ${lightYears(c.distancePc! / 1000)} away`,
        rank: c.confirmed ? 45 : c.kind === 'planet' ? 18 : 12,
        action: { type: 'map', l, b, dKpc: c.distancePc! / 1000, candidate: c.sourceId },
      };
    });
}

export function compactEntries(list: CompactObject[]): SearchEntry[] {
  // (The famous pulsars are in the pulsar catalogue's entries.)
  return list.filter((o) => o.kind === 'blackhole').map((o) => {
    const [l, b] = equatorialToGalactic(o.raDeg, o.decDeg);
    const c = o.companion;
    const gaia = /^Gaia BH(\d+)$/.exec(o.name);
    return {
      name: o.name,
      // Gaia's own spelling ("Gaia-BH21") and the star's Gaia source id.
      aliases: [...(gaia ? [`Gaia-BH${gaia[1]}`] : []), ...(o.sourceId ? [`Gaia DR4 ${o.sourceId}`] : [])],
      kind: 'Black hole',
      detail: `${o.mass ? `${o.mass} M☉ · ` : ''}${c?.label ? `with a ${c.label} · ` : ''}${lightYears(o.distanceKpc)} away`,
      // The famous ones first; among Gaia's, the record holders (named in their description).
      rank: o.catalog !== 'Gaia DR4' ? 40 : /nearest black hole known|heaviest/.test(o.about ?? '') ? 42 : 30,
      action: { type: 'map', l, b, dKpc: o.distanceKpc, blackHole: o.name },
    };
  });
}

/** The pulsars everyone has heard of: the Crab, Vela, the first one, the Hulse–Taylor binary, the planet host, the fastest spinners. */
const FAMOUS_PULSARS = /^(J0534\+2200|B0531\+21|J0835-4510|B0833-45|B1919\+21|J1921\+2153|B1913\+16|J1915\+1606|B1257\+12|J1300\+1240|J0437-4715|B1937\+21|J1939\+2134|J1748-2446ad|J0737-3039A|J1614-2230|J0348\+0432|B0329\+54|J0332\+5434|B1509-58|J1513-5908|J1745-2900|J1808-2024|B0540-69)$/;

/** Real pulsars (ATNF catalogue): by J and B name, and by their remnant's name. */
export function pulsarEntries(list: PulsarRecord[]): SearchEntry[] {
  return list.map((p) => {
    const [l, b] = equatorialToGalactic(p.raDeg, p.decDeg);
    return {
      name: `${pulsarName(p)}${p.snr ? ` (${p.snr})` : ''}`,
      kind: p.magnetar ? 'Magnetar' : 'Pulsar',
      detail: `${describePulsar(p)} · ${lightYears(p.distanceKpc)} away`,
      rank: FAMOUS_PULSARS.test(p.jname) || FAMOUS_PULSARS.test(p.bname ?? '') ? 65 : p.snr ? 50 : p.magnetar ? 48 : p.bname ? 40 : 20,
      action: { type: 'map', l, b, dKpc: p.distanceKpc, pulsar: p.jname },
    };
  });
}

const FAMOUS_BINARIES = /^(Cyg X-1|Sco X-1|SS 433|Her X-1|V404 Cyg|GRS 1915|A0620|GX 339|Cyg X-3|Vela X-1|Cen X-3|Cir X-1|4U 1820|XTE J1118|GRO J1655)/;
const FAMOUS_NOVAE = /^(T CrB|RS Oph|GK Per|DQ Her|V1500 Cyg|V603 Aql|CP Pup|T Pyx|U Sco|V1974 Cyg|V339 Del|Nova Her 1934|V1324 Sco)$/;
const FAMOUS_CVS = /^(SS Cyg|U Gem|AM Her|WZ Sge|AE Aqr|Z Cam|IP Peg|EX Hya|OY Car|TT Ari|AM CVn|AR Sco|HM Cnc|V Sge|GP Com)$/;
const FAMOUS_MASERS = /^(W49 N|Sgr B2|Orion KL|W3\(OH\)|W51 Main|NGC 6334|NGC 7538|W75 N|VY CMa|S Per|NML Cyg|VX Sgr|Cep A|DR 21A)$/;

/** X-ray binaries, Wolf–Rayet stars, novae, cataclysmic variables, Cepheids and masers on the Galaxy Map. */
export function galacticObjectEntries(list: GalacticObject[]): SearchEntry[] {
  const kindOf = (o: GalacticObject): string => {
    switch (o.kind) {
      case 'wr':
        return 'Wolf–Rayet star';
      case 'nova':
        return o.recurrent ? 'Recurrent nova' : 'Nova';
      case 'cv':
        return cvTypeLabel(o).split(',')[0].replace(/^./, (c) => c.toUpperCase());
      case 'cep':
        return 'Cepheid';
      case 'maser':
        return 'Maser';
      default:
        return o.compact === 'BH' ? 'Black hole (X-ray binary)' : 'X-ray binary';
    }
  };
  const rankOf = (o: GalacticObject): number => {
    if (o.kind === 'hmxb' || o.kind === 'lmxb') return FAMOUS_BINARIES.test(o.name) ? 60 : o.compact === 'BH' ? 45 : 25;
    if (o.kind === 'nova') return FAMOUS_NOVAE.test(o.name) ? 60 : o.recurrent || (o.vpeak !== undefined && o.vpeak <= 3) ? 40 : 18;
    if (o.kind === 'cep') return o.common ? 45 : o.survey === 'GCVS' ? 18 : 10;
    if (o.kind === 'cv') return FAMOUS_CVS.test(o.name) ? 50 : o.types ? 18 : 10;
    if (o.kind === 'maser') return FAMOUS_MASERS.test(o.name) ? 50 : 22;
    if (o.kind === 'wr') return /^(WR 104|WR 140|WR 124|WR 25|Ve2-45|WR 11|γ Vel|WR 102)/.test(o.name) ? 45 : 22;
    return 22;
  };
  return list.map((o) => ({
    name: o.kind === 'cep' && o.common ? `${o.name} (${o.common})` : o.name,
    kind: kindOf(o),
    detail: `${describeObject(o)} · ${lightYears(o.d)} away`,
    rank: rankOf(o),
    action: { type: 'map', l: o.l, b: o.b, dKpc: o.d, object: o.name },
  }));
}

/** The Sun, Moon and planets, as they are in the sky now. */
export function skyBodyEntries(): SearchEntry[] {
  return ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map((name) => ({
    name,
    kind: name === 'Sun' ? 'Star' : name === 'Moon' ? 'Moon' : 'Planet',
    detail: 'in the sky now',
    rank: 90,
    action: { type: 'sky', v: [0, 0, 1], body: name },
  }));
}

export function activityEntries(opts: {
  presets: { id: string; name: string; description: string }[];
  lessons: { id: string; title: string; summary: string }[];
  challenges: { id: string; title: string; summary: string }[];
  gw: GwEvent[];
  flybys: Flyby[];
  voyager: VoyagerEncounter[];
  eclipses: Eclipse[];
}): SearchEntry[] {
  const short = (s: string) => (s.length > 90 ? `${s.slice(0, 88)}…` : s);
  return [
    ...opts.presets.map((p): SearchEntry => ({ name: p.name, kind: 'Scenario', detail: short(p.description), rank: 45, action: { type: 'preset', id: p.id } })),
    ...opts.lessons.map((l): SearchEntry => ({ name: l.title, kind: 'Lesson', detail: short(l.summary), rank: 35, action: { type: 'lesson', id: l.id } })),
    ...opts.challenges.map((c): SearchEntry => ({ name: c.title, kind: 'Challenge', detail: short(c.summary), rank: 35, action: { type: 'challenge', id: c.id } })),
    ...opts.gw.map((e, i): SearchEntry => ({
      name: e.name,
      kind: 'Gravitational waves',
      detail: `${e.kind === 'BBH' ? 'two black holes' : e.kind === 'BNS' ? 'two neutron stars' : 'a neutron star and a black hole'} · ${e.date}${e.group && e.group !== 'Famous' ? ` · ${e.group.split(' ')[0]}` : ''}`,
      rank: e.group && e.group !== 'Famous' ? 20 : 40,
      action: { type: 'gw', index: i },
    })),
    ...opts.flybys.map((f, i): SearchEntry => ({ name: `${f.name} flyby`, aliases: [f.name, f.des], kind: 'Asteroid flyby', detail: `closest to Earth ${f.date.slice(0, 11)}`, rank: 25, action: { type: 'flyby', index: i } })),
    ...opts.voyager.map((e, i): SearchEntry => ({ name: `${e.craft} at ${e.planet}`, aliases: [e.craft], kind: 'Spacecraft flyby', detail: e.closestUtc.slice(0, 10), rank: 30, action: { type: 'voyager', index: i } })),
    ...opts.eclipses.map((e, i): SearchEntry => ({ name: `${e.type[0].toUpperCase()}${e.type.slice(1)} solar eclipse ${e.date}`, aliases: [`eclipse ${e.date}`, `${e.date} eclipse`], kind: 'Eclipse', detail: 'watch it from anywhere on Earth', rank: 30, action: { type: 'eclipse', index: i } })),
  ];
}
