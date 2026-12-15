#!/usr/bin/env node
/**
 * Webb's views of five nebulae, for the Galaxy Map's volumes and the Webb flight: the Crab Nebula,
 * Cassiopeia A, Lynds 483, the Red Spider Nebula (NGC 6537) and the Exposed Cranium (PMR 1).
 *
 * Each ESA/Webb picture (CC BY 4.0; its AVM coordinates and credit from esawebb.org) is reprojected
 * into a galactic TAN square centred on it, galactic north up, increasing longitude to the left (the
 * frame of the nebula photographs), 2048 pixels across its longer side. Outside Webb's picture the
 * square is black, faded in across the edge. The Crab's and Cassiopeia A's are checked against
 * their Hubble photographs (mirror, reversed rotation and the reference row tried, as in
 * build-nebula-photos.mjs); the archive's placement is kept unless the match says otherwise.
 *
 * Where the nebula is in the catalogue (public/data/nebulae.json), its position on the map and its
 * distance are the catalogue's, so the picture lands on it; the others take the distance their
 * release gives.
 *
 * Writes public/data/webb-views/<slug>.jpg and public/data/webb-views.json.
 *
 *   node scripts/build-webb-views.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { bestPicture, correlate, D, download, highpass, jpegSize, mapping, MEDIA, pageInfo, R, sample, shrink } from './lib/sky-photo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 2048;
const LY_PER_KPC = 3261.56;

/**
 * The views, in the order the flight visits them. `match`: the catalogue row it stands for ([kind,
 * id]); `kpc`: the distance when it has none there; `depth`: the model for how its gas lies along
 * the line of sight (src/render/photoPoints.ts): 'shell' (Cassiopeia A, as Doppler maps of it
 * show), 'filled' (the Crab, lit from inside by its pulsar) or 'bipolar' (two lobes).
 */
const VIEWS = [
  {
    slug: 'crab-nebula',
    name: 'Crab Nebula',
    aliases: ['M1', 'Crab'],
    subtitle: 'The wreck of a star seen exploding in 1054',
    id: 'weic2417a',
    instruments: 'NIRCam + MIRI',
    match: ['snr', 'Crab Nebula'],
    kind: 'snr',
    depth: 'filled',
    distanceNote: 'NASA gives 6,500 light-years; the map uses Ranasinghe & Leahy (2023)',
    fact: 'A pulsar spinning 30 times a second powers its glow. Webb mapped the dust and the synchrotron light around it.',
  },
  {
    slug: 'cassiopeia-a',
    name: 'Cassiopeia A',
    aliases: ['Cas A', 'Green Monster'],
    subtitle: 'The youngest known supernova remnant in the Milky Way',
    id: 'weic2624a',
    instruments: 'MIRI',
    match: ['snr', 'Cassiopeia A'],
    kind: 'snr',
    depth: 'shell',
    fact: 'Light from the explosion reached Earth about 340 years ago. The green bubble inside, nicknamed the “Green Monster”, is gas the shock wave swept up.',
  },
  {
    slug: 'lynds-483',
    name: 'Lynds 483',
    aliases: ['L483', 'LDN 483'],
    subtitle: 'Two newborn stars blowing out the gas they were born in',
    id: 'weic2503a',
    instruments: 'NIRCam',
    kind: 'yso',
    depth: 'bipolar',
    kpc: 650 / LY_PER_KPC,
    fact: 'Jets from a pair of protostars at the centre have carved these lobes over tens of thousands of years.',
  },
  {
    slug: 'red-spider-nebula',
    name: 'Red Spider Nebula',
    aliases: ['NGC 6537', 'Red Spider'],
    subtitle: 'NGC 6537: a dying star’s hourglass of gas',
    id: 'potm2510a',
    instruments: 'NIRCam',
    match: ['pn', 'NGC 6537'],
    kind: 'pn',
    depth: 'bipolar',
    distanceNote: 'Poorly known: estimates run from 3,000 to 12,000 light-years',
    fact: 'Each lobe, the spider’s legs, is a closed bubble of hydrogen molecules about 3 light-years long.',
  },
  {
    slug: 'exposed-cranium',
    name: 'Exposed Cranium',
    aliases: ['PMR 1', 'Cranium Nebula', 'Exposed Cranium Nebula'],
    subtitle: 'PMR 1: a star shedding its outer layers',
    id: 'weic2605c',
    instruments: 'NIRCam',
    kind: 'pn',
    depth: 'shell',
    kpc: 5000 / LY_PER_KPC,
    fact: 'An outer shell of hydrogen, and an inner cloud split down the middle by a dark lane, perhaps a jet from the star.',
  },
];

const nebulae = JSON.parse(readFileSync(join(root, 'public/data/nebulae.json'), 'utf8'));
const images = JSON.parse(readFileSync(join(root, 'public/data/nebula-images.json'), 'utf8'));

/** The catalogue row a view stands for: { l, b, id, distanceKpc }. */
function catalogueRow([kind, id]) {
  const rows = nebulae[kind];
  for (const r of rows) {
    if (kind === 'snr' && r[5] === id) return { l: r[0], b: r[1], id, distanceKpc: r[6] };
    if (kind === 'pn' && r[4] === id) return { l: r[0], b: r[1], id, distanceKpc: r[2] };
  }
  throw new Error(`${kind} ${id}: not in nebulae.json`);
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function toGalactic(ra, dec) {
  const e = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  const g = [dot(R[0], e), dot(R[1], e), dot(R[2], e)];
  return [((Math.atan2(g[1], g[0]) / D) + 360) % 360, Math.asin(g[2]) / D];
}
function frame(l, b) {
  const l0 = l * D, b0 = b * D;
  return {
    c: [Math.cos(b0) * Math.cos(l0), Math.cos(b0) * Math.sin(l0), Math.sin(b0)],
    el: [-Math.sin(l0), Math.cos(l0), 0],
    eb: [-Math.sin(b0) * Math.cos(l0), -Math.sin(b0) * Math.sin(l0), Math.cos(b0)],
  };
}
/** Pixel (i, j) of an n-pixel TAN frame `from` → pixel in the nTo-pixel frame `to`. */
function reframe(from, fromField, to, toField, n, nTo, i, j) {
  const s = (fromField * D) / n, sTo = (toField * D) / nTo;
  const x = Math.tan((n / 2 - 0.5 - i) * s), y = Math.tan((n / 2 - 0.5 - j) * s);
  const g = [0, 1, 2].map((k) => from.c[k] + x * from.el[k] + y * from.eb[k]);
  const w = dot(g, to.c);
  return [nTo / 2 - 0.5 - Math.atan(dot(g, to.el) / w) / sTo, nTo / 2 - 0.5 - Math.atan(dot(g, to.eb) / w) / sTo];
}

mkdirSync(join(root, 'public/data/webb-views'), { recursive: true });
const out = [];
for (const v of VIEWS) {
  const info = await pageInfo('webb', v.id);
  const screenSize = jpegSize(await download(`${MEDIA.webb}screen/${v.id}.jpg`, `webb-${v.id}-screen.jpg`));
  const full = jpeg.decode(await bestPicture('webb', v.id), { useTArray: true, maxMemoryUsageInMB: 4096, maxResolutionInMP: 1000 });
  const toFull = full.width / screenSize.w;
  const [l, b] = toGalactic(info.ra, info.dec);
  const field = (Math.max(screenSize.w, screenSize.h) * info.scale) / 3600;
  const centre = { l, b };
  const px = [0, 0, 0];

  // Check the placement against the Hubble photograph, where there is one.
  let best = { r: NaN, parity: 1, rotSign: 1, fromTop: false };
  const ref = v.match && images.images.find((e) => e.kind === v.match[0] && e.id === v.match[1] && e.photo);
  if (ref) {
    const parent = jpeg.decode(readFileSync(join(root, 'public/data', ref.photo)), { useTArray: true });
    const P = parent.width, M = 128;
    const pFrame = frame(ref.l, ref.b), iFrame = frame(l, b);
    const pLum = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const [u, w] = reframe(iFrame, field, pFrame, ref.fieldDeg, M, P, i, j);
      const x = Math.round(u), y = Math.round(w);
      if (x < 0 || y < 0 || x >= P || y >= P) { pLum[j * M + i] = NaN; continue; }
      const k = (y * P + x) * 4;
      pLum[j * M + i] = Math.sqrt((0.3 * parent.data[k] + 0.5 * parent.data[k + 1] + 0.2 * parent.data[k + 2]) / 255);
    }
    const mask = new Uint8Array(M * M).fill(1);
    const pHp = highpass(pLum, M, mask);
    const kM = Math.max(1, Math.floor((field * 3600) / M / (info.scale / toFull)));
    const picM = shrink(full, kM);
    const scores = [];
    for (const fromTop of [false, true])
      for (const parity of [1, -1])
        for (const rotSign of [1, -1]) {
          const map = mapping(centre, field, M, { ...info, parity, rotSign, fromTop, dx: 0, dy: 0, toFull, height: screenSize.h });
          const lum = new Float32Array(M * M).fill(NaN);
          for (let q = 0; q < M * M; q++) if (sample(picM, kM, map[q * 2], map[q * 2 + 1], px)) lum[q] = Math.sqrt(0.3 * px[0] + 0.5 * px[1] + 0.2 * px[2]);
          scores.push({ r: correlate(pHp, highpass(lum, M, mask)).r, parity, rotSign, fromTop });
        }
    const asGiven = scores[0];
    const top = scores.reduce((a, s) => (s.r > a.r ? s : a));
    best = top.r > asGiven.r + 0.1 && top.r > 0.3 ? top : asGiven;
    console.log(`  ${v.name}: match with the Hubble photograph ${scores.map((s) => s.r.toFixed(2)).join(' ')}`);
  }

  // The square: Webb where it covers, black around it, faded in across the edge.
  const perOut = (field * 3600) / OUT / (info.scale / toFull);
  const k = Math.max(1, Math.floor(perOut));
  const pic = shrink(full, k);
  const map = mapping(centre, field, OUT, { ...info, ...best, dx: 0, dy: 0, toFull, height: screenSize.h });
  const feather = OUT * 0.03, ppo = 1 / perOut;
  const img = Buffer.alloc(OUT * OUT * 4);
  let covered = 0;
  for (let q = 0; q < OUT * OUT; q++) {
    const u = map[q * 2], w = map[q * 2 + 1];
    const edge = Number.isFinite(u) && sample(pic, k, u, w, px) ? Math.min(u, w, full.width - u, full.height - w) * ppo : -1;
    const a = edge <= 0 ? 0 : Math.min(1, edge / feather);
    if (a > 0.5) covered++;
    for (let ch = 0; ch < 3; ch++) img[q * 4 + ch] = a > 0 ? Math.round(255 * Math.min(1, px[ch] * a)) : 0;
    img[q * 4 + 3] = 255;
  }
  const file = `webb-views/${v.slug}.jpg`;
  const bytes = jpeg.encode({ data: img, width: OUT, height: OUT }, 86).data;
  writeFileSync(join(root, 'public/data', file), bytes);

  const row = v.match ? catalogueRow(v.match) : undefined;
  const distanceKpc = row?.distanceKpc ?? v.kpc;
  const sizeLy = 2 * distanceKpc * LY_PER_KPC * Math.tan((field * D) / 2);
  const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  out.push({
    name: v.name,
    aliases: v.aliases,
    subtitle: v.subtitle,
    image: v.id,
    instruments: v.instruments,
    kind: v.kind,
    ...(row ? { match: { kind: v.match[0], id: row.id, l: row.l, b: row.b } } : {}),
    l: round(l, 5),
    b: round(b, 5),
    distanceKpc: round(distanceKpc, 4),
    ...(v.distanceNote ? { distanceNote: v.distanceNote } : {}),
    fieldDeg: round(field, 5),
    ...(v.depth ? { depth: v.depth } : {}),
    file,
    fact: v.fact,
    credit: info.credit,
  });
  console.log(`${v.name} (webb/${v.id}): ${(field * 60).toFixed(2)}′ square, ${sizeLy.toFixed(1)} ly at ${Math.round(distanceKpc * LY_PER_KPC).toLocaleString('en-US')} ly, covers ${((100 * covered) / OUT / OUT).toFixed(0)}%${best.parity < 0 ? ', mirrored' : ''}${best.rotSign < 0 ? ', rotation reversed' : ''}${best.fromTop ? ', reference row from the top' : ''}, ${(bytes.length / 1024).toFixed(0)} KB`);
}

writeFileSync(
  join(root, 'public/data/webb-views.json'),
  JSON.stringify(
    {
      source:
        'NASA/ESA/CSA James Webb Space Telescope pictures from ESA/Webb (esawebb.org, CC BY 4.0), placed with their AVM coordinates and reprojected into galactic squares (scripts/build-webb-views.mjs). Their depth is a model: a picture shows only how much light comes from each direction.',
      views: out,
    },
    null,
    1,
  ) + '\n',
);
