/**
 * The whole sky in other wavelengths (scripts/build-sky-bands.mjs): real all-sky surveys from radio
 * waves to gamma rays, each an equirectangular map in galactic coordinates (u = l / 360°, b = +90°
 * at the top), with what shows in it and its credit.
 */
export interface SkyBand {
  key: string;
  name: string;
  wavelength: string;
  what: string;
  credit: string;
  /** Path under the app's base URL. */
  file: string;
  /** Only in the Sky tab: a second map of a band the Galaxy and Universe maps already have. */
  skyOnly?: boolean;
}

export interface SkyBands {
  source: string;
  bands: SkyBand[];
}

let promise: Promise<SkyBands> | undefined;

export function loadSkyBands(baseUrl = import.meta.env.BASE_URL): Promise<SkyBands> {
  promise ??= fetch(`${baseUrl}data/sky-bands.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the sky surveys (HTTP ${r.status})`);
    return r.json() as Promise<SkyBands>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
