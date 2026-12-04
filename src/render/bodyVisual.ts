import * as THREE from 'three';
import { orbitPath } from '../sim/orbits';
import { aimSun, atmosphereFor, insideAware, scatteringMaterial, shellScale } from './atmosphere';
import { auroraActivity, auroraFor, auroraMesh, updateAurora } from './aurora';
import { accretionDiskMesh, blackHoleView, diskAxis, updateAccretionDisk } from './accretionDisk';
import { drawnShadowRadius, horizonRadius, SHADOW_RADIUS_SCHWARZSCHILD } from '../sim/kerr';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Body, BodyKind } from '../sim/body';
import type { Climate } from '../sim/climate';
import { EARTH_MASS } from '../sim/units';
import { makePlanetTextures, realRingTexture, seedFromName } from './planetTextures';
import { mulberry32 } from '../procgen/rng';
import { glowTexture } from './textures';
import { NeutronStarVisual } from './neutronStar';
import { AgnVisual } from './agn';
import { MassTransferVisual, rocheEllipsoid } from './massTransfer';
import { transferForAccretor, transferForDonor } from '../sim/massTransfer';
import { agnFor, DISC_TILT } from '../sim/agn';
import { coronaMesh, StarSurface, starLook } from './starSurface';
import { hookPlanet, hookRings, oceanRoughness, shadowUniforms, type ShadowUniforms } from './planetLighting';
import { starTemperature } from '../sim/color';
import { getSolarData, poleScene, REAL_COLORS, realBaseName } from '../sim/solarSystemData';

const SPHERE = new THREE.SphereGeometry(1, 64, 32);
const SPHERE_LOW = new THREE.SphereGeometry(1, 24, 12);
const RINGS = new THREE.RingGeometry(1.35, 2.5, 128, 1);
const PROBE = new THREE.OctahedronGeometry(1, 0);

/** Minimum on-screen radius (px) so tiny bodies stay visible when zoomed out. */
const MIN_PIXEL_RADIUS = 2.2;
/** On-screen radius (px) above which a planet gets full procedural textures. */
export const DETAIL_PIXEL_RADIUS = 7;

const ATMOSPHERE_VERTEX = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;
const ATMOSPHERE_FRAGMENT = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    #include <logdepthbuf_fragment>
    float rim = 1.0 - max(dot(vNormal, vView), 0.0);
    gl_FragColor = vec4(uColor, pow(rim, 2.5) * uIntensity);
  }
`;

export function atmosphereMaterial(color: number, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ATMOSPHERE_VERTEX,
    fragmentShader: ATMOSPHERE_FRAGMENT,
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Real NASA surface maps (public/textures, built by scripts/build-planet-textures.mjs). */
const REAL_MAPS: Record<string, { map: string; clouds?: string; grey?: boolean; night?: string }> = {
  Mercury: { map: 'mercury.jpg' },
  Earth: { map: 'earth.jpg', clouds: 'earth-clouds.jpg', night: 'earth-night.jpg' },
  Moon: { map: 'moon.jpg' },
  Mars: { map: 'mars.jpg' },
  Phobos: { map: 'phobos.jpg', grey: true },
  Jupiter: { map: 'jupiter.jpg' },
  Io: { map: 'io.jpg' },
  Europa: { map: 'europa.jpg', grey: true },
  Ganymede: { map: 'ganymede.jpg', grey: true },
  Rhea: { map: 'rhea.jpg', grey: true },
  Iapetus: { map: 'iapetus.jpg', grey: true },
  Vesta: { map: 'vesta.jpg', grey: true },
};

/** A body's real colour scaled so its brightest channel is 1: tints greyscale maps without darkening them. */
function lightTint(hex: number | undefined): THREE.Color {
  const c = new THREE.Color(hex ?? 0xffffff);
  const m = Math.max(c.r, c.g, c.b) || 1;
  return new THREE.Color(c.r / m, c.g / m, c.b / m);
}
const realTextureCache = new Map<string, THREE.Texture>();

/** Load (once) and share a real map. Shared textures are never disposed with a body. */
function realTexture(file: string): THREE.Texture {
  let tex = realTextureCache.get(file);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${file}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    realTextureCache.set(file, tex);
  }
  return tex;
}

/** Everything drawn for one simulated body: sphere, glow, clouds, rings, trail and label. */
/** Points in each comet tail. */
const COMET_TAIL_POINTS = 260;

/** What a trail's orbit goes round: a body, or a pair's centre of mass (id −1). */
export interface OrbitCentre {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export class BodyVisual {
  readonly id: number;
  kind: BodyKind;
  color: number;
  climate: Climate = 'temperate';
  readonly group = new THREE.Group();
  readonly trail: THREE.Line;
  readonly label: CSS2DObject;
  /** Key of the detailed textures currently applied ('' if none). */
  detailKey = '';
  private mesh!: THREE.Mesh;
  private spin = new THREE.Group();
  /** −1 for bodies that rotate clockwise about their north pole (Venus, Uranus). */
  private spinSign = 1;
  private glow?: THREE.Sprite;
  private disk?: THREE.Mesh;
  private clouds?: THREE.Mesh;
  private atmosphere?: THREE.Mesh;
  private aurora?: THREE.Mesh;
  /** Distance from the star when the aurora was first lit (its stellar-wind reference). */
  private auroraD0 = 0;
  private rings?: THREE.Mesh;
  /** Ring shadows and night lights (planetLighting.ts). */
  private shadowU?: ShadowUniforms;
  /** Saturn's real ring radii (in planet radii); other ringed planets share RINGS. */
  private ringGeometry?: THREE.RingGeometry;
  /** A star's surface (granulation, limb darkening, spots) and corona. */
  private star?: StarSurface;
  private corona?: THREE.Mesh;
  /** A neutron star's bent-light surface, magnetic field and pulsar beams. */
  private neutron?: NeutronStarVisual;
  private readonly trailPos: Float32Array;
  private trailFilled = false;
  private trailRef: number | undefined;
  private lastTrail = new THREE.Vector3();
  private trailFrames = 0;
  private textures: THREE.Texture[] = [];
  private readonly name: string;
  /** The real body this one stands for ("Earth 2" is still Earth), for maps, air and rings. */
  private readonly lookName: string;
  private readonly trailLength: number;

  constructor(body: Body, trailLength = 500) {
    this.id = body.id;
    this.kind = body.kind;
    this.color = body.color;
    this.name = body.name;
    this.lookName = realBaseName(body.name);
    this.trailLength = trailLength;
    this.group.add(this.spin);
    const real = getSolarData()?.byName.get(body.name);
    const pole = real && poleScene(real);
    if (pole) {
      // Real Solar System body: point the spin axis (and Saturn's rings) at its true pole.
      this.spin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...pole));
      this.spinSign = real.retrograde ? -1 : 1;
    } else {
      // Tilt the spin axis a little, deterministically per body.
      const seed = seedFromName(body.name);
      this.spin.rotation.z = ((seed % 1000) / 1000 - 0.5) * 0.6;
    }
    this.build(body);

    this.trailPos = new Float32Array(trailLength * 3);
    const colors = new Float32Array(trailLength * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.trail = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.trail.frustumCulled = false;
    this.paintTrail();

    const el = document.createElement('div');
    el.className = 'body-label';
    el.textContent = body.name;
    el.dataset.bodyId = String(body.id);
    this.label = new CSS2DObject(el);
    this.label.center.set(-0.15, 1.2);
    this.group.add(this.label);
    if (body.tag === 'comet') this.makeTails(real?.radiusKm ?? 5);
  }

  private isProbe = false;
  private tails?: THREE.Points;
  private tailJitter?: Float32Array;
  private tailScale = 1;

  /** Ion (blue, straight) and dust (yellow-white, curved) tails, as one point cloud. */
  private makeTails(nucleusKm: number): void {
    const n = COMET_TAIL_POINTS * 2;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const rand = mulberry32(seedFromName(this.name));
    this.tailJitter = new Float32Array(n * 3).map(() => (rand() * 2 - 1) * (0.5 + rand()));
    for (let i = 0; i < n; i++) {
      const ion = i < COMET_TAIL_POINTS;
      const s = (i % COMET_TAIL_POINTS) / COMET_TAIL_POINTS;
      const fade = Math.pow(1 - s, 1.6) * (0.6 + 0.4 * rand());
      const c = ion ? [0.45, 0.7, 1.0] : [1.0, 0.92, 0.75];
      col.set(c.map((v) => v * fade * (ion ? 0.8 : 0.65)), i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.tails = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.tails.frustumCulled = false;
    this.tails.visible = false;
    // Bigger nuclei have bigger comae and tails (Hale–Bopp's 30 km nucleus vs Halley's 5.5 km).
    this.tailScale = Math.sqrt(nucleusKm / 5.5);
    this.group.add(this.tails);
  }

  /**
   * Point the tails away from the Sun. Length grows as the comet nears the Sun (illustrative:
   * ~0.2 AU at 1 AU for a Halley-sized nucleus, ∝ 1/r², inactive beyond ~4 AU; Halley's 1986
   * ion tail reached about 0.2 AU).
   */
  private updateTails(body: Body, sun: Body): void {
    const t = this.tails!;
    const dx = body.x - sun.x, dy = body.y - sun.y, dz = body.z - sun.z;
    const r = Math.hypot(dx, dy, dz);
    const activity = r > 0 ? THREE.MathUtils.clamp(1 - (r - 3) / 1.5, 0, 1) : 0;
    t.visible = activity > 0;
    if (!t.visible) return;
    const L = Math.min(0.6, (0.2 * this.tailScale) / (r * r)) * activity;
    const ux = dx / r, uy = dy / r, uz = dz / r;
    // Dust lags behind along the orbit: bend it against the comet's motion relative to the Sun.
    let vx = body.vx - sun.vx, vy = body.vy - sun.vy, vz = body.vz - sun.vz;
    const vu = vx * ux + vy * uy + vz * uz;
    vx -= vu * ux; vy -= vu * uy; vz -= vu * uz;
    const vl = Math.hypot(vx, vy, vz) || 1;
    vx /= vl; vy /= vl; vz /= vl;
    const pos = t.geometry.getAttribute('position') as THREE.BufferAttribute;
    const p = pos.array as Float32Array;
    const j = this.tailJitter!;
    for (let i = 0; i < COMET_TAIL_POINTS * 2; i++) {
      const ion = i < COMET_TAIL_POINTS;
      const s = (i % COMET_TAIL_POINTS) / COMET_TAIL_POINTS;
      const len = (ion ? 1 : 0.7) * L * s;
      const bend = ion ? 0 : 0.45 * L * s * s;
      const spread = L * (ion ? 0.012 + 0.03 * s : 0.02 + 0.08 * s);
      p[i * 3] = ux * len - vx * bend + j[i * 3] * spread;
      p[i * 3 + 1] = uy * len - vy * bend + j[i * 3 + 1] * spread;
      p[i * 3 + 2] = uz * len - vz * bend + j[i * 3 + 2] * spread;
    }
    pos.needsUpdate = true;
  }

  /** The planet's own (spinning) mesh: a unit sphere scaled to its radius. */
  get planetMesh(): THREE.Mesh {
    return this.mesh;
  }

  /** Whether it has air (an atmosphere shell is drawn). */
  get hasAir(): boolean {
    return !!this.atmosphere;
  }

  /** A black hole's spin axis (its disc's normal) in world space. */
  spinAxis(): THREE.Vector3 | undefined {
    return this.disk ? diskAxis(this.disk) : undefined;
  }

  /** A mass-transferring accretor's brightness seen from the camera (L☉), for the light curve. */
  get binaryLuminosity(): number | undefined {
    return this.transfer?.seenLuminosity || undefined;
  }

  get isPlanet(): boolean {
    return (this.kind === 'rocky' || this.kind === 'gas') && !this.isProbe;
  }

  /**
   * A Roche-lobe-filling donor: stretched towards its companion and centred a little towards L1,
   * turning with the orbit (it is tidally locked).
   */
  private shapeDonor(body: Body, partner: Body, r: number): void {
    const e = this.roche!;
    this.rx.set(partner.x - body.x, partner.y - body.y, partner.z - body.z).normalize();
    this.ry.set(body.vx - partner.vx, body.vy - partner.vy, body.vz - partner.vz);
    // The orbit's normal: (donor − accretor) × (relative velocity).
    this.rz.copy(this.rx).negate().cross(this.ry);
    if (this.rz.lengthSq() === 0) return;
    this.ry.copy(this.rz.normalize());
    this.rz.crossVectors(this.rx, this.ry);
    this.rm.makeBasis(this.rx, this.ry, this.rz);
    this.rq.setFromRotationMatrix(this.rm);
    // Into the tilted spin group's frame.
    const inv = this.spin.quaternion.clone().invert();
    this.mesh.quaternion.copy(inv).multiply(this.rq);
    this.mesh.scale.set(r * e.along, r * e.pole, r * e.side);
    this.mesh.position.copy(this.rx).multiplyScalar(r * e.shift).applyQuaternion(inv);
  }

  private build(body: Body): void {
    this.disposeParts();
    let material: THREE.Material;
    switch (body.kind) {
      case 'star':
      case 'giant':
      case 'whitedwarf': {
        // Granulation, limb darkening, spots (starSurface.ts); a corona around ordinary stars.
        // A Cepheid (tag cepheid:<period in days>) is a yellow supergiant that pulses in update().
        this.cepheidPeriod = body.tag?.startsWith('cepheid:') ? Number(body.tag.slice(8)) : undefined;
        const temperature = body.name === 'Sun' ? 5772 : this.cepheidPeriod ? 5900 : body.kind === 'giant' ? 3600 : body.kind === 'whitedwarf' ? 15000 : starTemperature(body.mass);
        // A Cepheid's surface granulates like a Sun-like star's, not like a red giant's few huge cells.
        this.star = new StarSurface(starLook(this.cepheidPeriod ? 'star' : body.kind, temperature, body.name), seedFromName(body.name));
        material = this.star.material;
        this.glow = body.kind === 'giant' ? this.makeGlow(this.cepheidPeriod ? 0xffe6a8 : 0xff8040, 0.7) : this.makeGlow(body.kind === 'whitedwarf' ? 0xcfe0ff : body.color, body.kind === 'whitedwarf' ? 0.8 : 1);
        if (body.kind === 'star') this.corona = coronaMesh(body.color, seedFromName(body.name));
        // A white dwarf feeding from a companion (novae, cataclysmic variables) has a disc, unless it is a polar.
        // With a modelled companion (massTransfer.ts) the disc comes from MassTransferVisual instead.
        if (body.kind === 'whitedwarf' && body.tag === 'accreting' && !transferForAccretor(body.name)) {
          this.disk = accretionDiskMesh({ whiteDwarf: true });
          this.disk.rotation.x = -Math.PI / 2 + 0.3;
        }
        break;
      }
      case 'neutron':
        this.neutron = new NeutronStarVisual(body.name, body.id, body.mass);
        material = this.neutron.surface;
        this.glow = this.makeGlow(0x9fd0ff, 0.9);
        break;
      case 'blackhole':
        material = new THREE.MeshBasicMaterial({ color: 0x000000 });
        // A dormant black hole (not feeding, like the Gaia ones) has no disc or glow: only its
        // shadow and the bending of the light behind it show.
        if (body.tag === 'dormant') break;
        // The disc lies in the hole's equator: its normal is the spin axis (accretionDisk.ts).
        this.disk = accretionDiskMesh();
        this.disk.rotation.x = -Math.PI / 2 + DISC_TILT;
        this.glow = this.makeGlow(0xff9a4a, 0.5);
        // An active galactic nucleus (sim/agn.ts, registered by name): its torus and jets share the disc's axis.
        const agn = agnFor(body.name);
        if (agn) {
          this.agn = new AgnVisual(agn);
          this.agn.root.rotation.x = -Math.PI / 2 + DISC_TILT;
        }
        break;
      case 'gas':
      case 'rocky':
        material = new THREE.MeshStandardMaterial({ color: body.color, roughness: body.kind === 'gas' ? 0.85 : 0.95, metalness: 0 });
        break;
    }
    if (body.tag === 'probe') {
      // Spacecraft: a small bright diamond with a cyan glint.
      (material as THREE.Material).dispose();
      material = new THREE.MeshBasicMaterial({ color: 0x7fdcff });
      this.glow = this.makeGlow(0x7fdcff, 0.8);
      this.isProbe = true;
    }
    this.mesh = new THREE.Mesh(this.isProbe ? PROBE : this.isPlanet || this.neutron || this.star ? SPHERE : SPHERE_LOW, material);
    this.spin.add(this.mesh);
    // Close binaries: the gas flowing onto an accretor, and a donor that fills its Roche lobe.
    const feeding = body.kind === 'whitedwarf' || body.kind === 'neutron' || body.kind === 'blackhole' ? transferForAccretor(body.name) : undefined;
    if (feeding) {
      this.transfer = new MassTransferVisual(feeding);
      this.group.add(this.transfer.root);
    }
    const giving = transferForDonor(body.name);
    this.roche = giving?.mode === 'roche' && giving.donorShape ? rocheEllipsoid(giving.donorShape, giving.lobe) : undefined;
    if (this.disk) this.group.add(this.disk);
    if (this.agn) this.group.add(this.agn.root);
    if (this.glow) this.group.add(this.glow);
    if (this.neutron) this.spin.add(this.neutron.root);
    if (this.corona) this.group.add(this.corona);
    this.detailKey = '';
    this.applyClimateTint();
  }

  private makeGlow(color: number, opacity: number): THREE.Sprite {
    return new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
  }

  /** Re-create the visual if the body changed kind or colour (e.g. after a merge). */
  refresh(body: Body): void {
    if (body.kind !== this.kind || body.color !== this.color) {
      this.kind = body.kind;
      this.color = body.color;
      this.build(body);
      this.paintTrail();
    }
    const el = this.label.element;
    if (el.textContent !== body.name) el.textContent = body.name;
  }

  setClimate(climate: Climate): void {
    if (climate === this.climate) return;
    this.climate = climate;
    if (!this.detailKey) this.applyClimateTint();
  }

  /** Key describing the look detailed textures should have right now. */
  wantedDetailKey(body: Body): string {
    return `${body.kind}:${body.color}:${this.climate}`;
  }

  /** Build and apply procedural textures. Expensive (tens of ms); callers rate-limit it. */
  applyDetail(body: Body, textureWidth: number): void {
    if (!this.isPlanet) return;
    const key = this.wantedDetailKey(body);
    const look = { kind: body.kind, color: body.color, seed: seedFromName(this.name), climate: this.climate, earthMasses: body.mass / EARTH_MASS, rings: this.lookName === 'Saturn', name: this.lookName };
    const tex = makePlanetTextures(look, textureWidth);
    this.disposeDetail();
    const mat = this.mesh.material as THREE.MeshStandardMaterial;
    mat.map = tex.map;
    mat.color.set(0xffffff);
    if (tex.emissive) {
      mat.emissiveMap = tex.emissive;
      mat.emissive.set(0xffffff);
      mat.emissiveIntensity = 1.4;
    } else {
      mat.emissiveMap = null;
      mat.emissive.set(0x000000);
    }
    mat.needsUpdate = true;
    this.textures.push(tex.map);
    if (tex.emissive) this.textures.push(tex.emissive);
    if (tex.clouds) {
      this.textures.push(tex.clouds);
      this.clouds = new THREE.Mesh(SPHERE, new THREE.MeshStandardMaterial({ map: tex.clouds, transparent: true, depthWrite: false, roughness: 1 }));
      this.clouds.scale.setScalar(1.015);
      this.mesh.add(this.clouds);
    }
    // Real scattering for worlds with air (atmosphere.ts); the named ones get their own.
    const air = atmosphereFor(this.lookName, tex.atmosphere, body.kind);
    if (air) {
      this.atmosphere = new THREE.Mesh(SPHERE, scatteringMaterial(air));
      this.atmosphere.scale.setScalar(shellScale(air));
      this.atmosphere.renderOrder = 1;
      this.atmosphere.userData.groundExposure = air.groundExposure;
      insideAware(this.atmosphere);
      this.mesh.add(this.atmosphere);
    }
    const isReal = !!getSolarData()?.byName.get(this.name);
    const aurora = auroraFor(this.name, isReal, body.kind, !!air, body.mass / EARTH_MASS, seedFromName(this.name));
    if (aurora) {
      this.aurora = auroraMesh(aurora);
      this.aurora.visible = false;
      this.mesh.add(this.aurora);
    }
    // Saturn: its real rings, at their real radii, with the named gaps.
    const solar = getSolarData();
    if (this.lookName === 'Saturn' && solar?.rings?.length) {
      tex.rings?.dispose();
      const req = 60268;
      const inner = Math.min(...solar.rings.map((g) => g.inner)), outer = Math.max(...solar.rings.map((g) => g.outer));
      tex.rings = realRingTexture(solar.rings, solar.ringGaps ?? [], inner, outer);
      this.ringGeometry ??= new THREE.RingGeometry(inner / req, outer / req, 256, 1);
    }
    if (tex.rings) {
      this.textures.push(tex.rings);
      const ringMat = new THREE.MeshStandardMaterial({ map: tex.rings, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 });
      this.rings = new THREE.Mesh(this.ringGeometry ?? RINGS, ringMat);
      this.rings.rotation.x = -Math.PI / 2;
      this.mesh.add(this.rings);
      // The globe shades the rings, and the rings band the globe with shadow (planetLighting.ts).
      const geo = this.rings.geometry as THREE.RingGeometry;
      this.shadowU = shadowUniforms();
      this.shadowU.uRingTex.value = tex.rings;
      this.shadowU.uRingInner.value = geo.parameters.innerRadius;
      this.shadowU.uRingOuter.value = geo.parameters.outerRadius;
      hookRings(ringMat, this.shadowU);
    }
    this.applyRealMaps(mat);
    const night = REAL_MAPS[this.lookName]?.night && this.climate !== 'molten';
    if (this.shadowU || night) {
      this.shadowU ??= shadowUniforms();
      hookPlanet(mat, this.shadowU, { rings: !!this.rings, nightLights: !!night });
    }
    this.detailKey = key;
  }

  /**
   * Swap in a real NASA map for bodies that have one, unless the body has been heated until
   * molten (then the procedural lava look shows what happened to it).
   */
  private applyRealMaps(mat: THREE.MeshStandardMaterial): void {
    const real = REAL_MAPS[this.lookName];
    if (!real || this.climate === 'molten') return;
    mat.map = realTexture(real.map);
    // Greyscale mosaics take a light tint of the body's real colour; colour maps stay as they are.
    mat.color.copy(real.grey ? lightTint(REAL_COLORS[this.lookName]) : new THREE.Color(0xffffff));
    mat.emissiveMap = null;
    mat.emissive.set(0x000000);
    if (real.night) {
      // City lights, shown on the night side only (hookPlanet).
      mat.emissiveMap = realTexture(real.night);
      mat.emissive.set(0xffffff);
      mat.emissiveIntensity = 1.3;
    }
    if (this.name === 'Earth') {
      // Oceans smooth, land rough: the Sun glints off the sea.
      oceanRoughness(mat.map, (rough) => {
        this.textures.push(rough);
        mat.roughnessMap = rough;
        mat.roughness = 1;
        mat.needsUpdate = true;
      });
    }
    mat.needsUpdate = true;
    if (real.clouds) {
      const clouds = realTexture(real.clouds);
      const cloudMat = new THREE.MeshStandardMaterial({ map: clouds, alphaMap: clouds, transparent: true, depthWrite: false, roughness: 1 });
      if (this.clouds) {
        (this.clouds.material as THREE.Material).dispose();
        this.clouds.material = cloudMat;
      } else {
        this.clouds = new THREE.Mesh(SPHERE, cloudMat);
        this.clouds.scale.setScalar(1.015);
        this.mesh.add(this.clouds);
      }
    }
  }

  private applyClimateTint(): void {
    if (!this.isPlanet || this.detailKey) return;
    const mat = this.mesh.material as THREE.MeshStandardMaterial;
    const c = new THREE.Color(this.color);
    if (this.climate === 'frozen') c.lerp(new THREE.Color(0xdde8ff), 0.55);
    mat.color.copy(c);
    mat.emissive.set(this.climate === 'molten' ? 0x7a2a08 : 0x000000);
  }

  /** Update transform. `worldPerPixel` is the world size of one screen pixel at the body's depth. */
  /** Pulsation period (days) of a Cepheid, read from its tag. */
  private cepheidPeriod?: number;
  /** The torus and jets of an active galactic nucleus. */
  private agn?: AgnVisual;
  /** Gas flowing onto this accretor from its companion (sim/massTransfer.ts). */
  private transfer?: MassTransferVisual;
  /** A Roche-lobe-filling donor's shape (scale along the line to its companion, sideways, to the pole, and centre shift). */
  private roche?: { along: number; side: number; pole: number; shift: number };
  private readonly rq = new THREE.Quaternion();
  private readonly rm = new THREE.Matrix4();
  private readonly rx = new THREE.Vector3();
  private readonly ry = new THREE.Vector3();
  private readonly rz = new THREE.Vector3();

  update(body: Body, worldPerPixel: number, dt: number, lockTo?: Body, sun?: Body, camera?: THREE.Vector3, simTime = 0, partner?: Body): void {
    this.group.position.set(body.x, body.y, body.z);
    if (this.tails) {
      if (sun) this.updateTails(body, sun);
      else this.tails.visible = false;
    }
    // A whole galaxy (galaxy-scale scenes) is drawn as a small bright nucleus: its stars are the particles.
    const isGalaxy = body.tag === 'galaxy';
    // A black hole's dark disc is its shadow, 2.6 Schwarzschild radii across at real sizes (kerr.ts).
    const shadowRadius = this.kind === 'blackhole' ? drawnShadowRadius(body.radius, blackHoleView.trueScale) : body.radius;
    const r = this.isProbe ? worldPerPixel * 4 : isGalaxy ? Math.max(body.radius * 0.05, worldPerPixel * 2) : Math.max(shadowRadius, worldPerPixel * MIN_PIXEL_RADIUS);
    this.mesh.scale.setScalar(r);
    // A Cepheid swells and shrinks by about 7% over its period, brightest while it expands
    // through its mean size (about a magnitude between faintest and brightest).
    let pulse = 1;
    if (this.cepheidPeriod && this.star) {
      const phase = (2 * Math.PI * simTime) / (this.cepheidPeriod / 365.25);
      this.mesh.scale.multiplyScalar(1 + 0.07 * Math.sin(phase));
      pulse = 1 + 0.5 * Math.cos(phase);
      this.star.material.uniforms.uBright.value = 0.75 + 0.5 * Math.cos(phase);
    }
    if (this.neutron) {
      // Turns at its own (pulsar) rate; the field lines and beams turn with it.
      if (camera) this.neutron.update(r, camera, dt, this.mesh);
    } else if (lockTo) {
      // Tidally locked: always show the same face to the parent.
      this.mesh.rotation.y = Math.atan2(lockTo.x - body.x, lockTo.z - body.z) - Math.PI / 2;
    } else {
      this.mesh.rotation.y += dt * 0.3 * this.spinSign;
    }
    if (this.clouds) this.clouds.rotation.y += dt * 0.05;
    if (this.atmosphere && sun) aimSun(this.atmosphere.material as THREE.ShaderMaterial, this.mesh, new THREE.Vector3(sun.x, sun.y, sun.z));
    if (this.aurora) {
      // Only worth drawing when the planet is big on screen and a star blows a wind at it.
      const show = !!sun && r / worldPerPixel > 14;
      this.aurora.visible = show;
      if (show && sun) {
        const d = Math.hypot(body.x - sun.x, body.y - sun.y, body.z - sun.z);
        if (!this.auroraD0) this.auroraD0 = d;
        this.mesh.updateMatrixWorld();
        const local = this.mesh.worldToLocal(new THREE.Vector3(sun.x, sun.y, sun.z)).normalize();
        const seconds = performance.now() / 1000;
        updateAurora(this.aurora, local, auroraActivity(this.auroraD0, d, seconds), seconds);
      }
    }
    if (this.glow) {
      const big = this.isProbe
        ? worldPerPixel * 14
        : this.kind === 'star'
          ? Math.max(body.radius * 9, worldPerPixel * 28)
          : this.kind === 'giant'
            ? Math.max(body.radius * 4, worldPerPixel * 40)
            : this.kind === 'neutron' || this.kind === 'whitedwarf'
              ? Math.max(body.radius * 12, worldPerPixel * 22)
              : shadowRadius * 14;
      this.glow.scale.setScalar(isGalaxy ? body.radius * 1.6 : big * (0.8 + 0.2 * pulse));
    }
    if (this.agn && camera) this.agn.update(camera, dt, worldPerPixel);
    if (this.transfer && partner) this.transfer.update(body, partner, dt, worldPerPixel, simTime, camera);
    if (this.roche && partner && r === body.radius) this.shapeDonor(body, partner, r);
    else if (this.roche) this.mesh.position.set(0, 0, 0);
    if (this.disk) {
      this.disk.scale.setScalar(r);
      updateAccretionDisk(this.disk, body.spin ?? 0, performance.now() / 1000);
      if (this.kind === 'blackhole') {
        // With the lensing pass drawing the (spin-shaped) shadow, the black sphere is just the
        // event horizon; without it, the sphere stands in for the shadow.
        if (blackHoleView.lensed) this.mesh.scale.setScalar(r * (horizonRadius(body.spin ?? 0) / SHADOW_RADIUS_SCHWARZSCHILD));
        // The shaded disc gives the light; the soft glow would only be smeared into rings by the lens.
        if (this.glow) this.glow.visible = !blackHoleView.lensed;
        // With the lens pass on, the disc is traced around the hole there (postfx.ts); the flat mesh only stands in without it.
        this.disk.visible = !blackHoleView.lensed;
      }
    }
    if (this.shadowU && this.detailKey) {
      const u = this.shadowU;
      if (sun) u.uStar.value.set(sun.x, sun.y, sun.z);
      u.uCenter.value.set(body.x, body.y, body.z);
      u.uRadius.value = r;
      u.uNight.value = sun ? 1 : 0;
      if (this.rings) {
        this.rings.updateWorldMatrix(true, false);
        u.uRingNormal.value.set(0, 0, 1).transformDirection(this.rings.matrixWorld);
      }
    }
    if (this.star) {
      const px = r / worldPerPixel;
      this.star.update(dt, px);
      // Up close the glow would wash out the surface: keep it to a halo.
      if (this.glow) {
        const close = THREE.MathUtils.smoothstep(px, 6, 60);
        this.glow.material.opacity = (this.kind === 'giant' ? 0.7 : this.kind === 'whitedwarf' ? 0.8 : 1) * (1 - 0.75 * close) * (0.7 + 0.3 * pulse);
        // A wide soft halo rather than a bright rim hugging the limb.
        if (close > 0) this.glow.scale.multiplyScalar(1 + close * 1.5);
      }
      if (this.corona) {
        const show = px > 12 && !!camera;
        this.corona.visible = show;
        if (show) {
          this.corona.scale.setScalar(r);
          this.corona.lookAt(camera!);
          (this.corona.material as THREE.ShaderMaterial).uniforms.uOpacity.value = THREE.MathUtils.smoothstep(px, 12, 60);
        }
      }
    }
    if (this.neutron && this.glow) {
      // The lighthouse: a flash as a beam sweeps past. Up close the glow shrinks to a halo, so
      // the surface shows.
      const f = this.neutron.flash;
      const close = THREE.MathUtils.smoothstep(r / worldPerPixel, 6, 40);
      if (close > 0) this.glow.scale.setScalar(THREE.MathUtils.lerp(this.glow.scale.x, r * 2.8, close));
      this.glow.scale.multiplyScalar(1 + f * 1.5);
      this.glow.material.opacity = (0.6 + f * 0.4) * (1 - 0.55 * close);
    }
  }

  /** On-screen radius in pixels for a given world-per-pixel. */
  pixelRadius(body: Body, worldPerPixel: number): number {
    return body.radius / worldPerPixel;
  }

  /**
   * Append the body's position to its trail if it has moved far enough. With `ref`, the trail
   * is stored relative to that body and drawn around its current position.
   */
  /** Set while the trail shows the body's whole orbit around this parent (see orbitTrail). */
  orbitParentId?: number;

  /**
   * At high speed a body goes a long way round between frames, and a trail sampled once a frame
   * becomes straight chords (a star polygon). Then show its orbit instead: the conic it is
   * following around `parent` (two-body, μ = G(M + m)), drawn to end at the body so the trail's
   * fade still runs from tail to head.
   */
  orbitTrail(body: Body, parent: OrbitCentre, mu: number): void {
    const path = orbitPath(mu, body.x - parent.x, body.y - parent.y, body.z - parent.z, body.vx - parent.vx, body.vy - parent.vy, body.vz - parent.vz, this.trailLength);
    if (!path) return;
    const rx = body.x - parent.x, ry = body.y - parent.y, rz = body.z - parent.z;
    const n = this.trailLength;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = (path[i * 3] - rx) ** 2 + (path[i * 3 + 1] - ry) ** 2 + (path[i * 3 + 2] - rz) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const p = this.trailPos;
    for (let k = 0; k < n; k++) {
      const src = (best + 1 + k) % n;
      p[k * 3] = path[src * 3];
      p[k * 3 + 1] = path[src * 3 + 1];
      p[k * 3 + 2] = path[src * 3 + 2];
    }
    this.trail.position.set(parent.x, parent.y, parent.z);
    (this.trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.orbitParentId = parent.id;
    // Back at normal speed, the ordinary trail starts afresh from wherever the body is.
    this.trailFilled = false;
  }

  pushTrail(body: Body, spacing: number, ref?: Body): void {
    this.orbitParentId = undefined;
    const refId = ref?.id;
    if (refId !== this.trailRef) {
      this.trailRef = refId;
      this.trailFilled = false;
    }
    const ox = ref?.x ?? 0, oy = ref?.y ?? 0, oz = ref?.z ?? 0;
    const x = body.x - ox, y = body.y - oy, z = body.z - oz;
    const p = this.trailPos;
    const n = this.trailLength;
    if (!this.trailFilled) {
      for (let i = 0; i < n; i++) {
        p[i * 3] = x;
        p[i * 3 + 1] = y;
        p[i * 3 + 2] = z;
      }
      this.trailFilled = true;
      this.lastTrail.set(x, y, z);
    }
    this.trailFrames++;
    const d2 = (x - this.lastTrail.x) ** 2 + (y - this.lastTrail.y) ** 2 + (z - this.lastTrail.z) ** 2;
    const last = (n - 1) * 3;
    if (!(d2 < spacing * spacing && this.trailFrames < 120)) {
      p.copyWithin(0, 3);
      this.lastTrail.set(x, y, z);
      this.trailFrames = 0;
    }
    p[last] = x;
    p[last + 1] = y;
    p[last + 2] = z;
    this.trail.position.set(ox, oy, oz);
    (this.trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Keep a relative trail attached to its reference body even while paused. */
  placeTrail(ref?: Body): void {
    if (ref && ref.id === this.trailRef) this.trail.position.set(ref.x, ref.y, ref.z);
  }

  clearTrail(): void {
    this.trailFilled = false;
  }

  private paintTrail(): void {
    const c = new THREE.Color(this.kind === 'blackhole' ? 0xb07cff : this.kind === 'neutron' ? 0x9fd8ff : this.color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), Math.max(0.45, hsl.l));
    const attr = this.trail.geometry.attributes.color as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const n = this.trailLength;
    for (let i = 0; i < n; i++) {
      const t = Math.pow(i / (n - 1), 1.6) * 0.75;
      arr[i * 3] = c.r * t;
      arr[i * 3 + 1] = c.g * t;
      arr[i * 3 + 2] = c.b * t;
    }
    attr.needsUpdate = true;
  }

  private disposeDetail(): void {
    for (const t of this.textures) t.dispose();
    this.textures = [];
    for (const m of [this.clouds, this.atmosphere, this.aurora, this.rings]) {
      if (!m) continue;
      m.parent?.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.clouds = this.atmosphere = this.aurora = this.rings = undefined;
    this.shadowU = undefined;
  }

  private disposeParts(): void {
    this.disposeDetail();
    if (this.mesh) {
      this.spin.remove(this.mesh);
      (this.mesh.material as THREE.Material).dispose();
    }
    for (const part of [this.glow, this.disk, this.corona]) if (part) this.group.remove(part);
    if (this.corona) {
      this.corona.geometry.dispose();
      (this.corona.material as THREE.Material).dispose();
      this.corona = undefined;
    }
    this.star = undefined;
    if (this.agn) {
      this.group.remove(this.agn.root);
      this.agn.dispose();
      this.agn = undefined;
    }
    if (this.transfer) {
      this.group.remove(this.transfer.root);
      this.transfer.dispose();
      this.transfer = undefined;
    }
    this.roche = undefined;
    if (this.neutron) {
      this.spin.remove(this.neutron.root);
      this.neutron.dispose();
      this.neutron = undefined;
    }
    this.glow?.material.dispose();
    if (this.disk) (this.disk.material as THREE.Material).dispose();
    this.glow = undefined;
    this.disk = undefined;
  }

  dispose(): void {
    this.disposeParts();
    if (this.tails) {
      this.group.remove(this.tails);
      this.tails.geometry.dispose();
      (this.tails.material as THREE.Material).dispose();
    }
    this.label.element.remove();
    this.group.remove(this.label);
    this.trail.geometry.dispose();
    (this.trail.material as THREE.Material).dispose();
  }
}
