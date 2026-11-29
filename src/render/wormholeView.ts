import * as THREE from 'three';

/**
 * A camera near a wormhole (sim/wormhole.ts), drawn by bending every pixel's line of sight.
 *
 * The camera sits on the wormhole's axis (+z out from the throat, on its own side). For each
 * pixel the shader finds ψ, the angle between its ray and the outward axis, and looks up in the
 * ray table which side the ray ends on and at which angle φ around the axis. The ray's plane
 * holds the axis and the pixel's direction, so its far end points along
 * cos φ ẑ + sin φ ê⊥. The two skies are cube maps captured from the two places the wormhole
 * joins, each turned into the wormhole's frame by its own rotation.
 *
 * Crossing the throat swaps the skies and turns the camera half around the vertical, so that
 * "forward, away from the throat" stays forward (app/wormhole.ts).
 */
export class WormholeView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 10);
  private readonly material: THREE.ShaderMaterial;
  private table?: THREE.DataTexture;

  constructor() {
    this.camera.rotation.order = 'YXZ';
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uTable: { value: null },
        uN: { value: 1 },
        uNear: { value: null },
        uFar: { value: null },
        uNearRot: { value: new THREE.Matrix3() },
        uFarRot: { value: new THREE.Matrix3() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vNdc;
        void main() {
          vNdc = position.xy;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform mat4 uInvProj;
        uniform mat4 uCamWorld;
        uniform sampler2D uTable;
        uniform float uN;
        uniform samplerCube uNear;
        uniform samplerCube uFar;
        uniform mat3 uNearRot;
        uniform mat3 uFarRot;
        varying vec2 vNdc;
        void main() {
          vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
          vec3 dir = normalize(mat3(uCamWorld) * (v.xyz / v.w));
          float psi = acos(clamp(dir.z, -1.0, 1.0));
          vec4 t = texture2D(uTable, vec2((psi / 3.14159265) * (uN - 1.0) / uN + 0.5 / uN, 0.5));
          if (t.g == 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } // circling the throat
          vec2 side = dir.xy;
          float s = length(side);
          vec3 perp = s > 1e-6 ? vec3(side / s, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 n = cos(t.r) * vec3(0.0, 0.0, 1.0) + sin(t.r) * perp;
          vec3 c = t.g > 0.0 ? textureCube(uNear, uNearRot * n).rgb : textureCube(uFar, uFarRot * n).rgb;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** The skies: `near` is the side the camera is on. */
  setSkies(near: THREE.Texture, nearRot: THREE.Matrix3, far: THREE.Texture, farRot: THREE.Matrix3): void {
    const u = this.material.uniforms;
    u.uNear.value = near;
    u.uFar.value = far;
    u.uNearRot.value.copy(nearRot);
    u.uFarRot.value.copy(farRot);
  }

  /** A new ray table (pairs of φ and side over ψ from 0 to π). */
  setTable(pairs: Float32Array): void {
    const n = pairs.length / 2;
    const data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) data.set([pairs[i * 2], pairs[i * 2 + 1], 0, 1], i * 4);
    if (!this.table || this.table.image.width !== n) {
      this.table?.dispose();
      this.table = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.FloatType);
      this.table.magFilter = this.table.minFilter = THREE.NearestFilter;
      this.material.uniforms.uTable.value = this.table;
      this.material.uniforms.uN.value = n;
    } else {
      (this.table.image.data as Float32Array).set(data);
    }
    this.table.needsUpdate = true;
  }

  get ready(): boolean {
    return !!this.table && !!this.material.uniforms.uNear.value;
  }

  /** Point the camera (yaw about the vertical, pitch up) and size it to the screen. */
  aim(yaw: number, pitch: number, aspect: number): void {
    this.camera.aspect = aspect;
    // On a tall (phone) screen the panel covers the lower part: centre the view higher up.
    if (aspect < 1) this.camera.setViewOffset(1000 * aspect, 1000, 0, 180, 1000 * aspect, 1000);
    else this.camera.clearViewOffset();
    this.camera.rotation.set(pitch, yaw, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.material.uniforms.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    this.material.uniforms.uCamWorld.value.copy(this.camera.matrixWorld);
  }
}

/** A rotation taking the wormhole frame's +z to `axis` (keeping `up` as near vertical as it can). */
export function frameRotation(axis: THREE.Vector3, up = new THREE.Vector3(0, 1, 0)): THREE.Matrix3 {
  const z = axis.clone().normalize();
  const ref = Math.abs(z.dot(up)) > 0.99 ? new THREE.Vector3(1, 0, 0) : up;
  const x = new THREE.Vector3().crossVectors(ref, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
}

/**
 * Our own sky, for the home side: the real bright stars (render/starfield.ts) with the Milky Way's
 * band and bulge as a soft glow, in the stars' frame (ecliptic, scene axes x, z, −y).
 */
export function homeSkyScene(stars: THREE.Object3D, galacticCentre: THREE.Vector3, galacticPole: THREE.Vector3): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const band = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uGc: { value: galacticCentre.clone().normalize() }, uPole: { value: galacticPole.clone().normalize() } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uGc;
        uniform vec3 uPole;
        varying vec3 vDir;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 d = normalize(vDir);
          float b = asin(clamp(dot(d, uPole), -1.0, 1.0));
          float towardCentre = dot(d, uGc);
          float disc = exp(-pow(b / 0.11, 2.0)) * (0.35 + 0.65 * smoothstep(-0.3, 1.0, towardCentre));
          float bulge = exp(-pow(acos(clamp(towardCentre, -1.0, 1.0)) / 0.22, 2.0));
          // A dark dust lane along the middle of the band.
          float dust = 1.0 - 0.55 * exp(-pow(b / 0.025, 2.0)) * smoothstep(-0.2, 0.8, towardCentre);
          vec3 c = vec3(0.92, 0.86, 0.75) * (0.16 * disc + 0.22 * bulge) * dust;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  band.renderOrder = -20;
  scene.add(band, stars);
  return scene;
}
