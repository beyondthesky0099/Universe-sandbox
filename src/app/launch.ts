import * as THREE from 'three';
import type { Body } from '../sim/body';
import { describeImpact, formatEnergy, LAUNCHABLES, planLaunch, type LaunchFrom, type LaunchPlan, type LaunchProjectile } from '../sim/launch';
import { $, escapeHtml, toast } from '../ui/dom';
import type { App } from '../app';

/** Most bodies offered as copies (the heaviest first). */
const MAX_COPIES = 40;

/** What was launched, waiting for its impact. */
interface Pending {
  name: string;
  target: string;
  plan: LaunchPlan;
  mass: number;
  targetBody: { name: string; kind: Body['kind']; mass: number };
}

/**
 * "🎯 Launch something at …" in the body panel: pick an impactor, a kind of body or a copy of one
 * in the scene, its speed, the side it comes from, the aim and the lead time. The course is
 * planned by sim/launch.ts (a ghost simulation, corrected until it hits where it was aimed),
 * shown dashed, and flown by the real simulation, which then reports the impact.
 */
export class LaunchUI {
  private targetId?: number;
  /** The target's parent the direction labels were written for ('' for none). */
  private parentKey?: string;
  private plan?: LaunchPlan;
  private planFor?: number;
  private dirty = true;
  private lastPlan = 0;
  private pending?: Pending;
  private planTime = NaN;
  private previewShown = false;

  constructor(private readonly app: App) {}

  bind(): void {
    const panel = $<HTMLDetailsElement>('launch-panel');
    panel.addEventListener('toggle', () => {
      if (panel.open) {
        this.fillWhat();
        this.dirty = true;
      } else {
        this.app.system.hideSpawnPreview();
      }
    });
    for (const id of ['launch-what', 'launch-from', 'launch-aim', 'launch-lead', 'launch-real']) $(id).addEventListener('change', () => this.changed(id));
    $('launch-speed').addEventListener('input', () => this.changed('launch-speed'));
    $('btn-launch').addEventListener('click', () => this.launch());
    this.showSpeed();
  }

  /** The body panel shows this body: the panel follows it (closed again for a new target). */
  showFor(body: Body): void {
    const panel = $<HTMLDetailsElement>('launch-panel');
    // Galaxy-scale scenes (kpc, Myr) have no use for km/s impacts.
    const usable = this.app.sim.units === 'au-yr' && body.tag !== 'ship';
    panel.classList.toggle('hidden', !usable);
    if (!usable) return;
    if (body.id !== this.targetId) {
      this.targetId = body.id;
      this.plan = undefined;
      this.dirty = true;
      $('launch-target').textContent = body.name;
      if (panel.open) this.fillWhat();
    }
    // A body alone in space has no orbit to be ahead of or outside: name the directions plainly
    // (and again if it gains or changes a parent, say a Sun placed next to it).
    const parent = this.app.sim.parentOf(body);
    const key = parent ? parent.name : '';
    if (key !== this.parentKey) {
      this.parentKey = key;
      const labels: Record<string, string> = parent
        ? { ahead: 'Head-on (against its orbit)', behind: 'From behind (catching it up)', parent: `From ${parent.name}'s side`, outside: 'From outside its orbit' }
        : { ahead: 'From the +x side', behind: 'From the −x side', parent: 'From the +z side', outside: 'From the −z side' };
      for (const [value, text] of Object.entries(labels)) $<HTMLSelectElement>('launch-from').querySelector(`option[value="${value}"]`)!.textContent = text;
    }
  }

  private changed(id: string): void {
    if (id === 'launch-what') {
      const pick = this.projectileChoice();
      $('launch-real-row').classList.toggle('hidden', !pick.copyOf);
      if (pick.speedKms) this.setSpeed(pick.speedKms);
    }
    if (id === 'launch-speed') this.showSpeed();
    this.dirty = true;
  }

  private speedKms(): number {
    return Math.pow(10, Number($<HTMLInputElement>('launch-speed').value));
  }

  private setSpeed(kms: number): void {
    $<HTMLInputElement>('launch-speed').value = String(Math.log10(kms));
    this.showSpeed();
  }

  private showSpeed(): void {
    const v = this.speedKms();
    $('launch-speed-out').textContent = `${v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')} km/s`;
  }

  /** The "What" list: impactors and kinds, then copies of the scene's bodies. */
  private fillWhat(): void {
    const select = $<HTMLSelectElement>('launch-what');
    const keep = select.value;
    const target = this.target();
    const groups = new Map<string, string[]>();
    for (const l of LAUNCHABLES) {
      const list = groups.get(l.group) ?? [];
      list.push(`<option value="type:${l.id}">${escapeHtml(l.label)}</option>`);
      groups.set(l.group, list);
    }
    const copies = this.app.sim.bodies
      .filter((b) => b !== target && b.tag !== 'ship' && b.tag !== 'probe')
      .sort((a, b) => b.mass - a.mass)
      .slice(0, MAX_COPIES)
      .map((b) => `<option value="body:${b.id}">${escapeHtml(b.name)}</option>`);
    select.innerHTML = [...groups].map(([g, opts]) => `<optgroup label="${escapeHtml(g)}">${opts.join('')}</optgroup>`).join('') + (copies.length ? `<optgroup label="From this scene">${copies.join('')}</optgroup>` : '');
    if ([...select.options].some((o) => o.value === keep)) select.value = keep;
    else select.value = 'type:chicxulub';
    $('launch-real-row').classList.toggle('hidden', !this.projectileChoice().copyOf);
  }

  private target(): Body | undefined {
    return this.targetId !== undefined ? this.app.sim.getBody(this.targetId) : undefined;
  }

  /** The chosen projectile, and the body it copies (if any). */
  private projectileChoice(): { projectile?: LaunchProjectile; copyOf?: Body; speedKms?: number } {
    const value = $<HTMLSelectElement>('launch-what').value;
    const sim = this.app.sim;
    if (value.startsWith('body:')) {
      const b = sim.getBody(Number(value.slice(5)));
      if (!b) return {};
      return {
        copyOf: b,
        projectile: { name: b.name, kind: b.kind, mass: b.mass, radius: b.radius, tag: b.tag === 'comet' ? 'comet' : undefined, color: b.color, age: b.age, spin: b.spin, metallicity: b.metallicity },
      };
    }
    const l = LAUNCHABLES.find((x) => `type:${x.id}` === value) ?? LAUNCHABLES[0];
    const name = l.label.replace(/ \(.*\)$/, '').replace(/, .*$/, '');
    return { speedKms: l.speedKms, projectile: { name, kind: l.kind, mass: l.mass, radius: sim.bodyRadius(l.kind, l.mass), tag: l.tag } };
  }

  private leadYears(): number {
    const v = $<HTMLSelectElement>('launch-lead').value;
    const days = v.endsWith('h') ? Number(v.slice(0, -1)) / 24 : Number(v);
    return days / 365.25;
  }

  private makePlan(): LaunchPlan | undefined {
    const target = this.target();
    const { projectile, copyOf } = this.projectileChoice();
    if (!target || !projectile) return undefined;
    const real = !!copyOf && $<HTMLInputElement>('launch-real').checked;
    return planLaunch(this.app.sim, target, projectile, {
      speedKms: this.speedKms(),
      from: $<HTMLSelectElement>('launch-from').value as LaunchFrom,
      aim: Number($<HTMLSelectElement>('launch-aim').value),
      leadYears: this.leadYears(),
      movingId: real ? copyOf!.id : undefined,
    });
  }

  /** Every frame: replan when something changed (or every second, as the scene moves) and draw the course. */
  update(now: number): void {
    const panel = $<HTMLDetailsElement>('launch-panel');
    const target = this.target();
    const showing = !!target && panel.open && !panel.classList.contains('hidden') && !$('body-panel').classList.contains('hidden') && this.app.system.selectedId === target.id;
    if (!showing || this.app.view !== 'system' || this.app.spawnDrag) {
      if (this.previewShown && !this.app.spawnDrag) this.app.system.hideSpawnPreview();
      this.previewShown = false;
      return;
    }
    // Replan when something changed, or once a second while time runs (the bodies move on).
    if (this.dirty || this.planFor !== target.id || (now - this.lastPlan > 1000 && this.app.sim.time !== this.planTime)) {
      this.dirty = false;
      this.lastPlan = now;
      this.planTime = this.app.sim.time;
      this.planFor = target.id;
      this.plan = this.makePlan();
      $('launch-plan').innerHTML = this.plan ? this.describePlan(this.plan) : '';
    }
    const plan = this.plan;
    if (!plan || plan.relPath.length < 6) return;
    // The course relative to the target, drawn where the target is now.
    const path = new Float32Array(plan.relPath.length);
    for (let i = 0; i < path.length; i += 3) {
      path[i] = plan.relPath[i] + target.x;
      path[i + 1] = plan.relPath[i + 1] + target.y;
      path[i + 2] = plan.relPath[i + 2] + target.z;
    }
    const start = new THREE.Vector3(path[0], path[1], path[2]);
    const rel = new THREE.Vector3(plan.init.vx - target.vx, plan.init.vy - target.vy, plan.init.vz - target.vz);
    const dist = Math.hypot(plan.relPath[0], plan.relPath[1], plan.relPath[2]);
    this.app.system.showSpawnPreview(start, plan.init.radius ?? 0, rel, (0.25 * dist) / Math.max(rel.length(), 1e-9), path);
    this.previewShown = true;
  }

  private describePlan(p: LaunchPlan): string {
    const target = this.target();
    const name = target ? escapeHtml(target.name) : 'it';
    const when = formatDuration(p.arrivalYears);
    const blocked = p.blockedBy ? ` <b>Careful:</b> ${escapeHtml(p.blockedBy)} is in the way first.` : '';
    if (p.torn === 'target') return `💥 ${name} is torn apart by its tides in ${when}, before they touch.${blocked}`;
    if (p.torn === 'projectile') return `💥 Torn apart by ${name}'s tides in ${when}, before it reaches the surface.${blocked}`;
    if (p.hit) {
      const { projectile } = this.projectileChoice();
      const energy = projectile && target ? `: ${formatEnergy(p.megatons)}, ${describeImpact(p.megatons, target)}` : '';
      return `🎯 Hits ${name} in ${when} at ${p.impactSpeedKms.toFixed(1)} km/s${energy}.${blocked}`;
    }
    const surface = Math.max(0, p.closest - p.contact) * 149597870.7;
    // An asteroid meets a planet at its real size: a near miss can pass inside the enlarged drawing.
    const inside = target && !this.app.sim.trueScale && p.closest < target.radius ? ` That is inside ${name}'s enlarged drawing: tick <b>Real sizes</b> (Physics) to see it pass.` : '';
    return `Misses ${name} by ${formatKm(surface)} (closest in ${when}, at ${p.impactSpeedKms.toFixed(1)} km/s).${inside}${blocked}`;
  }

  private launch(): void {
    if (this.app.learningUI.blockedInChallenge('Launching')) return;
    const target = this.target();
    const { projectile, copyOf } = this.projectileChoice();
    if (!target || !projectile) return;
    const real = !!copyOf && $<HTMLInputElement>('launch-real').checked;
    // Plan again from this very moment.
    const plan = this.makePlan();
    if (!plan) return;
    const sim = this.app.sim;
    let name = projectile.name;
    if (!real) {
      // A copy or a second impactor gets a name of its own.
      const taken = new Set(sim.bodies.map((b) => b.name));
      const base = copyOf ? `${name} (copy)` : name;
      name = base;
      for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    }
    const s = plan.init;
    this.app.mutate(`launching ${real ? 'the real ' : ''}${name} at ${target.name}`, () => {
      if (real && copyOf) {
        const b = sim.getBody(copyOf.id);
        if (!b) return;
        Object.assign(b, { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
      } else {
        sim.addBody({ ...s, name });
      }
    });
    this.pending = { name, target: target.name, plan, mass: projectile.mass, targetBody: { name: target.name, kind: target.kind, mass: target.mass } };
    // Watch from the target, far enough back to see it coming, at a speed that brings it in ~12 s.
    const dist = Math.hypot(plan.relPath[0], plan.relPath[1], plan.relPath[2]);
    this.app.system.follow(target.id, Math.max(dist * 1.6, target.radius * 8));
    if (plan.arrivalYears > 0) this.app.setTimeScale(plan.arrivalYears / 12);
    this.dirty = true;
    // The scene changed: offer what is there now (a real body launched is no longer "From this scene" as it was).
    if ($<HTMLDetailsElement>('launch-panel').open) this.fillWhat();
    toast(`🚀 ${name} launched at ${target.name}: ${plan.hit ? `impact in ${formatDuration(plan.arrivalYears)}` : plan.torn ? `tidal disruption in ${formatDuration(plan.arrivalYears)}` : `closest approach in ${formatDuration(plan.arrivalYears)}`}`);
  }

  /** Bodies merged, shattered or were torn apart: refresh the list and the plan. */
  private afterImpact(): void {
    if ($<HTMLDetailsElement>('launch-panel').open) this.fillWhat();
    this.dirty = true;
  }

  private report(text: string): void {
    const el = $('launch-report');
    el.textContent = text;
    el.classList.remove('hidden');
  }

  /** The simulation's events: report the impact of what was launched. */
  onEvents(events: { type: string; message: string }[]): void {
    const p = this.pending;
    if (!p) return;
    for (const e of events) {
      if (!e.message.includes(p.name)) continue;
      if (e.type === 'merge' || e.type === 'shatter') {
        const hitTarget = e.message.includes(p.target);
        const energy = hitTarget && p.plan.hit ? ` It struck at about ${p.plan.impactSpeedKms.toFixed(1)} km/s with ${formatEnergy(p.plan.megatons)}, ${describeImpact(p.plan.megatons, p.targetBody)}.` : '';
        // The planned figure is worked out at the moment of contact; the step that caught the hit
        // measures a little differently, so say one number, not two.
        const message = energy ? e.message.replace(/: [^:]*megatons of TNT$/, '') : e.message;
        const what = /[.!?]$/.test(message) ? message : `${message}.`;
        toast(`${what}${energy}`, 'collapse', hitTarget ? `💥 Impact on ${p.target}` : '💥 Impact');
        this.report(`Last launch: ${what}${energy}`);
        this.pending = undefined;
        this.afterImpact();
        return;
      }
      if (e.type === 'disrupt') {
        this.report(`Last launch: ${e.message}`);
        this.pending = undefined;
        this.afterImpact();
        return;
      }
    }
  }
}

export function formatDuration(years: number): string {
  const hours = years * 365.25 * 24;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`;
  if (hours < 48) return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 400) return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
  return `${(days / 365.25).toFixed(1)} years`;
}

export function formatKm(km: number): string {
  if (km < 1e6) return `${Math.round(km).toLocaleString('en-US')} km`;
  return `${(km / 1e6).toFixed(km < 1e7 ? 1 : 0)} million km`;
}
