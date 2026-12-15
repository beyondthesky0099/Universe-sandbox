import * as THREE from 'three';
import { mulberry32 } from '../procgen/rng';

/**
 * Nebulae as true volumes, ray-marched on the GPU: for every pixel a ray steps through the
 * nebula's gas, adding the light it emits and losing light to what it absorbs (front to back:
 * L += T·j·ds, T *= e^(−σ·ds)). So dust lanes darken what lies behind them, glowing gas hides
 * behind dust, and the cloud has depth and parallax from every side.
 *
 * - A photographed nebula keeps its photograph as seen from Earth: the picture sets how much gas
 *   lies along each line of sight and its colour; the gas is spread in depth through a spheroid
 *   around a noise-warped mid-surface, in clumps that vary along the line of sight and average out
 *   over it, and the dark parts of the picture inside the nebula become absorbing dust. Its 3D
 *   shape is a model (no telescope sees nebulae in depth), but its look from Earth is the real
 *   one. A dark cloud is drawn from its picture when glowing gas lies behind it (the Horsehead
 *   against IC 434), as a silhouette.
 * - Colours go through a tone curve that keeps the hue, so a bright core rolls off towards its
 *   own colour instead of clipping to white.
 * - The others are modelled by type, with their emission-line colours: HII regions are clumpy
 *   clouds with a cavity blown by their stars ([O III] teal inside, Hα red outside, dust lanes);
 *   planetary nebulae are ellipsoidal shells; supernova remnants thin filamentary shells; dark
 *   nebulae absorbing dust; reflection nebulae blue light scattered by dust.
 */

export type NebulaShape = 'photo' | 'hii' | 'pn' | 'snr' | 'dark' | 'refl';
const SHAPE_ID: Record<NebulaShape, number> = { photo: 0, hii: 1, pn: 2, snr: 3, dark: 4, refl: 5 };

/**
 * Tileable 3D noise for the shader, 2 channels × size³ bytes: R is fractal (fBm) value noise,
 * G is "ridged" noise (1 − |2n − 1|, sharpened) for filaments. Periodic over the cube, so the
 * texture repeats without seams.
 */
export function makeNoiseVolume(size = 64, seed = 7): Uint8Array {
  const rand = mulberry32(seed);
  const octaves = [4, 8, 16, 32].filter((p) => p <= size);
  const lattices = octaves.map((p) => Float32Array.from({ length: p * p * p }, () => rand()));
  const out = new Uint8Array(size * size * size * 2);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sample = (lat: Float32Array, p: number, x: number, y: number, z: number) => {
    const fx = (x / size) * p, fy = (y / size) * p, fz = (z / size) * p;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const tx = smooth(fx - ix), ty = smooth(fy - iy), tz = smooth(fz - iz);
    const at = (i: number, j: number, k: number) => lat[(((i % p) + p) % p) + p * ((((j % p) + p) % p) + p * (((k % p) + p) % p))];
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    return lerp(
      lerp(lerp(at(ix, iy, iz), at(ix + 1, iy, iz), tx), lerp(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
      lerp(lerp(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), lerp(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty),
      tz,
    );
  };
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let f = 0, r = 0, amp = 0.5, norm = 0;
        octaves.forEach((p, o) => {
          const n = sample(lattices[o], p, x, y, z);
          f += amp * n;
          r += amp * (1 - Math.abs(2 * n - 1)) ** 2;
          norm += amp;
          amp *= 0.5;
        });
        const k = (x + size * (y + size * z)) * 2;
        out[k] = Math.round(255 * Math.min(1, Math.max(0, (f / norm - 0.5) * 1.6 + 0.5)));
        out[k + 1] = Math.round(255 * Math.min(1, r / norm));
      }
    }
  }
  return out;
}

/**
 * The gas in a photograph, without its stars: a star is a pixel far brighter than the glow
 * around it (9×9 box mean), so it is clipped to that glow; then a light 3×3 blur. RGBA pixels in,
 * RGBA pixels out, same size, rows in the same order.
 */
export function starlessGas(pixels: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (0.3 * pixels[i * 4] + 0.5 * pixels[i * 4 + 1] + 0.2 * pixels[i * 4 + 2]) / 255;
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += lum[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const clipped = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 4), x1 = Math.min(w, x + 5), y0 = Math.max(0, y - 4), y1 = Math.min(h, y + 5);
      const local = (sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const i = y * w + x;
      const k = lum[i] > 0 ? Math.min(1, (local * 1.5 + 0.02) / lum[i]) : 0;
      for (let c = 0; c < 3; c++) clipped[i * 3 + c] = (pixels[i * 4 + c] / 255) * k;
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            sum += clipped[(yy * w + xx) * 3 + c];
            n++;
          }
        }
        out[(y * w + x) * 4 + c] = Math.round((sum / n) * 255);
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return out;
}

/** Mean brightness (0–1) of a square RGBA picture inside its central disc (70% of its width). */
export function centralGlow(pixels: Uint8ClampedArray, size: number): number {
  let glow = 0, n = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size * 0.35) continue;
      const k = (y * size + x) * 4;
      glow += (0.3 * pixels[k] + 0.5 * pixels[k + 1] + 0.2 * pixels[k + 2]) / 255;
      n++;
    }
  }
  return glow / Math.max(1, n);
}

/**
 * The gas-only picture of one atlas tile as a texture (rows bottom-up, as WebGL samples it), and
 * how bright the gas is on average inside the central disc (0–1): a dark cloud seen against
 * glowing gas (the Horsehead) has a bright picture; one seen against stars alone a black one.
 */
function gasTexture(atlas: THREE.Texture, rect: [number, number, number, number]): { tex: THREE.DataTexture; glow: number } | undefined {
  const image = atlas.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image?.width) return undefined;
  const W = image.width, H = image.height;
  const size = Math.round(rect[2] * W);
  const x0 = Math.round(rect[0] * W), y0 = Math.round((1 - rect[1] - rect[3]) * H);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(image, x0, y0, size, size, 0, 0, size, size);
  const gas = starlessGas(ctx.getImageData(0, 0, size, size).data, size, size);
  const glow = centralGlow(gas, size);
  // Flip rows: image rows run top-down, texture rows bottom-up.
  const flipped = new Uint8Array(gas.length);
  for (let y = 0; y < size; y++) flipped.set(gas.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  const tex = new THREE.DataTexture(flipped, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return { tex, glow };
}

let noiseTexture: THREE.Data3DTexture | undefined;
function noise3D(): THREE.Data3DTexture {
  if (noiseTexture) return noiseTexture;
  const size = 64;
  const tex = new THREE.Data3DTexture(makeNoiseVolume(size), size, size, size);
  tex.format = THREE.RGFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  noiseTexture = tex;
  return tex;
}

const VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform highp sampler3D uNoise;
  uniform sampler2D uPhoto;
  uniform float uHasPhoto;
  uniform sampler2D uInset;  // a sharper close-up inside the photograph (a Webb picture)
  uniform vec4 uInsetCover;  // Webb's footprint in the close-up: centre, then the inverse of its half-axes
  uniform vec2 uInsetCoverC;
  uniform vec4 uInsetRect;   // its square in the photograph: u, v, width, height
  uniform float uHasInset;
  uniform vec3 uCenter;
  uniform float uRadius;
  uniform mat3 uAxes;
  uniform int uShape;
  uniform vec3 uSeed;
  uniform float uOpacity;
  uniform float uSteps;
  uniform float uStar;      // 1: draw a central star (planetary nebulae, photographed or modelled)
  uniform float uGain;      // brightness of a photographed nebula's gas (NebulaVolumeSpec.photo.gain)
  uniform float uSheet;     // 1: the photograph drawn as a thin warped sheet (NebulaVolumeSpec.sheet)
  uniform float uShell;     // 1: that sheet a hollow shell, front and back (NebulaVolumeSpec.sheet = 'shell')
  varying vec3 vWorld;

  const vec3 OIII = vec3(0.30, 0.95, 0.82);
  const vec3 HALPHA = vec3(1.0, 0.26, 0.34);

  float n3(vec3 p) { return texture(uNoise, p).r; }
  float r3(vec3 p) { return texture(uNoise, p).g; }

  // The close-up's texture coordinates at local point q.xy, and how much of it shows there (0 outside,
  // 1 well inside, blended across its edge).
  // How much the close-up shows from where the camera is (set in main): it fades in on approach.
  float gInsetFade = 0.0;
  vec2 insetUv(vec2 xy) { return (xy * 0.5 + 0.5 - uInsetRect.xy) / uInsetRect.zw; }
  float insetWeight(vec2 xy) {
    if (gInsetFade <= 0.0) return 0.0;
    vec2 iu = insetUv(xy);
    // Inside both the square and Webb's footprint (a rotated rectangle: |s|, |t| < 1 inside).
    vec2 st = mat2(uInsetCover.xy, uInsetCover.zw) * (iu - uInsetCoverC);
    float inFoot = min(1.0 - abs(st.x), 1.0 - abs(st.y));
    float inSquare = min(min(iu.x, 1.0 - iu.x), min(iu.y, 1.0 - iu.y));
    return smoothstep(0.0, 0.15, min(inFoot, inSquare)) * gInsetFade;
  }

  // A close-up (a Webb picture) is a sheet across the nebula's middle (local z = 0), facing Earth: a
  // ray crosses it at one point, so it stays sharp from close by, where a ray slants through the
  // volume's depth and would blur anything smaller than that depth. Its light and dust are what the
  // volume would hold along a line of sight through it (field, shape 0, integrated over depth).
  void insetSheet(vec2 xy, out vec3 emit, out float tau) {
    emit = vec3(0.0);
    tau = 0.0;
    float w = insetWeight(xy);
    if (w <= 0.0 || dot(xy, xy) > 1.0) return;
    vec3 ph = texture2D(uInset, insetUv(xy)).rgb;
    float lum = dot(ph, vec3(0.3, 0.5, 0.2));
    float gas = max(0.0, lum - 0.04) * w;
    emit = ph / max(lum, 0.03) * 2.0 * gas * uGain;
    tau = 1.4 * gas;
  }

  // Emission (light per unit length) and extinction at local point q (|q| < 1 inside).
  // A Webb view's sheet: its depth at a point of the picture (local units, +z away from Earth).
  float sheetDepth(vec2 xy, float side) {
    if (uShell > 0.5) return side * sqrt(max(0.0, 0.72 - dot(xy, xy)));
    return (n3(vec3(xy * 0.35, 0.5) + uSeed) - 0.5) * 0.8;
  }
  // Where the ray crosses it (the same t as the ray march), found by a few fixed-point steps; or −1.
  float sheetHit(vec3 qo, vec3 qd, float side) {
    if (abs(qd.z) < 1e-6) return -1.0;
    float t = (side * 0.5 - qo.z) / qd.z;
    for (int i = 0; i < 6; i++) t = (sheetDepth((qo + qd * t).xy, side) - qo.z) / qd.z;
    return t;
  }
  void sheetLight(vec2 xy, out vec3 emit, out float tau) {
    vec3 ph = texture2D(uPhoto, xy * 0.5 + 0.5).rgb;
    float lum = dot(ph, vec3(0.3, 0.5, 0.2));
    float gas = max(0.0, lum - 0.04) * (1.0 - smoothstep(0.85, 1.0, length(xy))) * (uShell > 0.5 ? 0.5 : 1.0);
    emit = ph / max(lum, 0.03) * 2.0 * gas * uGain;
    tau = 1.4 * gas;
  }

  void field(vec3 q, out vec3 emit, out float sigma) {
    emit = vec3(0.0);
    sigma = 0.0;
    float r = length(q);
    if (r > 1.0) return;
    vec3 np = q * 0.55 + uSeed;
    // Domain warp, so the noise turns into swirls and filaments rather than blobs.
    vec3 w = vec3(n3(np * 0.6), n3(np * 0.6 + vec3(0.31, 0.17, 0.53)), n3(np * 0.6 + vec3(0.71, 0.43, 0.29))) - 0.5;
    vec3 pw = np + w * 0.35;
    float n = n3(pw);
    float rg = r3(pw * 1.4);
    float edge = 1.0 - smoothstep(0.7, 1.0, r);
    if (uShape == 0) {
      // The photograph (stars removed) sets the gas along each line of sight, as seen from Earth,
      // and the volume reproduces it from there: the gas is spread in depth with a profile whose
      // integral along the line of sight is the picture's brightness. Where it is read shifts a
      // little with depth, so seen from the side its features don't stretch into columns.
      vec2 shift = w.xy * 0.04 * clamp(abs(q.z) * 2.0, 0.0, 1.0);
      vec2 uv = q.xy * 0.5 + 0.5 + shift;
      vec3 ph = texture2D(uPhoto, uv).rgb;
      float lum = dot(ph, vec3(0.3, 0.5, 0.2));
      // Within a close-up the gas is drawn as a sheet instead (insetSheet), so not here.
      float gas = max(0.0, lum - 0.04) * (1.0 - insetWeight(q.xy));
      float rxy = length(q.xy);
      float h = sqrt(max(0.0, 1.0 - rxy * rxy)) * (0.3 + 0.5 * gas) + 0.03;
      float mid = (n3(vec3(q.xy * 0.4, 0.5) + uSeed) - 0.5) * 1.2 * h;
      float dz = (q.z - mid) / h;
      float prof = exp(-dz * dz * 2.5);
      // Clumps in depth only: slow across the sky (where the picture already has the detail),
      // fast along the line of sight, so they average out over it and the view from Earth stays
      // the photograph.
      float depthNoise = n3(vec3(q.xy * 0.12, q.z * 1.6) + uSeed);
      float detail = 0.35 + 1.3 * depthNoise;
      float rho = gas * prof * detail / (0.56 * h);
      emit = ph / max(lum, 0.03) * rho * uGain;
      // Dark lanes within the nebula: absorbing dust where the picture is dark between bright gas.
      float dust = prof * smoothstep(0.5, 0.8, rg) * (1.0 - smoothstep(0.03, 0.2, gas)) * edge * smoothstep(0.0, 0.08, h - 0.03);
      sigma = 0.7 * rho + 5.0 * dust;
    } else if (uShape == 1) {
      // HII region: a cavity blown by the hot stars, clumpy gas around it; [O III] inside, Hα outside.
      float cavity = smoothstep(0.12, 0.42, r);
      float clump = pow(n, 2.0) * 3.5 + pow(rg, 3.0) * 2.0;
      float rho = cavity * edge * clump;
      emit = mix(OIII * 0.75, HALPHA, smoothstep(0.3, 0.75, r)) * rho * 0.8;
      sigma = 0.5 * rho + 5.0 * edge * smoothstep(0.62, 0.86, rg) * smoothstep(0.45, 0.9, r);
    } else if (uShape == 2) {
      // Planetary nebula: an ellipsoidal shell, [O III] inside and an Hα rim.
      float e = length(q * vec3(1.0, 1.35, 1.0));
      float shell = exp(-pow((e - 0.62) / 0.09, 2.0)) * (0.6 + 0.8 * n);
      float rho = shell + exp(-pow(e / 0.45, 2.0)) * 0.25;
      emit = mix(OIII, HALPHA, smoothstep(0.55, 0.8, e)) * rho * 0.9;
      sigma = 0.3 * rho;
    } else if (uShape == 3) {
      // Supernova remnant: a thin shell of filaments where the blast wave sweeps up gas.
      float shell = exp(-pow((r - 0.86) / 0.05, 2.0));
      float rho = shell * pow(rg, 3.0) * 3.0 + exp(-pow((r - 0.86) / 0.12, 2.0)) * 0.12;
      emit = mix(HALPHA, vec3(0.45, 0.75, 1.0), step(0.55, n)) * rho * 1.6;
      sigma = 0.2 * rho;
    } else if (uShape == 4) {
      // Dark nebula: cold dust that absorbs, faintly lit at its edges.
      // Real dark clouds show in deep images as brownish dust, faintly lit by the Galaxy's starlight.
      float rho = pow(n, 1.5) * edge * 1.6;
      emit = vec3(0.30, 0.20, 0.13) * rho * 2.2;
      sigma = 9.0 * rho;
    } else {
      // Reflection nebula: starlight scattered by dust, bluest near the star.
      float rho = n * edge * (1.0 - r * 0.6);
      emit = vec3(0.45, 0.6, 1.0) * rho * (1.3 - r);
      sigma = 2.5 * rho * smoothstep(0.5, 0.8, rg) + 0.3 * rho;
    }
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorld - ro);
    vec3 oc = ro - uCenter;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - uRadius * uRadius;
    float disc = b * b - c;
    if (disc <= 0.0) discard;
    float sq = sqrt(disc);
    float t0 = max(-b - sq, 0.0);
    float t1 = -b + sq;
    if (t1 <= 0.0) discard;
    float dt = (t1 - t0) / uSteps;
    // Jitter the start per pixel so the steps don't show as rings.
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = t0 + dt * jitter;
    float ds = dt / uRadius;
    mat3 toLocal = transpose(uAxes);
    vec3 L = vec3(0.0);
    float T = 1.0;
    // Where the ray crosses a close-up's sheet (local z = 0), if it does.
    vec3 qo = toLocal * (ro - uCenter) / uRadius, qd = toLocal * rd / uRadius;
    // The close-up is a flat sheet: seen at a slant it would show as a card inside the volume, and
    // from far off the photograph has detail enough. So it shows when seen near face-on (within
    // about 50° of Earth's line of sight, either side) and comes in from 16 to 8 times its width away.
    if (uHasInset > 0.5) {
      vec3 toCam = qo - vec3((uInsetRect.xy + uInsetRect.zw * 0.5 - 0.5) * 2.0, 0.0);
      float faceOn = abs(toCam.z) / max(length(toCam), 1e-6);
      gInsetFade = (1.0 - smoothstep(8.0, 16.0, length(toCam) / (2.0 * uInsetRect.z))) * smoothstep(0.45, 0.75, faceOn);
    }
    float tSheet = gInsetFade > 0.0 && abs(qd.z) > 1e-6 ? -qo.z / qd.z : -1.0;
    if (tSheet < t0 || tSheet > t1) tSheet = -1.0;
    if (uSheet > 0.5 && uHasPhoto > 0.5) {
      // A Webb view: one sheet (or a shell's front and back, nearer first), no ray march.
      float ta = sheetHit(qo, qd, -1.0), tb = uShell > 0.5 ? sheetHit(qo, qd, 1.0) : -1.0;
      vec2 hits = vec2(min(ta, tb) < 0.0 ? max(ta, tb) : min(ta, tb), min(ta, tb) < 0.0 ? -1.0 : max(ta, tb));
      for (int k = 0; k < 2; k++) {
        float th = k == 0 ? hits.x : hits.y;
        vec3 se;
        float tau;
        sheetLight((qo + qd * th).xy, se, tau);
        if (th < t0 || th > t1) continue;
        L += T * se * (tau > 1e-4 ? (1.0 - exp(-tau)) / tau : 1.0);
        T *= exp(-tau);
      }
    } else for (int i = 0; i < 128; i++) {
      if (float(i) >= uSteps) break;
      if (tSheet >= 0.0 && tSheet < t + dt) {
        vec3 se;
        float tau;
        insetSheet((qo + qd * tSheet).xy, se, tau);
        L += T * se * (tau > 1e-4 ? (1.0 - exp(-tau)) / tau : 1.0);
        T *= exp(-tau);
        tSheet = -1.0;
      }
      vec3 q = toLocal * (ro + rd * t - uCenter) / uRadius;
      vec3 e;
      float s;
      field(q, e, s);
      float a = exp(-s * ds);
      // Light emitted in this step, as much of it as gets out of the step (∫ e^(−σx) dx).
      L += T * e * (s > 1e-4 ? (1.0 - a) / s : ds);
      T *= a;
      if (T < 0.01) break;
      t += dt;
    }
    if (uShape == 2 || uStar > 0.5) {
      // The planetary nebula's central star: the hot white-dwarf core that lights the shell. It is
      // a point, so it is drawn from how close the ray passes to the centre, not by the steps.
      // (A photographed nebula has its stars removed, so it is drawn here too.)
      float miss = length(oc - rd * dot(oc, rd)) / uRadius;
      float core = uShape == 2 ? 0.01 : 0.004;
      L += T * vec3(0.85, 0.92, 1.0) * (exp(-pow(miss / core, 2.0)) * 2.0 + exp(-miss / (core * 2.5)) * 0.12);
    }
    // Tone curve that keeps the hue: bright cores roll off towards their own colour instead of
    // clipping to white, as a photograph's highlights do.
    L *= 1.3;
    float peak = max(max(L.r, L.g), L.b);
    if (peak > 1e-4) L *= (1.0 - exp(-peak)) / peak;
    // Premultiplied: the background is dimmed by the transmittance T.
    gl_FragColor = vec4(L * uOpacity, (1.0 - T) * uOpacity);
  }
`;

export interface NebulaVolumeSpec {
  center: [number, number, number];
  /** Radius of the volume (world units). */
  radius: number;
  shape: NebulaShape;
  seed: number;
  /** Photographed nebulae: the atlas, the picture's rectangle in it (texture space), and its axes
   * (right, up as seen from Earth; forward away from Earth). The picture spans the volume's width;
   * its stars are removed before use (starlessGas). */
  photo?: { atlas?: THREE.Texture; rect: [number, number, number, number]; hdUrl?: string; gain?: number; inset?: { url: string; rect: [number, number, number, number]; cover: [number, number, number, number, number, number] } };
  axes?: { right: [number, number, number]; up: [number, number, number]; forward: [number, number, number] };
  /** A dark cloud with a picture: drawn from the picture only when glowing gas lies behind it (the Horsehead). */
  backlitOnly?: boolean;
  /** Draw the central star (planetary nebulae). */
  centralStar?: boolean;
  /**
   * Draw the photograph as a thin sheet, gently warped in depth, instead of gas spread through the
   * volume: a sharp picture (Webb's) stays sharp from any side, where a ray through a thick layer
   * would blur it. 'shell': a hollow shell instead, its front and back each giving half the light
   * (Cassiopeia A). Its black sky is empty space, not dust.
   */
  sheet?: 'warped' | 'shell';
}

/** Gas brighter than this on average in the central disc of a dark cloud's picture: it is backlit. */
export const BACKLIT_GLOW = 0.1;

export class NebulaRaymarch {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private gas?: THREE.DataTexture;
  private inset?: THREE.DataTexture;
  private readonly spec: NebulaVolumeSpec;

  constructor(spec: NebulaVolumeSpec, steps: number) {
    this.spec = spec;
    // (A picture with no atlas tile, a Webb view, arrives only with the sharp one: setPhoto.)
    const picture = spec.photo?.atlas ? gasTexture(spec.photo.atlas, spec.photo.rect) : undefined;
    this.gas = picture && (!spec.backlitOnly || picture.glow >= BACKLIT_GLOW) ? picture.tex : (picture?.tex.dispose(), undefined);
    const rand = mulberry32(spec.seed);
    const ax = spec.axes ?? { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] };
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uNoise: { value: noise3D() },
        uPhoto: { value: this.gas ?? null },
        uHasPhoto: { value: this.gas ? 1 : 0 },
        uInset: { value: null },
        uInsetRect: { value: new THREE.Vector4(0, 0, 1, 1) },
        uInsetCover: { value: new THREE.Vector4(1, 0, 0, 1) },
        uInsetCoverC: { value: new THREE.Vector2(0.5, 0.5) },
        uHasInset: { value: 0 },
        uCenter: { value: new THREE.Vector3(...spec.center) },
        uRadius: { value: spec.radius },
        uAxes: { value: new THREE.Matrix3().set(ax.right[0], ax.up[0], ax.forward[0], ax.right[1], ax.up[1], ax.forward[1], ax.right[2], ax.up[2], ax.forward[2]) },
        // Without a usable picture, fall back to the type's own model.
        uShape: { value: SHAPE_ID[this.gas ? 'photo' : spec.shape === 'photo' ? 'hii' : spec.shape] },
        uSeed: { value: new THREE.Vector3(rand(), rand(), rand()) },
        uOpacity: { value: 0 },
        uSteps: { value: steps },
        uStar: { value: spec.centralStar ? 1 : 0 },
        uGain: { value: spec.photo?.gain ?? 1 },
        uSheet: { value: spec.sheet ? 1 : 0 },
        uShell: { value: spec.sheet === 'shell' ? 1 : 0 },
      },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.material);
    this.mesh.position.set(...spec.center);
    this.mesh.scale.setScalar(spec.radius);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3.5;
  }

  set opacity(v: number) {
    this.material.uniforms.uOpacity.value = v;
    this.mesh.visible = v > 0.002;
  }

  /** Swap in a sharper picture (the nebula's own 512-pixel image) once it has loaded. */
  setPhoto(image: THREE.Texture, rect: [number, number, number, number] = [0, 0, 1, 1]): void {
    const picture = gasTexture(image, rect);
    if (!picture) return;
    if (this.spec.backlitOnly && picture.glow < BACKLIT_GLOW) {
      picture.tex.dispose();
      return;
    }
    this.gas?.dispose();
    this.gas = picture.tex;
    const u = this.material.uniforms;
    u.uPhoto.value = picture.tex;
    u.uHasPhoto.value = 1;
    u.uShape.value = SHAPE_ID.photo;
  }

  /** Lay a sharper close-up into the photograph (its square in texture space), once it has loaded. */
  setInset(image: THREE.Texture, rect: [number, number, number, number], cover: [number, number, number, number, number, number]): void {
    if (!this.gas) return;
    const picture = gasTexture(image, [0, 0, 1, 1]);
    if (!picture) return;
    // No mipmaps: inside the raymarch loop the read position jumps between neighbouring pixels,
    // so the GPU would take the coarsest level and the close-up would lose all its detail.
    picture.tex.minFilter = THREE.LinearFilter;
    picture.tex.generateMipmaps = false;
    this.inset?.dispose();
    this.inset = picture.tex;
    const u = this.material.uniforms;
    u.uInset.value = picture.tex;
    (u.uInsetRect.value as THREE.Vector4).set(...rect);
    // Footprint: texture coordinates → (s, t) along its two half-axes, the inverse of [a b].
    const [cx, cy, ax, ay, bx, by] = cover;
    const det = ax * by - ay * bx;
    (u.uInsetCover.value as THREE.Vector4).set(by / det, -ay / det, -bx / det, ax / det); // mat2 columns
    (u.uInsetCoverC.value as THREE.Vector2).set(cx, cy);
    u.uHasInset.value = 1;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.gas?.dispose();
    this.inset?.dispose();
  }
}
