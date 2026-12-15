import { MILKY_WAY_SEED } from '../procgen/galaxy';
import { FlightPath, type Vec3 } from '../sim/flightPath';
import { webbCard, type WebbView } from '../sim/webbViews';
import { VideoRecorder } from '../ui/replay';
import { $, toast } from '../ui/dom';
import { sleep } from './shared';
import type { App } from '../app';

/**
 * The Webb flight: one unbroken camera shot through Webb's five nebula views on the Galaxy Map
 * (sim/webbViews.ts), in the order the data lists them, with a name card at each (sim/flightPath.ts
 * plans the shot). "Record" saves it as a video with the cards drawn in.
 *
 * Esc, a click on the map, or the Stop button ends it and hands the camera back.
 */
export class WebbFlightUI {
  private running = false;
  /** Seconds into the flight, and its plan. */
  private t = 0;
  private path?: FlightPath;
  private composite?: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
  /** The card on screen now, and how visible (0–1). */
  private card: { lines: ReturnType<typeof webbCard> | { title: string; subtitle: string; meta: string; fact: string }; alpha: number } | undefined;

  constructor(private readonly app: App) {}

  get active(): boolean {
    return this.running;
  }

  async start(record = false): Promise<void> {
    if (this.running) return this.stop();
    const app = this.app;
    if (record && !VideoRecorder.supported()) return void toast('Video recording is not supported in this browser.');
    if (!app.galaxyBuilt || app.galaxySeed !== MILKY_WAY_SEED || app.galaxyOrigin !== 'Milky Way') app.galaxyMapUI.buildGalaxy(MILKY_WAY_SEED);
    if (app.view !== 'galaxy') await app.switchView('galaxy');
    // The nebulae (and with them Webb's views) load in the background.
    for (let i = 0; i < 100 && !app.galaxyMapUI.webbStops.length; i++) await sleep(100);
    const stops = app.galaxyMapUI.webbStops;
    if (!stops.length) return void toast("Couldn't load Webb's pictures.");
    const nebulae = $<HTMLInputElement>('opt-real-nebulae');
    if (!nebulae.checked) {
      nebulae.checked = true;
      nebulae.dispatchEvent(new Event('change'));
    }
    const galaxy = app.galaxy;
    for (const s of stops) galaxy.prefetchPhoto(s.url);
    app.galaxyMapUI.selectTarget(-1);
    galaxy.pin(undefined);
    const cam = galaxy.camera.position, aim = galaxy.controls.target;
    const path = new FlightPath(
      stops.map((s) => ({ center: s.center, radius: s.radius })),
      galaxy.data.sol as Vec3,
      { position: [cam.x, cam.y, cam.z], target: [aim.x, aim.y, aim.z] },
    );
    this.running = true;
    galaxy.cinematic = true;
    document.body.classList.add('webb-flight');
    $('webb-flight-stop').classList.remove('hidden');
    if (record) {
      // A fixed size for the whole video (the map's own canvas changes with adaptive resolution).
      const canvas = document.createElement('canvas');
      const w = Math.min(1920, Math.round(app.canvas.clientWidth * Math.min(2, devicePixelRatio)) || app.canvas.width);
      canvas.width = w & ~1;
      canvas.height = Math.round((w * (app.canvas.clientHeight || app.canvas.height)) / (app.canvas.clientWidth || app.canvas.width)) & ~1;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        this.composite = { canvas, ctx };
        app.video.start(canvas);
      }
    }
    this.t = 0;
    this.path = path;
    galaxy.drive((dt, camera, target) => {
      if (!this.running) return false;
      const t = (this.t += Math.min(dt, 0.1));
      const f = path.at(t);
      camera.position.set(...f.position);
      target.set(...f.target);
      camera.lookAt(target);
      this.showCard(f.stop >= 0 ? stops[f.stop].view : undefined, f.stop >= 0 ? f.progress : t < path.legs[0] ? t / path.legs[0] : -1, f.stop < 0 && t < path.legs[0]);
      if (f.done) void this.finish();
      return !f.done;
    });
  }

  /** Jump to `t` seconds into the flight (skipping ahead; also how the headless checks look at it). */
  seek(t: number): void {
    this.t = Math.max(0, Math.min(t, this.path?.duration ?? 0));
  }

  /** The flight's length in seconds, once it has started. */
  get duration(): number {
    return this.path?.duration ?? 0;
  }

  /** The card for this moment: a view's name card while at it, the title card on the opening leg. */
  private showCard(view: WebbView | undefined, progress: number, opening: boolean): void {
    const fade = (u: number, a: number, b: number) => Math.max(0, Math.min(1, (u - a) / 0.06, (b - u) / 0.06));
    const lines = view
      ? webbCard(view)
      : opening
        ? { title: 'Webb flight', subtitle: 'Five nebulae seen by the James Webb Space Telescope, in one flight', meta: 'Real pictures at their real places in the Milky Way; their depth is a model', fact: '' }
        : undefined;
    const alpha = !lines ? 0 : view ? fade(progress, 0.06, 0.94) : fade(progress, 0.05, 0.75);
    this.card = lines && alpha > 0 ? { lines, alpha } : undefined;
    const el = $('webb-card');
    el.classList.toggle('hidden', !this.card);
    if (!this.card) return;
    el.style.opacity = String(alpha);
    if (el.dataset.title !== lines!.title) {
      el.dataset.title = lines!.title;
      $('webb-card-title').textContent = lines!.title;
      $('webb-card-subtitle').textContent = lines!.subtitle;
      $('webb-card-meta').textContent = lines!.meta;
      $('webb-card-fact').textContent = lines!.fact;
    }
  }

  /** After the map is drawn each frame: while recording, copy the frame and draw the card on it. */
  afterRender(): void {
    const c = this.composite;
    if (!c) return;
    const { canvas, ctx } = c;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.app.canvas, 0, 0, canvas.width, canvas.height);
    const card = this.card;
    if (card) drawCard(ctx, canvas.width, canvas.height, card.lines, card.alpha);
    const credit = $('nebula-credit');
    if (!credit.classList.contains('hidden') && credit.textContent) {
      const u = canvas.height / 900;
      ctx.globalAlpha = 0.75;
      ctx.font = `${Math.round(13 * u)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#dce4f5';
      ctx.fillText(credit.textContent, canvas.width / 2, canvas.height - 18 * u, canvas.width * 0.9);
      ctx.textAlign = 'left';
    }
  }

  private async finish(): Promise<void> {
    // Hold the last frame a moment, then hand the camera back.
    this.running = false;
    await sleep(1500);
    await this.end();
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    this.app.galaxy.drive(undefined);
    await this.end();
  }

  private async end(): Promise<void> {
    this.app.galaxy.cinematic = false;
    this.card = undefined;
    $('webb-card').classList.add('hidden');
    $('webb-flight-stop').classList.add('hidden');
    document.body.classList.remove('webb-flight');
    if (!this.composite) return;
    this.composite = undefined;
    if (!this.app.video.active) return;
    const blob = await this.app.video.stop();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astrarium-webb-flight.webm';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Video saved');
  }
}

/** A name card in the lower left, as drawn into a recorded frame (the DOM card isn't part of the canvas). */
function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, lines: { title: string; subtitle: string; meta: string; fact: string }, alpha: number): void {
  const u = h / 900;
  const x = 48 * u;
  let y = h - 150 * u;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 6 * u;
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(x, y - 44 * u, 4 * u, 112 * u);
  const tx = x + 16 * u;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(40 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillText(lines.title, tx, y, w * 0.8);
  y += 30 * u;
  ctx.font = `500 ${Math.round(19 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#e8ecf6';
  ctx.fillText(lines.subtitle, tx, y, w * 0.8);
  y += 26 * u;
  ctx.font = `${Math.round(14 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#ffd27a';
  ctx.fillText(lines.meta, tx, y, w * 0.85);
  ctx.restore();
}
