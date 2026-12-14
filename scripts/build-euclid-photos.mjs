#!/usr/bin/env node
/**
 * Euclid's pictures of galaxies and gravitational lenses, for the Universe view up close.
 *
 * ESA's Euclid telescope released Early Release Observations (November 2023 and May 2024) of
 * nearby galaxies, galaxy groups and lensing clusters, and the Einstein ring around NGC 6505
 * (February 2025). CDS serves them as HiPS sky surveys (images with sky coordinates), under
 * CC BY-SA 3.0 IGO. For each target this cuts a square out of the survey with the CDS hips2fits
 * service: a TAN projection centred on the target, galactic north up and galactic longitude
 * increasing to the left (as seen from Earth), so the Universe view can lay it into place.
 *
 * Positions come from the CDS name resolver (Sesame). The quick-release (Q1) and DR1 images are
 * left out: their licence (CC BY-NC 3.0 IGO) forbids commercial use.
 *
 * Writes public/data/euclid/<slug>.jpg and public/data/euclid-photos.json:
 *   { credit, photos: [{ name, slug, l, b, fov, at, dims, z?, what }] }
 * l, b: the picture's centre (galactic degrees); fov: its width (degrees); at: the map entry whose
 * distance it is placed at; dims: map galaxies whose drawn shapes give way to it; z: a redshift
 * for a target that isn't on the map.
 *
 *   node scripts/build-euclid-photos.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { decodePng } from './lib/png-rgba.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/data/euclid');
const cacheDir = join(root, 'node_modules/.cache/euclid');
mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });

const ERO = 'CDS/P/Euclid/ERO/color';
const RING = 'CDS/P/Euclid/NGC6505-Einstein-Ring';
const SIZE = 1024;

/**
 * name, what Sesame resolves (or [ra, dec] for a field centre), width (degrees), map entry it sits
 * at, map galaxies it replaces, survey, z (only for targets not on the map), and a sentence.
 */
const TARGETS = [
  ['IC 342', 'IC 342', 0.62, 'IC0342', ['IC0342'], ERO, null, 'The "Hidden Galaxy": a big spiral like ours, behind the Milky Way\'s dust, which Euclid\'s infrared eyes see through.'],
  ['NGC 6822', 'NGC 6822', 0.5, 'NGC6822', ['NGC6822'], ERO, null, 'Barnard\'s Galaxy, a dwarf irregular galaxy in the Local Group, full of young star clusters.'],
  ['IC 10', 'IC 10', 0.3, 'IC0010', ['IC0010'], ERO, null, 'A starburst dwarf galaxy in the Local Group, forming stars faster than any other nearby, seen through the Milky Way\'s dust.'],
  ['NGC 2403', 'NGC 2403', 0.55, 'NGC2403', ['NGC2403'], ERO, null, 'A spiral galaxy in the M81 group, about 10 million light-years away.'],
  ['Holmberg II', 'Holmberg II', 0.22, 'HolmII', ['HolmII'], ERO, null, 'A dwarf irregular galaxy in the M81 group, blown full of bubbles by its young stars\' winds and supernovae.'],
  ['NGC 6744', 'NGC 6744', 0.45, 'NGC6744', ['NGC6744'], ERO, null, 'One of the galaxies most like the Milky Way: a big barred spiral, its dust lanes and star-forming arms sharp in Euclid\'s picture.'],
  ['Dorado Group', ['NGC 1549', 'NGC 1553'], 0.45, 'NGC1553', ['NGC1549', 'NGC1553'], ERO, null, 'NGC 1549 and NGC 1553, two galaxies of the Dorado Group pulling on each other, with shells and streams of stars thrown out by past mergers.'],
  ['Perseus Cluster', [49.58, 41.61], 0.7, 'NGC1275', [], ERO, null, 'The Perseus Cluster: 1,000 galaxies around NGC 1275, and more than 100,000 others far behind it, out to 10 billion light-years.'],
  ['Abell 2390', 'Abell 2390', 0.08, null, [], ERO, 0.228, 'A galaxy cluster whose mass bends the light of galaxies far behind it into long arcs: a gravitational lens.'],
  ['Abell 2764', 'Abell 2764', 0.3, 'Abell 2764', [], ERO, null, 'A galaxy cluster in the southern sky, seen in Euclid\'s early release.'],
  ['Einstein ring in NGC 6505', 'NGC 6505', 0.012, 'NGC6505', ['NGC6505'], RING, null, 'A perfect Einstein ring around the middle of NGC 6505: the light of a galaxy far behind it, 4.4 billion light-years away, bent all the way round by its gravity (O\'Riordan et al. 2025).'],
];

const D = Math.PI / 180;
// ICRS → galactic rotation (Hipparcos).
const R = [
  [-0.0548755604162154, -0.8734370902348850, -0.4838350155487132],
  [0.4941094278755837, -0.4448296299600112, 0.7469822444972189],
  [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669],
];
function toGalactic(ra, dec) {
  const e = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  const g = R.map((r) => r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
  return [((Math.atan2(g[1], g[0]) / D) + 360) % 360, Math.asin(g[2]) / D];
}

async function cached(key, url) {
  const file = join(cacheDir, key);
  if (!existsSync(file)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

/** RA, Dec (degrees) of a name, from Sesame. */
async function resolve(name) {
  const text = (await cached(`sesame-${name.replace(/\W+/g, '_')}.txt`, `https://cds.unistra.fr/cgi-bin/nph-sesame/-oI/A?${encodeURIComponent(name)}`)).toString();
  const m = text.match(/^%J\s+([\d.+-]+)\s+([\d.+-]+)/m);
  if (!m) throw new Error(`Sesame couldn't resolve ${name}`);
  return [Number(m[1]), Number(m[2])];
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const photos = [];
for (const [name, where, fov, at, dims, hips, z, what] of TARGETS) {
  let ra, dec;
  if (typeof where === 'string') [ra, dec] = await resolve(where);
  else if (typeof where[0] === 'string') {
    // Between two galaxies: the middle of their positions.
    const ps = await Promise.all(where.map(resolve));
    ra = ps.reduce((s, p) => s + p[0], 0) / ps.length;
    dec = ps.reduce((s, p) => s + p[1], 0) / ps.length;
  } else [ra, dec] = where;
  const [l, b] = toGalactic(ra, dec);
  const url = `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(hips)}&width=${SIZE}&height=${SIZE}&projection=TAN&coordsys=galactic&fov=${fov}&ra=${ra}&dec=${dec}&format=png`;
  const s = slug(name);
  const img = decodePng(await cached(`${s}-${fov}.png`, url));
  // Where the survey has no data (transparent), black: the picture is drawn additively.
  let lit = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    else lit++;
    img.data[i + 3] = 255;
  }
  // Euclid's fields are bigger than most of these squares, but check: a picture mostly blank is a miss.
  const cover = lit / (img.width * img.height);
  if (cover < 0.6) throw new Error(`${name}: only ${(cover * 100).toFixed(0)}% of the picture has data`);
  // Subtract the sky (each channel's 5th percentile), so the picture's background is black and its
  // square doesn't show against the map.
  for (let ch = 0; ch < 3; ch++) {
    const hist = new Uint32Array(256);
    for (let i = ch; i < img.data.length; i += 4) if (img.data[i - ch + 3] === 255 && (img.data[i - ch] | img.data[i - ch + 1] | img.data[i - ch + 2])) hist[img.data[i]]++;
    let acc = 0, bg = 0;
    while (bg < 255 && (acc += hist[bg]) < lit * 0.05) bg++;
    for (let i = ch; i < img.data.length; i += 4) img.data[i] = Math.max(0, Math.round(((img.data[i] - bg) * 255) / (255 - bg)));
  }
  const buf = jpeg.encode({ width: img.width, height: img.height, data: img.data }, 82).data;
  writeFileSync(join(outDir, `${s}.jpg`), buf);
  const p = { name, slug: s, l: +l.toFixed(4), b: +b.toFixed(4), fov, at, dims, what };
  if (z !== null) p.z = z;
  photos.push(p);
  console.log(`${name}: l ${l.toFixed(2)} b ${b.toFixed(2)}, ${fov}°, ${(buf.length / 1024).toFixed(0)} KB, ${(cover * 100).toFixed(0)}% covered`);
}

writeFileSync(
  join(root, 'public/data/euclid-photos.json'),
  JSON.stringify(
    {
      credit: 'ESA/Euclid/Euclid Consortium/NASA, image processing by J.-C. Cuillandre (CEA Paris-Saclay), G. Anselmi (and T. Li for the Einstein ring); CC BY-SA 3.0 IGO. Via the CDS HiPS and hips2fits services.',
      photos,
    },
    null,
    1,
  ) + '\n',
);
