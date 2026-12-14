#!/usr/bin/env node
/**
 * The Event Horizon Telescope's images of real black holes, from ESO's image archive (CC BY 4.0,
 * credit: EHT Collaboration): M87* (2019) and its polarised light (2021), Sgr A* (2022) and its
 * polarised light (2024). Each is cropped square on the ring and resized to 384 pixels.
 *
 * Output: public/data/eht/<slug>.jpg and public/data/eht.json with each image's target, what it
 * shows, the ring's measured size and the black hole's mass and distance from the EHT papers.
 *
 *   node scripts/build-eht-images.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';

const root = new URL('../', import.meta.url);
const outDir = new URL('public/data/eht/', root);
const cacheDir = new URL('node_modules/.cache/eht/', root);
mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });
const SIZE = 384;

// [slug, ESO id, target, title, crop (fraction of the shorter side), what it shows, paper]
const IMAGES = [
  ['m87', 'eso1907a', 'M87*', 'M87* (2019)', 0.62,
    "The first picture of a black hole, released on 10 April 2019 from observations in April 2017: the 6.5-billion-Sun black hole at the heart of the galaxy M87, 55 million light-years away. The ring is hot gas whose light is bent around the hole; the dark centre is its shadow. The ring's bottom is brighter because the gas there moves towards us at a good fraction of the speed of light.",
    'Event Horizon Telescope Collaboration 2019, ApJL 875, L1'],
  ['m87-polarised', 'eso2105a', 'M87*', 'M87* in polarised light (2021)', 0.85,
    "The same black hole in polarised light: the lines trace the direction in which the light's waves vibrate, set by magnetic fields around the hole. The fields are strong enough to push back on the infalling gas, and may launch M87's jet, which stretches 5,000 light-years.",
    'Event Horizon Telescope Collaboration 2021, ApJL 910, L12'],
  ['sgra', 'eso2208-eht-mwa', 'Sgr A*', 'Sgr A* (2022)', 0.9,
    "The Milky Way's own black hole, released on 12 May 2022: 4 million Suns, 27,000 light-years away at the centre of our galaxy. It is 1,600 times lighter than M87*, so its gas circles it in minutes instead of days and the picture changed during each night; this is an average of thousands of images. Its ring is the same size on the sky as M87*'s, because it is that much closer.",
    'Event Horizon Telescope Collaboration 2022, ApJL 930, L12'],
  ['sgra-polarised', 'eso2406a', 'Sgr A*', 'Sgr A* in polarised light (2024)', 0.9,
    "Sgr A* in polarised light, released in March 2024: strong, ordered magnetic fields spiral around it in a pattern strikingly like M87*'s, though one hole is 1,600 times heavier. Sgr A* may have a faint jet of its own that hasn't been seen.",
    'Event Horizon Telescope Collaboration 2024, ApJL 964, L25'],
];
// The measured rings and the black holes (EHT papers I and VI of each).
const TARGETS = {
  'M87*': { ringMicroArcsec: 42, ringError: 3, massSuns: 6.5e9, distanceLy: 55e6 },
  'Sgr A*': { ringMicroArcsec: 51.8, ringError: 2.3, massSuns: 4.0e6, distanceLy: 27000 },
};

/** Area-averaged resize of the centred square crop. */
function cropResize(pic, frac) {
  const side = Math.round(Math.min(pic.width, pic.height) * frac);
  const x0 = Math.round((pic.width - side) / 2), y0 = Math.round((pic.height - side) / 2);
  const out = Buffer.alloc(SIZE * SIZE * 4);
  const k = side / SIZE;
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const s = [0, 0, 0];
      let n = 0;
      for (let y = Math.floor(y0 + j * k); y < Math.floor(y0 + (j + 1) * k); y++)
        for (let x = Math.floor(x0 + i * k); x < Math.floor(x0 + (i + 1) * k); x++) {
          const p = (y * pic.width + x) * 4;
          s[0] += pic.data[p]; s[1] += pic.data[p + 1]; s[2] += pic.data[p + 2];
          n++;
        }
      const d = (j * SIZE + i) * 4;
      out[d] = s[0] / n; out[d + 1] = s[1] / n; out[d + 2] = s[2] / n; out[d + 3] = 255;
    }
  return out;
}

const images = [];
for (const [slug, eso, target, title, crop, what, paper] of IMAGES) {
  const cached = new URL(`${eso}.jpg`, cacheDir);
  if (!existsSync(cached)) {
    const res = await fetch(`https://cdn.eso.org/images/screen/${eso}.jpg`);
    if (!res.ok) throw new Error(`${eso}: HTTP ${res.status}`);
    writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
  }
  const pic = jpeg.decode(readFileSync(cached), { useTArray: true });
  const bytes = jpeg.encode({ data: cropResize(pic, crop), width: SIZE, height: SIZE }, 85).data;
  writeFileSync(new URL(`${slug}.jpg`, outDir), bytes);
  images.push({ slug, target, title, file: `data/eht/${slug}.jpg`, what, paper, url: `https://www.eso.org/public/images/${eso}/` });
  console.log(`${slug}: ${eso} ${pic.width}×${pic.height} → ${(bytes.length / 1024).toFixed(0)} KB`);
}
writeFileSync(
  new URL('public/data/eht.json', root),
  JSON.stringify({ credit: 'EHT Collaboration (CC BY 4.0), via ESO', targets: TARGETS, images }, null, 1) + '\n',
);
