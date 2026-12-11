import * as THREE from 'three';
import { equatorialToGalactic } from '../procgen/galaxy';
import { galacticToCosmos } from '../sim/galaxies';
import { CMB_DISTANCE_MPC, comovingDistance } from '../sim/cosmology';
import { type LqgQuasar, VOIDS, WALLS, wallMembers } from '../sim/structures';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { textSprite } from './galaxyView';
import { dotTexture } from './textures';
import { greatWallCount, HCB, inGreatWall, type Grb } from '../sim/grbs';
import { bootesVoid, voidCensus } from '../sim/voids';
import { type JwstGalaxies, type LittleRedDots, redshiftColour } from '../sim/jwstGalaxies';
import type { LocalGalaxy, WebGalaxy } from '../sim/galaxies';
import { planckMassText, planckName, type PlanckCluster } from '../sim/planckClusters';
import type { ErositaClusters } from '../sim/erositaClusters';
import { giantLengthText, type GiantRadioGalaxies } from '../sim/giantRadioGalaxies';
import { DESI_SLICE_DEC, DESI_TRACERS, type DesiSample } from '../sim/desi';
import { fermiClassName, type FermiAgn } from '../sim/fermi';

/**
 * Shapes in the Universe view that labels alone can't show:
 *
 * - The Zone of Avoidance: within about 10° of the Milky Way's plane its dust and stars hide the
 *   galaxies behind (Kraan-Korteweg & Lahav 2000), so every galaxy survey has a gap there. Drawn as
 *   the wedge |b| < 10°, out to 600 Mpc.
 * - The Quipu superstructure (Böhringer et al. 2025, A&A 695, A59): 68 galaxy clusters at z ≈ 0.043
 *   along a 428 Mpc chain. Its northern 20 clusters have a mean right ascension of 45.5°, its
 *   southern 48 of 89.3°, from Dec +51.7° to −69.8°; the line follows those means, so it is a
 *   sketch of its run, not each cluster.
 * - The Big Ring (Lopez et al. 2024, JCAP 07, 055): a ring of Mg II absorbers ~400 Mpc across at
 *   z ≈ 0.80, near Boötes, about RA 208°, Dec 51° (read off the paper's figures).
 * - The Giant Arc (Lopez, Clowes & Williger 2022, MNRAS 516, 1557): an arc ~1 Gpc long at z ≈ 0.80,
 *   12° from the Big Ring, about RA 212.5°, Dec 39°, running west–east. Drawn as a gentle arc.
 * Both arcs are debated: they are traced by absorbers in quasar spectra, and some argue they are
 * chance alignments. The labels say "claimed".
 * - The Hercules–Corona Borealis Great Wall (claimed; sim/grbs.ts): the region where Horváth et al.
 *   found an excess of gamma-ray bursts, 45° around RA 255°, Dec +27.75°, between redshift 1.6
 *   and 2.1, outlined; and every burst with a measured redshift, the Wall's in gold. No survey maps
 *   its galaxies (it is ~10 billion light-years away): its only tracers are those bursts, so its
 *   shape is drawn from them, joined by their minimum spanning tree and wrapped in their convex
 *   hull, with the largest distance between two of them.
 */
function eq(raDeg: number, decDeg: number, dMpc: number): THREE.Vector3 {
  const [l, b] = equatorialToGalactic(raDeg, decDeg);
  return new THREE.Vector3(...galacticToCosmos(l, b, dMpc));
}

/** Unit vectors east and north on the sky at (RA, Dec), in the Universe frame. */
function skyBasis(raDeg: number, decDeg: number): { east: THREE.Vector3; north: THREE.Vector3 } {
  const c = eq(raDeg, decDeg, 1);
  const e = eq(raDeg + 0.01, decDeg, 1).sub(c).normalize();
  const n = eq(raDeg, decDeg + 0.01, 1).sub(c).normalize();
  return { east: e, north: n };
}

function glowLine(points: THREE.Vector3[], color: number): THREE.Line {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  line.frustumCulled = false;
  return line;
}

/** A smooth curve through a few points (centripetal Catmull–Rom). */
function smooth(points: THREE.Vector3[], n = 160): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(points, false, 'centripetal').getPoints(n);
}

interface Shape {
  obj: THREE.Object3D;
  /** Camera distances (Mpc, from the shape's centre) over which it shows. */
  near: number;
  far: number;
  centre: THREE.Vector3;
  strength: number;
}

/** Prim's minimum spanning tree of the points, as line-segment pairs: the shortest links joining them all. */
function spanningTree(p: THREE.Vector3[]): THREE.Vector3[] {
  const inTree = [0];
  const links: THREE.Vector3[] = [];
  while (inTree.length < p.length) {
    let best = Infinity, from = -1, to = -1;
    for (const i of inTree)
      for (let j = 0; j < p.length; j++) {
        if (inTree.includes(j)) continue;
        const d = p[i].distanceTo(p[j]);
        if (d < best) [best, from, to] = [d, i, j];
      }
    links.push(p[from], p[to]);
    inTree.push(to);
  }
  return links;
}

/** The convex hull of the points as a faint skin, brighter at its edges. */
function hullSkin(p: THREE.Vector3[], rgb: [number, number, number]): THREE.Mesh {
  const skin = new THREE.Mesh(
    new ConvexGeometry(p),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform float uOpacity;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          #include <logdepthbuf_fragment>
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.0);
          gl_FragColor = vec4(vec3(${rgb.map((c) => c.toFixed(3)).join(', ')}) * (0.03 + 0.22 * rim) * uOpacity, 1.0);
        }`,
    }),
  );
  skin.frustumCulled = false;
  return skin;
}

/** A void as a faint bubble, its rim brighter (it has no sharp edge: this only marks where it is). */
function voidBubble(radius: number, rgb: [number, number, number]): THREE.Mesh {
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 32),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform float uOpacity;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          #include <logdepthbuf_fragment>
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 3.0);
          gl_FragColor = vec4(vec3(${rgb.map((c) => c.toFixed(3)).join(', ')}) * rim * uOpacity, 1.0);
        }`,
    }),
  );
  bubble.frustumCulled = false;
  return bubble;
}

/** Round, soft dots (each a cluster or quasar) that fade in with the shape. */
function dots(list: THREE.Vector3[], color: number, size: number): THREE.Points {
  const pts = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(list),
    new THREE.PointsMaterial({ color, size, map: dotTexture(), sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  pts.frustumCulled = false;
  return pts;
}

/** A structure traced by its members: shown within `fadeFrom`–`fadeTo` Mpc of its centre. */
interface MemberShape {
  group: THREE.Group;
  centre: THREE.Vector3;
  fadeFrom: number;
  fadeTo: number;
}

export class CosmicShapes {
  readonly group = new THREE.Group();
  private readonly shapes: Shape[] = [];
  private readonly zoa: THREE.Mesh;
  private readonly zoaLabel: THREE.Sprite;
  private readonly voids: THREE.Mesh[] = [];

  constructor() {
    // The Zone of Avoidance: two cones at b = ±10°, faint, fading outwards.
    const R = 600;
    const segs = 128;
    const pos: number[] = [];
    const fade: number[] = [];
    const index: number[] = [];
    for (const b of [10, -10]) {
      const base = pos.length / 3;
      for (let k = 0; k <= segs; k++) {
        const l = (k / segs) * 360;
        pos.push(0, 0, 0, ...galacticToCosmos(l, b, R));
        fade.push(1, 0);
      }
      for (let k = 0; k < segs; k++) {
        const a = base + 2 * k;
        index.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1));
    geo.setIndex(index);
    this.zoa = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uOpacity: { value: 0 } },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute float fade;
          varying float vFade;
          void main() {
            vFade = fade;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: /* glsl */ `
          #include <logdepthbuf_pars_fragment>
          uniform float uOpacity;
          varying float vFade;
          void main() {
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(vec3(0.55, 0.12, 0.1) * pow(vFade, 1.5) * uOpacity, 1.0);
          }`,
      }),
    );
    this.zoa.frustumCulled = false;
    this.zoa.renderOrder = -2;
    this.group.add(this.zoa);
    this.zoaLabel = textSprite('Zone of Avoidance: the Milky Way’s dust hides the galaxies here', '#ff9a8a', 0.8);
    this.zoaLabel.position.set(...galacticToCosmos(300, 0, 140));
    this.zoaLabel.userData.priority = 50;
    this.group.add(this.zoaLabel);

    // Quipu: its run through the means of its northern and southern clusters.
    const dq = comovingDistance(0.043);
    const quipu = smooth([eq(45.5, 51.7, dq), eq(45.5, 26, dq), eq(52, 2, dq), eq(80, -16, dq), eq(89.3, -40, dq), eq(89.3, -69.8, dq)]);
    this.add(glowLine(quipu, 0xffb36b), 120, 3000, 0.75);

    // The Big Ring, in the plane of the sky.
    const z8 = comovingDistance(0.802);
    const ring: THREE.Vector3[] = [];
    {
      const c = eq(208, 51, z8);
      const { east, north } = skyBasis(208, 51);
      for (let k = 0; k <= 128; k++) {
        const a = (k / 128) * 2 * Math.PI;
        ring.push(c.clone().addScaledVector(east, 200 * Math.cos(a)).addScaledVector(north, 200 * Math.sin(a)));
      }
    }
    this.add(glowLine(ring, 0x9fc2ff), 500, 20000, 0.8);

    // The Giant Arc: ~1 Gpc west–east, bowed by a sixth of its length.
    {
      const c = eq(212.5, 39, z8);
      const { east, north } = skyBasis(212.5, 39);
      const arc: THREE.Vector3[] = [];
      for (let k = 0; k <= 64; k++) {
        const t = k / 64 - 0.5;
        arc.push(c.clone().addScaledVector(east, 1000 * t).addScaledVector(north, -170 * (1 - 4 * t * t)));
      }
      this.add(glowLine(arc, 0x9fc2ff), 500, 20000, 0.8);
    }

    // The Hubble Ultra Deep Field (RA 53.16°, Dec −27.79°): a sightline 2.4′ wide (a tenth of the
    // full Moon) out to redshift ~11, along which ~10,000 galaxies were counted; JWST's JADES survey
    // looks along it too. Drawn as a line (at true width it would be invisible).
    {
      const far = comovingDistance(11);
      const line = glowLine([eq(53.1625, -27.7914, 30), eq(53.1625, -27.7914, far)], 0xfff2b0);
      this.add(line, 300, 40000, 0.7);
    }

    // The Great Wall's region: its 45° circle at redshift 1.6 and 2.1, joined by radial edges.
    {
      const { east, north } = skyBasis(HCB.raDeg, HCB.decDeg);
      const axis = eq(HCB.raDeg, HCB.decDeg, 1);
      const rim = (d: number) => {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 96; k++) {
          const a = (k / 96) * 2 * Math.PI;
          const off = east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a)).multiplyScalar(Math.sin(HCB.radiusDeg * (Math.PI / 180)));
          pts.push(axis.clone().multiplyScalar(Math.cos(HCB.radiusDeg * (Math.PI / 180))).add(off).multiplyScalar(d));
        }
        return pts;
      };
      const [d0, d1] = [comovingDistance(HCB.zMin), comovingDistance(HCB.zMax)];
      const inner = rim(d0), outer = rim(d1);
      // The region searched (faint): the structure itself is drawn from its bursts (addWallShape).
      this.add(glowLine(inner, 0xffb347), 2000, 40000, 0.25);
      this.add(glowLine(outer, 0xffb347), 2000, 40000, 0.25);
      for (let k = 0; k < 96; k += 12) this.add(glowLine([inner[k], outer[k]], 0xffb347), 2000, 40000, 0.15);
    }

    // The voids that were labels only (sim/structures.ts), as bubbles.
    for (const v of VOIDS) {
      const bubble = voidBubble(v.radius, [0.5, 0.62, 1]);
      bubble.position.set(...galacticToCosmos(v.l, v.b, v.d));
      this.voids.push(bubble);
      this.group.add(bubble);
    }

    // The CMB Cold Spot: a ring 10° across (Cruz et al. 2005) on the sphere of last scattering.
    {
      const pole = new THREE.Vector3(...galacticToCosmos(209, -57, 1));
      const side = new THREE.Vector3().crossVectors(pole, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(side, pole).normalize();
      const r = 5 * (Math.PI / 180);
      const ring: THREE.Vector3[] = [];
      for (let k = 0; k <= 96; k++) {
        const a = (k / 96) * 2 * Math.PI;
        ring.push(pole.clone().multiplyScalar(Math.cos(r)).addScaledVector(side, Math.sin(r) * Math.cos(a)).addScaledVector(up, Math.sin(r) * Math.sin(a)).multiplyScalar(CMB_DISTANCE_MPC * 0.99));
      }
      this.add(glowLine(ring, 0x8fd0ff), 4000, 40000, 0.8);
    }
  }

  /** Gamma-ray bursts at their comoving distances; the Great Wall's in gold, with the counts. */
  private grbLayer?: THREE.Group;
  private grbsOn = true;

  setGrbs(bursts: Grb[]): void {
    const at = (b: Grb) => eq(b[1], b[2], comovingDistance(b[3]));
    const points = (list: Grb[], color: number, size: number) => {
      const pts = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(list.map(at)),
        new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      pts.frustumCulled = false;
      return pts;
    };
    this.grbLayer = new THREE.Group();
    const wall = bursts.filter(inGreatWall);
    this.grbLayer.add(points(bursts.filter((b) => !inGreatWall(b)), 0xff7a45, 3), points(wall, 0xffd36b, 7));
    this.addWallShape(wall.map(at));
    const now = greatWallCount(bursts);
    const then = greatWallCount(bursts, 2012);
    // The evidence, in two lines: bursts at redshift 1.6–2.1 in the region against chance.
    [
      `Gold bursts (z 1.6–2.1): ${then.inside} of ${then.total} by 2012, chance ${then.expected.toFixed(0)}`,
      `${now.inside} of ${now.total} today, chance ${now.expected.toFixed(0)}: a wall, or a fluke?`,
    ].forEach((line, k) => {
      const s = textSprite(line, '#ffd36b', 0.7);
      s.userData.priority = 900 - k; // above the other labels in the declutter
      s.position.copy(eq(HCB.raDeg, HCB.decDeg - 10 - 7 * k, comovingDistance(1.85)));
      this.grbLayer!.add(s);
    });
    this.grbLayer.visible = this.grbsOn;
    this.group.add(this.grbLayer);
  }

  /**
   * The Boötes Void (sim/voids.ts): a faint bubble at its published place and size, the few survey
   * galaxies inside it picked out, and how empty it is in the survey against the same distances
   * elsewhere.
   */
  setVoid(galaxies: WebGalaxy[], H0: number): void {
    const { centre, radius } = bootesVoid(H0);
    const c = new THREE.Vector3(...centre);
    const bubble = voidBubble(radius, [0.45, 0.65, 1]);
    bubble.position.copy(c);
    this.voidBubble = bubble;
    this.voidCentre = c;
    this.voidRadius = radius;
    // The survey's galaxies inside it, picked out.
    const members = galaxies.map((g) => new THREE.Vector3(...galacticToCosmos(g[0], g[1], g[2] / H0))).filter((p) => p.distanceTo(c) < radius);
    const pts = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(members),
      new THREE.PointsMaterial({ color: 0xcfe2ff, size: 6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }),
    );
    pts.frustumCulled = false;
    this.voidPoints = pts;
    const census = voidCensus(galaxies, H0);
    const label = textSprite(
      `In the survey: ${census.inside} galaxies where an average patch has ${census.expected.toFixed(0)} (${Math.round(census.ratio * 100)}% of normal)`,
      '#b9d4ff',
      0.7,
    );
    label.position.copy(c).add(new THREE.Vector3(0, -radius * 0.55, 0));
    label.userData.priority = 870;
    this.voidLabel = label;
    this.group.add(bubble, pts, label);
  }
  private voidBubble?: THREE.Mesh;
  private voidPoints?: THREE.Points;
  private voidLabel?: THREE.Sprite;
  private voidCentre = new THREE.Vector3();
  private voidRadius = 1;

  /**
   * Fast radio bursts traced to their host galaxies (sim/frbs.ts): millisecond radio flashes, each
   * at its host's distance; the two famous ones named.
   */
  private frbLayer?: THREE.Group;
  setFrbs(bursts: [string, number, number, number, string?][]): void {
    const g = new THREE.Group();
    const pts = bursts.map(([, ra, dec, z]) => eq(ra, dec, comovingDistance(z)));
    const dots = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.PointsMaterial({ color: 0x6ff7ff, size: 7, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    dots.frustumCulled = false;
    g.add(dots);
    bursts.forEach(([name, , , z, note], i) => {
      // The DSA team's informal nicknames are lower case; only the famous two get a note.
      if (!note || note[0] === note[0].toLowerCase() && !note.includes(' ')) return;
      const s = textSprite(`${name}: ${note} · redshift ${z}`, '#9ffbff', 0.7);
      s.position.copy(pts[i]);
      s.userData.priority = 700;
      g.add(s);
    });
    this.frbLayer = g;
    g.visible = this.frbsOn;
    this.group.add(g);
  }
  private frbsOn = true;
  setFrbsVisible(on: boolean): void {
    this.frbsOn = on;
    if (this.frbLayer) this.frbLayer.visible = on;
  }

  /**
   * DESI's cosmic web (sim/desi.ts): its four tracers in their own colours, nested ever deeper:
   * bright galaxies (warm white), luminous red galaxies (orange), star-forming galaxies (blue) and
   * quasars (violet). One label per tracer, at its median distance towards DESI's northern field.
   * Seen from outside, the whole survey stacks up along every line of sight into a haze, so it is
   * drawn faint; its thin slice along the celestial equator (setDesiSlice) is what shows the web.
   */
  private desiLayer?: THREE.Group;
  private desiDots?: THREE.Points;
  private desiSlice?: THREE.Group;
  private desiSliceOn = false;
  private desiOn = true;
  /** The slice's middle and the direction it is seen face-on from (the celestial north pole). */
  desiSliceView?: { centre: THREE.Vector3; normal: THREE.Vector3; radius: number };
  setDesi(sample: DesiSample): void {
    const colours = [
      [1.0, 0.88, 0.7],
      [1.0, 0.55, 0.32],
      [0.45, 0.68, 1.0],
      [0.8, 0.5, 1.0],
    ];
    const n = sample.z.length;
    const col = new Float32Array(n * 3);
    let i = 0;
    sample.counts.forEach((count, t) => {
      // Faint: hundreds of thousands of points add up along each line of sight.
      const c = colours[t].map((x) => x * 0.3);
      for (let k = 0; k < count; k++, i++) col.set(c, i * 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(sample.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.desiDots = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.desiDots.frustumCulled = false;
    const g = new THREE.Group();
    g.add(this.desiDots);
    let start = 0;
    sample.counts.forEach((count, t) => {
      const zs = Array.from(sample.z.subarray(start, start + count)).sort((a, b) => a - b);
      start += count;
      const tracer = DESI_TRACERS[t];
      const s = textSprite(
        `DESI ${tracer.name}: ${(tracer.inDr1 / 1e6).toFixed(1)} million to redshift ${tracer.zMax} (1 in ${Math.round(tracer.inDr1 / count)} shown)`,
        `#${new THREE.Color(...colours[t]).getHexString()}`,
        0.75,
      );
      // Towards the middle of DESI's northern footprint (RA 185°, Dec +35°), at the tracer's median distance.
      s.position.copy(eq(185, 35 + 6 * t, comovingDistance(zs[zs.length >> 1] ?? 0.1)));
      s.userData.priority = 680 - t;
      g.add(s);
    });
    // The slice: every bright (warm white) and red (orange) galaxy within 1° of the equator.
    const m = sample.slice.z.length;
    const sc = new Float32Array(m * 3);
    // Faint enough that only filaments, where many galaxies overlap, add up to bright; nearer ones
    // fainter still, since the slice packs more galaxies into each pixel near its apex.
    const sp = sample.slice.positions;
    for (let k = 0; k < m; k++) {
      const d = Math.hypot(sp[k * 3], sp[k * 3 + 1], sp[k * 3 + 2]);
      const w = 0.04 * THREE.MathUtils.clamp((d / 2500) ** 1.5, 0.08, 1);
      sc.set(colours[k < sample.slice.counts[0] ? 0 : 1].map((x) => x * w), k * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sample.slice.positions, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    const sliceDots = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
    sliceDots.frustumCulled = false;
    const centre = new THREE.Vector3();
    const p = sample.slice.positions;
    for (let k = 0; k < m; k++) centre.add(new THREE.Vector3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]));
    centre.divideScalar(Math.max(m, 1));
    let radius = 0;
    for (let k = 0; k < m; k += 97) radius = Math.max(radius, centre.distanceTo(new THREE.Vector3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])));
    this.desiSliceView = { centre, normal: eq(0, 90, 1), radius };
    const label = textSprite(
      `DESI's slice: all ${m.toLocaleString('en-US')} of its bright and red galaxies within ${DESI_SLICE_DEC}° of the celestial equator, out to 8 billion years ago. The filaments and voids of the cosmic web`,
      '#ffd9a8',
      0.85,
    );
    label.position.copy(centre).addScaledVector(eq(0, 90, 1), radius * 0.15);
    label.userData.priority = 900;
    this.desiSlice = new THREE.Group();
    this.desiSlice.add(sliceDots, label);
    this.desiSlice.visible = this.desiSliceOn;
    g.add(this.desiSlice);
    this.desiLayer = g;
    g.visible = this.desiOn;
    this.group.add(g);
  }
  /** Show DESI's thin slice in place of its whole (faint) survey. */
  setDesiSlice(on: boolean): void {
    this.desiSliceOn = on;
    if (this.desiSlice) this.desiSlice.visible = on;
  }
  setDesiVisible(on: boolean): void {
    this.desiOn = on;
    if (this.desiLayer) this.desiLayer.visible = on;
  }

  /**
   * Galaxy clusters Planck found by their shadow in the cosmic microwave background
   * (sim/planckClusters.ts), each at its distance: ice-blue points, bigger for heavier clusters
   * (three sizes), the famous ones and the heaviest named.
   */
  private planckLayer?: THREE.Group;
  private planckOn = true;
  setPlanckClusters(clusters: PlanckCluster[]): void {
    const g = new THREE.Group();
    const at = (c: PlanckCluster) => new THREE.Vector3(...galacticToCosmos(c[1], c[2], comovingDistance(c[3])));
    for (const [lo, hi, size] of [
      [0, 4, 4],
      [4, 8, 6.5],
      [8, Infinity, 9],
    ] as const) {
      const pts = clusters.filter((c) => c[4] >= lo && c[4] < hi).map(at);
      const dots = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.PointsMaterial({ color: 0x9fd8ff, size, map: dotTexture(), sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      dots.frustumCulled = false;
      g.add(dots);
    }
    const heaviest = new Set([...clusters].sort((a, b) => b[4] - a[4]).slice(0, 6));
    for (const c of clusters) {
      if (!c[7] && !heaviest.has(c)) continue;
      const s = textSprite(`${planckName(c)}: ${planckMassText(c[4])} · redshift ${c[3]}`, '#bfe6ff', 0.7);
      s.position.copy(at(c));
      s.userData.priority = c[7] ? 760 : 740;
      g.add(s);
    }
    this.planckLayer = g;
    g.visible = this.planckOn;
    this.group.add(g);
  }
  setPlanckVisible(on: boolean): void {
    this.planckOn = on;
    if (this.planckLayer) this.planckLayer.visible = on;
  }

  /**
   * Galaxy clusters eROSITA found by their hot gas's X-rays (sim/erositaClusters.ts), each at its
   * distance: warm gold points, bigger for heavier clusters (three sizes). The heaviest few are named,
   * with Planck's name for them where it has one.
   */
  private erositaLayer?: THREE.Group;
  private erositaOn = true;
  setErositaClusters(data: ErositaClusters): void {
    const g = new THREE.Group();
    const at = (c: ErositaClusters['clusters'][number]) => eq(c[0], c[1], comovingDistance(c[2]));
    for (const [lo, hi, size] of [
      [0, 2, 2.5],
      [2, 5, 4],
      [5, Infinity, 6],
    ] as const) {
      const pts = data.clusters.filter((c) => c[3] >= lo && c[3] < hi).map(at);
      const dots = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.PointsMaterial({ color: 0xffbe6b, size, map: dotTexture(), sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      dots.frustumCulled = false;
      g.add(dots);
    }
    // Planck's layer already names the famous clusters: here the three heaviest and the eight
    // heaviest with Abell names.
    const names = new Map(data.named);
    const abell = data.named.filter(([, n]) => n.startsWith('Abell ')).slice(0, 8).map(([k]) => k);
    for (const i of new Set([0, 1, 2, ...abell])) {
      const c = data.clusters[i];
      if (!c) continue;
      const s = textSprite(`${names.get(i) ?? 'eROSITA cluster'}: ${planckMassText(c[3])} · X-rays ${c[4]}×10⁴⁴ erg/s · redshift ${c[2]}`, '#ffd59a', 0.7);
      s.position.copy(at(c));
      s.userData.priority = names.has(i) ? 745 : 735;
      g.add(s);
    }
    this.erositaLayer = g;
    g.visible = this.erositaOn;
    this.group.add(g);
  }
  setErositaVisible(on: boolean): void {
    this.erositaOn = on;
    if (this.erositaLayer) this.erositaLayer.visible = on;
  }

  /**
   * The giant radio galaxies LOFAR found (sim/giantRadioGalaxies.ts), each at its distance: coral
   * points, bigger for longer lobes (three sizes). Alcyoneus and the three longest are named.
   */
  private giantRadioLayer?: THREE.Group;
  private giantRadioOn = true;
  setGiantRadioGalaxies(data: GiantRadioGalaxies): void {
    const g = new THREE.Group();
    const at = (c: GiantRadioGalaxies['giants'][number]) => eq(c[0], c[1], comovingDistance(c[2]));
    for (const [lo, hi, size] of [
      [0, 1, 2.5],
      [1, 2, 4],
      [2, Infinity, 6],
    ] as const) {
      const pts = data.giants.filter((c) => c[3] >= lo && c[3] < hi).map(at);
      const dots = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.PointsMaterial({ color: 0xff8a5c, size, map: dotTexture(), sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      dots.frustumCulled = false;
      g.add(dots);
    }
    const names = new Map(data.named);
    for (const i of new Set([0, 1, 2, ...names.keys()])) {
      const c = data.giants[i];
      if (!c) continue;
      const s = textSprite(`${names.get(i) ?? `Giant radio galaxy ${c[4].replace(/^(J\d{4})\d*\.\d+([+-]\d{4}).*$/, '$1$2')}`}: lobes ${giantLengthText(c[3])} end to end · redshift ${c[2]}`, '#ffb79a', 0.7);
      s.position.copy(at(c));
      s.userData.priority = names.has(i) ? 750 : 738;
      g.add(s);
    }
    this.giantRadioLayer = g;
    g.visible = this.giantRadioOn;
    this.group.add(g);
  }
  setGiantRadioVisible(on: boolean): void {
    this.giantRadioOn = on;
    if (this.giantRadioLayer) this.giantRadioLayer.visible = on;
  }

  /**
   * Fermi's gamma-ray active galaxies with redshifts (sim/fermi.ts), each at its distance: flat-spectrum
   * radio quasars pink, BL Lac objects violet, the rest (blazars of uncertain type, radio galaxies)
   * lilac; bigger where brighter in gamma rays. The brightest are named.
   */
  private fermiLayer?: THREE.Group;
  private fermiOn = true;
  setFermi(list: FermiAgn[]): void {
    const g = new THREE.Group();
    const at = (a: FermiAgn) => new THREE.Vector3(...galacticToCosmos(a[1], a[2], comovingDistance(a[3])));
    const colour = (cls: string) => (cls === 'fsrq' ? 0xff6ad5 : cls === 'bll' ? 0xb48cff : 0xe6a8ff);
    for (const cls of ['fsrq', 'bll', 'other'])
      for (const [lo, hi, size] of [
        [0, 10, 3.5],
        [10, 50, 5.5],
        [50, Infinity, 8],
      ] as const) {
        const pts = list.filter((a) => (cls === 'other' ? a[4] !== 'fsrq' && a[4] !== 'bll' : a[4] === cls) && a[5] >= lo && a[5] < hi).map(at);
        if (!pts.length) continue;
        const dots = new THREE.Points(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.PointsMaterial({ color: colour(cls), size, map: dotTexture(), sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
        );
        dots.frustumCulled = false;
        g.add(dots);
      }
    // The brightest in gamma rays (the list is sorted by flux), named.
    list.slice(0, 12).forEach((a, k) => {
      const s = textSprite(`${a[0]}: ${fermiClassName(a[4])} · Fermi gamma rays · redshift ${a[3]}`, '#f0b8ff', 0.7);
      s.position.copy(at(a));
      s.userData.priority = 750 - k;
      g.add(s);
    });
    this.fermiLayer = g;
    g.visible = this.fermiOn;
    this.group.add(g);
  }
  setFermiVisible(on: boolean): void {
    this.fermiOn = on;
    if (this.fermiLayer) this.fermiLayer.visible = on;
  }

  /**
   * Galaxies with Webb (NIRSpec) redshifts (sim/jwstGalaxies.ts), each at its distance and coloured by
   * redshift: every deep field is a thin beam back towards the Big Bang. The well-known fields are named.
   */
  private jwstLayer?: THREE.Group;
  private jwstDots?: THREE.Points;
  private jwstOn = true;
  setJwstGalaxies(data: JwstGalaxies): void {
    const g = new THREE.Group();
    const pos = new Float32Array(data.galaxies.length * 3);
    const col = new Float32Array(data.galaxies.length * 3);
    data.galaxies.forEach(([ra, dec, z], i) => {
      pos.set(eq(ra, dec, comovingDistance(z)).toArray(), i * 3);
      col.set(redshiftColour(z), i * 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.jwstDots = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.jwstDots.frustumCulled = false;
    g.add(this.jwstDots);
    for (const [name, ra, dec, count, zMax] of data.fields) {
      if (!name || count < 100) continue;
      const s = textSprite(`${name}: ${count.toLocaleString('en-US')} galaxies with Webb redshifts, out to z ${zMax}`, '#ffc8a0', 0.7);
      s.position.copy(eq(ra, dec, comovingDistance(Math.min(zMax, 6))));
      s.userData.priority = 650;
      g.add(s);
    }
    this.jwstLayer = g;
    g.visible = this.jwstOn;
    this.group.add(g);
  }
  setJwstVisible(on: boolean): void {
    this.jwstOn = on;
    if (this.jwstLayer) this.jwstLayer.visible = on;
  }

  /**
   * Webb's "little red dots" (sim/jwstGalaxies.ts), each at its distance: larger, deep-red points in
   * the same deep fields, one label per survey.
   */
  private lrdLayer?: THREE.Group;
  private lrdDots?: THREE.Points;
  private lrdOn = true;
  setLittleRedDots(data: LittleRedDots): void {
    const g = new THREE.Group();
    const pos = new Float32Array(data.dots.length * 3);
    data.dots.forEach(([, ra, dec, z], i) => pos.set(eq(ra, dec, comovingDistance(z)).toArray(), i * 3));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.lrdDots = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff2a3c, size: 5, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
    this.lrdDots.frustumCulled = false;
    g.add(this.lrdDots);
    const bySurvey = new Map<string, typeof data.dots>();
    for (const d of data.dots) {
      const survey = d[0].split(' ')[0];
      bySurvey.set(survey, [...(bySurvey.get(survey) ?? []), d]);
    }
    for (const [survey, list] of bySurvey) {
      if (list.length < 20) continue;
      const mid = (k: number) => list.map((d) => d[k] as number).sort((a, b) => a - b)[list.length >> 1];
      const s = textSprite(`${survey}: ${list.length} little red dots`, '#ff7080', 0.7);
      s.position.copy(eq(mid(1), mid(2), comovingDistance(mid(3))));
      s.userData.priority = 640;
      g.add(s);
    }
    this.lrdLayer = g;
    g.visible = this.lrdOn;
    this.group.add(g);
  }
  setLittleRedDotsVisible(on: boolean): void {
    this.lrdOn = on;
    if (this.lrdLayer) this.lrdLayer.visible = on;
  }

  /** The Wall as its bursts trace it: their minimum spanning tree, convex hull and largest span. */
  private addWallShape(p: THREE.Vector3[]): void {
    if (p.length < 4 || !this.grbLayer) return;
    // The minimum spanning tree: the shortest set of links joining every burst.
    const tree = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(spanningTree(p)),
      new THREE.LineBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    tree.frustumCulled = false;
    // Its skin: the convex hull of the bursts, faintly gold, brighter at its edges.
    const skin = hullSkin(p, [1, 0.78, 0.35]);
    // Its size: the two bursts farthest apart.
    let span = 0;
    for (const a of p) for (const b of p) span = Math.max(span, a.distanceTo(b));
    const centre = p.reduce((c, v) => c.add(v), new THREE.Vector3()).divideScalar(p.length);
    const size = textSprite(`${p.length} bursts, ${(span * 3.2616e-3).toFixed(0)} billion ly end to end (densest part: 7–10 billion)`, '#ffe3a3', 0.65);
    size.position.copy(centre).addScaledVector(centre.clone().normalize(), -900);
    size.userData.priority = 880;
    this.grbLayer.add(skin, tree, size);
  }

  /**
   * The Saraswati Supercluster (sim/saraswati.ts): its galaxy clusters at their redshifts, the
   * five of the bound core larger and gold, joined by their spanning tree inside a faint hull. It
   * shows from a few thousand Mpc away.
   */
  setSaraswati(members: { l: number; b: number; z: number; core: boolean }[]): void {
    const at = (m: (typeof members)[number]) => new THREE.Vector3(...galacticToCosmos(m.l, m.b, comovingDistance(m.z)));
    const core = members.filter((m) => m.core).length;
    this.addMembers(
      members.map(at),
      { line: 0xffc46b, skin: [1, 0.7, 0.35], label: `${members.length} galaxy clusters · gold: the ${core} of its core`, labelColor: '#ffd59a', fadeFrom: 2500, fadeTo: 5000, labelBack: 60 },
      [dots(members.filter((m) => !m.core).map(at), 0xffb067, 10), dots(members.filter((m) => m.core).map(at), 0xffe08a, 18)],
    );
  }

  /**
   * The walls of galaxy clusters (sim/structures.ts): each wall's Abell clusters joined by their
   * spanning tree inside a faint hull, the way the Saraswati Supercluster is drawn.
   */
  setWalls(galaxies: LocalGalaxy[]): void {
    for (const wall of WALLS) {
      const members = wallMembers(wall, galaxies);
      if (members.length < 4) continue;
      const p = members.map((g) => new THREE.Vector3(...galacticToCosmos(g.l, g.b, g.d)));
      const color = new THREE.Color(...wall.rgb);
      this.addMembers(
        p,
        { line: color.getHex(), skin: wall.rgb, label: `${wall.name}: ${members.length} Abell clusters with redshifts in its region`, labelColor: `#${color.getHexString()}`, fadeFrom: 1500, fadeTo: 3500, labelBack: 40 },
        [dots(p, color.getHex(), 14)],
      );
    }
  }

  /** The Huge-LQG (sim/structures.ts): its 73 quasars at their redshifts, joined the same way. */
  setHugeLqg(quasars: LqgQuasar[]): void {
    const p = quasars.map((q) => new THREE.Vector3(...galacticToCosmos(q.l, q.b, comovingDistance(q.z))));
    this.addMembers(
      p,
      { line: 0xc9a0ff, skin: [0.75, 0.6, 1], label: `${quasars.length} quasars linked within 100 Mpc of each other (Clowes et al. 2013)`, labelColor: '#d9c2ff', fadeFrom: 9000, fadeTo: 20000, labelBack: 300 },
      [dots(p, 0xd7b8ff, 9)],
    );
  }

  private readonly memberShapes: MemberShape[] = [];
  private addMembers(
    p: THREE.Vector3[],
    o: { line: number; skin: [number, number, number]; label: string; labelColor: string; fadeFrom: number; fadeTo: number; labelBack: number },
    points: THREE.Points[],
  ): void {
    if (p.length < 4) return;
    const group = new THREE.Group();
    const tree = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(spanningTree(p)),
      new THREE.LineBasicMaterial({ color: o.line, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    tree.frustumCulled = false;
    const centre = p.reduce((c, v) => c.add(v), new THREE.Vector3()).divideScalar(p.length);
    const label = textSprite(o.label, o.labelColor, 0.65);
    // A little nearer than the middle, so the label isn't buried in the shape.
    label.position.copy(centre).addScaledVector(centre.clone().normalize(), -o.labelBack);
    label.userData.priority = 875;
    group.add(hullSkin(p, o.skin), tree, ...points, label);
    this.memberShapes.push({ group, centre, fadeFrom: o.fadeFrom, fadeTo: o.fadeTo });
    this.group.add(group);
  }

  setGrbsVisible(on: boolean): void {
    this.grbsOn = on;
    if (this.grbLayer) this.grbLayer.visible = on;
  }

  private add(obj: THREE.Object3D, near: number, far: number, strength: number): void {
    const box = new THREE.Box3().setFromObject(obj);
    this.shapes.push({ obj, near, far, centre: box.getCenter(new THREE.Vector3()), strength });
    this.group.add(obj);
  }

  setZoneVisible(on: boolean): void {
    this.zoa.visible = this.zoaLabel.visible = on;
  }

  update(camera: THREE.Camera): void {
    const d0 = camera.position.length();
    (this.zoa.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.35 * THREE.MathUtils.smoothstep(d0, 15, 60) * (1 - THREE.MathUtils.smoothstep(d0, 2500, 6000));
    this.zoaLabel.visible = this.zoa.visible && d0 > 40 && d0 < 2500;
    if (this.voidBubble) {
      // Shows from a few void-widths away out to the cosmic-web scale.
      const dv = camera.position.distanceTo(this.voidCentre);
      const k = THREE.MathUtils.smoothstep(dv, this.voidRadius * 0.6, this.voidRadius * 1.5) * (1 - THREE.MathUtils.smoothstep(dv, this.voidRadius * 25, this.voidRadius * 60));
      (this.voidBubble.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.9 * k;
      (this.voidPoints!.material as THREE.PointsMaterial).opacity = k;
      this.voidLabel!.visible = k > 0.4;
    }
    if (this.jwstLayer?.visible) {
      // Billions of light-years deep: they show once the view is out that far.
      const g = THREE.MathUtils.smoothstep(d0, 150, 1200);
      (this.jwstDots!.material as THREE.PointsMaterial).opacity = 0.9 * g;
      for (const o of this.jwstLayer.children) if (o !== this.jwstDots) o.visible = g > 0.5;
    }
    if (this.desiLayer?.visible) {
      // Beyond the 2MASS web (which ends at ~200 Mpc): it fades in as the view zooms out past it.
      const g = THREE.MathUtils.smoothstep(d0, 120, 900);
      this.desiDots!.visible = !this.desiSliceOn;
      (this.desiDots!.material as THREE.PointsMaterial).opacity = g;
      for (const o of this.desiLayer.children) if (o !== this.desiDots && o !== this.desiSlice) o.visible = g > 0.5 && !this.desiSliceOn;
    }
    if (this.planckLayer?.visible) {
      // Hundreds of millions to billions of light-years away: they show as the view zooms out.
      const g = THREE.MathUtils.smoothstep(d0, 40, 300);
      for (const o of this.planckLayer.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.9 * g;
        else o.visible = g > 0.5;
      }
    }
    if (this.erositaLayer?.visible) {
      // Like Planck's: most are billions of light-years away.
      const g = THREE.MathUtils.smoothstep(d0, 40, 300);
      for (const o of this.erositaLayer.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.85 * g;
        else o.visible = g > 0.5;
      }
    }
    if (this.giantRadioLayer?.visible) {
      // From 100 million to billions of light-years away.
      const g = THREE.MathUtils.smoothstep(d0, 40, 300);
      for (const o of this.giantRadioLayer.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.85 * g;
        else o.visible = g > 0.5;
      }
    }
    if (this.fermiLayer?.visible) {
      // From Markarian 421 (400 million light-years) out to quasars at redshift 3 and more.
      const g = THREE.MathUtils.smoothstep(d0, 30, 300);
      for (const o of this.fermiLayer.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.9 * g;
        else o.visible = g > 0.5;
      }
    }
    if (this.lrdLayer?.visible) {
      const g = THREE.MathUtils.smoothstep(d0, 150, 1200);
      (this.lrdDots!.material as THREE.PointsMaterial).opacity = g;
      for (const o of this.lrdLayer.children) if (o !== this.lrdDots) o.visible = g > 0.5;
    }
    if (this.grbLayer?.visible) {
      // The bursts are billions of light-years away: they show once the view is out that far.
      const g = THREE.MathUtils.smoothstep(d0, 400, 2000);
      for (const o of this.grbLayer.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.9 * g;
        else if (o instanceof THREE.LineSegments) (o.material as THREE.LineBasicMaterial).opacity = 0.55 * g;
        else o.visible = g > 0.5;
      }
    }
    for (const m of this.memberShapes) {
      const k = 1 - THREE.MathUtils.smoothstep(camera.position.distanceTo(m.centre), m.fadeFrom, m.fadeTo);
      m.group.visible = k > 0.01;
      for (const o of m.group.children) {
        if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).opacity = 0.95 * k;
        else if (o instanceof THREE.LineSegments) (o.material as THREE.LineBasicMaterial).opacity = 0.6 * k;
        else if (o instanceof THREE.Mesh) ((o.material as THREE.ShaderMaterial).uniforms.uOpacity.value = k);
        else o.visible = k > 0.5;
      }
    }
    for (const v of this.voids) {
      // Shows from outside it (a few tenths of its radius beyond its edge) out to many radii.
      const dv = camera.position.distanceTo(v.position);
      const r = (v.geometry as THREE.SphereGeometry).parameters.radius;
      const k = THREE.MathUtils.smoothstep(dv, r * 1.05, r * 1.6) * (1 - THREE.MathUtils.smoothstep(dv, r * 25, r * 60));
      // The biggest (the KBC Void around us) faintest, so it doesn't drown what lies inside or behind it.
      (v.material as THREE.ShaderMaterial).uniforms.uOpacity.value = (r > 250 ? 0.3 : 0.8) * k;
      v.visible = k > 0.01;
    }
    // These outlines are hundreds of Mpc away or more, with no label close in: around the Milky Way
    // and the Local Group they would only be stray lines across the sky.
    const local = THREE.MathUtils.smoothstep(d0, 3, 12);
    for (const s of this.shapes) {
      const d = camera.position.distanceTo(s.centre);
      const k = local * THREE.MathUtils.smoothstep(d, s.near * 0.5, s.near) * (1 - THREE.MathUtils.smoothstep(d, s.far, s.far * 2));
      ((s.obj as THREE.Line).material as THREE.LineBasicMaterial).opacity = s.strength * k;
    }
  }
}

