/**
 * Images individuelles des skins, générées dans le navigateur à partir des
 * modèles 3D (un rendu par skin, une seule fois par session). Rien à
 * télécharger, et l'image correspond toujours exactement au modèle en jeu.
 */
import * as THREE from 'three';
import { createCharacter, CharacterLook } from './character';

const W = 220;
const H = 280;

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
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0x8890a8, 0x15100f, 1.1));
  const key = new THREE.DirectionalLight(0xfff0e0, 2.6);
  key.position.set(-1.5, 2.5, 3);
  scene.add(key);
  const rim = new THREE.PointLight(0xff3030, 6, 6, 1.5);
  rim.position.set(1.2, 1.8, -1.2);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 20);
  camera.position.set(0.35, 1.3, 3.6);
  camera.lookAt(0, 1.05, 0);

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
    ch.root.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    requestAnimationFrame(next); // une image par trame : pas de blocage de l'interface
  };
  requestAnimationFrame(next);
}
