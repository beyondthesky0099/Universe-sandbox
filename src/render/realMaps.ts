/**
 * Real NASA surface maps (public/textures). Those marked `hd` are 4096 × 2048 with 2048 × 1024
 * copies (-2k) for phones, built with their relief (normal) maps by scripts/build-planet-relief.py
 * from laser altimetry and stereo elevation models; the rest come from
 * scripts/build-planet-textures.mjs.
 */
export const REAL_MAPS: Record<string, { map: string; clouds?: string; grey?: boolean; night?: string; normal?: string; hd?: boolean }> = {
  Mercury: { map: 'mercury.jpg', normal: 'mercury-normal.jpg', hd: true },
  Earth: { map: 'earth.jpg', clouds: 'earth-clouds.jpg', night: 'earth-night.jpg' },
  Moon: { map: 'moon.jpg', normal: 'moon-normal.jpg', hd: true },
  Mars: { map: 'mars.jpg', normal: 'mars-normal.jpg', hd: true },
  Phobos: { map: 'phobos.jpg', grey: true },
  Jupiter: { map: 'jupiter.jpg' },
  Io: { map: 'io.jpg' },
  Europa: { map: 'europa.jpg', grey: true },
  Ganymede: { map: 'ganymede.jpg', grey: true },
  Callisto: { map: 'callisto.jpg', grey: true, hd: true },
  Enceladus: { map: 'enceladus.jpg', grey: true, hd: true },
  Tethys: { map: 'tethys.jpg', grey: true, hd: true },
  Dione: { map: 'dione.jpg', grey: true, hd: true },
  Rhea: { map: 'rhea.jpg', grey: true },
  Iapetus: { map: 'iapetus.jpg', grey: true },
  Triton: { map: 'triton.jpg', grey: true, hd: true },
  Pluto: { map: 'pluto.jpg', grey: true, normal: 'pluto-normal.jpg', hd: true },
  Charon: { map: 'charon.jpg', grey: true, normal: 'charon-normal.jpg', hd: true },
  Vesta: { map: 'vesta.jpg', grey: true, normal: 'vesta-normal.jpg', hd: true },
  Ceres: { map: 'ceres.jpg', grey: true, normal: 'ceres-normal.jpg', hd: true },
};

/** Phones load the 2048-wide copies of the big maps (8K-class maps would fill their memory). */
let smallMaps = false;
export function useSmallMaps(on: boolean): void {
  smallMaps = on;
}
export const sized = (file: string, hd?: boolean) => (hd && smallMaps ? file.replace(/\.jpg$/, '-2k.jpg') : file);
