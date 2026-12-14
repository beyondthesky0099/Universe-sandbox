/**
 * The gamma-ray sky from NASA's Fermi telescope (scripts/build-fermi.mjs): its 14-year source
 * catalogue (4FGL-DR4), the active galaxies in it with redshifts (4LAC-DR3: mostly blazars, jets
 * pointed at us) and its gamma-ray pulsars (3PC).
 */
/** [name, l (°), b (°), redshift, class (fsrq, bll, bcu, rdg, ...), energy flux above 100 MeV (1e-12 erg/cm²/s)] */
export type FermiAgn = [string, number, number, number, string, number];
/** [PSR J name, l (°), b (°), distance (kpc), gamma-ray luminosity (erg/s), millisecond 0/1, seen in radio 0/1] */
export type FermiPulsar = [string, number, number, number, number, number, number];

export interface FermiSky {
  counts: { sources: number; blazars: number; pulsars: number; unassociated: number };
  blazars: FermiAgn[];
  pulsars: FermiPulsar[];
}

export const FERMI_CREDIT = 'Gamma-ray sources: NASA Fermi LAT (4FGL-DR4, 4LAC-DR3, 3PC).';

/** What a 4LAC class means, in words. */
export function fermiClassName(cls: string): string {
  return (
    { fsrq: 'flat-spectrum radio quasar (blazar)', bll: 'BL Lac object (blazar)', bcu: 'blazar of uncertain type', rdg: 'radio galaxy', nlsy1: 'narrow-line Seyfert 1', sey: 'Seyfert galaxy', css: 'compact steep-spectrum quasar', ssrq: 'steep-spectrum radio quasar', agn: 'active galaxy' }[cls] ??
    'active galaxy'
  );
}

let promise: Promise<FermiSky> | undefined;

export function loadFermi(baseUrl = import.meta.env.BASE_URL): Promise<FermiSky> {
  promise ??= fetch(`${baseUrl}data/fermi.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the Fermi sources (HTTP ${r.status})`);
    return r.json() as Promise<FermiSky>;
  });
  promise.catch(() => (promise = undefined));
  return promise;
}
