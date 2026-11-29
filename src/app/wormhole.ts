import * as THREE from 'three';
import { displayName } from '../sim/galaxies';
import { INTERSTELLAR, type WormholeShape } from '../sim/wormhole';
import { loadBrightStars } from '../sim/stars';
import { createRealSky } from '../render/starfield';
import { frameRotation, homeSkyScene, WormholeView } from '../render/wormholeView';
import { $, toast } from '../ui/dom';
import type { App } from '../app';

const DEG = Math.PI / 180;
/** Ecliptic longitude and latitude (degrees) → the star scene's frame (x, z, −y; sim/stars.ts). */
function ecliptic(lon: number, lat: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG));
}
/** The Galactic Centre (RA 266.40°, Dec −28.94°) and north Galactic pole, in ecliptic coordinates. */
const GALACTIC_CENTRE = ecliptic(266.84, -5.54);
const GALACTIC_POLE = ecliptic(180.02, 29.81);

/** The far end of ℓ on the slider (units of the throat radius). */
const L_MAX = 40;
/** Slider (−100…100) ↔ ℓ: finer steps near the throat. */
const toL = (v: number) => Math.sign(v) * L_MAX * (v / 100) ** 2;
const toSlider = (l: number) => Math.sign(l) * 100 * Math.sqrt(Math.abs(l) / L_MAX);

/**
 * A wormhole from the Solar System to any galaxy in the Universe tab (sim/wormhole.ts,
 * render/wormholeView.ts). Our side shows our own sky; the far side, the Universe map's sky as
 * seen from beside the galaxy. You fly along its axis, through the throat and out, then step out
 * into the Universe tab there.
 */
export class WormholeUI {
  active = false;
  readonly view = new WormholeView();
  private l = 8;
  private yaw = 0;
  private pitch = 0;
  private shape: WormholeShape = { ...INTERSTELLAR };
  private home?: { target: THREE.WebGLCubeRenderTarget; rot: THREE.Matrix3 };
  private dest?: { target: THREE.WebGLCubeRenderTarget; rot: THREE.Matrix3; index: number; name: string; at: THREE.Vector3; toward: THREE.Vector3 };
  private worker?: Worker;
  private requested?: { l: number; shape: string };
  private busy = false;
  private flight?: { from: number; to: number; t: number; seconds: number };
  private drag?: { x: number; y: number; id: number };
  private wired = false;

  constructor(private readonly app: App) {}

  /** Open a wormhole to the galaxy at `index` in the Universe tab. */
  async open(index: number): Promise<void> {
    const g = this.app.cosmos.local[index];
    if (!g || this.app.transitioning) return;
    this.app.transitioning = true;
    try {
      this.wire();
      await this.app.fade(true);
      if (!this.home) {
        const stars = await loadBrightStars();
        const sky = createRealSky(stars);
        // A little larger and brighter than in the Sandbox: they are seen through a lens of a few pixels.
        sky.traverse((o) => {
          if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).size *= 1.5;
        });
        const scene = homeSkyScene(sky, GALACTIC_CENTRE, GALACTIC_POLE);
        const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
        const cube = new THREE.CubeCamera(0.01, 10, target);
        cube.update(this.app.renderer, scene);
        // Behind the wormhole, seen from our side: the Milky Way's centre.
        this.home = { target, rot: frameRotation(GALACTIC_CENTRE.clone().negate()) };
      }
      // The far mouth: beside the galaxy, on our side of it, looking at it.
      const pos = this.app.cosmos.position(index);
      const vd = this.app.cosmos.viewDistance(index);
      const at = pos.length() > 1e-6 ? pos.clone().addScaledVector(pos.clone().normalize(), -vd * 0.8) : pos.clone().add(new THREE.Vector3(0.3, 0.8, 0.5).normalize().multiplyScalar(vd * 1.5));
      this.dest?.target.dispose();
      const target = this.app.cosmos.captureSky(this.app.renderer, at, pos, this.cubeSize);
      this.dest = { target, rot: frameRotation(pos.clone().sub(at)), index, name: displayName(g), at, toward: pos };
      this.l = 8;
      this.yaw = 0;
      this.pitch = 0;
      this.flight = undefined;
      this.requested = undefined;
      this.active = true;
      this.app.cosmos.controls.enabled = false;
      this.app.cosmosUI.selectCosmos(-1);
      $('wormhole-title').textContent = `Wormhole to ${this.dest.name}`;
      $<HTMLInputElement>('wormhole-pos').value = String(toSlider(this.l));
      this.updatePanel();
      $('wormhole-panel').classList.remove('hidden');
      // Wait for the first ray table before fading in.
      this.requestTable(true);
      for (let i = 0; i < 100 && !this.view.ready; i++) await new Promise((r) => setTimeout(r, 30));
      await this.app.fade(false);
      toast(`A wormhole to ${this.dest.name}: drag to look around, then fly through`);
    } finally {
      this.app.transitioning = false;
    }
  }

  /** Leave the wormhole view, back to the Universe map as it was. */
  close(): void {
    $('wormhole-panel').classList.add('hidden');
    if (!this.active) return;
    this.active = false;
    this.flight = undefined;
    this.app.cosmos.controls.enabled = this.app.view === 'cosmos';
  }

  /** Out of the far mouth into the Universe tab, beside the galaxy. */
  async stepOut(): Promise<void> {
    const d = this.dest;
    if (!d || this.l > 0) return;
    await this.app.fade(true);
    this.close();
    this.app.cosmos.placeCamera(d.at, d.toward);
    this.app.cosmosUI.selectCosmos(d.index);
    await this.app.fade(false);
    toast(`You came out beside ${d.name}`);
  }

  /** Fly along the axis to the other side (or back home if already through). */
  flyThrough(): void {
    if (!this.active) return;
    const to = this.l > 0 ? -8 : 8;
    this.flight = { from: this.l, to, t: 0, seconds: 9 };
    // Face the throat.
    this.yaw = 0;
    this.pitch = 0;
  }

  /** Every frame while open: move, ask for new ray tables, aim the camera. */
  tick(dt: number): void {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.seconds);
      const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - (-2 * f.t + 2) ** 2 / 2;
      this.setL(f.from + (f.to - f.from) * e);
      $<HTMLInputElement>('wormhole-pos').value = String(toSlider(this.l));
      if (f.t >= 1) this.flight = undefined;
    }
    this.requestTable();
    const near = this.l >= 0 ? this.home : this.dest;
    const far = this.l >= 0 ? this.dest : this.home;
    if (near && far) this.view.setSkies(near.target.texture, near.rot, far.target.texture, far.rot);
    this.view.aim(this.yaw, this.pitch, this.app.width / Math.max(1, this.app.height));
  }

  render(): void {
    if (this.view.ready) this.app.renderer.render(this.view.scene, this.view.camera);
    else this.app.renderer.clear();
  }

  /** Move to ℓ; crossing the throat turns the camera half around, so forward stays forward. */
  private setL(l: number): void {
    if (Math.sign(l) !== Math.sign(this.l) && l !== 0 && this.l !== 0) this.yaw += Math.PI;
    this.l = l === 0 ? (this.l > 0 ? -1e-4 : 1e-4) : l;
    this.updatePanel();
  }

  private updatePanel(): void {
    const through = this.l < 0;
    const d = Math.abs(this.l);
    const where = d <= this.shape.a + 0.01 ? 'in the throat' : `${d.toFixed(d < 2 ? 2 : 1)} throat radii from the throat, on ${through ? `the far side (${this.dest?.name ?? ''})` : 'our side'}`;
    $('wormhole-where').textContent = where;
    $('wormhole-out').classList.toggle('hidden', !through);
    $('wormhole-fly').textContent = through ? '← Fly back home' : 'Fly through →';
  }

  private get cubeSize(): number {
    return this.app.quality === 'low' ? 512 : 1024;
  }

  /** Ask the worker for the table at the current ℓ, unless it is busy or nothing changed. */
  private requestTable(force = false): void {
    const shape = `${this.shape.a},${this.shape.M}`;
    const r = this.requested;
    const same = r && r.shape === shape && Math.abs(Math.abs(r.l) - Math.abs(this.l)) <= 0.002 * Math.max(0.05, Math.abs(this.l));
    if ((this.busy && !force) || (same && !force)) return;
    this.worker ??= this.startWorker();
    this.busy = true;
    this.requested = { l: Math.abs(this.l), shape };
    this.worker.postMessage({ id: 0, l: Math.abs(this.l), shape: this.shape, n: this.app.quality === 'low' ? 512 : 1024 });
  }

  private startWorker(): Worker {
    const w = new Worker(new URL('../sim/wormholeWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ table: Float32Array }>) => {
      this.busy = false;
      this.view.setTable(e.data.table);
    };
    return w;
  }

  /** The panel's controls and dragging to look around (once; also called at start-up by app/input.ts). */
  wire(): void {
    if (this.wired) return;
    this.wired = true;
    $('wormhole-close').addEventListener('click', () => this.close());
    $('wormhole-fly').addEventListener('click', () => this.flyThrough());
    $('wormhole-out').addEventListener('click', () => void this.stepOut());
    $<HTMLInputElement>('wormhole-pos').addEventListener('input', (e) => {
      this.flight = undefined;
      this.setL(toL(Number((e.target as HTMLInputElement).value)));
    });
    $<HTMLInputElement>('wormhole-lens').addEventListener('input', (e) => {
      this.shape.M = Number((e.target as HTMLInputElement).value) / 100;
    });
    $<HTMLInputElement>('wormhole-length').addEventListener('input', (e) => {
      this.shape.a = 0.005 + (Number((e.target as HTMLInputElement).value) / 100) * 3;
    });
    const canvas = this.app.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.active) this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.active || !this.drag || e.pointerId !== this.drag.id) return;
      this.yaw += (e.clientX - this.drag.x) * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - this.drag.y) * 0.004, -1.5, 1.5);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    window.addEventListener('pointerup', () => (this.drag = undefined));
    canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      // Closer or further on this side; only the slider and "Fly through" cross the throat.
      const l = this.l * Math.exp(e.deltaY * 0.001);
      this.flight = undefined;
      this.setL(Math.sign(this.l) * THREE.MathUtils.clamp(Math.abs(l), this.shape.a + 0.02, L_MAX));
      $<HTMLInputElement>('wormhole-pos').value = String(toSlider(this.l));
    }, { passive: true });
  }
}
