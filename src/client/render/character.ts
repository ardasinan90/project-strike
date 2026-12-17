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
  /** Options des skins (toutes facultatives, purement visuelles). */
  visor?: number; // visière intégrale de cette couleur
  eyes?: number; // yeux lumineux (sous une capuche)
  skull?: boolean; // masque intégral à motif de crâne
  trim?: number; // renforts métalliques (ex. or)
  heavy?: boolean; // épaulières et gantelets massifs
  holo?: boolean; // éléments lumineux holographiques (scintillent)
  horns?: boolean; // cornes sur le casque
  pattern?: 'dragon' | 'circuit' | 'camo' | 'ember';
  limbLights?: boolean; // bandes lumineuses sur bras et jambes
  scarf?: boolean;
  gasMask?: boolean;
  cloak?: boolean;
  shoulderStyle?: 'standard' | 'heavy' | 'angular';
  chestCore?: boolean;
  utilityPouches?: boolean;
  backRig?: boolean;
  helmetStripe?: boolean;
  spikes?: boolean;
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
    armor: new THREE.MeshPhysicalMaterial({ color: look.armor, roughness: 0.34, metalness: 0.58, clearcoat: 0.28, clearcoatRoughness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.3 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.95 }),
    skin: new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.75 }),
    hair: new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.9 }),
    accent: new THREE.MeshStandardMaterial({ color: look.accent, emissive: look.accent, emissiveIntensity: 1.25, roughness: 0.28, metalness: 0.25 }),
    gun: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, metalness: 0.65 }),
    gunMid: new THREE.MeshStandardMaterial({ color: 0x3c4047, roughness: 0.45, metalness: 0.5 }),
    trim: new THREE.MeshPhysicalMaterial({ color: look.trim ?? look.armor, roughness: 0.24, metalness: 0.88, clearcoat: 0.35 }),
    plate: new THREE.MeshStandardMaterial({ color: look.armor, roughness: 0.45, metalness: 0.35 }),
  };
  if (look.pattern) {
    const tex = patternTexture(look.pattern, look.armor, look.trim ?? look.accent, look.accent);
    M.plate.map = tex;
    M.plate.color.setHex(0xffffff);
    M.plate.emissiveMap = tex;
    M.plate.emissive.setHex(look.pattern === 'camo' ? 0x000000 : 0xffffff);
    M.plate.emissiveIntensity = 0.35;
  }
  if (look.holo) {
    M.accent.transparent = true;
    M.accent.opacity = 0.75;
    M.accent.blending = THREE.AdditiveBlending;
    M.accent.depthWrite = false;
  }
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
  const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 16);
  const sph = (r: number) => new THREE.SphereGeometry(r, 24, 18);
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
    // Genouillère sculptée, sangles et renfort latéral pour une silhouette moins cubique.
    const kneeShell = add(knee, sph(0.075), M.plate, 0, -0.035, -0.095);
    kneeShell.scale.set(0.92, 0.7, 0.34);
    add(knee, box(0.15, 0.018, 0.018), M.trim, 0, -0.01, -0.12);
    add(knee, box(0.025, 0.19, 0.025), M.strap, side * 0.065, -0.22, -0.07);
    add(knee, box(0.15, 0.035, 0.22), M.dark, 0, -0.42, -0.09); // semelle renforcée
    if (look.utilityPouches) {
      add(leg, box(0.09, 0.13, 0.09), M.armor, side * 0.075, -0.19, -0.035, 0, 0, side * -0.08);
      add(leg, box(0.07, 0.018, 0.012), M.trim, side * 0.075, -0.14, -0.085);
    }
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
  add(chestGroup, box(0.36, 0.34, look.heavy ? 0.1 : 0.07), M.plate, 0, 0.3, look.heavy ? -0.13 : -0.115);
  add(chestGroup, box(0.36, 0.36, 0.06), M.armor, 0, 0.3, 0.12);
  add(chestGroup, box(0.37, 0.06, 0.27), M.strap, 0, 0.14, 0); // ceinture du gilet
  for (const x of [-0.11, 0, 0.11]) add(chestGroup, box(0.085, 0.1, 0.05), M.strap, x, 0.17, -0.165);
  add(chestGroup, box(0.24, 0.02, 0.01), M.accent, 0, 0.42, -0.153);
  add(chestGroup, box(0.012, 0.16, 0.01), M.accent, -0.15, 0.32, -0.152);
  add(chestGroup, box(0.1, 0.06, 0.02), M.dark, 0.09, 0.4, -0.155); // insigne
  // Plaque pectorale en couches, attaches, boucles et modules tactiques.
  add(chestGroup, box(0.27, 0.025, 0.025), M.trim, 0, 0.49, -0.151);
  add(chestGroup, box(0.035, 0.11, 0.026), M.dark, -0.145, 0.28, -0.17);
  add(chestGroup, box(0.035, 0.11, 0.026), M.dark, 0.145, 0.28, -0.17);
  for (const x of [-0.145, 0.145]) {
    add(chestGroup, box(0.045, 0.12, 0.055), M.armor, x, 0.18, -0.17);
    add(chestGroup, box(0.05, 0.012, 0.012), M.trim, x, 0.22, -0.202);
  }
  if (look.chestCore) {
    const core = add(chestGroup, new THREE.CylinderGeometry(0.035, 0.045, 0.025, 16), M.accent, 0, 0.31, -0.19, Math.PI / 2);
    core.rotation.x = Math.PI / 2;
    add(chestGroup, new THREE.TorusGeometry(0.045, 0.008, 6, 20), M.trim, 0, 0.31, -0.205);
  }
  if (look.utilityPouches) {
    for (const x of [-0.22, -0.075, 0.075, 0.22]) {
      add(chestGroup, box(0.075, 0.105, 0.075), M.strap, x, 0.02, -0.13);
      add(chestGroup, box(0.055, 0.018, 0.012), M.trim, x, 0.055, -0.174);
    }
  }
  for (const side of [-1, 1]) {
    const pad = add(chestGroup, sph(0.09), look.trim ? M.trim : M.armor, side * 0.22, 0.47, 0);
    pad.scale.set(1.1, 0.7, 1.15).multiplyScalar(look.heavy ? 1.4 : 1);
    const shoulderPlate = add(chestGroup, new THREE.SphereGeometry(0.092, 18, 12), M.plate, side * 0.235, 0.48, -0.012);
    shoulderPlate.scale.set(1.22, 0.62, 1.08);
    if (look.shoulderStyle === 'angular' || look.shoulderStyle === 'heavy' || look.heavy) {
      add(chestGroup, new THREE.BoxGeometry(0.16, 0.035, 0.13), M.trim, side * 0.235, 0.535, -0.025, 0, 0, side * -0.12);
      add(chestGroup, new THREE.BoxGeometry(0.12, 0.025, 0.025), M.accent, side * 0.235, 0.49, -0.105);
    }
    if (look.spikes) {
      add(chestGroup, new THREE.ConeGeometry(0.025, 0.12, 6), M.trim, side * 0.25, 0.58, 0.015, 0, 0, side * -0.45);
    }
  }
  if (look.trim) {
    // Liserés métalliques autour de la plaque avant
    add(chestGroup, box(0.37, 0.025, 0.08), M.trim, 0, 0.475, -0.115);
    add(chestGroup, box(0.37, 0.025, 0.08), M.trim, 0, 0.13, -0.115);
    for (const x of [-0.18, 0.18]) add(chestGroup, box(0.025, 0.34, 0.08), M.trim, x, 0.3, -0.115);
  }
  add(chestGroup, cyl(0.07, 0.085, 0.07), M.suit, 0, 0.5, 0); // col
  if (look.scarf) {
    const scarf = add(chestGroup, new THREE.TorusGeometry(0.105, 0.035, 8, 24), M.accent, 0, 0.53, 0.015);
    scarf.rotation.x = Math.PI / 2;
  }
  if (look.cloak) {
    const cloak = add(chestGroup, new THREE.BoxGeometry(0.38, 0.55, 0.035), M.suit, 0, 0.05, 0.23, -0.08);
    cloak.scale.set(1, 1.15, 1);
    add(chestGroup, new THREE.BoxGeometry(0.34, 0.025, 0.02), M.trim, 0, -0.18, 0.21);
  }
  // Sac à dos + antenne
  add(chestGroup, box(0.3, 0.36, 0.13), M.dark, 0, 0.3, 0.2);
  add(chestGroup, box(0.26, 0.08, 0.1), M.strap, 0, 0.12, 0.21);
  add(chestGroup, cyl(0.006, 0.006, 0.4, 5), M.dark, 0.11, 0.6, 0.22);
  add(chestGroup, sph(0.012), M.accent, 0.11, 0.8, 0.22);
  if (look.backRig || look.heavy) {
    add(chestGroup, box(0.34, 0.42, 0.16), M.armor, 0, 0.28, 0.235);
    add(chestGroup, box(0.38, 0.055, 0.18), M.trim, 0, 0.48, 0.23);
    for (const side of [-1, 1]) {
      add(chestGroup, cyl(0.045, 0.045, 0.24, 10), M.dark, side * 0.19, 0.25, 0.25, 0, 0, Math.PI / 2);
      add(chestGroup, box(0.025, 0.22, 0.04), M.accent, side * 0.19, 0.27, 0.32);
    }
  }

  // ---------------------------------------------------------------- Tête
  const head = new THREE.Group();
  head.position.y = 0.58;
  chestGroup.add(head);
  add(head, cyl(0.05, 0.055, 0.08), M.skin, 0, -0.02, 0); // cou
  const face = add(head, sph(0.105), M.skin, 0, 0.1, -0.005);
  face.scale.set(0.95, 1.12, 1);
  const eyeMat = look.eyes !== undefined ? new THREE.MeshBasicMaterial({ color: look.eyes }) : M.dark;
  add(head, sph(look.eyes !== undefined ? 0.016 : 0.012), eyeMat, -0.035, 0.12, -0.1); // yeux
  add(head, sph(look.eyes !== undefined ? 0.016 : 0.012), eyeMat, 0.035, 0.12, -0.1);
  if (look.headgear === 'helmet') {
    const helm = add(head, new THREE.SphereGeometry(0.128, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), M.armor, 0, 0.11, 0);
    helm.scale.set(1, 1.05, 1.08);
    add(head, box(0.22, 0.035, 0.03), M.dark, 0, 0.12, -0.125); // rebord
    add(head, box(0.2, 0.04, 0.02), M.accent, 0, 0.165, -0.12); // visière lumineuse relevée
    if (look.helmetStripe) {
      add(head, box(0.035, 0.16, 0.012), M.trim, 0, 0.205, -0.105);
      add(head, box(0.18, 0.018, 0.018), M.trim, 0, 0.255, -0.045);
    }
    add(head, box(0.05, 0.05, 0.05), M.dark, 0.11, 0.16, -0.03); // caméra/lampe
    if (look.trim) add(head, box(0.235, 0.02, 0.035), M.trim, 0, 0.098, -0.125);
    if (look.horns) {
      for (const side of [-1, 1]) {
        add(head, new THREE.ConeGeometry(0.025, 0.2, 8), M.trim, side * 0.09, 0.27, 0.04, -0.7, 0, side * -0.5);
        add(head, new THREE.ConeGeometry(0.015, 0.1, 6), M.trim, side * 0.12, 0.2, 0.08, -1.1, 0, side * -0.9);
      }
      add(head, box(0.03, 0.08, 0.16), M.trim, 0, 0.24, 0.02); // crête
    }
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
  if (look.visor !== undefined) {
    // Visière intégrale incurvée couvrant le visage
    const vm = new THREE.MeshStandardMaterial({ color: look.visor, emissive: look.visor, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.8 });
    const visor = add(head, new THREE.CylinderGeometry(0.118, 0.118, 0.13, 20, 1, true, Math.PI * 0.62, Math.PI * 0.76), vm, 0, 0.09, 0.005);
    void visor; // segment centré sur -Z (theta = π), donc déjà devant le visage
  }
  if (look.skull) {
    const plane = add(head, new THREE.PlaneGeometry(0.2, 0.24), new THREE.MeshStandardMaterial({ map: skullTexture(), transparent: true, roughness: 0.6 }), 0, 0.09, -0.112);
    plane.rotation.y = Math.PI; // le plan regarde vers -Z (devant le visage)
  }
  if (look.mask) {
    add(head, box(0.16, 0.08, 0.06), M.dark, 0, 0.05, -0.085);
    add(head, box(0.12, 0.012, 0.01), M.accent, 0, 0.06, -0.116);
    add(head, cyl(0.022, 0.022, 0.03, 8), M.dark, -0.065, 0.045, -0.105, Math.PI / 2);
    add(head, cyl(0.022, 0.022, 0.03, 8), M.dark, 0.065, 0.045, -0.105, Math.PI / 2);
  }
  if (look.gasMask) {
    add(head, new THREE.SphereGeometry(0.075, 16, 12), M.dark, 0, 0.035, -0.09).scale.set(1.12, 0.72, 0.62);
    for (const side of [-1, 1]) {
      add(head, cyl(0.032, 0.032, 0.025, 12), M.trim, side * 0.075, 0.025, -0.12, Math.PI / 2);
      add(head, sph(0.012), M.accent, side * 0.075, 0.025, -0.137);
    }
    add(head, box(0.1, 0.018, 0.018), M.trim, 0, -0.01, -0.14);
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
  if (look.heavy) {
    add(foreR, box(0.12, 0.16, 0.12), M.trim, 0, -0.17, 0);
    add(foreL, box(0.12, 0.16, 0.12), M.trim, 0, -0.17, 0);
  }
  if (look.limbLights) {
    add(upperR, box(0.012, 0.18, 0.012), M.accent, 0.055, -0.15, -0.02);
    add(foreL, box(0.012, 0.18, 0.012), M.accent, -0.05, -0.15, -0.02);
    for (const k of knees) add(k, box(0.012, 0.25, 0.012), M.accent, 0.065, -0.22, -0.05);
  }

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
      if (look.holo) M.accent.opacity = 0.55 + Math.sin(t * 9) * 0.15 + (Math.random() < 0.03 ? -0.4 : 0);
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
  utilityPouches: true,
  backRig: true,
  shoulderStyle: 'angular',
  helmetStripe: true,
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

/** Motifs peints sur la plaque de poitrine (canvas, aucun fichier). */
function patternTexture(kind: 'dragon' | 'circuit' | 'camo' | 'ember', base: number, line: number, glow: number): THREE.Texture {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const hex = (v: number) => `#${v.toString(16).padStart(6, '0')}`;
  g.fillStyle = hex(base);
  g.fillRect(0, 0, n, n);
  if (kind === 'dragon') {
    // Écailles dorées en quinconce + silhouette de dragon stylisée
    g.strokeStyle = hex(line);
    g.lineWidth = 2;
    for (let y = 0; y < n + 12; y += 12)
      for (let x = (y / 12) % 2 ? 6 : 0; x < n + 12; x += 12) {
        g.beginPath();
        g.arc(x, y, 6, 0, Math.PI);
        g.stroke();
      }
    g.fillStyle = hex(line);
    g.beginPath();
    g.moveTo(64, 18); g.lineTo(84, 40); g.lineTo(76, 44); g.lineTo(92, 70); g.lineTo(70, 60);
    g.lineTo(64, 104); g.lineTo(58, 60); g.lineTo(36, 70); g.lineTo(52, 44); g.lineTo(44, 40);
    g.closePath();
    g.fill();
  } else if (kind === 'circuit') {
    g.strokeStyle = hex(glow);
    g.lineWidth = 2;
    let seed = 3;
    const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 14; i++) {
      let x = r() * n;
      let y = r() * n;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        if (r() < 0.5) x += (r() - 0.5) * 60;
        else y += (r() - 0.5) * 60;
        g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = hex(glow);
      g.fillRect(x - 2, y - 2, 4, 4);
    }
  } else if (kind === 'camo') {
    const tones = ['#3f4a2c', '#2b3220', '#5a5f3a', '#1e2318'];
    let seed = 11;
    const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = tones[i % tones.length];
      g.beginPath();
      g.ellipse(r() * n, r() * n, 6 + r() * 16, 4 + r() * 10, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // ember : fissures incandescentes
    g.strokeStyle = hex(glow);
    g.lineWidth = 2.5;
    let seed = 5;
    const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 9; i++) {
      let x = r() * n;
      let y = 0;
      g.beginPath();
      g.moveTo(x, y);
      while (y < n) {
        x += (r() - 0.5) * 24;
        y += 10 + r() * 14;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let skullTex: THREE.Texture | null = null;
function skullTexture(): THREE.Texture {
  if (skullTex) return skullTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 154;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8e6df';
  g.beginPath();
  g.ellipse(64, 66, 54, 62, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#121214';
  g.beginPath();
  g.ellipse(40, 66, 16, 18, 0.2, 0, Math.PI * 2);
  g.ellipse(88, 66, 16, 18, -0.2, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(64, 86); g.lineTo(56, 104); g.lineTo(72, 104);
  g.closePath();
  g.fill();
  g.fillRect(34, 116, 60, 18);
  g.fillStyle = '#e8e6df';
  for (let x = 38; x < 92; x += 9) g.fillRect(x, 118, 6, 14);
  skullTex = new THREE.CanvasTexture(c);
  skullTex.colorSpace = THREE.SRGBColorSpace;
  return skullTex;
}
