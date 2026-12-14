#!/usr/bin/env node
/**
 * Build the Sky tab's other wavelengths: real all-sky surveys from radio waves to gamma rays,
 * fetched from the CDS hips2fits service (alasky.cds.unistra.fr), which reprojects the surveys'
 * HiPS maps. Only surveys free to reuse with credit are used (NASA, LAMBDA, IPAC, MPE, HI4PI, ...);
 * the Mellinger optical mosaic and ESA's Planck maps are "all rights reserved" and left out.
 *
 * - Colour surveys (IRAS/IRIS, unWISE, Fermi) come as the archive's own colour JPEG.
 * - Single-band maps (408 MHz, 21 cm, CO, 12 µm dust, Hα, GALEX's near ultraviolet, X-rays) come as FITS and are given a false-colour scale
 *   here: an asinh stretch between percentiles of the sky's brightness, through a colour ramp.
 * - X-rays: ROSAT's cleaned diffuse maps in three energy bands (NASA SkyView), as red, green, blue;
 *   and eROSITA's eRASS1 count maps (its released half of the sky), shown in the Sky tab only.
 * - The microwave band is the WMAP cosmic microwave background map the Universe view already uses
 *   (public/textures/cmb.jpg, scripts/build-cmb.py); nothing to fetch.
 *
 * Output: public/data/sky-bands/<key>.jpg, 2048 × 1024, equirectangular in galactic coordinates
 * (u = l / 360°, l increasing to the right; b = +90° at the top), and public/data/sky-bands.json
 * with each band's name, wavelength, what shows in it, and credit.
 *
 *   node scripts/build-sky-bands.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';

const W = 2048, H = 1024;
const root = new URL('../', import.meta.url);
const outDir = new URL('public/data/sky-bands/', root);
const cacheDir = new URL('node_modules/.cache/sky-bands/', root);
mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });

// Colour ramps for the single-band maps: [position 0–1, [r, g, b] 0–255].
const RAMPS = {
  fire: [[0, [0, 0, 0]], [0.3, [90, 10, 80]], [0.55, [200, 40, 40]], [0.8, [255, 160, 30]], [1, [255, 250, 210]]],
  ice: [[0, [0, 0, 0]], [0.35, [10, 30, 110]], [0.65, [30, 150, 210]], [1, [225, 250, 255]]],
  moss: [[0, [0, 0, 0]], [0.35, [10, 60, 40]], [0.7, [60, 190, 90]], [1, [230, 255, 170]]],
  rose: [[0, [0, 0, 0]], [0.35, [90, 0, 20]], [0.7, [235, 50, 90]], [1, [255, 220, 230]]],
  violet: [[0, [0, 0, 0]], [0.35, [40, 10, 110]], [0.7, [170, 60, 220]], [1, [255, 225, 255]]],
  lavender: [[0, [0, 0, 0]], [0.35, [20, 20, 100]], [0.7, [90, 120, 240]], [1, [235, 235, 255]]],
  amber: [[0, [0, 0, 0]], [0.35, [70, 25, 5]], [0.7, [230, 130, 30]], [1, [255, 240, 200]]],
};

/**
 * The bands, longest wavelength first. kind: 'color' (the archive's colour picture), 'fits' (a
 * single-band map given the ramp), 'local' (an image already in the app).
 */
const BANDS = [
  {
    key: 'radio', name: 'Radio', wavelength: '73 cm (408 MHz)', kind: 'fits', hips: 'CDS/P/Haslam408/v2', ramp: 'fire', lo: 0.5, hi: 99.8, soft: 0.05,
    what: 'Electrons spiralling at nearly the speed of light in the Galaxy’s magnetic field. The bright arc rising from the plane is Loop I, an old superbubble; Cassiopeia A, Cygnus A and the radio galaxy Centaurus A stand out as points.',
    credit: 'Haslam et al. 1982 (A&AS 47, 1), reprocessed by Remazeilles et al. 2015 (MNRAS 451, 4311); LAMBDA/NASA',
  },
  {
    key: 'hydrogen', name: 'Radio: hydrogen', wavelength: '21 cm', kind: 'fits', hips: 'CDS/P/HI4PI/NHI', ramp: 'ice', lo: 1, hi: 99.7, soft: 0.1,
    what: 'Cold hydrogen gas, the raw material of stars, mapped by its 21 cm line. The Magellanic Clouds and the long Magellanic Stream behind them show clearly.',
    credit: 'HI4PI Collaboration, Ben Bekhti et al. 2016 (A&A 594, A116)',
  },
  {
    key: 'microwave', name: 'Microwave', wavelength: '3–13 mm', kind: 'local', file: 'textures/cmb.jpg',
    what: 'The cosmic microwave background: the afterglow of the Big Bang, 380,000 years after it, everywhere on the sky. Its spots differ by only a few hundred-thousandths of a degree from 2.725 K (the Galaxy’s own glow is removed).',
    credit: 'NASA/WMAP Science Team, WMAP 9-year Internal Linear Combination map (Bennett et al. 2013, ApJS 208, 20)',
  },
  {
    key: 'co', name: 'Millimetre: molecules', wavelength: '2.6 mm (CO)', kind: 'fits', hips: 'CDS/P/CO', ramp: 'moss', lo: 50, hi: 99.9, soft: 0.05,
    what: 'Carbon monoxide in the cold molecular clouds where stars form: Orion, Taurus, Ophiuchus and the clouds along the Milky Way. The survey covers the Galactic plane and the nearby clouds only.',
    credit: 'Dame, Hartmann & Thaddeus 2001 (ApJ 547, 792), HEALPix by LAMBDA',
  },
  {
    key: 'farir', name: 'Far infrared', wavelength: '12–100 µm', kind: 'color', hips: 'CDS/P/IRIS/color',
    what: 'Warm dust, heated by starlight: the whole Milky Way and its clouds glow. The broad arc across the sky is dust in our own Solar System, along the ecliptic.',
    credit: 'IRAS/IRIS: Miville-Deschênes & Lagache 2005 (ApJS 157, 302); IPAC/NASA',
  },
  {
    key: 'midir', name: 'Mid infrared', wavelength: '12 µm', kind: 'fits', hips: 'CDS/P/WISE/WSSA/12um', ramp: 'amber', lo: 1, hi: 99.5, soft: 0.015,
    what: 'Warm dust and the large organic molecules (PAHs) that glow where starlight hits them, mapped by NASA’s WISE with the stars removed.',
    credit: 'WISE 12 µm all-sky dust map (Meisner & Finkbeiner 2014, ApJ 781, 5), from NASA/JPL-Caltech/UCLA WISE data',
  },
  {
    key: 'nearir', name: 'Infrared: starlight', wavelength: '3.4–4.6 µm', kind: 'color', hips: 'CDS/P/unWISE/color-W2-W1W2-W1',
    what: 'Starlight seen through the dust: the Milky Way’s bar-shaped bulge and its thin disc of stars appear, hidden from the eye behind the dark lanes, and so do the Magellanic Clouds.',
    credit: 'unWISE coadds of NASA’s WISE and NEOWISE (Lang 2014, AJ 147, 108; Meisner et al. 2017, AJ 153, 38)',
  },
  {
    key: 'halpha', name: 'Hydrogen-alpha', wavelength: '656 nm', kind: 'fits', hips: 'CDS/P/Finkbeiner', ramp: 'rose', lo: 2, hi: 99.7, soft: 0.05,
    what: 'Red light from hydrogen that hot young stars have ionised: the Orion–Eridanus bubble, the Gum Nebula and the HII regions along the plane.',
    credit: 'Finkbeiner 2003 (ApJS 146, 407), from the WHAM, VTSS and SHASSA surveys',
  },
  {
    key: 'uv', name: 'Ultraviolet', wavelength: '177–283 nm', kind: 'fits', hips: 'CDS/P/GALEXGR6/AIS/NUV', ramp: 'lavender', lo: 5, hi: 99.8, soft: 0.1, blur: 1,
    what: 'Hot young stars and starlight scattered by dust, from NASA’s GALEX. GALEX avoided the bright Milky Way and bright stars, which would have damaged its detectors: the black gaps are where it didn’t look.',
    credit: 'NASA/GALEX GR6 All-sky Imaging Survey (Bianchi et al. 2017, ApJS 230, 24), STScI/MAST',
  },
  {
    key: 'xray', name: 'X-rays', wavelength: '0.5–6 nm (0.25–2 keV)', kind: 'rgb', blur: 2, lo: 2, hi: 99.5, soft: 0.1,
    // Snowden's cleaned diffuse maps from NASA SkyView: 0.25 keV red, 0.75 keV green, 1.5 keV blue.
    channels: [['RASS Background 1', 'RASS Background 2'], ['RASS Background 4', 'RASS Background 5'], ['RASS Background 6', 'RASS Background 7']],
    what: 'Gas at millions of degrees. The red glow at high latitudes is the Local Bubble, the hot cavity the Sun sits in, blown out by supernovae; green and blue are harder X-rays from the Galactic bulge and the North Polar Spur rising from it; Vela’s supernova remnant is the bright white patch. The thin dark streaks are gaps in the survey.',
    credit: 'ROSAT All-Sky Survey diffuse background maps (Snowden et al. 1997, ApJ 485, 125), MPE, via NASA SkyView (HEASARC)',
  },
  {
    key: 'xray-erosita', name: 'X-rays: eROSITA', wavelength: '0.6–6 nm (0.2–2 keV)', kind: 'rgb', hipsChannels: true, skyOnly: true, blur: 1.2, lo: 1, hi: 99.7, soft: 0.04,
    // eRASS1 count maps (eROSITA-DE DR1): 0.2–0.5 keV red, 0.5–1 keV green, 1–2 keV blue.
    // Each channel is counts ÷ exposure, so the deeply exposed ecliptic poles and scan edges don't show.
    channels: ['025', '026', '027'].map((b) => [`erosita/dr1/count/${b}`, `erosita/dr1/exposure/${b}`]),
    what: 'The first eROSITA all-sky survey (eRASS1), sharper and deeper than ROSAT: the Local Bubble’s red glow, the eROSITA bubbles above and below the Galactic Centre, Vela, the Large Magellanic Cloud and thousands of galaxy clusters and black holes as dots. Only the half of the sky that Germany’s eROSITA team released (Galactic longitudes 180–360°) is public; the other half is dark.',
    credit: 'eROSITA-DE DR1 (Merloni et al. 2024, A&A 682, A34): eROSITA on SRG, a joint Russian–German mission (Roskosmos/IKI and DLR), instrument led by MPE; HiPS maps by MPE',
  },
  {
    key: 'gamma', name: 'Gamma rays', wavelength: 'below 0.0003 nm (above 30 MeV)', kind: 'color', hips: 'CDS/P/Fermi/color',
    what: 'Cosmic rays striking gas in the Milky Way, pulsars (Vela, Geminga, the Crab) and distant blazars, from NASA’s Fermi telescope.',
    credit: 'NASA/DOE/Fermi LAT Collaboration, via NASA SkyView (HEASARC)',
  },
];

// The Galactic Centre in ICRS: hips2fits takes the map's centre in RA/Dec.
const GC = { ra: 266.40498829, dec: -28.93617776 };
const url = (hips, format) =>
  `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(hips)}&width=${W}&height=${H}&projection=CAR&coordsys=galactic&fov=360&ra=${GC.ra}&dec=${GC.dec}&format=${format}`;

async function fetchCached(hips, format) {
  const file = new URL(`${hips.replace(/\W+/g, '_')}.${format}`, cacheDir);
  if (!existsSync(file)) {
    const res = await fetch(url(hips, format));
    if (!res.ok) throw new Error(`${hips}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

const skyviewUrl = (survey) =>
  `https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?Survey=${encodeURIComponent(survey)}&Position=0,0&Coordinates=Galactic&Projection=Car&Pixels=${W},${H}&Size=360,180&Return=FITS`;

async function fetchSkyview(survey) {
  const file = new URL(`skyview_${survey.replace(/\W+/g, '_')}.fits`, cacheDir);
  if (!existsSync(file)) {
    const res = await fetch(skyviewUrl(survey));
    if (!res.ok) throw new Error(`${survey}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

/** Values between two percentiles, asinh-stretched to 0–1 (`soft` sets where it turns logarithmic). */
function stretch(v, band) {
  const finite = [...v].filter(Number.isFinite).sort((a, b) => a - b);
  const pct = (p) => finite[Math.min(finite.length - 1, Math.floor((p / 100) * finite.length))];
  const lo = pct(band.lo), hi = pct(band.hi);
  const k = 1 / band.soft, norm = Math.asinh(k);
  return v.map((x) => (Number.isFinite(x) ? Math.asinh(Math.min(1, Math.max(0, (x - lo) / (hi - lo))) * k) / norm : 0));
}

/** A 2-D FITS image (BITPIX −32, 16 or 32): its values, row 0 at the bottom (FITS order). */
function readFits(buf) {
  const head = {};
  let pos = 0;
  for (;;) {
    const card = buf.toString('latin1', pos, pos + 80);
    pos += 80;
    const key = card.slice(0, 8).trim();
    if (key === 'END') break;
    if (card[8] === '=') head[key] = card.slice(10).split('/')[0].trim().replace(/'/g, '').trim();
  }
  pos = Math.ceil(pos / 2880) * 2880;
  const bitpix = Number(head.BITPIX), w = Number(head.NAXIS1), h = Number(head.NAXIS2);
  const bscale = Number(head.BSCALE ?? 1), bzero = Number(head.BZERO ?? 0);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const v = bitpix === -32 ? buf.readFloatBE(pos + i * 4) : bitpix === 16 ? buf.readInt16BE(pos + i * 2) : bitpix === 32 ? buf.readInt32BE(pos + i * 4) : buf.readDoubleBE(pos + i * 8);
    out[i] = v * bscale + bzero;
  }
  if (w !== W || h !== H) throw new Error(`FITS ${w}×${h}`);
  return out;
}

/** Gaussian blur (σ in pixels, wrapping in longitude), ignoring missing pixels: smooths a noisy map. */
function blur(v, sigma) {
  if (!sigma) return v;
  const r = Math.ceil(sigma * 3), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const pass = (src, horizontal) => {
    const out = new Float32Array(src.length).fill(NaN);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let s = 0, n = 0;
        for (let t = -r; t <= r; t++) {
          const ii = horizontal ? (i + t + W) % W : i, jj = horizontal ? j : j + t;
          if (jj < 0 || jj >= H) continue;
          const x = src[jj * W + ii];
          if (Number.isFinite(x)) (s += x * k[t + r]), (n += k[t + r]);
        }
        if (n > 0 && Number.isFinite(src[j * W + i])) out[j * W + i] = s / n;
      }
    return out;
  };
  return pass(pass(v, true), false);
}

function ramp(name, t) {
  const stops = RAMPS[name];
  for (let i = 1; i < stops.length; i++)
    if (t <= stops[i][0]) {
      const [a, ca] = stops[i - 1], [b, cb] = stops[i];
      const f = (t - a) / (b - a);
      return [0, 1, 2].map((k) => ca[k] + (cb[k] - ca[k]) * f);
    }
  return stops[stops.length - 1][1];
}

/**
 * hips2fits pixel (x, y from the top) for output pixel (i, j): its map is centred on l = 0 with l
 * increasing to the left; ours starts at l = 0 on the left and increases to the right.
 */
const sourceColumn = (i) => {
  const l = ((i + 0.5) / W) * 360;
  return ((Math.round(W / 2 - 0.5 - (l > 180 ? l - 360 : l) / (360 / W)) % W) + W) % W;
};

const index = [];
for (const band of BANDS) {
  const entry = { key: band.key, name: band.name, wavelength: band.wavelength, what: band.what, credit: band.credit, ...(band.skyOnly ? { skyOnly: true } : {}) };
  if (band.kind === 'local') {
    index.push({ ...entry, file: band.file });
    console.log(`${band.key}: ${band.file} (already in the app)`);
    continue;
  }
  const img = Buffer.alloc(W * H * 4);
  if (band.kind === 'color') {
    const pic = jpeg.decode(await fetchCached(band.hips, 'jpg'), { useTArray: true });
    if (pic.width !== W || pic.height !== H) throw new Error(`${band.key}: ${pic.width}×${pic.height}`);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const s = (j * W + sourceColumn(i)) * 4, d = (j * W + i) * 4;
        const g = band.gain ?? 1;
        img[d] = Math.min(255, pic.data[s] * g);
        img[d + 1] = Math.min(255, pic.data[s + 1] * g);
        img[d + 2] = Math.min(255, pic.data[s + 2] * g);
        img[d + 3] = 255;
      }
  } else if (band.kind === 'rgb') {
    // Three maps, each the sum of its surveys, stretched alone: red, green and blue.
    const ch = [];
    for (const list of band.channels) {
      let sum = new Float32Array(W * H);
      if (band.hipsChannels) {
        // [counts, exposure]: a count rate, smoothed before dividing.
        const [counts, exposure] = await Promise.all(list.map(async (id) => blur(readFits(await fetchCached(id, 'fits')), band.blur ?? 0)));
        const minExp = 0.2 * [...exposure].filter((x) => x > 0).sort((a, b) => a - b)[Math.floor(exposure.length * 0.01)];
        sum = counts.map((c, i) => (exposure[i] > minExp ? c / exposure[i] : NaN));
        ch.push(stretch(sum, band));
        continue;
      }
      for (const survey of list) readFits(await fetchSkyview(survey)).forEach((x, i) => (sum[i] += x));
      ch.push(stretch(blur(sum, band.blur ?? 0), band));
    }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const s = (H - 1 - j) * W + sourceColumn(i), d = (j * W + i) * 4;
        for (let c = 0; c < 3; c++) img[d + c] = 255 * ch[c][s];
        img[d + 3] = 255;
      }
  } else {
    const v = blur(readFits(await fetchCached(band.hips, 'fits')), band.blur ?? 0);
    const finite = [...v].filter(Number.isFinite).sort((a, b) => a - b);
    const pct = (p) => finite[Math.min(finite.length - 1, Math.floor((p / 100) * finite.length))];
    const lo = pct(band.lo), hi = pct(band.hi);
    // asinh stretch: linear for faint sky, logarithmic for bright, `soft` setting where it turns.
    const k = 1 / band.soft, norm = Math.asinh(k);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = v[(H - 1 - j) * W + sourceColumn(i)];
        const t = Number.isFinite(x) ? Math.asinh(Math.min(1, Math.max(0, (x - lo) / (hi - lo))) * k) / norm : 0;
        const c = ramp(band.ramp, t), d = (j * W + i) * 4;
        img[d] = c[0];
        img[d + 1] = c[1];
        img[d + 2] = c[2];
        img[d + 3] = 255;
      }
  }
  const file = `data/sky-bands/${band.key}.jpg`;
  const bytes = jpeg.encode({ data: img, width: W, height: H }, 82).data;
  writeFileSync(new URL(`public/${file}`, root), bytes);
  index.push({ ...entry, file });
  console.log(`${band.key}: ${band.hips ?? band.channels.flat().join(', ')} → ${file} (${(bytes.length / 1024).toFixed(0)} KB)`);
}
writeFileSync(
  new URL('public/data/sky-bands.json', root),
  JSON.stringify({ source: 'All-sky surveys reprojected by the CDS hips2fits service (Fernique et al. 2015, A&A 578, A114; alasky.cds.unistra.fr); credits per band.', bands: index }, null, 1) + '\n',
);
