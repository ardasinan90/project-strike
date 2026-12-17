/**
 * Images individuelles des skins, générées dans le navigateur à partir des
 * modèles 3D (un rendu par skin, une seule fois par session). Rien à
 * télécharger, et l'image correspond toujours exactement au modèle en jeu.
 */
import * as THREE from 'three';
import { createCharacter, CharacterLook } from './character';
import { GUN_MODELS, buildGun } from './gunModels';

const W = 280;
const H = 360;

export function renderThumbnails(
  items: Array<{ id: string; look: CharacterLook; tint: string }>,
  onEach: (id: string, url: string) => void,
) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return; // pas de WebGL : les cartes gardent leur fond coloré
  }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xb9c9e8, 0x17121b, 1.45));
  const fill = new THREE.DirectionalLight(0xe4efff, 1.35);
  fill.position.set(2.5, 2.2, 2.8);
  scene.add(fill);
  const key = new THREE.DirectionalLight(0xfff0e0, 3.2);
  key.position.set(-2.2, 3.4, 4.2);
  key.castShadow = true;
  scene.add(key);
  const rim = new THREE.PointLight(0xff3030, 9, 7, 1.5);
  rim.position.set(1.2, 1.8, -1.2);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 20);
  camera.position.set(0.32, 1.38, 4.35);
  camera.lookAt(0, 0.98, 0);
  // Petit socle et halo de studio : les portraits restent transparents et s'intègrent aux cartes.
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.68, 0.07, 40),
    new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.32, metalness: 0.72 }),
  );
  plinth.position.y = -0.035;
  scene.add(plinth);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.61, 0.012, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xff3434 }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.01;
  scene.add(halo);

  let i = 0;
  const next = () => {
    if (i >= items.length) {
      renderer.dispose();
      renderer.forceContextLoss?.();
      return;
    }
    const it = items[i++];
    const ch = createCharacter(it.look);
    ch.setIdle(true);
    ch.root.rotation.y = Math.PI - 0.35;
    ch.update(0.016, 0, 0, 0, true);
    rim.color.set(it.tint);
    scene.add(ch.root);
    renderer.render(scene, camera);
    try {
      onEach(it.id, renderer.domElement.toDataURL('image/png'));
    } catch {
      /* ignoré */
    }
    scene.remove(ch.root);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    ch.root.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      geometries.add(m.geometry);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((material: THREE.Material) => {
        materials.add(material);
        const textured = material as THREE.MeshStandardMaterial;
        textured.map?.dispose();
        textured.emissiveMap?.dispose();
      });
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    requestAnimationFrame(next); // une image par trame : pas de blocage de l'interface
  };
  requestAnimationFrame(next);
}

// ------------------------------------------------------------------ Armes

/** Cadre la caméra pour montrer l'arme de profil, quelle que soit sa longueur. */
function frameGun(camera: THREE.PerspectiveCamera, obj: THREE.Object3D, aspect: number) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  obj.position.sub(center);
  const fit = Math.max(size.z / aspect, size.y) * 0.62;
  const dist = fit / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set(dist * 0.98, dist * 0.12, dist * 0.18);
  camera.lookAt(0, 0, 0);
}

function gunScene() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x221a16, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(2, 3, 1.5);
  const rim = new THREE.DirectionalLight(0xff4a3a, 1.6);
  rim.position.set(-2, 1, -2);
  scene.add(key, rim);
  return scene;
}

/** Images individuelles des armes, rendues une fois par session depuis leurs modèles 3D. */
export function renderGunThumbs(ids: string[], onEach: (id: string, url: string) => void) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return;
  }
  const w = 320;
  const h = 150;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = gunScene();
  const camera = new THREE.PerspectiveCamera(22, w / h, 0.01, 30);
  let i = 0;
  const next = () => {
    if (i >= ids.length) {
      renderer.dispose();
      renderer.forceContextLoss?.();
      return;
    }
    const id = ids[i++];
    const built = buildGun(GUN_MODELS[id] ?? GUN_MODELS.vk7);
    const holder = new THREE.Group();
    holder.add(built.group);
    scene.add(holder);
    frameGun(camera, built.group, w / h);
    renderer.render(scene, camera);
    try {
      onEach(id, renderer.domElement.toDataURL('image/png'));
    } catch {
      /* ignoré */
    }
    scene.remove(holder);
    holder.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

/** Aperçu 3D rotatif d'une arme dans un élément de l'interface. */
export class GunPreview {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = gunScene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.01, 30);
  private holder = new THREE.Group();
  private raf = 0;
  private dragging = false;
  private lastX = 0;
  private yaw = 0.6;
  private auto = true;

  constructor(private host: HTMLElement) {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      host.classList.add('no3d');
      return;
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.appendChild(this.renderer.domElement);
    this.scene.add(this.holder);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e: PointerEvent) => {
      this.dragging = true;
      this.auto = false;
      this.lastX = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.yaw += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => (this.dragging = false));
  }

  show(id: string) {
    if (!this.renderer) return;
    this.holder.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.holder.clear();
    const built = buildGun(GUN_MODELS[id] ?? GUN_MODELS.vk7);
    this.holder.add(built.group);
    const r = this.host.getBoundingClientRect();
    const w = Math.max(160, r.width);
    const h = Math.max(100, r.height);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.holder.rotation.set(0, 0, 0);
    frameGun(this.camera, built.group, w / h);
    this.auto = true;
    if (!this.raf) this.loop();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.renderer || !this.host.isConnected || this.host.offsetParent === null) return;
    if (this.auto) this.yaw += 0.008;
    this.holder.rotation.y = Math.sin(this.yaw) * 0.9;
    this.renderer.render(this.scene, this.camera);
  };
}
