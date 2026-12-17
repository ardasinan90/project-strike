/**
 * Lobby 3D de l'écran d'accueil : le personnage du joueur au repos sur une
 * plateforme, devant un décor industriel nocturne, avec éclairage de scène
 * (lumière principale + contre-jours rouge et violet), poussières en
 * suspension et caméra cinématique qui dérive lentement.
 * Le joueur peut faire pivoter son personnage en glissant.
 */
import * as THREE from 'three';
import { createCharacter, Character, CharacterLook, PLAYER_LOOK } from './character';
import type { Quality } from '../settings';

const DUST = 260;

export class Lobby {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  character: Character;
  private turntable = new THREE.Group();
  private key: THREE.SpotLight;
  private rimR: THREE.PointLight;
  private rimV: THREE.PointLight;
  private dust: THREE.Points;
  private dustVel = new Float32Array(DUST);
  private ring: THREE.Mesh;
  private beams: THREE.Mesh[] = [];
  private t = 0;
  private spin = 0; // rotation imposée par le joueur
  private spinVel = 0;
  private framing = 0.5; // 0 = personnage au centre, 1 = décalé à droite

  constructor(look: CharacterLook = PLAYER_LOOK) {
    const s = this.scene;
    s.background = new THREE.Color(0x07080b);
    s.fog = new THREE.Fog(0x0a0b10, 9, 34);

    s.add(new THREE.HemisphereLight(0x9eb7dc, 0x120d10, 0.72));
    this.key = new THREE.SpotLight(0xfff1e0, 78, 22, 0.38, 0.58, 1.5);
    this.key.position.set(-2.6, 5.2, 3.6);
    this.key.target.position.set(0, 1.1, 0);
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0005;
    s.add(this.key, this.key.target);
    this.rimR = new THREE.PointLight(0xff2638, 34, 11, 1.45);
    this.rimR.position.set(1.8, 2.3, -1.6);
    this.rimV = new THREE.PointLight(0x7654ff, 26, 11, 1.45);
    this.rimV.position.set(-2.0, 1.6, -1.8);
    s.add(this.rimR, this.rimV);
    const topLight = new THREE.PointLight(0x9fdcff, 12, 8, 1.8);
    topLight.position.set(0, 4.2, 0.5);
    s.add(topLight);

    // Sol : grande dalle sombre + plateforme circulaire + anneau lumineux
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(40, 48),
      new THREE.MeshStandardMaterial({ color: 0x0d0f13, roughness: 0.35, metalness: 0.6 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const plat = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.45, 0.12, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.4, metalness: 0.7 }),
    );
    plat.position.y = 0.06;
    plat.receiveShadow = true;
    s.add(plat);
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.018, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
    );
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.121;
    s.add(this.ring);
    const grid = new THREE.GridHelper(40, 40, 0x2a1418, 0x15161c);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    grid.position.y = 0.002;
    s.add(grid);

    this.buildBackdrop();
    this.dust = this.buildDust();
    s.add(this.dust);

    this.character = createCharacter(look);
    this.character.setIdle(true);
    this.turntable.position.y = 0.12;
    this.turntable.add(this.character.root);
    s.add(this.turntable);
  }

  /** Décor : silhouettes de bâtiments, fenêtres lumineuses, emblème, faisceaux. */
  private buildBackdrop() {
    const s = this.scene;
    const wall = new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.9 });
    const win = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const winV = new THREE.MeshBasicMaterial({ color: 0x9b5cff });
    const winW = new THREE.MeshBasicMaterial({ color: 0xffc98a });
    const boxG = new THREE.BoxGeometry(1, 1, 1);
    const blocks: Array<[number, number, number, number, number]> = [
      [-7, -9, 4, 9, 3], [-3.2, -11, 3, 13, 3], [3.5, -10, 4, 11, 3], [8, -8, 3.5, 7, 3],
      [-11, -6, 3, 6, 4], [11.5, -5, 3, 5, 4], [0, -15, 6, 16, 4],
    ];
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (const [x, z, w, h, d] of blocks) {
      const b = new THREE.Mesh(boxG, wall);
      b.scale.set(w, h, d);
      b.position.set(x, h / 2, z);
      s.add(b);
      // Fenêtres : petites bandes lumineuses sur la façade
      for (let i = 0; i < Math.floor(h * 1.2); i++) {
        if (rnd() < 0.45) continue;
        const m = new THREE.Mesh(boxG, rnd() < 0.55 ? win : rnd() < 0.5 ? winV : winW);
        m.scale.set(0.35 + rnd() * 0.5, 0.08, 0.02);
        m.position.set(x - w / 2 + 0.4 + rnd() * (w - 0.8), 0.6 + rnd() * (h - 1), z + d / 2 + 0.011);
        s.add(m);
      }
    }
    // Pylônes et câbles
    const pole = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.7, metalness: 0.5 });
    for (const x of [-5.5, 5.8]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 9, 8), pole);
      p.position.set(x, 4.5, -5);
      s.add(p);
      const lamp = new THREE.Mesh(boxG, winW);
      lamp.scale.set(0.5, 0.1, 0.2);
      lamp.position.set(x, 8.8, -4.88);
      s.add(lamp);
    }
    // Emblème géant (forme originale du logo) en contre-jour
    const shape = new THREE.Shape();
    const pts: Array<[number, number]> = [[6, 8], [36, 8], [28, 18], [18, 18], [14, 24], [26, 24], [16, 40], [6, 40], [14, 26], [8, 26]];
    pts.forEach(([x, y], i) => (i ? shape.lineTo(x / 10, -y / 10) : shape.moveTo(x / 10, -y / 10)));
    const emblem = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0x2a0a0c, emissive: 0xe8251a, emissiveIntensity: 0.9, roughness: 0.5 }),
    );
    emblem.scale.setScalar(1.3);
    emblem.position.set(-2.8, 7.6, -8.2);
    s.add(emblem);
    // Faisceaux lumineux (cônes additifs) donnant une impression de volume
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff3a3a, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    for (const [x, rz, c] of [[-1.6, 0.35, 0xff3a3a], [1.9, -0.4, 0x8a4dff], [0.2, 0.05, 0xfff0e0]] as Array<[number, number, number]>) {
      const m = beamMat.clone();
      m.color.setHex(c);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 9, 24, 1, true), m);
      beam.position.set(x, 4.5, -2.5);
      beam.rotation.z = rz;
      s.add(beam);
      this.beams.push(beam);
    }
  }

  private buildDust(): THREE.Points {
    const pos = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 1] = Math.random() * 6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
      this.dustVel[i] = 0.05 + Math.random() * 0.15;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,200,180,1)');
    grd.addColorStop(1, 'rgba(255,200,180,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: 0.05, map: tex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
  }

  setQuality(q: Quality) {
    this.key.castShadow = q !== 'low';
    this.dust.visible = q !== 'low';
    this.scene.traverse((o: THREE.Object3D) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
  }

  /** Remplace l'apparence du personnage affiché (aperçu d'un skin). */
  setLook(look: CharacterLook) {
    const old = this.character.root;
    this.turntable.remove(old);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    old.traverse((o: THREE.Object3D) => {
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
    this.character = createCharacter(look);
    this.character.setIdle(true);
    this.turntable.add(this.character.root);
  }

  /** Glisser horizontalement fait pivoter le personnage. */
  drag(dxPx: number) {
    this.spinVel = dxPx * 0.012;
    this.spin += dxPx * 0.01;
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    // Sur écran large, le personnage est décalé à droite pour laisser la place au menu.
    this.framing = w / h > 1.25 ? 1 : 0;
    this.camera.fov = w / h > 1 ? 30 : 44;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    // Rotation lente automatique + inertie du glissé
    this.spinVel *= Math.pow(0.04, dt);
    this.spin += this.spinVel * dt * 60 * 0.1;
    // Le personnage regarde vers -Z : on le tourne d'un demi-tour pour qu'il fasse face à la caméra.
    this.turntable.rotation.y = Math.PI - 0.45 + Math.sin(t * 0.18) * 0.35 + this.spin;
    this.character.update(dt, 0, 0, 0, true);

    // Caméra cinématique : légère dérive et respiration du cadrage
    const side = this.framing * -1.05;
    this.camera.position.set(side + Math.sin(t * 0.13) * 0.18, 1.55 + Math.sin(t * 0.21) * 0.05, 5.4 + Math.sin(t * 0.09) * 0.2);
    this.camera.lookAt(side + 0.02, 1.15, 0);

    // Lumières vivantes
    this.rimR.intensity = 26 + Math.sin(t * 1.3) * 3;
    this.rimV.intensity = 20 + Math.sin(t * 0.9 + 1) * 3;
    (this.ring.material as THREE.MeshBasicMaterial).color.setHSL(0, 1, 0.5 + Math.sin(t * 2) * 0.06);
    this.beams.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).opacity = 0.045 + Math.sin(t * 0.7 + i * 2) * 0.015));

    // Poussières qui montent doucement
    const p = this.dust.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < DUST; i++) {
      p[i * 3 + 1] += this.dustVel[i] * dt;
      p[i * 3] += Math.sin(t * 0.5 + i) * 0.002;
      if (p[i * 3 + 1] > 6) p[i * 3 + 1] = 0;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
  }
}
