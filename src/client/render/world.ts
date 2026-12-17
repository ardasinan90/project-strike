/**
 * Construction de la scène statique de la carte.
 * Toutes les boîtes d'un même matériau sont fusionnées en une seule géométrie
 * (1 appel de dessin par matériau ≈ 10 au total) avec des UV en coordonnées
 * monde, pour que les textures gardent la même échelle sur toutes les surfaces.
 */
import * as THREE from 'three';
import { MAP_BOXES, SITES, MapBox, Mat } from '../../shared/mapData';
import { TEX_SCALE, makeTexture, siteLetterTexture, skyTexture } from './textures';
import type { Quality } from '../settings';

const MAT_PROPS: Record<Mat, { rough: number; metal: number }> = {
  floor: { rough: 0.95, metal: 0 },
  concrete: { rough: 0.9, metal: 0 },
  building: { rough: 0.85, metal: 0 },
  metal: { rough: 0.55, metal: 0.5 },
  crate: { rough: 0.8, metal: 0 },
  containerRed: { rough: 0.6, metal: 0.35 },
  containerBlue: { rough: 0.6, metal: 0.35 },
  containerYellow: { rough: 0.6, metal: 0.35 },
  hazard: { rough: 0.7, metal: 0 },
  platform: { rough: 0.6, metal: 0.45 },
};

// Faces d'une boîte : normale, et 4 coins (indices dans [minX,minY,minZ]/[max…]).
const FACES: Array<{ n: [number, number, number]; c: Array<[number, number, number]> }> = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function buildMerged(boxes: MapBox[], scale: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const b of boxes) {
    const tall = b.max[1] - b.min[1] > 2;
    for (const f of FACES) {
      // Face inférieure au niveau du sol : invisible, on l'ignore.
      if (f.n[1] === -1 && b.min[1] <= 0.01) continue;
      const base = pos.length / 3;
      for (const c of f.c) {
        const x = c[0] ? b.max[0] : b.min[0];
        const y = c[1] ? b.max[1] : b.min[1];
        const z = c[2] ? b.max[2] : b.min[2];
        pos.push(x, y, z);
        nor.push(...f.n);
        let u: number;
        let v: number;
        if (f.n[0] !== 0) {
          u = z * f.n[0];
          v = y;
        } else if (f.n[1] !== 0) {
          u = x;
          v = z;
        } else {
          u = -x * f.n[2];
          v = y;
        }
        uv.push(u / scale, v / scale);
        // Occlusion ambiante bon marché : les pieds des murs sont plus sombres.
        const ao = f.n[1] === 0 && y <= 0.01 && tall ? 0.55 : f.n[1] === 0 && y <= 0.01 ? 0.72 : f.n[1] === 1 ? 1 : 0.97;
        col.push(ao, ao, ao);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export interface WorldScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setQuality(q: Quality): void;
}

export function buildWorld(renderer: THREE.WebGLRenderer, quality: Quality): WorldScene {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xcdd6dc, 70, 190);

  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b5a48, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(-35, 60, 25);
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  const cam = sun.shadow.camera as THREE.OrthographicCamera;
  cam.left = -48;
  cam.right = 48;
  cam.top = 48;
  cam.bottom = -48;
  cam.near = 10;
  cam.far = 160;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;

  const texSize = quality === 'low' ? 128 : quality === 'medium' ? 256 : quality === 'high' ? 512 : 1024;
  const byMat = new Map<Mat, MapBox[]>();
  for (const b of MAP_BOXES) {
    if (!byMat.has(b.mat)) byMat.set(b.mat, []);
    byMat.get(b.mat)!.push(b);
  }
  const meshes: THREE.Mesh[] = [];
  for (const [mat, list] of byMat) {
    const geo = buildMerged(list, TEX_SCALE[mat]);
    const m = new THREE.MeshStandardMaterial({
      map: makeTexture(mat, texSize, renderer),
      roughness: MAT_PROPS[mat].rough,
      metalness: MAT_PROPS[mat].metal,
      vertexColors: true,
    });
    if (mat === 'hazard') {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
    }
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true;
    mesh.castShadow = mat !== 'floor' && mat !== 'hazard';
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    meshes.push(mesh);
  }

  // Marquages des sites : panneau mural + cercle au sol.
  for (const s of SITES) {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshStandardMaterial({ map: siteLetterTexture(s.id, true), roughness: 0.7 }),
    );
    wall.position.set(...s.label);
    wall.rotation.y = s.labelYaw;
    scene.add(wall);
    const cx = (s.min[0] + s.max[0]) / 2;
    const cz = (s.min[1] + s.max[1]) / 2;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshStandardMaterial({ map: siteLetterTexture(s.id, false), transparent: true, roughness: 0.9, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.02, cz + 2);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  addSkyline(scene);
  addProps(scene);

  const setQuality = (q: Quality) => {
    const shadows = q !== 'low';
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    const size = q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      (sun.shadow as any).map = null;
    }
    // Les matériaux doivent être recompilés quand on active/désactive les ombres.
    scene.traverse((o: THREE.Object3D) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
  };
  setQuality(quality);
  meshes.forEach((m) => m.updateMatrix());
  return { scene, sun, setQuality };
}

/** Silhouette industrielle au-delà de l'enceinte (décor, sans collision). */
function addSkyline(scene: THREE.Scene) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x5d6670, roughness: 0.9 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7a5a44, roughness: 0.85 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (x: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(box, m);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, h / 2, z);
    scene.add(mesh);
  };
  add(-55, -20, 14, 22, 18, dark);
  add(-58, 15, 10, 16, 14, rust);
  add(56, -10, 16, 26, 14, dark);
  add(60, 22, 12, 14, 12, rust);
  add(10, -52, 30, 18, 10, dark);
  add(-20, 52, 26, 14, 10, dark);
  add(25, 55, 12, 20, 10, rust);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
  const chimney = (x: number, z: number, r: number, h: number) => {
    const c = new THREE.Mesh(cyl, rust);
    c.scale.set(r, h, r);
    c.position.set(x, h / 2, z);
    scene.add(c);
    const ring = new THREE.Mesh(cyl, new THREE.MeshStandardMaterial({ color: 0xd8d0c0 }));
    ring.scale.set(r * 1.04, 1.4, r * 1.04);
    ring.position.set(x, h - 3, z);
    scene.add(ring);
  };
  chimney(-48, -40, 2.2, 38);
  chimney(-44, -44, 1.6, 30);
  chimney(48, 40, 2, 34);
  // Silos
  const silo = new THREE.MeshStandardMaterial({ color: 0xbfc4c6, roughness: 0.5, metalness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(cyl, silo);
    s.scale.set(3.5, 18, 3.5);
    s.position.set(-10 + i * 8, 9, -46);
    scene.add(s);
  }
}

/** Petits accessoires visuels sans collision : tuyaux sur les murs, projecteurs. */
function addProps(scene: THREE.Scene) {
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x8a8f93, metalness: 0.6, roughness: 0.4 });
  const cyl = new THREE.CylinderGeometry(0.18, 0.18, 1, 10);
  const pipe = (x: number, y: number, z: number, len: number, axis: 'x' | 'z') => {
    const p = new THREE.Mesh(cyl, pipeMat);
    p.scale.y = len;
    p.position.set(x, y, z);
    if (axis === 'x') p.rotation.z = Math.PI / 2;
    else p.rotation.x = Math.PI / 2;
    scene.add(p);
  };
  pipe(-15.5, 6.6, -4.3, 17, 'x');
  pipe(15.5, 6.6, -4.3, 17, 'x');
  pipe(-6.7, 5.5, 6, 20, 'z');
  pipe(6.7, 5.5, 6, 20, 'z');
  pipe(-39.6, 7.5, 0, 66, 'z');
  pipe(39.6, 7.5, 0, 66, 'z');
  // Lampes de façade (émissives, aucune lumière dynamique ajoutée)
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffd27a, emissiveIntensity: 1.6 });
  const lamp = new THREE.BoxGeometry(0.8, 0.15, 0.3);
  for (const [x, z] of [[-20, -4.2], [-11, -4.2], [11, -4.2], [20, -4.2], [-4, -24.2], [4, -24.2]] as Array<[number, number]>) {
    const l = new THREE.Mesh(lamp, lampMat);
    l.position.set(x, 6, z);
    scene.add(l);
  }
}
