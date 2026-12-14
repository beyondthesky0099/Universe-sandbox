#!/usr/bin/env node
/**
 * Observatory photographs of the best-known nebulae, for when the camera flies up to them.
 *
 * The survey plates (scripts/build-nebula-images.mjs) show every nebula the same honest way, but
 * up close they are blurry and saturated: the Orion Nebula and the Ring Nebula burn out to flat
 * blobs. Here the famous ones get a real observatory photograph instead, all CC BY 4.0, from the
 * image archives of ESO (eso.org), ESA/Hubble (esahubble.org), ESA/Webb (esawebb.org) and NSF
 * NOIRLab (noirlab.edu). Each archive page gives the picture's position on the sky (its AVM
 * coordinates, as a WorldWide Telescope link: reference pixel, RA/Dec, arcseconds per pixel,
 * rotation) and its credit line.
 *
 * Each photograph is reprojected into the frame of the nebula's survey picture (centred on the
 * catalogue position, galactic north up, longitude increasing to the left, the same field), so it
 * drops into the same place in the 3D volume. Its alignment is checked against the survey plates:
 * the mirror image, the opposite rotation and small shifts are tried, and the best match by star
 * positions is kept (the correlation is printed). Where the photograph doesn't cover the field,
 * the survey picture fills in, matched in brightness and blended across the edge. The sky's
 * black point is set from the photograph's darkest pixels, so a hazy background turns black.
 *
 * A low match is expected where the survey plate is burnt out (the Orion Nebula, small
 * planetary nebulae): those were checked by eye, overlaying the two pictures.
 *
 * Writes public/data/nebula-photos/<slug>.jpg (1024 pixels), replaces the named nebula's tile on
 * atlas page 0 (nebula-images.jpg) so the far view matches, and adds `photo` and `photoCredit` to
 * its entry in public/data/nebula-images.json. Run it after build-nebula-images.mjs.
 *
 *   NODE_USE_ENV_PROXY=1 node scripts/build-nebula-photos.mjs   (behind a proxy; plain node otherwise)
 *   node scripts/build-nebula-photos.mjs "Saturn Nebula" ...       (only these; the others are kept)
 *
 * Downloads are cached in node_modules/.cache/nebula-photos/.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { bestPicture, correlate, D, download, highpass, mapping, MEDIA, pageInfo, sample, shrink, jpegSize } from './lib/sky-photo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 1024;

/**
 * Placed by the archive coordinates alone: small planetary nebulae, which burn out to a blob on the
 * survey plates, and X-ray pictures, which share nothing with the plates to match. (Hubble's
 * pictures of the smallest planetary nebulae, a few arcseconds across, were tried and left out:
 * they leave a box inside the plates' glare. So were pictures covering only a few per cent of a big
 * nebula's field.)
 */
const TRUST = { trust: true };

/**
 * Which photograph for which nebula (the name as in nebulae.json). Chosen for visible light where
 * there is a good one, covering the survey picture's field, and sharp enough for 1024 pixels.
 */
const PHOTOS = [
  // HII regions
  ['Orion Nebula (M42)', 'hub', 'heic0601a'],
  ['Lagoon Nebula (M8)', 'eso', 'eso1403a'],
  ['Trifid Nebula (M20)', 'noir', 'noirlab2521ah'],
  ['Omega Nebula (M17)', 'eso', 'eso1119a'],
  ['Eagle Nebula (M16)', 'eso', 'eso1719a'],
  ['Carina Nebula', 'eso', 'eso1250a'],
  ['Rosette Nebula', 'noir', 'noirlab2424a'],
  ['North America Nebula', 'noir', 'noao-n7000mosblock'],
  ['Bubble Nebula', 'noir', 'noao1207a'],
  ['Pacman Nebula', 'noir', 'noao-ngc281'],
  ['Flaming Star Nebula', 'noir', 'noao0157a'],
  ['Cone Nebula', 'noir', 'noao-04493'],
  ['Running Chicken Nebula', 'eso', 'eso2320a'],
  ["Cat's Paw Nebula", 'eso', 'eso1003a'],
  ['Lobster Nebula', 'hub', 'heic0619a'],
  ['Heart Nebula', 'noir', 'noao-ic1805'],
  // Planetary nebulae
  ['Helix Nebula', 'eso', 'eso0907a'],
  ['Dumbbell Nebula (M27)', 'eso', 'eso9846a'],
  ['Ring Nebula (M57)', 'hub', 'heic1310a'],
  ['Southern Ring Nebula', 'webb', 'weic2207b'],
  ['Butterfly Nebula', 'noir', 'noirlab2530a'],
  ['Little Dumbbell (M76)', 'hub', 'heic2408a'],
  ["Cat's Eye Nebula", 'hub', 'heic0414a'],
  ['Owl Nebula (M97)', 'noir', 'geminiann10008a'],
  ['Eskimo Nebula', 'hub', 'heic9910a', TRUST],
  // Supernova remnants (Tycho's: Chandra's X-rays, with Hubble)
  ['Crab Nebula (M1)', 'hub', 'heic0515a'],
  ['Cassiopeia A', 'hub', 'heic0609a'],
  ["Tycho's Supernova Remnant", 'hub', 'heic0415c', TRUST],
  ['Vela Supernova Remnant', 'eso', 'eso2214a'],
  ['Cygnus Loop (Veil Nebula)', 'hub', 'heic0712g'],
  ['Jellyfish Nebula (IC 443)', 'noir', 'noao-ic443block2'],
  // Dark and reflection nebulae (a dark cloud's picture is used only when glowing gas lies
  // behind it, as with the Horsehead: Barnard 68 and the Pipe, seen against stars, stay modelled)
  ['Horsehead Nebula (B33)', 'eso', 'eso0202a'],
  ['M78', 'eso', 'eso1105a'],
];
// Names on the command line: build only those, keeping the other photographs as they are.
const only = process.argv.slice(2);
for (const n of only) if (!PHOTOS.some(([name]) => name === n)) throw new Error(`Not in the list: ${n}`);

const index = JSON.parse(readFileSync(join(root, 'public/data/nebula-images.json'), 'utf8'));
const page0 = index.pages[0];
const atlas = jpeg.decode(readFileSync(join(root, 'public/data', page0.file)), { useTArray: true, maxMemoryUsageInMB: 1024 });
const photoDir = join(root, 'public/data/nebula-photos');
if (!only.length) rmSync(photoDir, { recursive: true, force: true });
mkdirSync(photoDir, { recursive: true });
const slug = (name) => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let total = 0;

for (const [name, site, id, opts = {}] of PHOTOS) {
  if (only.length && !only.includes(name)) continue;
  const entry = index.images.find((e) => e.name === name && e.page === 0);
  if (!entry?.hd) throw new Error(`${name}: no survey picture (run build-nebula-images.mjs first)`);
  const info = await pageInfo(site, id);
  const screenSize = jpegSize(await download(`${MEDIA[site]}screen/${id}.jpg`, `${site}-${id}-screen.jpg`));
  const full = jpeg.decode(await bestPicture(site, id), { useTArray: true, maxMemoryUsageInMB: 4096, maxResolutionInMP: 1000 });
  const toFull = full.width / screenSize.w;
  if (Math.abs(full.height / screenSize.h - toFull) > 0.02 * toFull) throw new Error(`${id}: the big picture isn't the screen one scaled`);

  // The survey picture (512 pixels, same frame), for matching and to fill in around the photo.
  const dss = jpeg.decode(readFileSync(join(root, 'public/data', entry.hd)), { useTArray: true });
  const field = entry.fieldDeg;
  // Photograph pixels per output pixel; shrink it so sampling doesn't alias.
  const photoArcsecPerPx = info.scale / toFull;
  const perOut = (field * 3600) / OUT / photoArcsecPerPx;
  const k = Math.max(1, Math.floor(perOut));
  const pic = shrink(full, k);

  // Match at 256 pixels: survey high-pass vs photograph high-pass, inside the faded disc.
  const M = 256;
  const dssLum = new Float32Array(M * M);
  const mask = new Uint8Array(M * M);
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      let s = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const p = ((j * 2 + dy) * 512 + i * 2 + dx) * 4;
        s += 0.3 * dss.data[p] + 0.5 * dss.data[p + 1] + 0.2 * dss.data[p + 2];
      }
      dssLum[j * M + i] = Math.sqrt(s / 4 / 255);
      // Burnt-out plate (the cores of bright nebulae) carries no information to match.
      mask[j * M + i] = Math.hypot(i - M / 2 + 0.5, j - M / 2 + 0.5) < M * 0.38 && s / 4 / 255 < 0.85 ? 1 : 0;
    }
  }
  const dssHp = highpass(dssLum, M, mask);
  const kM = Math.max(1, Math.floor((field * 3600) / M / photoArcsecPerPx));
  const picM = kM === k ? pic : shrink(full, kM);
  const px = [0, 0, 0];
  const tryPlacement = (t) => {
    const map = mapping(entry, field, M, { ...info, ...t, toFull, height: screenSize.h });
    const lum = new Float32Array(M * M).fill(NaN);
    for (let i = 0; i < M * M; i++) if (sample(picM, kM, map[i * 2], map[i * 2 + 1], px)) lum[i] = Math.sqrt(0.3 * px[0] + 0.5 * px[1] + 0.2 * px[2]);
    return correlate(dssHp, highpass(lum, M, mask)).r;
  };
  let best = { r: -2, parity: 1, rotSign: 1, fromTop: false, dx: 0, dy: 0 };
  if (opts.trust) best.r = tryPlacement(best);
  else for (const fromTop of [false, true]) {
    for (const parity of [1, -1]) {
      for (const rotSign of [1, -1]) {
        if (rotSign === -1 && Math.abs(Math.sin((180 - info.rotation) * D)) < 0.02) continue;
        const r = tryPlacement({ parity, rotSign, fromTop, dx: 0, dy: 0 });
        // The standard reading wins unless another is clearly better.
        if (r > best.r + (best.r > -2 ? 0.03 : 0)) best = { r, parity, rotSign, fromTop, dx: 0, dy: 0 };
      }
    }
  }
  const asGiven = best.parity === 1 && best.rotSign === 1;
  // Small shifts (up to 3% of the field) in case the reference pixel is off.
  const zero = best.r;
  for (let dy = -8; dy <= 8 && !opts.trust; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      if (!dx && !dy) continue;
      const r = tryPlacement({ ...best, dx, dy });
      if (r > best.r + 0.02) best = { ...best, r, dx, dy };
    }
  }

  // The final picture.
  const map = mapping(entry, field, OUT, { ...info, ...best, dx: (best.dx * OUT) / M, dy: (best.dy * OUT) / M, toFull, height: screenSize.h });
  // Distance inside the photograph's edge (output pixels), for the blend into the survey picture.
  const inside = new Float32Array(OUT * OUT);
  const ppo = 1 / perOut; // output pixels per photo pixel
  for (let i = 0; i < OUT * OUT; i++) {
    const u = map[i * 2], v = map[i * 2 + 1];
    inside[i] = Number.isFinite(u) ? Math.min(u, v, full.width - u, full.height - v) * ppo : -1;
  }
  const feather = OUT * 0.04;
  // Brightness match: per-channel gain for the survey picture over the overlap.
  const sums = [0, 0, 0, 0, 0, 0];
  const photoPx = new Float32Array(OUT * OUT * 3);
  const dssAt = (i, j, out) => {
    const x = Math.min(511, Math.max(0, (i + 0.5) / 2 - 0.5)), y = Math.min(511, Math.max(0, (j + 0.5) / 2 - 0.5));
    const x0 = Math.min(510, Math.floor(x)), y0 = Math.min(510, Math.floor(y)), fx = x - x0, fy = y - y0;
    for (let ch = 0; ch < 3; ch++) {
      const at = (xx, yy) => dss.data[(yy * 512 + xx) * 4 + ch] / 255;
      out[ch] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }
  };
  const d3 = [0, 0, 0];
  let covered = 0, disc = 0, countGain = 0;
  for (let j = 0; j < OUT; j++) {
    for (let i = 0; i < OUT; i++) {
      const q = j * OUT + i;
      const r = Math.hypot(i - OUT / 2 + 0.5, j - OUT / 2 + 0.5) / (OUT / 2);
      if (r < 0.82) {
        disc++;
        if (inside[q] > 0) covered++;
      }
      if (inside[q] > 0 && sample(pic, k, map[q * 2], map[q * 2 + 1], px)) {
        photoPx.set(px, q * 3);
        if (inside[q] > feather && inside[q] < feather * 3 && r < 0.8) {
          countGain++;
          dssAt(i, j, d3);
          for (let ch = 0; ch < 3; ch++) {
            sums[ch] += px[ch];
            sums[3 + ch] += d3[ch];
          }
        }
      } else inside[q] = -1;
    }
  }
  // Black point: the photograph's darkest 2% of sky inside the disc goes to black.
  const black = [0, 1, 2].map((ch) => {
    const v = [];
    for (let j = 0; j < OUT; j += 2) for (let i = 0; i < OUT; i += 2) {
      const q = j * OUT + i;
      if (inside[q] > 0 && Math.hypot(i - OUT / 2, j - OUT / 2) < OUT * 0.41) v.push(photoPx[q * 3 + ch]);
    }
    v.sort((a, b) => a - b);
    return v.length ? Math.min(0.25, v[Math.floor(v.length * 0.02)]) : 0;
  });
  for (let q = 0; q < OUT * OUT; q++) {
    if (inside[q] <= 0) continue;
    for (let ch = 0; ch < 3; ch++) photoPx[q * 3 + ch] = Math.max(0, (photoPx[q * 3 + ch] - black[ch]) / (1 - black[ch]));
  }
  // The gain is measured after the black point (below).
  for (let i = 0; i < 3; i++) sums[i] = Math.max(0, sums[i] - black[i] * countGain) / (1 - black[i]);
  const gain = [0, 1, 2].map((ch) => (sums[3 + ch] > 1 ? Math.min(3, Math.max(0.3, sums[ch] / sums[3 + ch])) : 1));
  const img = Buffer.alloc(OUT * OUT * 4);
  for (let j = 0; j < OUT; j++) {
    for (let i = 0; i < OUT; i++) {
      const q = j * OUT + i;
      const r = Math.hypot(i - OUT / 2 + 0.5, j - OUT / 2 + 0.5) / (OUT / 2);
      const fade = Math.min(1, Math.max(0, (1 - r) / 0.18));
      const w = inside[q] <= 0 ? 0 : Math.min(1, inside[q] / feather);
      if (w < 1) dssAt(i, j, d3);
      for (let ch = 0; ch < 3; ch++) {
        const photo = w > 0 ? photoPx[q * 3 + ch] * fade : 0;
        // The survey picture is already faded at the edge.
        img[q * 4 + ch] = Math.round(255 * Math.min(1, w * photo + (1 - w) * d3[ch] * gain[ch]));
      }
      img[q * 4 + 3] = 255;
    }
  }
  const file = `nebula-photos/${slug(name)}.jpg`;
  const bytes = jpeg.encode({ data: img, width: OUT, height: OUT }, 84).data;
  writeFileSync(join(root, 'public/data', file), bytes);
  total += bytes.length;

  // The far view: its tile on atlas page 0, box-averaged down from the new picture.
  const T = page0.tile, f = OUT / T;
  const col = entry.tile % page0.cols, row = Math.floor(entry.tile / page0.cols);
  for (let j = 0; j < T; j++) {
    for (let i = 0; i < T; i++) {
      for (let ch = 0; ch < 3; ch++) {
        let s = 0;
        for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += img[((j * f + dy) * OUT + i * f + dx) * 4 + ch];
        atlas.data[((row * T + j) * atlas.width + col * T + i) * 4 + ch] = Math.round(s / (f * f));
      }
    }
  }
  entry.photo = file;
  entry.photoCredit = info.credit;
  const line = `${name.padEnd(28)} ${site}/${id.padEnd(18)} match ${best.r.toFixed(2)} (unshifted ${zero.toFixed(2)}${asGiven ? '' : `, ${best.parity < 0 ? 'mirrored' : ''}${best.rotSign < 0 ? ' rotation reversed' : ''}`}${best.fromTop ? ', reference row from the top' : ''}${best.dx || best.dy ? `, shifted ${best.dx},${best.dy} px of ${M}` : ''}) covers ${((100 * covered) / disc).toFixed(0)}%  ${(bytes.length / 1024).toFixed(0)} KB`;
  console.log(line);
  if (best.r < 0.2 && !opts.trust) console.warn(`  ⚠ ${name}: weak match with the survey plates; check the picture`);
}

writeFileSync(join(root, 'public/data', page0.file), jpeg.encode({ data: atlas.data, width: atlas.width, height: atlas.height }, 82).data);
index.photoSource = 'Observatory photographs (CC BY 4.0) from the image archives of ESO, ESA/Hubble, ESA/Webb and NSF NOIRLab, reprojected into the survey frame; credit lines in photoCredit.';
writeFileSync(join(root, 'public/data/nebula-images.json'), JSON.stringify(index) + '\n');
console.log(`${only.length || PHOTOS.length} photographs, ${(total / 1024 / 1024).toFixed(1)} MB`);
