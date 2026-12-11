/**
 * Shared by the scripts that place observatory photographs on the sky (build-nebula-photos.mjs,
 * build-webb-insets.mjs): the image archives, their AVM coordinates and credit lines, and the
 * reprojection of a picture into a galactic TAN frame.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const cache = join(root, 'node_modules/.cache/nebula-photos');
mkdirSync(cache, { recursive: true });

export const PAGE = { eso: 'https://www.eso.org/public/images/', hub: 'https://esahubble.org/images/', webb: 'https://esawebb.org/images/', noir: 'https://noirlab.edu/public/images/' };
export const MEDIA = { eso: 'https://cdn.eso.org/images/', hub: 'https://cdn.esahubble.org/archives/images/', webb: 'https://cdn.esawebb.org/archives/images/', noir: 'https://storage.noirlab.edu/media/archives/images/' };

export async function download(url, file, { text = false, optional = false } = {}) {
  const path = join(cache, file);
  if (existsSync(path)) return text ? readFileSync(path, 'utf8') : readFileSync(path);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(300000) });
      if (!res.ok) {
        if (optional && (res.status === 403 || res.status === 404)) return undefined;
        throw new Error(`HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(path, buf);
      return text ? buf.toString('utf8') : buf;
    } catch (e) {
      if (attempt >= 4) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The archive page: its WorldWide Telescope link (the AVM coordinates of the "screen" picture) and the credit line. */
export async function pageInfo(site, id) {
  const html = await download(PAGE[site] + id + '/', `${site}-${id}.html`, { text: true });
  const link = html.match(/worldwidetelescope\.org\/wwtweb\/ShowImage\.aspx\?([^"']+)/);
  if (!link) throw new Error(`${id}: no coordinates on its page`);
  const q = new URLSearchParams(unescape(link[1]));
  const num = (k) => Number(q.get(k));
  const credit = html.match(/<div class="credit">([\s\S]*?)<\/div>/) ?? html.match(/Credit:\s*<\/[^>]+>([\s\S]*?)<\/(?:div|p)>/);
  if (!credit) throw new Error(`${id}: no credit line`);
  return {
    ra: num('ra'),
    dec: num('dec'),
    x: num('x'),
    y: num('y'),
    scale: num('scale'),
    rotation: num('rotation'),
    credit: unescape(credit[1].replace(/<br\s*\/?>/g, '; ').replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/[\s;.]+$/, '')
      .trim()
      // Some archive pages leave a bracket open (NOIRLab's IC 1805): close it.
      .replace(/^(.*)$/, (c) => c + ')'.repeat(Math.max(0, (c.match(/\(/g) ?? []).length - (c.match(/\)/g) ?? []).length))),
  };
}

/** Width and height of a JPEG from its frame header. */
export function jpegSize(buf) {
  for (let i = 2; i < buf.length; ) {
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error('no JPEG frame header');
}

/** The biggest picture the archive serves that is still a sensible download (≤ 60 MB). */
export async function bestPicture(site, id) {
  for (const v of ['publicationjpg', 'large']) {
    const url = `${MEDIA[site]}${v}/${id}.jpg`;
    const file = `${site}-${id}-${v}.jpg`;
    if (!existsSync(join(cache, file))) {
      const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(60000) }).catch(() => undefined);
      if (!head?.ok || Number(head.headers.get('content-length') ?? 0) > 60e6) continue;
    }
    const buf = await download(url, file, { optional: true });
    if (buf) return buf;
  }
  return download(`${MEDIA[site]}screen/${id}.jpg`, `${site}-${id}-screen.jpg`);
}

/** Box-average an RGBA picture down by an integer factor into float RGB. */
export function shrink(img, k) {
  const w = Math.floor(img.width / k), h = Math.floor(img.height / k);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < k; dy++) {
        let s = ((y * k + dy) * img.width + x * k) * 4;
        for (let dx = 0; dx < k; dx++, s += 4) {
          r += img.data[s];
          g += img.data[s + 1];
          b += img.data[s + 2];
        }
      }
      const o = (y * w + x) * 3, n = 255 * k * k;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
    }
  }
  return { w, h, rgb: out };
}

// ICRS → galactic rotation (Hipparcos, ESA 1997).
export const R = [
  [-0.0548755604162154, -0.873437090234885, -0.4838350155487132],
  [0.4941094278755837, -0.4448296299600112, 0.7469822444972189],
  [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669],
];
export const D = Math.PI / 180;

/**
 * For each output pixel (galactic TAN frame of `field` degrees, n pixels), where it falls in the
 * photograph: pixel coordinates in its full-size picture (NaN off the sky side). `t` is the
 * photograph's placement: AVM values plus a trial parity, rotation sign and shift.
 */
export function mapping(neb, field, n, t) {
  const out = new Float32Array(n * n * 2);
  const l0 = neb.l * D, b0 = neb.b * D;
  const c = [Math.cos(b0) * Math.cos(l0), Math.cos(b0) * Math.sin(l0), Math.sin(b0)];
  const el = [-Math.sin(l0), Math.cos(l0), 0];
  const eb = [-Math.sin(b0) * Math.cos(l0), -Math.sin(b0) * Math.sin(l0), Math.cos(b0)];
  const a0 = t.ra * D, d0 = t.dec * D;
  const c0 = [Math.cos(d0) * Math.cos(a0), Math.cos(d0) * Math.sin(a0), Math.sin(d0)];
  const eE = [-Math.sin(a0), Math.cos(a0), 0];
  const eN = [-Math.sin(d0) * Math.cos(a0), -Math.sin(d0) * Math.sin(a0), Math.cos(d0)];
  const theta = t.rotSign * (180 - t.rotation) * D;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const s = (field * D) / n;
  const toArcsec = 180 / Math.PI * 3600;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = Math.tan((n / 2 - 0.5 - i + t.dx) * s), y = Math.tan((n / 2 - 0.5 - j + t.dy) * s);
      const g = [c[0] + x * el[0] + y * eb[0], c[1] + x * el[1] + y * eb[1], c[2] + x * el[2] + y * eb[2]];
      // galactic → ICRS: Rᵀ g
      const e = [R[0][0] * g[0] + R[1][0] * g[1] + R[2][0] * g[2], R[0][1] * g[0] + R[1][1] * g[1] + R[2][1] * g[2], R[0][2] * g[0] + R[1][2] * g[1] + R[2][2] * g[2]];
      const w = e[0] * c0[0] + e[1] * c0[1] + e[2] * c0[2];
      const k = (j * n + i) * 2;
      if (w <= 0) {
        out[k] = out[k + 1] = NaN;
        continue;
      }
      const xi = (t.parity * (e[0] * eE[0] + e[1] * eE[1] + e[2] * eE[2]) / w) * toArcsec;
      const eta = ((e[0] * eN[0] + e[1] * eN[1] + e[2] * eN[2]) / w) * toArcsec;
      // North is θ left of vertical, east 90° anticlockwise from it (east left of north).
      const right = -xi * cos - eta * sin, up = -xi * sin + eta * cos;
      out[k] = (t.x - 0.5 + right / t.scale) * t.toFull;
      // AVM reference pixels count rows up from the bottom (FITS), image rows run down from the
      // top; some archive entries count from the top instead (fromTop), so both are tried.
      out[k + 1] = ((t.fromTop ? t.y - 0.5 : t.height - t.y + 0.5) - up / t.scale) * t.toFull;
    }
  }
  return out;
}

/** Bilinear sample of a shrunk picture at full-size coordinates (u, v); undefined outside. */
export function sample(p, k, u, v, out) {
  const x = u / k - 0.5, y = v / k - 0.5;
  if (!(x >= 0 && y >= 0 && x <= p.w - 1 && y <= p.h - 1)) return false;
  const x0 = Math.min(p.w - 2, Math.floor(x)), y0 = Math.min(p.h - 2, Math.floor(y));
  const fx = x - x0, fy = y - y0;
  for (let ch = 0; ch < 3; ch++) {
    const a = p.rgb[(y0 * p.w + x0) * 3 + ch], b = p.rgb[(y0 * p.w + x0 + 1) * 3 + ch];
    const c = p.rgb[((y0 + 1) * p.w + x0) * 3 + ch], d = p.rgb[((y0 + 1) * p.w + x0 + 1) * 3 + ch];
    out[ch] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
  return true;
}

/** Luminance minus its local mean (stars and sharp structure), normalised, for matching. */
export function highpass(lum, n, mask) {
  const out = new Float32Array(n * n);
  const r = 3;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let s = 0, m = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = i + dx, y = j + dy;
          if (x < 0 || y < 0 || x >= n || y >= n || !Number.isFinite(lum[y * n + x])) continue;
          s += lum[y * n + x];
          m++;
        }
      }
      out[j * n + i] = mask[j * n + i] && m ? lum[j * n + i] - s / m : NaN;
    }
  }
  return out;
}

export function correlate(a, b) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) continue;
    n++;
    sa += a[i];
    sb += b[i];
    saa += a[i] * a[i];
    sbb += b[i] * b[i];
    sab += a[i] * b[i];
  }
  if (n < 200) return { r: -1, n };
  const cov = sab / n - (sa / n) * (sb / n);
  return { r: cov / Math.sqrt(Math.max(1e-12, (saa / n - (sa / n) ** 2) * (sbb / n - (sb / n) ** 2))), n };
}

