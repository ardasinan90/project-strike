/**
 * Personnage stylisé en volumes simples (style hybride militaire/futuriste).
 * Utilisé pour le mannequin d'entraînement et pour le joueur en vue TPS.
 * Les vrais modèles animés (glTF) remplaceront ce module en Phase 2.
 */
import * as THREE from 'three';

export interface CharacterColors {
  suit: number;
  vest: number;
  accent: number; // couleur émissive (visière, bandes)
  skin: number;
}

export interface Character {
  root: THREE.Group;
  /** speed : m/s horizontaux ; crouch : 0..1 ; pitch : visée verticale (rad). */
  update(dt: number, speed: number, crouch: number, pitch: number, onGround: boolean): void;
  flash(): void;
  setVisible(v: boolean): void;
  muzzleWorld(out: THREE.Vector3): THREE.Vector3;
}

export function createCharacter(c: CharacterColors): Character {
  const root = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: c.suit, roughness: 0.85 });
  const vest = new THREE.MeshStandardMaterial({ color: c.vest, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: c.skin, roughness: 0.8 });
  const accent = new THREE.MeshStandardMaterial({ color: c.accent, emissive: c.accent, emissiveIntensity: 1.4 });
  const gun = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.5, metalness: 0.5 });
  const box = (w: number, h: number, d: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.castShadow = true;
    return mesh;
  };

  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [leg, x] of [[legL, -0.12], [legR, 0.12]] as Array<[THREE.Group, number]>) {
    leg.position.set(x, 0, 0);
    const thigh = box(0.17, 0.46, 0.2, suit);
    thigh.position.y = -0.23;
    const shin = box(0.15, 0.44, 0.17, suit);
    shin.position.y = -0.66;
    const boot = box(0.17, 0.1, 0.28, gun);
    boot.position.set(0, -0.84, -0.04);
    const pad = box(0.17, 0.1, 0.06, vest);
    pad.position.set(0, -0.46, -0.11);
    leg.add(thigh, shin, boot, pad);
    hips.add(leg);
  }

  const torso = new THREE.Group();
  hips.add(torso);
  const chest = box(0.48, 0.58, 0.26, suit);
  chest.position.y = 0.3;
  const plate = box(0.44, 0.42, 0.32, vest);
  plate.position.set(0, 0.34, 0);
  const strip = box(0.3, 0.035, 0.01, accent);
  strip.position.set(0, 0.42, -0.165);
  const pack = box(0.36, 0.38, 0.14, vest);
  pack.position.set(0, 0.32, 0.2);
  torso.add(chest, plate, strip, pack);

  const head = new THREE.Group();
  head.position.y = 0.72;
  torso.add(head);
  const face = box(0.22, 0.25, 0.23, skin);
  face.position.y = 0.06;
  const helmet = box(0.27, 0.15, 0.29, vest);
  helmet.position.set(0, 0.17, 0.01);
  const visor = box(0.23, 0.06, 0.02, accent);
  visor.position.set(0, 0.07, -0.125);
  head.add(face, helmet, visor);

  // Bras + arme tenus en position de tir, pivotent avec la visée.
  const aim = new THREE.Group();
  aim.position.set(0, 0.52, 0);
  torso.add(aim);
  const armR = box(0.12, 0.12, 0.5, suit);
  armR.position.set(0.2, -0.05, -0.2);
  armR.rotation.y = -0.25;
  const armL = box(0.11, 0.11, 0.55, suit);
  armL.position.set(-0.08, -0.08, -0.32);
  armL.rotation.y = 0.5;
  const rifle = new THREE.Group();
  rifle.position.set(0.1, -0.02, -0.45);
  const body = box(0.07, 0.11, 0.55, gun);
  const barrel = box(0.035, 0.035, 0.3, gun);
  barrel.position.z = -0.42;
  const mag = box(0.05, 0.16, 0.08, gun);
  mag.position.set(0, -0.11, -0.06);
  const glow = box(0.075, 0.015, 0.25, accent);
  glow.position.set(0, 0.03, -0.05);
  rifle.add(body, barrel, mag, glow);
  const flashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.35),
    new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  flashMesh.position.z = -0.62;
  rifle.add(flashMesh);
  aim.add(armR, armL, rifle);

  let phase = 0;
  let flashT = 0;
  const tmp = new THREE.Vector3();

  return {
    root,
    update(dt, speed, crouch, pitch, onGround) {
      phase += dt * (speed > 0.2 && onGround ? 4 + speed * 1.2 : 0);
      const swing = Math.min(1, speed / 5) * 0.6;
      legL.rotation.x = Math.sin(phase) * swing;
      legR.rotation.x = -Math.sin(phase) * swing;
      hips.position.y = 0.88 - crouch * 0.42 + Math.abs(Math.cos(phase)) * swing * 0.03;
      legL.scale.y = legR.scale.y = 1 - crouch * 0.18;
      legL.rotation.x += crouch * -0.9;
      legR.rotation.x += crouch * 0.4;
      torso.rotation.x = crouch * 0.15;
      aim.rotation.x = pitch;
      head.rotation.x = pitch * 0.6;
      if (!onGround) {
        legL.rotation.x = -0.5;
        legR.rotation.x = 0.3;
      }
      flashT = Math.max(0, flashT - dt);
      (flashMesh.material as THREE.MeshBasicMaterial).opacity = flashT > 0 ? 1 : 0;
      flashMesh.rotation.z = Math.random() * Math.PI;
    },
    flash() {
      flashT = 0.05;
    },
    setVisible(v) {
      root.visible = v;
    },
    muzzleWorld(out) {
      flashMesh.getWorldPosition(tmp);
      return out.copy(tmp);
    },
  };
}
