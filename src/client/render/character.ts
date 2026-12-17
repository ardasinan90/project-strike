/**
 * Personnage procédural (militaire futuriste) : volumes arrondis, plaques de
 * gilet, poches, genouillères, casque ou capuche, masque, sac à dos, arme.
 * Construit en code (aucun fichier à charger), ~60 maillages partageant
 * quelques matériaux, donc léger sur mobile.
 *
 * `CharacterLook` décrit l'apparence : il servira à différencier les agents
 * (Phase 3 de la refonte).
 */
import * as THREE from 'three';

export type Headgear = 'helmet' | 'hood' | 'cap' | 'bare';

export interface CharacterLook {
  suit: number; // tenue
  armor: number; // plaques, casque
  accent: number; // éléments lumineux
  skin: number;
  hair: number;
  headgear: Headgear;
  mask: boolean;
  headphones: boolean;
}

/** Compatibilité avec l'ancien format de couleurs. */
export interface CharacterColors {
  suit: number;
  vest: number;
  accent: number;
  skin: number;
}

export interface Character {
  root: THREE.Group;
  /** speed : m/s horizontaux ; crouch : 0..1 ; pitch : visée verticale (rad). */
  update(dt: number, speed: number, crouch: number, pitch: number, onGround: boolean): void;
  flash(): void;
  setVisible(v: boolean): void;
  muzzleWorld(out: THREE.Vector3): THREE.Vector3;
  /** Intensité de la respiration et de l'attitude « au repos » (lobby). */
  setIdle(on: boolean): void;
}

const toLook = (c: CharacterLook | CharacterColors): CharacterLook =>
  'armor' in c
    ? c
    : { suit: c.suit, armor: c.vest, accent: c.accent, skin: c.skin, hair: 0x2a1d14, headgear: 'helmet', mask: false, headphones: false };

export function createCharacter(input: CharacterLook | CharacterColors): Character {
  const look = toLook(input);
  const root = new THREE.Group();
  const M = {
    suit: new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.92 }),
    armor: new THREE.MeshStandardMaterial({ color: look.armor, roughness: 0.45, metalness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.3 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.75 }),
    hair: new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.9 }),
    accent: new THREE.MeshStandardMaterial({ color: look.accent, emissive: look.accent, emissiveIntensity: 1.8, roughness: 0.4 }),
    gun: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, metalness: 0.65 }),
    gunMid: new THREE.MeshStandardMaterial({ color: 0x3c4047, roughness: 0.45, metalness: 0.5 }),
  };
  const meshes: THREE.Mesh[] = [];
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    parent.add(m);
    meshes.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
  const sph = (r: number) => new THREE.SphereGeometry(r, 16, 12);
  const cyl = (r1: number, r2: number, h: number, seg = 12) => new THREE.CylinderGeometry(r1, r2, h, seg);

  // ---------------------------------------------------------------- Jambes
  const hips = new THREE.Group();
  hips.position.y = 0.93;
  root.add(hips);
  add(hips, box(0.36, 0.14, 0.22), M.suit, 0, 0.02, 0);
  add(hips, box(0.4, 0.05, 0.25), M.strap, 0, 0.08, 0); // ceinture
  add(hips, box(0.07, 0.08, 0.05), M.armor, 0.1, 0.07, -0.13); // boucle/poche
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.1, -0.02, 0);
    hips.add(leg);
    add(leg, cap(0.085, 0.3), M.suit, 0, -0.22, 0);
    add(leg, box(0.08, 0.12, 0.05), M.strap, side * 0.07, -0.2, 0.0); // poche de cuisse
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    leg.add(knee);
    add(knee, cap(0.07, 0.3), M.suit, 0, -0.2, 0);
    add(knee, box(0.12, 0.1, 0.05), M.armor, 0, -0.03, -0.075); // genouillère
    add(knee, box(0.13, 0.1, 0.27), M.dark, 0, -0.43, -0.04); // botte
    add(knee, box(0.135, 0.03, 0.28), M.strap, 0, -0.47, -0.04);
    legs.push(leg);
    knees.push(knee);
  }

  // ---------------------------------------------------------------- Buste
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  hips.add(torso);
  const chestGroup = new THREE.Group();
  torso.add(chestGroup);
  const chest = add(chestGroup, cap(0.17, 0.26), M.suit, 0, 0.27, 0);
  chest.scale.set(1.05, 1, 0.72);
  // Gilet pare-balles : plaques avant/arrière, épaulières, poches, bandes lumineuses
  add(chestGroup, box(0.36, 0.34, 0.07), M.armor, 0, 0.3, -0.115);
  add(chestGroup, box(0.36, 0.36, 0.06), M.armor, 0, 0.3, 0.12);
  add(chestGroup, box(0.37, 0.06, 0.27), M.strap, 0, 0.14, 0); // ceinture du gilet
  for (const x of [-0.11, 0, 0.11]) add(chestGroup, box(0.085, 0.1, 0.05), M.strap, x, 0.17, -0.165);
  add(chestGroup, box(0.24, 0.02, 0.01), M.accent, 0, 0.42, -0.153);
  add(chestGroup, box(0.012, 0.16, 0.01), M.accent, -0.15, 0.32, -0.152);
  add(chestGroup, box(0.1, 0.06, 0.02), M.dark, 0.09, 0.4, -0.155); // insigne
  for (const side of [-1, 1]) {
    const pad = add(chestGroup, sph(0.09), M.armor, side * 0.22, 0.47, 0);
    pad.scale.set(1.1, 0.7, 1.15);
  }
  add(chestGroup, cyl(0.07, 0.085, 0.07), M.suit, 0, 0.5, 0); // col
  // Sac à dos + antenne
  add(chestGroup, box(0.3, 0.36, 0.13), M.dark, 0, 0.3, 0.2);
  add(chestGroup, box(0.26, 0.08, 0.1), M.strap, 0, 0.12, 0.21);
  add(chestGroup, cyl(0.006, 0.006, 0.4, 5), M.dark, 0.11, 0.6, 0.22);
  add(chestGroup, sph(0.012), M.accent, 0.11, 0.8, 0.22);

  // ---------------------------------------------------------------- Tête
  const head = new THREE.Group();
  head.position.y = 0.58;
  chestGroup.add(head);
  add(head, cyl(0.05, 0.055, 0.08), M.skin, 0, -0.02, 0); // cou
  const face = add(head, sph(0.105), M.skin, 0, 0.1, -0.005);
  face.scale.set(0.95, 1.12, 1);
  add(head, sph(0.012), M.dark, -0.035, 0.12, -0.098); // yeux
  add(head, sph(0.012), M.dark, 0.035, 0.12, -0.098);
  if (look.headgear === 'helmet') {
    const helm = add(head, new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.armor, 0, 0.11, 0);
    helm.scale.set(1, 1.05, 1.08);
    add(head, box(0.22, 0.035, 0.03), M.dark, 0, 0.12, -0.125); // rebord
    add(head, box(0.2, 0.04, 0.02), M.accent, 0, 0.165, -0.12); // visière lumineuse relevée
    add(head, box(0.05, 0.05, 0.05), M.dark, 0.11, 0.16, -0.03); // caméra/lampe
  } else if (look.headgear === 'hood') {
    const hood = add(head, new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), M.suit, 0, 0.1, 0.015);
    hood.scale.set(1, 1.12, 1.12);
  } else if (look.headgear === 'cap') {
    add(head, new THREE.SphereGeometry(0.115, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M.armor, 0, 0.13, 0);
    add(head, box(0.16, 0.012, 0.1), M.armor, 0, 0.14, -0.12);
  } else {
    const hair = add(head, new THREE.SphereGeometry(0.112, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair, 0, 0.12, 0.01);
    hair.scale.set(1.02, 1.1, 1.05);
  }
  if (look.mask) {
    add(head, box(0.16, 0.08, 0.06), M.dark, 0, 0.05, -0.085);
    add(head, box(0.12, 0.012, 0.01), M.accent, 0, 0.06, -0.116);
    add(head, cyl(0.022, 0.022, 0.03, 8), M.dark, -0.065, 0.045, -0.105, Math.PI / 2);
    add(head, cyl(0.022, 0.022, 0.03, 8), M.dark, 0.065, 0.045, -0.105, Math.PI / 2);
  }
  if (look.headphones) {
    for (const side of [-1, 1]) add(head, cyl(0.045, 0.045, 0.04, 14), M.dark, side * 0.115, 0.1, 0, 0, 0, Math.PI / 2);
    add(head, new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), M.dark, 0, 0.11, 0);
  }

  // ---------------------------------------------------------------- Bras et arme
  const aim = new THREE.Group();
  aim.position.set(0, 0.42, 0);
  chestGroup.add(aim);
  const limb = (parent: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, len: number, r: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, 0);
    parent.add(g);
    add(g, cap(r, len), M.suit, 0, -len / 2 - r * 0.5, 0);
    return g;
  };
  // Bras droit : épaule → coude vers l'avant → main sur la poignée
  const upperR = limb(aim, 0.21, 0.02, 0, 0.2, -0.25, 0.2, 0.055);
  const foreR = limb(upperR, 0, -0.27, 0, 1.8, 0.1, 0.2, 0.048);
  add(foreR, sph(0.05), M.dark, 0, -0.3, 0); // gant
  add(upperR, box(0.11, 0.08, 0.11), M.armor, 0, -0.05, 0); // brassard
  // Bras gauche : vers le garde-main
  const upperL = limb(aim, -0.21, 0.02, 0, 1.1, 0.5, 0.2, 0.055);
  const foreL = limb(upperL, 0, -0.27, 0, 0.35, 0.05, 0.22, 0.048);
  add(foreL, sph(0.05), M.dark, 0, -0.32, 0);
  add(upperL, box(0.1, 0.02, 0.1), M.accent, 0, -0.1, 0);

  const rifle = new THREE.Group();
  rifle.position.set(0.09, -0.08, -0.38);
  aim.add(rifle);
  add(rifle, box(0.06, 0.1, 0.46), M.gun, 0, 0, 0);
  add(rifle, box(0.064, 0.05, 0.3), M.gunMid, 0, 0.06, -0.05);
  add(rifle, box(0.066, 0.012, 0.2), M.accent, 0, 0.035, -0.17);
  add(rifle, cyl(0.016, 0.016, 0.26, 8), M.gun, 0, 0.01, -0.36, Math.PI / 2);
  add(rifle, box(0.045, 0.16, 0.075), M.gunMid, 0, -0.12, -0.06, 0.2);
  add(rifle, box(0.045, 0.1, 0.05), M.gun, 0, -0.09, 0.08, -0.3);
  add(rifle, box(0.05, 0.1, 0.18), M.gun, 0, -0.01, 0.3);
  add(rifle, box(0.04, 0.04, 0.08), M.dark, 0, 0.11, 0.0); // viseur
  const flashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  flashMesh.position.z = -0.55;
  rifle.add(flashMesh);

  let phase = 0;
  let t = Math.random() * 10;
  let flashT = 0;
  let idle = false;
  const tmp = new THREE.Vector3();

  return {
    root,
    setIdle(on) {
      idle = on;
    },
    update(dt, speed, crouch, pitch, onGround) {
      t += dt;
      phase += dt * (speed > 0.2 && onGround ? 4 + speed * 1.2 : 0);
      const swing = Math.min(1, speed / 5) * 0.6;
      const breath = Math.sin(t * (idle ? 1.6 : 2.2));
      legs[0].rotation.x = Math.sin(phase) * swing - crouch * 0.9;
      legs[1].rotation.x = -Math.sin(phase) * swing + crouch * 0.4;
      knees[0].rotation.x = Math.max(0, -Math.sin(phase)) * swing * 1.2 + crouch * 1.5;
      knees[1].rotation.x = Math.max(0, Math.sin(phase)) * swing * 1.2 + crouch * 0.6;
      hips.position.y = 0.93 - crouch * 0.4 + Math.abs(Math.cos(phase)) * swing * 0.03;
      // Respiration : la poitrine se gonfle, les épaules montent légèrement.
      chestGroup.scale.set(1 + breath * 0.012, 1 + breath * 0.008, 1 + breath * 0.02);
      chestGroup.position.y = breath * 0.004;
      torso.rotation.x = crouch * 0.2 + (idle ? 0.03 : 0);
      // Au repos : arme basse, regard qui balaie doucement.
      const restPitch = idle ? -0.55 + breath * 0.02 : pitch;
      aim.rotation.x = restPitch;
      head.rotation.x = idle ? -0.05 + Math.sin(t * 0.4) * 0.04 : pitch * 0.6;
      head.rotation.y = idle ? Math.sin(t * 0.27) * 0.25 : 0;
      if (!onGround) {
        legs[0].rotation.x = -0.6;
        legs[1].rotation.x = 0.25;
        knees[0].rotation.x = 0.9;
        knees[1].rotation.x = 0.3;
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

/** Apparence du joueur par défaut (agent de base, en attendant la sélection d'agents). */
export const PLAYER_LOOK: CharacterLook = {
  suit: 0x23262b,
  armor: 0x1a1c20,
  accent: 0xff2a2a,
  skin: 0x9a6a4f,
  hair: 0x161210,
  headgear: 'bare',
  mask: true,
  headphones: true,
};

/** Mannequin d'entraînement : gris clair et orange sécurité, très lisible. */
export const DUMMY_LOOK: CharacterLook = {
  suit: 0x8a8f96,
  armor: 0xd8661c,
  accent: 0xff7a2a,
  skin: 0xb9bcc0,
  hair: 0x8a8f96,
  headgear: 'helmet',
  mask: false,
  headphones: false,
};
