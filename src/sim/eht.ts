/**
 * The Event Horizon Telescope's pictures of real black holes (scripts/build-eht-images.mjs): M87*
 * and Sgr A*, in light and in polarised light, from ESO's archive (CC BY 4.0, EHT Collaboration).
 */
export interface EhtImage {
  slug: string;
  target: 'M87*' | 'Sgr A*';
  title: string;
  /** Path under the app's base URL. */
  file: string;
  what: string;
  paper: string;
  url: string;
}

export interface EhtTarget {
  /** The ring's measured diameter on the sky (micro-arcseconds) and its uncertainty. */
  ringMicroArcsec: number;
  ringError: number;
  massSuns: number;
  distanceLy: number;
}

export interface EhtData {
  credit: string;
  targets: Record<EhtImage['target'], EhtTarget>;
  images: EhtImage[];
}

/** GM/c² for one Sun (km). */
const GM_C2_KM = 1.4766;

/**
 * Diameter (km) of a non-spinning black hole's shadow, 2√27 GM/c², about 10.4 GM/c²: the ring in
 * the EHT pictures is the light just outside it. Spin changes it by a few per cent at most.
 */
export function shadowDiameterKm(massSuns: number): number {
  return 2 * Math.sqrt(27) * GM_C2_KM * massSuns;
}

/** The shadow's angular diameter (micro-arcseconds) seen from `distanceLy` away (flat space; fine for both). */
export function shadowMicroArcsec(massSuns: number, distanceLy: number): number {
  const km = distanceLy * 9.4607e12;
  return (shadowDiameterKm(massSuns) / km) * (180 / Math.PI) * 3600e6;
}

/** Which picture to show first for a black hole of this name: its own, else M87*'s first image. */
export function ehtImageFor(name: string, images: EhtImage[]): EhtImage | undefined {
  const target = /sgr\s*a/i.test(name) ? 'Sgr A*' : 'M87*';
  return images.find((i) => i.target === target) ?? images[0];
}

let promise: Promise<EhtData> | undefined;
export function loadEht(baseUrl = import.meta.env.BASE_URL): Promise<EhtData> {
  promise ??= fetch(`${baseUrl}data/eht.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the EHT images (HTTP ${r.status})`);
    return r.json() as Promise<EhtData>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
