import * as THREE from 'three';
import { comovingDistance } from '../sim/cosmology';
import { euclidWidth, type EuclidPhoto } from '../sim/euclidPhotos';
import { galacticToCosmos } from '../sim/galaxies';

/**
 * Euclid's pictures laid into the Universe map: each one a square in the plane of the sky at its
 * target's distance, facing Earth, as wide as the patch of sky it shows, seen through a soft round
 * window. It fades in when it is big on screen and seen from roughly our side (from elsewhere a
 * flat picture would give itself away), and the drawn shapes of the galaxies in it give way to it.
 */
interface Item {
  photo: EuclidPhoto;
  mesh: THREE.Mesh;
  centre: THREE.Vector3;
  /** Unit vector from Earth to the picture's centre. */
  dir: THREE.Vector3;
  width: number;
  opacity: number;
}

/** A soft round window (alpha map): the picture fades out well inside its square. */
function edgeTexture(): THREE.Texture {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(i + 0.5 - n / 2, j + 0.5 - n / 2) / n;
      const a = Math.round(255 * (1 - THREE.MathUtils.smoothstep(r, 0.3, 0.5)));
      data.set([a, a, a, 255], (j * n + i) * 4);
    }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class EuclidPhotos {
  readonly group = new THREE.Group();
  private items: Item[] = [];
  private on = true;
  private readonly edge = edgeTexture();
  private readonly loader = new THREE.TextureLoader();

  /** `locate` gives a map entry's position, for pictures laid in at its distance. */
  set(photos: EuclidPhoto[], baseUrl: string, locate: (name: string) => THREE.Vector3 | undefined): void {
    for (const it of this.items) {
      this.group.remove(it.mesh);
      it.mesh.geometry.dispose();
      (it.mesh.material as THREE.MeshBasicMaterial).map?.dispose();
      (it.mesh.material as THREE.Material).dispose();
    }
    this.items = [];
    for (const photo of photos) {
      const anchor = photo.at ? locate(photo.at) : undefined;
      const d = anchor ? anchor.length() : photo.z !== undefined ? comovingDistance(photo.z) : undefined;
      if (d === undefined) continue;
      const dir = new THREE.Vector3(...galacticToCosmos(photo.l, photo.b, 1));
      const l = (photo.l * Math.PI) / 180;
      const b = (photo.b * Math.PI) / 180;
      // Galactic east (+l) and north (+b) on the sky, in the map's frame (as galacticToCosmos).
      const east = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
      const north = new THREE.Vector3(-Math.sin(b) * Math.cos(l), Math.cos(b), Math.sin(b) * Math.sin(l));
      const width = euclidWidth(photo, d);
      const centre = dir.clone().multiplyScalar(d);
      // Seen from Earth, galactic east is to the left: the picture's x runs west.
      const geo = new THREE.BufferGeometry();
      const corner = (u: number, v: number) => centre.clone().addScaledVector(east, -(u - 0.5) * width).addScaledVector(north, (v - 0.5) * width);
      const pts = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => p.toArray()), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      const map = this.loader.load(`${baseUrl}data/euclid/${photo.slug}.jpg`);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      // Drawn over the map's points (not added to them): the picture has its own stars and galaxies.
      const mat = new THREE.MeshBasicMaterial({ map, alphaMap: this.edge, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ photo, mesh, centre, dir, width, opacity: 0 });
    }
  }

  setVisible(on: boolean): void {
    this.on = on;
  }

  /** The picture laid in at a map entry, if any (for the fly-to view). */
  photoAt(name: string): { centre: THREE.Vector3; dir: THREE.Vector3; width: number } | undefined {
    return this.items.find((it) => it.photo.at === name || it.photo.dims.includes(name));
  }

  /** All pictures, for labels and search. */
  get photos(): { photo: EuclidPhoto; centre: THREE.Vector3; width: number }[] {
    return this.items;
  }

  /**
   * Fade each picture by its size on screen and how near the view is to the line from Earth;
   * returns how much each dimmed galaxy should give way (0 = drawn as usual, 1 = hidden).
   */
  update(camera: THREE.Camera, pxPerUnit: number, enabled: boolean): Map<string, number> {
    const dims = new Map<string, number>();
    const toCam = new THREE.Vector3();
    for (const it of this.items) {
      toCam.subVectors(camera.position, it.centre);
      const dist = toCam.length();
      const px = (it.width * pxPerUnit) / Math.max(dist, 1e-9);
      // Facing: 1 looking from Earth's side straight on, 0 from 40° off and beyond.
      const facing = -toCam.dot(it.dir) / Math.max(dist, 1e-12);
      const o = this.on && enabled ? THREE.MathUtils.smoothstep(facing, 0.77, 0.94) * THREE.MathUtils.smoothstep(px, 60, 200) : 0;
      it.opacity = o;
      it.mesh.visible = o > 0.002;
      (it.mesh.material as THREE.MeshBasicMaterial).opacity = o;
      for (const n of it.photo.dims) dims.set(n, Math.max(dims.get(n) ?? 0, o));
    }
    return dims;
  }
}
