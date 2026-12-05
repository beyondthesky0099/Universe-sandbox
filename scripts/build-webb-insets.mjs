#!/usr/bin/env node
/**
 * Webb close-ups inside a nebula: JWST's pictures cover only a few arcminutes (the Pillars of
 * Creation are 4′ across, the Eagle Nebula's field 49′), so instead of replacing a nebula's wide
 * photograph they are laid into it where they belong, sharp, and seen when the camera is close.
 *
 * For each inset, the ESA/Webb picture (CC BY 4.0; its AVM coordinates and credit from
 * esawebb.org) is reprojected into a small galactic TAN frame centred on it (1024 pixels, galactic
 * north up, as the nebula's own photograph). Its alignment is checked against the nebula's
 * photograph (mirror, reversed rotation and the reference row tried, as in build-nebula-photos).
 * Where Webb doesn't cover the square, the nebula's photograph fills in, blended across the edge,
 * and Webb's picture is scaled to the photograph's brightness (its colours are Webb's own).
 *
 * Writes public/data/nebula-photos/<slug>-webb.jpg and adds `inset` ({ name, file, rect, credit })
 * to the nebula's entry in public/data/nebula-images.json; rect is [u, v, width, height] in the
 * nebula photograph's texture space (v from the bottom). Run it after build-nebula-photos.mjs.
 *
 *   node scripts/build-webb-insets.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { bestPicture, correlate, D, download, highpass, mapping, MEDIA, pageInfo, R, sample, shrink, jpegSize } from './lib/sky-photo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 1024;

/** [nebula (as in nebula-images.json), ESA/Webb image id, what the close-up shows] */
const INSETS = [['Eagle Nebula (M16)', 'weic2216a', 'Pillars of Creation']];

const index = JSON.parse(readFileSync(join(root, 'public/data/nebula-images.json'), 'utf8'));
const slug = (name) => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Unit vector, and east/north (here: +l, +b) tangent vectors, at galactic (l, b) in degrees. */
function frame(l, b) {
  const l0 = l * D, b0 = b * D;
  return {
    c: [Math.cos(b0) * Math.cos(l0), Math.cos(b0) * Math.sin(l0), Math.sin(b0)],
    el: [-Math.sin(l0), Math.cos(l0), 0],
    eb: [-Math.sin(b0) * Math.cos(l0), -Math.sin(b0) * Math.sin(l0), Math.cos(b0)],
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** ICRS (RA, Dec in degrees) → galactic (l, b). */
function toGalactic(ra, dec) {
  const e = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  const g = [dot(R[0], e), dot(R[1], e), dot(R[2], e)];
  return [((Math.atan2(g[1], g[0]) / D) + 360) % 360, Math.asin(g[2]) / D];
}

/** Pixel (i, j) of an n-pixel TAN frame `from` (field degrees) → pixel in the frame `to`. */
function reframe(from, fromField, to, toField, n, nTo, i, j) {
  const s = (fromField * D) / n, sTo = (toField * D) / nTo;
  const x = Math.tan((n / 2 - 0.5 - i) * s), y = Math.tan((n / 2 - 0.5 - j) * s);
  const g = [0, 1, 2].map((k) => from.c[k] + x * from.el[k] + y * from.eb[k]);
  const w = dot(g, to.c);
  const X = dot(g, to.el) / w, Y = dot(g, to.eb) / w;
  return [nTo / 2 - 0.5 - Math.atan(X) / sTo, nTo / 2 - 0.5 - Math.atan(Y) / sTo];
}

for (const [name, id, what] of INSETS) {
  const entry = index.images.find((e) => e.name === name && e.page === 0);
  if (!entry?.photo) throw new Error(`${name}: no photograph (run build-nebula-photos.mjs first)`);
  const info = await pageInfo('webb', id);
  const screenSize = jpegSize(await download(`${MEDIA.webb}screen/${id}.jpg`, `webb-${id}-screen.jpg`));
  const full = jpeg.decode(await bestPicture('webb', id), { useTArray: true, maxMemoryUsageInMB: 4096, maxResolutionInMP: 1000 });
  const toFull = full.width / screenSize.w;
  // The square around Webb's picture: its centre on the sky, and its longer side.
  const [li, bi] = toGalactic(info.ra, info.dec);
  const field = (Math.max(screenSize.w, screenSize.h) * info.scale) / 3600;
  const centre = { l: li, b: bi };
  const parent = jpeg.decode(readFileSync(join(root, 'public/data', entry.photo)), { useTArray: true });
  const P = parent.width;
  const pFrame = frame(entry.l, entry.b), iFrame = frame(li, bi);
  const parentAt = (i, j, n, out) => {
    const [u, v] = reframe(iFrame, field, pFrame, entry.fieldDeg, n, P, i, j);
    const x0 = Math.max(0, Math.min(P - 2, Math.floor(u))), y0 = Math.max(0, Math.min(P - 2, Math.floor(v)));
    const fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    for (let ch = 0; ch < 3; ch++) {
      const at = (xx, yy) => parent.data[(yy * P + xx) * 4 + ch] / 255;
      out[ch] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }
  };

  // Alignment: Webb's picture against the nebula's photograph, at 128 pixels.
  const M = 128;
  const px = [0, 0, 0];
  const pLum = new Float32Array(M * M);
  const mask = new Uint8Array(M * M).fill(1);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    parentAt(i, j, M, px);
    pLum[j * M + i] = Math.sqrt(0.3 * px[0] + 0.5 * px[1] + 0.2 * px[2]);
  }
  const pHp = highpass(pLum, M, mask);
  const kM = Math.max(1, Math.floor((field * 3600) / M / (info.scale / toFull)));
  const picM = shrink(full, kM);
  const tryPlacement = (t) => {
    const map = mapping(centre, field, M, { ...info, ...t, toFull, height: screenSize.h });
    const lum = new Float32Array(M * M).fill(NaN);
    for (let q = 0; q < M * M; q++) if (sample(picM, kM, map[q * 2], map[q * 2 + 1], px)) lum[q] = Math.sqrt(0.3 * px[0] + 0.5 * px[1] + 0.2 * px[2]);
    return correlate(pHp, highpass(lum, M, mask)).r;
  };
  let best = { r: -2, parity: 1, rotSign: 1, fromTop: false };
  for (const fromTop of [false, true])
    for (const parity of [1, -1])
      for (const rotSign of [1, -1]) {
        const r = tryPlacement({ parity, rotSign, fromTop, dx: 0, dy: 0 });
        if (r > best.r + (best.r > -2 ? 0.03 : 0)) best = { r, parity, rotSign, fromTop };
      }
  // A blurry photograph (the pillars are a few dozen of its pixels) can't overrule the archive's
  // coordinates: keep them as given unless the match is a real one.
  if (best.r < 0.2) best = { r: best.r, parity: 1, rotSign: 1, fromTop: false };

  // The close-up: Webb where it covers, the photograph around it.
  const perOut = (field * 3600) / OUT / (info.scale / toFull);
  const k = Math.max(1, Math.floor(perOut));
  const pic = shrink(full, k);
  const map = mapping(centre, field, OUT, { ...info, ...best, dx: 0, dy: 0, toFull, height: screenSize.h });
  const feather = OUT * 0.04, ppo = 1 / perOut;
  const webb = new Float32Array(OUT * OUT * 3);
  const inside = new Float32Array(OUT * OUT);
  let sw = 0, sp = 0;
  const pp = [0, 0, 0];
  for (let j = 0; j < OUT; j++) for (let i = 0; i < OUT; i++) {
    const q = j * OUT + i, u = map[q * 2], v = map[q * 2 + 1];
    inside[q] = Number.isFinite(u) && sample(pic, k, u, v, px) ? Math.min(u, v, full.width - u, full.height - v) * ppo : -1;
    if (inside[q] <= 0) continue;
    webb.set(px, q * 3);
    if (inside[q] > feather) {
      parentAt(i, j, OUT, pp);
      sw += 0.3 * px[0] + 0.5 * px[1] + 0.2 * px[2];
      sp += 0.3 * pp[0] + 0.5 * pp[1] + 0.2 * pp[2];
    }
  }
  // One gain for all channels: the brightness of the photograph, Webb's own colours.
  const gain = sw > 0 ? Math.min(3, Math.max(0.3, sp / sw)) : 1;
  const img = Buffer.alloc(OUT * OUT * 4);
  let covered = 0;
  for (let j = 0; j < OUT; j++) for (let i = 0; i < OUT; i++) {
    const q = j * OUT + i;
    const w = inside[q] <= 0 ? 0 : Math.min(1, inside[q] / feather);
    if (w > 0.5) covered++;
    if (w < 1) parentAt(i, j, OUT, pp);
    for (let ch = 0; ch < 3; ch++) img[q * 4 + ch] = Math.round(255 * Math.min(1, w * webb[q * 3 + ch] * gain + (1 - w) * pp[ch]));
    img[q * 4 + 3] = 255;
  }
  const file = `nebula-photos/${slug(name)}-webb.jpg`;
  const bytes = jpeg.encode({ data: img, width: OUT, height: OUT }, 86).data;
  writeFileSync(join(root, 'public/data', file), bytes);

  // Where the square sits in the nebula's photograph (texture space, v from the bottom).
  const [ci, cj] = reframe(iFrame, field, pFrame, entry.fieldDeg, 1, P, 0, 0);
  const half = (field / entry.fieldDeg) * 0.5;
  const rect = [(ci + 0.5) / P - half, 1 - (cj + 0.5) / P - half, 2 * half, 2 * half].map((x) => Math.round(x * 1e5) / 1e5);
  // Webb's own footprint in the close-up (its texture space, v from the bottom): over 4′ the
  // mapping is affine, so the picture's corners invert exactly enough. The app fades the close-up
  // in across this footprint's edge, not the square's (outside it the square is the photograph).
  const at = (i, j) => [map[(j * OUT + i) * 2], map[(j * OUT + i) * 2 + 1]];
  const [p0, pI, pJ] = [at(0, 0), at(OUT - 1, 0), at(0, OUT - 1)];
  const du = [(pI[0] - p0[0]) / (OUT - 1), (pJ[0] - p0[0]) / (OUT - 1)], dv = [(pI[1] - p0[1]) / (OUT - 1), (pJ[1] - p0[1]) / (OUT - 1)];
  const det = du[0] * dv[1] - du[1] * dv[0];
  const toSquare = (u, v) => {
    const a = u - p0[0], b = v - p0[1];
    const i = (a * dv[1] - b * du[1]) / det, j = (b * du[0] - a * dv[0]) / det;
    return [(i + 0.5) / OUT, 1 - (j + 0.5) / OUT];
  };
  const W = full.width, H = full.height;
  const c0 = toSquare(W / 2, H / 2), cx = toSquare(W, H / 2), cy = toSquare(W / 2, 0);
  const cover = [...c0, cx[0] - c0[0], cx[1] - c0[1], cy[0] - c0[0], cy[1] - c0[1]].map((x) => Math.round(x * 1e4) / 1e4);
  entry.inset = { name: what, file, rect, cover, credit: info.credit };
  console.log(`${name}: ${what} (webb/${id}), ${(field * 60).toFixed(1)}′ square, match ${best.r.toFixed(2)}${best.parity < 0 ? ' mirrored' : ''}${best.rotSign < 0 ? ' rotation reversed' : ''}${best.fromTop ? ' reference row from the top' : ''}, covers ${((100 * covered) / OUT / OUT).toFixed(0)}% (footprint ${cover.join(', ')}), gain ${gain.toFixed(2)}, at [${rect.join(', ')}], ${(bytes.length / 1024).toFixed(0)} KB`);
}
writeFileSync(join(root, 'public/data/nebula-images.json'), JSON.stringify(index) + '\n');
