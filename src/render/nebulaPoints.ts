import * as THREE from 'three';
import type { NebulaVolumeSpec } from './nebulaRaymarch';
import { makePointCloud, SPREAD, type DepthModel, type PointCloud, type PointOptions, type ShapeFit } from './photoPoints';

/**
 * A photographed nebula up close, drawn as about a million glowing points (photoPoints.ts) where
 * the ray-marched volume (nebulaRaymarch.ts) draws gas spread through a sphere: each point keeps
 * the colour of its pixel in the photograph and sits at a depth set by the nebula's type, and the
 * picture's stars become points of their own in front of, inside and behind it. Face-on from
 * Earth's side it is the photograph; from anywhere else it has depth, and flying in you pass
 * between the points.
 *
 * Each point is a soft Gaussian spot about two picture pixels wide, so the points' light adds up
 * to the picture's; a point standing for several pixels (in faint gas, and on phones, with fewer
 * points) is that much wider and dimmer, so the cloud never looks grainier or brighter than the
 * picture. Its size on screen follows its distance: below 2 pixels it is drawn at 2, dimmer;
 * close by it stops at 24 pixels and fades out, so flying through it you pass soft points.
 *
 * The same interface as NebulaRaymarch: mesh, opacity, setPhoto, setInset, dispose; plus ready,
 * false until the first cloud is built (in a worker).
 */

/** A nebula volume drawn as points: its spec and its depth model. */
export type NebulaPointsSpec = NebulaVolumeSpec & { depth: DepthModel };

/** Pictures larger than this are read at this size (pixels across). */
const MAX_PIXELS = 1024;
/** A little brighter than the picture: seen in a dark scene, not on a lit screen. */
const BRIGHTNESS = 1.3;
/** A star's spot is this many picture pixels wide (a gas point's one). */
const STAR_WIDTH = 1.6;

let worker: Worker | null | undefined;
let nextId = 1;
const pending = new Map<number, { resolve: (c: PointCloud) => void; reject: (e: unknown) => void }>();

/** Build a point cloud in the worker (or here, if workers are unavailable). */
function build(pixels: Uint8ClampedArray, size: number, opts: PointOptions): Promise<PointCloud> {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./photoPointsWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; cloud: PointCloud }>) => {
        const job = pending.get(e.data.id);
        pending.delete(e.data.id);
        job?.resolve(e.data.cloud);
      };
      worker.onerror = (e) => {
        for (const job of pending.values()) job.reject(e);
        pending.clear();
      };
    } catch {
      worker = null;
    }
  }
  if (!worker) return Promise.resolve().then(() => makePointCloud(pixels, size, opts));
  const w = worker;
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, pixels: pixels.buffer, size, opts }, [pixels.buffer as ArrayBuffer]);
  });
}

/** A square of a picture (its rectangle in texture space, v up) as RGBA pixels, rows top-down. */
function readPixels(tex: THREE.Texture, rect: [number, number, number, number], max = MAX_PIXELS): { pixels: Uint8ClampedArray; size: number } | undefined {
  const image = tex.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image?.width) return undefined;
  const W = image.width, H = image.height;
  const src = Math.round(rect[2] * W);
  const size = Math.min(max, src);
  if (size < 4) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, Math.round(rect[0] * W), Math.round((1 - rect[1] - rect[3]) * H), src, src, 0, 0, size, size);
  return { pixels: ctx.getImageData(0, 0, size, size).data, size };
}

/** Mean colour (0–1 each) of a square of a picture. */
function meanColour(tex: THREE.Texture, rect: [number, number, number, number]): [number, number, number] {
  const px = readPixels(tex, rect, 64);
  const sum: [number, number, number] = [0, 0, 0];
  if (!px) return sum;
  for (let i = 0; i < px.size * px.size; i++) for (let c = 0; c < 3; c++) sum[c] += px.pixels[i * 4 + c] / 255 / (px.size * px.size);
  return sum;
}

const VERTEX = /* glsl */ `
  #ifdef GAS
  attribute vec4 aColor;
  #else
  attribute vec3 aColor;
  #endif
  uniform float uPointWorld;  // the width of one picture pixel's spot (world units)
  uniform float uScale;       // pixels per unit of size at unit distance
  uniform float uColorScale;
  uniform float uOpacity;
  uniform float uNear;        // points closer than this to the camera fade out (world units)
  uniform float uK;           // the spot's width in picture pixels (energy spread over uK²); gas: per point, in aColor.a
  // A close-up inside the picture takes its place there (see NebulaRaymarch's insetWeight).
  uniform float uCut;
  uniform vec4 uInsetRect;
  uniform vec4 uInsetCover;
  uniform vec2 uInsetCoverC;
  varying vec3 vColor;
  float insetWeight(vec2 xy) {
    vec2 iu = (xy * 0.5 + 0.5 - uInsetRect.xy) / uInsetRect.zw;
    vec2 st = mat2(uInsetCover.xy, uInsetCover.zw) * (iu - uInsetCoverC);
    float inFoot = min(1.0 - abs(st.x), 1.0 - abs(st.y));
    float inSquare = min(min(iu.x, 1.0 - iu.x), min(iu.y, 1.0 - iu.y));
    return smoothstep(0.0, 0.15, min(inFoot, inSquare));
  }
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    #ifdef GAS
    float k = 1.0 + aColor.a * (SPREAD - 1.0);
    #else
    float k = uK;
    #endif
    float s = uPointWorld * k * uScale / max(-mv.z, 1e-9);
    float drawn = clamp(s, 2.0, 24.0);
    // Smaller than 2 pixels: drawn at 2, dimmer, to keep its light. Close to the camera it is not
    // drawn bigger than 24 pixels, and fades out on the way to 96 (no blobs in your face).
    vec3 c = aColor.rgb * uColorScale * uOpacity * min(s * s / (drawn * drawn), 1.0) * (1.0 - smoothstep(24.0, 96.0, s)) / (k * k);
    // Inside the cloud: the gas right around the camera fades, so you see the nebula around you
    // rather than a wall of the nearest points.
    c *= smoothstep(0.2 * uNear, uNear, -mv.z);
    if (uCut > 0.5) c *= 1.0 - insetWeight(position.xy);
    if (mv.z > -1e-6 || max(c.r, max(c.g, c.b)) < 1e-4) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      drawn = 0.0;
    }
    vColor = c;
    gl_PointSize = drawn;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(d, d);
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(vColor * exp(-4.0 * r2), 1.0);
  }
`;

/** Width of a spot that spreads its light like one picture pixel of this width: ∫exp(−4r²) over the sprite = π w²/16. */
const SPOT = 4 / Math.sqrt(Math.PI);

export class NebulaPoints {
  readonly mesh = new THREE.Group();
  /** True once a cloud is showing. */
  ready = false;
  private readonly spec: NebulaPointsSpec;
  private readonly budget: number;
  private gas?: THREE.Points;
  private stars?: THREE.Points;
  private inset?: THREE.Points;
  private fit?: ShapeFit;
  private maxLight = 0;
  private hd?: { image: THREE.Texture; rect: [number, number, number, number] };
  private insetWanted?: { image: THREE.Texture; rect: [number, number, number, number]; cover: [number, number, number, number, number, number] };
  private generation = 0;
  private disposed = false;
  private fade = 0;
  private readonly centre: THREE.Vector3;

  constructor(spec: NebulaPointsSpec, budget: number) {
    this.spec = spec;
    this.budget = budget;
    this.centre = new THREE.Vector3(...spec.center);
    const ax = spec.axes ?? { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] };
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix
      .makeBasis(new THREE.Vector3(...ax.right), new THREE.Vector3(...ax.up), new THREE.Vector3(...ax.forward))
      .scale(new THREE.Vector3(spec.radius, spec.radius, spec.radius))
      .setPosition(...spec.center);
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mesh.renderOrder = 3.5;
    this.mesh.visible = false;
    // The atlas tile first (a quarter of the points), until the nebula's own picture arrives.
    if (spec.photo?.atlas) this.load(spec.photo.atlas, spec.photo.rect, Math.round(budget / 4), false);
  }

  set opacity(v: number) {
    this.fade = v;
    for (const p of [this.gas, this.stars, this.inset]) if (p) (p.material as THREE.ShaderMaterial).uniforms.uOpacity.value = v;
    this.mesh.visible = v > 0.002 && this.ready;
  }

  /** Rebuild from the nebula's own sharp picture once it has loaded. */
  setPhoto(image: THREE.Texture, rect: [number, number, number, number] = [0, 0, 1, 1]): void {
    this.load(image, rect, this.budget, true);
  }

  /** A sharper close-up inside the picture (the Pillars of Creation in the Eagle): its square in texture space and the telescope's footprint. */
  setInset(image: THREE.Texture, rect: [number, number, number, number], cover: [number, number, number, number, number, number]): void {
    this.insetWanted = { image, rect, cover };
    if (this.hd) this.loadInset();
  }

  private load(image: THREE.Texture, rect: [number, number, number, number], budget: number, hd: boolean): void {
    const px = readPixels(image, rect);
    if (!px) return;
    const gen = ++this.generation;
    const opts: PointOptions = { model: this.spec.depth, budget, seed: this.spec.seed, centralStar: this.spec.centralStar, maxStars: hd ? 4000 : 1000 };
    build(px.pixels, px.size, opts)
      .then((cloud) => {
        if (this.disposed || gen !== this.generation) return;
        this.fit = cloud.fit;
        this.maxLight = cloud.maxLight;
        this.hd = hd ? { image, rect } : undefined;
        this.replace('gas', this.points(cloud.positions, cloud.colors, 4, cloud.colorScale, cloud.pixel, 1, true));
        this.replace('stars', cloud.stars.count ? this.points(cloud.stars.positions, cloud.stars.colors, 3, 1, cloud.pixel, STAR_WIDTH, false) : undefined);
        this.ready = true;
        this.opacity = this.fade;
        if (hd && this.insetWanted) this.loadInset();
      })
      .catch(() => undefined);
  }

  private loadInset(): void {
    const want = this.insetWanted;
    if (!want || !this.fit || !this.hd) return;
    const px = readPixels(want.image, [0, 0, 1, 1]);
    if (!px) return;
    // As bright, and in the same colours on average, as the photograph over the same square (the
    // two were taken in different filters and processed differently), so it doesn't show as a patch.
    const [ru, rv, rw, rh] = want.rect, [pu, pv, pw, ph] = this.hd.rect;
    const parent = meanColour(this.hd.image, [pu + ru * pw, pv + rv * ph, rw * pw, rh * ph]);
    const own = meanColour(want.image, [0, 0, 1, 1]);
    const gain = parent.map((c, k) => (own[k] > 0.01 ? Math.min(3, Math.max(0.3, c / own[k])) : 1)) as [number, number, number];
    const gen = this.generation;
    // The same seed as the photograph's: the same warp of the layer, so the two meet in depth.
    build(px.pixels, px.size, { model: this.spec.depth, budget: Math.round(this.budget * 0.3), seed: this.spec.seed, frame: { rect: want.rect, cover: want.cover }, fit: this.fit, gain, maxLight: this.maxLight })
      .then((cloud) => {
        if (this.disposed || gen !== this.generation || !this.gas) return;
        this.replace('inset', this.points(cloud.positions, cloud.colors, 4, cloud.colorScale, cloud.pixel, 1, true));
        const u = (this.gas.material as THREE.ShaderMaterial).uniforms;
        const [cx, cy, ax, ay, bx, by] = want.cover;
        const det = ax * by - ay * bx;
        u.uCut.value = 1;
        (u.uInsetRect.value as THREE.Vector4).set(...want.rect);
        (u.uInsetCover.value as THREE.Vector4).set(by / det, -ay / det, -bx / det, ax / det);
        (u.uInsetCoverC.value as THREE.Vector2).set(cx, cy);
        this.opacity = this.fade;
      })
      .catch(() => undefined);
  }

  private replace(which: 'gas' | 'stars' | 'inset', next: THREE.Points | undefined): void {
    const old = this[which];
    if (old) {
      this.mesh.remove(old);
      old.geometry.dispose();
      (old.material as THREE.Material).dispose();
    }
    this[which] = next;
    if (next) this.mesh.add(next);
  }

  private points(positions: Float32Array, colors: Uint8Array | Float32Array, itemSize: number, colorScale: number, pixel: number, k: number, gas: boolean): THREE.Points {
    const geometry = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(positions, 3);
    const col = new THREE.BufferAttribute(colors, itemSize, colors instanceof Uint8Array);
    // Once on the GPU the arrays aren't needed here (the points are never picked or culled).
    for (const a of [pos, col]) a.onUpload(() => ((a as unknown as { array: null }).array = null));
    geometry.setAttribute('position', pos);
    geometry.setAttribute('aColor', col);
    // Set here, so nothing computes it from the (freed) arrays: local coordinates stay within ±5.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      defines: gas ? { GAS: '', SPREAD: SPREAD.toFixed(1) } : {},
      uniforms: {
        uPointWorld: { value: SPOT * pixel * this.spec.radius },
        uScale: { value: 1000 },
        uColorScale: { value: colorScale * BRIGHTNESS * (gas ? (this.spec.photo?.gain ?? 1) : 1) },
        uOpacity: { value: this.fade },
        uK: { value: k },
        uNear: { value: 0.25 * this.spec.radius },
        uCut: { value: 0 },
        uInsetRect: { value: new THREE.Vector4(0, 0, 1, 1) },
        uInsetCover: { value: new THREE.Vector4(1, 0, 0, 1) },
        uInsetCoverC: { value: new THREE.Vector2(0.5, 0.5) },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.raycast = () => undefined;
    points.renderOrder = 3.5;
    const size = new THREE.Vector2();
    points.onBeforeRender = (renderer, _scene, camera) => {
      const target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.getDrawingBufferSize(size).y;
      material.uniforms.uScale.value = (camera.projectionMatrix.elements[5] * height) / 2;
      // From inside, every line of sight runs along the gas instead of across it, and the light
      // piles up (and a phone's fewer points show as grain): dim it from 1.6 radii in, to 30%.
      const inside = camera.position.distanceTo(this.centre) / this.spec.radius;
      material.uniforms.uOpacity.value = this.fade * (0.3 + 0.7 * THREE.MathUtils.smoothstep(inside, 0.3, 1.6));
    };
    return points;
  }

  dispose(): void {
    this.disposed = true;
    this.replace('gas', undefined);
    this.replace('stars', undefined);
    this.replace('inset', undefined);
  }
}
