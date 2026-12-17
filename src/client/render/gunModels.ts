/**
 * Modèles 3D d'armes construits en code à partir d'une description
 * (carcasse, canon, crosse, chargeur, organe de visée, couleurs).
 * Le même modèle sert à la vue en jeu, aux images de l'arsenal et à
 * l'aperçu rotatif : l'image affichée correspond toujours à l'arme réelle.
 */
import * as THREE from 'three';

type Kind = 'pistol' | 'revolver' | 'long' | 'minigun' | 'rail' | 'double';
type Stock = 'none' | 'fixed' | 'skeleton' | 'thumbhole' | 'folded';
type Mag = 'grip' | 'box' | 'curved' | 'drum' | 'tube' | 'belt' | 'long' | 'cylinder' | 'none';
type Sight = 'iron' | 'dot' | 'holo' | 'scope' | 'longscope' | 'none';

export interface GunDesc {
  kind: Kind;
  len: number; // longueur de la carcasse
  barrel: number;
  stock: Stock;
  mag: Mag;
  sight: Sight;
  body: number;
  accent: number;
  bulk?: number;
  suppressor?: boolean;
  foregrip?: boolean;
  wood?: boolean;
}

const D = (kind: Kind, len: number, barrel: number, stock: Stock, mag: Mag, sight: Sight, body: number, accent: number, extra: Partial<GunDesc> = {}): GunDesc =>
  ({ kind, len, barrel, stock, mag, sight, body, accent, ...extra });

export const GUN_MODELS: Record<string, GunDesc> = {
  p9: D('pistol', 0.2, 0.02, 'none', 'grip', 'iron', 0x2a2d33, 0x9b5cff),
  kestrel: D('pistol', 0.21, 0.03, 'none', 'grip', 'dot', 0x5a5f66, 0x38b6ff),
  mamba: D('pistol', 0.22, 0.04, 'folded', 'long', 'iron', 0x23262b, 0x9be15d),
  brigand: D('pistol', 0.24, 0.03, 'none', 'grip', 'iron', 0x6b6f75, 0xff7a1a, { bulk: 1.25 }),
  dard: D('revolver', 0.16, 0.16, 'none', 'cylinder', 'iron', 0x8d9298, 0xff2a2a),
  wasp: D('long', 0.24, 0.06, 'folded', 'long', 'iron', 0x1f2226, 0xffd23a, { bulk: 0.9 }),
  hornet: D('long', 0.3, 0.1, 'skeleton', 'box', 'dot', 0x2b2f35, 0xff2a2a),
  coyote: D('long', 0.3, 0.14, 'fixed', 'curved', 'holo', 0x4a4436, 0x38b6ff),
  raptor: D('long', 0.32, 0.12, 'fixed', 'box', 'holo', 0x1d1f23, 0xb45cff, { suppressor: true }),
  sentinelle: D('long', 0.34, 0.1, 'skeleton', 'long', 'dot', 0x30353c, 0x6ff0ff, { bulk: 1.05 }),
  talon: D('long', 0.4, 0.2, 'fixed', 'curved', 'iron', 0x3c3a33, 0xff7a1a),
  kodiak: D('long', 0.42, 0.24, 'fixed', 'box', 'dot', 0x2a2d33, 0x38b6ff, { foregrip: true }),
  orage: D('long', 0.44, 0.24, 'fixed', 'curved', 'iron', 0x5a3a24, 0xff4a2a, { wood: true }),
  vk7: D('long', 0.42, 0.22, 'fixed', 'curved', 'holo', 0x1f2226, 0x9b5cff),
  nimbus: D('long', 0.44, 0.26, 'thumbhole', 'box', 'holo', 0xd8dde2, 0x38b6ff),
  valkyr: D('long', 0.46, 0.26, 'fixed', 'box', 'scope', 0x3a4628, 0x9be15d, { foregrip: true }),
  spectrex: D('long', 0.44, 0.24, 'skeleton', 'box', 'holo', 0x121216, 0xff2a2a, { suppressor: true, foregrip: true }),
  pique: D('long', 0.48, 0.34, 'fixed', 'box', 'scope', 0x4a4436, 0xffd23a),
  herisson: D('long', 0.46, 0.46, 'thumbhole', 'box', 'longscope', 0x2f3a2a, 0x9be15d),
  echo: D('long', 0.5, 0.4, 'skeleton', 'box', 'longscope', 0x2a2d33, 0x38b6ff),
  faucheur: D('long', 0.5, 0.52, 'fixed', 'box', 'longscope', 0x1a1c20, 0xff7a1a, { bulk: 1.1, suppressor: true }),
  requiem: D('long', 0.56, 0.6, 'skeleton', 'long', 'longscope', 0x111113, 0xffb020, { bulk: 1.25 }),
  briseporte: D('long', 0.36, 0.42, 'fixed', 'tube', 'iron', 0x3b2a1c, 0xff2a2a, { wood: true }),
  molosse: D('double', 0.3, 0.46, 'fixed', 'none', 'none', 0x5a3a24, 0xd6a21e, { wood: true }),
  sabre: D('long', 0.4, 0.38, 'skeleton', 'tube', 'dot', 0x23262b, 0xff7a1a),
  tempete: D('long', 0.42, 0.3, 'fixed', 'drum', 'holo', 0x2a2d33, 0xb45cff, { bulk: 1.15 }),
  rempart: D('long', 0.5, 0.36, 'fixed', 'belt', 'iron', 0x3a4628, 0xff7a1a, { bulk: 1.25 }),
  mistral: D('long', 0.48, 0.32, 'skeleton', 'drum', 'dot', 0x2b2f35, 0x38b6ff, { bulk: 1.15, foregrip: true }),
  colosse: D('long', 0.56, 0.4, 'fixed', 'belt', 'holo', 0x141416, 0xffb020, { bulk: 1.4 }),
  fleau: D('minigun', 0.44, 0.5, 'none', 'belt', 'none', 0x2a2d33, 0xff2a2a, { bulk: 1.4 }),
  jugement: D('rail', 0.5, 0.6, 'fixed', 'box', 'scope', 0x121216, 0x6ff0ff, { bulk: 1.2 }),
};

export interface GunMats {
  body: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
}

export function gunMats(d: GunDesc): GunMats {
  return {
    body: new THREE.MeshStandardMaterial({ color: d.body, roughness: 0.5, metalness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.55, metalness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.3, metalness: 0.85 }),
    accent: new THREE.MeshStandardMaterial({ color: d.accent, emissive: d.accent, emissiveIntensity: 1.8 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.75 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0c1830, emissive: d.accent, emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.9 }),
  };
}

export interface BuiltGun {
  group: THREE.Group;
  mag: THREE.Object3D;
  muzzle: THREE.Object3D;
  /** Hauteur de la ligne de visée au-dessus de l'origine (pour la visée épaulée). */
  sightY: number;
  /** Position de la main d'appui (z), pour placer les mains. */
  supportZ: number;
  length: number;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (r: number, l: number, seg = 10) => new THREE.CylinderGeometry(r, r, l, seg);

/** Construit l'arme. Repère : avant = -Z, poignée près de l'origine. */
export function buildGun(d: GunDesc, m = gunMats(d)): BuiltGun {
  const g = new THREE.Group();
  const k = d.bulk ?? 1;
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    g.add(mesh);
    return mesh;
  };
  const muzzle = new THREE.Object3D();
  const mag = new THREE.Group();
  g.add(muzzle, mag);
  let sightY = 0.06;
  let supportZ = -0.2;
  let front = 0;

  if (d.kind === 'pistol') {
    const L = d.len;
    put(box(0.034 * k, 0.045 * k, L), m.body, 0, 0.022, -L / 2 + 0.06);
    put(box(0.036 * k, 0.008, L * 0.8), m.accent, 0, 0.047 * k, -L / 2 + 0.06);
    put(box(0.03 * k, 0.035, L * 0.85), m.dark, 0, -0.016, -L / 2 + 0.07);
    put(box(0.032 * k, 0.11, 0.05), m.dark, 0, -0.075, 0.055, 0.25);
    if (d.stock === 'folded') put(box(0.01, 0.03, 0.14), m.metal, 0.024, -0.03, 0.14);
    front = -L + 0.06;
    mag.position.set(0, -0.04, 0.065);
    mag.rotation.x = 0.25;
    mag.add(new THREE.Mesh(box(0.026, d.mag === 'long' ? 0.17 : 0.1, 0.038), m.metal));
    mag.children[0].position.y = d.mag === 'long' ? -0.09 : -0.06;
    sightY = 0.058 * k;
    supportZ = 0.06;
  } else if (d.kind === 'revolver') {
    put(cyl(0.032, 0.05, 8), m.metal, 0, 0.012, -0.02, Math.PI / 2);
    put(box(0.026, 0.03, d.barrel), m.body, 0, 0.02, -0.05 - d.barrel / 2);
    put(box(0.028, 0.008, d.barrel), m.accent, 0, 0.038, -0.05 - d.barrel / 2);
    put(box(0.028, 0.04, 0.08), m.body, 0, 0.0, 0.03);
    put(box(0.03, 0.11, 0.045), m.wood, 0, -0.07, 0.07, 0.35);
    front = -0.05 - d.barrel;
    sightY = 0.045;
    supportZ = 0.07;
  } else if (d.kind === 'double') {
    for (const x of [-0.014, 0.014]) put(cyl(0.014, d.barrel + d.len * 0.6, 10), m.metal, x, 0.012, -d.len * 0.3 - d.barrel / 2, Math.PI / 2);
    put(box(0.05, 0.05, d.len * 0.6), m.body, 0, 0, -d.len * 0.1);
    put(box(0.052, 0.012, d.len * 0.5), m.accent, 0, 0.03, -d.len * 0.1);
    put(box(0.045, 0.045, d.len * 0.5), m.wood, 0, -0.012, -d.len * 0.55);
    front = -d.len * 0.3 - d.barrel - d.len * 0.3;
    sightY = 0.03;
    supportZ = -d.len * 0.55;
  } else if (d.kind === 'minigun') {
    put(cyl(0.06 * k, d.len, 12), m.body, 0, 0, -d.len / 2, Math.PI / 2);
    const barrels = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(cyl(0.011, d.barrel, 6), m.metal);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0);
      barrels.add(b);
    }
    barrels.position.z = -d.len - d.barrel / 2;
    barrels.name = 'spin';
    g.add(barrels);
    put(cyl(0.05, 0.02, 12), m.accent, 0, 0, -d.len - d.barrel * 0.6, Math.PI / 2);
    put(box(0.02, 0.12, 0.03), m.dark, 0, 0.1, -d.len * 0.4); // poignée de transport
    put(box(0.04, 0.1, 0.05), m.dark, 0, -0.09, 0.02, 0.2);
    front = -d.len - d.barrel;
    sightY = 0.09;
    supportZ = -d.len * 0.4;
  } else {
    // Armes longues (SMG, fusils, snipers, pompes, mitrailleuses, canon électromagnétique)
    const L = d.len;
    const w = 0.055 * k;
    const h = 0.08 * k;
    put(box(w, h, L), m.body, 0, 0, -L / 2 + 0.08);
    put(box(w * 1.02, 0.012, L * 0.55), m.accent, 0, h / 2 - 0.01, -L * 0.35);
    put(box(0.02, 0.01, L * 0.85), m.dark, 0, h / 2 + 0.006, -L / 2 + 0.08); // rail
    const hgLen = L * 0.5;
    const hgZ = -L + 0.08 - hgLen / 2;
    if (d.kind === 'rail') {
      for (const y of [0.03, -0.03]) put(box(0.03, 0.022, d.barrel + hgLen), m.metal, 0, y, hgZ - d.barrel / 2);
      for (let i = 0; i < 4; i++) put(new THREE.TorusGeometry(0.05, 0.008, 6, 16), m.accent, 0, 0, hgZ - i * 0.12);
      put(box(0.07, 0.06, 0.12), m.dark, 0.05, -0.02, -0.05); // batterie
    } else {
      put(box(w * 1.1, h * 0.85, hgLen), d.wood ? m.wood : m.dark, 0, -0.004, hgZ);
      const bl = d.barrel;
      put(cyl(0.012 * k, bl, 8), m.metal, 0, 0.008, -L + 0.08 - hgLen - bl / 2 + hgLen * 0.3, Math.PI / 2);
    }
    front = -L + 0.08 - hgLen - d.barrel + hgLen * 0.3;
    if (d.suppressor) {
      put(cyl(0.022 * k, 0.16, 10), m.dark, 0, 0.008, front - 0.08, Math.PI / 2);
      front -= 0.16;
    } else if (d.kind !== 'rail') {
      put(cyl(0.017 * k, 0.04, 8), m.dark, 0, 0.008, front - 0.01, Math.PI / 2);
    }
    if (d.foregrip) put(box(0.03, 0.08, 0.035), m.dark, 0, -0.07, hgZ + 0.02);
    if (d.mag === 'tube') put(cyl(0.016, hgLen + d.barrel * 0.6, 8), m.metal, 0, -0.03, hgZ - d.barrel * 0.2, Math.PI / 2);
    // Poignée
    put(box(0.035 * k, 0.1, 0.045), m.dark, 0, -h / 2 - 0.045, 0.06, -0.3);
    // Crosse
    if (d.stock === 'fixed') put(box(0.045 * k, 0.09 * k, 0.2), d.wood ? m.wood : m.body, 0, -0.012, 0.18 + 0.08);
    else if (d.stock === 'skeleton') {
      put(box(0.012, 0.012, 0.2), m.metal, 0, 0.02, 0.26);
      put(box(0.012, 0.012, 0.2), m.metal, 0, -0.04, 0.26, 0.15);
      put(box(0.03, 0.09, 0.02), m.dark, 0, -0.01, 0.36);
    } else if (d.stock === 'thumbhole') {
      put(box(0.045, 0.03, 0.22), m.body, 0, 0.02, 0.27);
      put(box(0.045, 0.03, 0.18), m.body, 0, -0.05, 0.27, -0.2);
      put(box(0.045, 0.1, 0.03), m.dark, 0, -0.015, 0.38);
    } else if (d.stock === 'folded') put(box(0.012, 0.05, 0.16), m.metal, w / 2 + 0.008, -0.01, 0.0);
    // Chargeur
    mag.position.set(0, -h / 2, -0.06);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const mm = new THREE.Mesh(geo, mat);
      mm.position.set(x, y, z);
      mm.rotation.set(rx, 0, rz);
      mag.add(mm);
    };
    if (d.mag === 'box') add(box(0.035, 0.13, 0.06), m.metal, 0, -0.06, 0, 0.08);
    else if (d.mag === 'long') add(box(0.032, 0.2, 0.05), m.metal, 0, -0.1, 0, 0.05);
    else if (d.mag === 'curved') {
      add(box(0.034, 0.09, 0.06), m.metal, 0, -0.045, 0, 0.12);
      add(box(0.034, 0.08, 0.058), m.metal, 0, -0.115, -0.025, 0.42);
    } else if (d.mag === 'drum') add(cyl(0.07, 0.05, 16), m.metal, 0, -0.08, 0.02, 0, Math.PI / 2);
    else if (d.mag === 'belt') {
      add(box(0.1, 0.1, 0.12), m.dark, 0.03, -0.06, 0.02);
      add(box(0.02, 0.06, 0.05), m.accent, 0.065, -0.02, 0.02);
    }
    // Organe de visée
    const top = h / 2 + 0.012;
    if (d.sight === 'iron') {
      put(box(0.008, 0.03, 0.01), m.dark, 0, top + 0.015, -L + 0.12);
      put(box(0.03, 0.025, 0.012), m.dark, 0, top + 0.012, 0.05);
      sightY = top + 0.022;
    } else if (d.sight === 'dot') {
      put(box(0.035, 0.03, 0.05), m.dark, 0, top + 0.015, -0.05);
      put(box(0.025, 0.02, 0.002), m.glass, 0, top + 0.02, -0.076);
      sightY = top + 0.022;
    } else if (d.sight === 'holo') {
      put(box(0.045, 0.01, 0.07), m.dark, 0, top + 0.005, -0.04);
      put(box(0.006, 0.045, 0.07), m.dark, -0.02, top + 0.027, -0.04);
      put(box(0.006, 0.045, 0.07), m.dark, 0.02, top + 0.027, -0.04);
      put(box(0.034, 0.03, 0.002), m.glass, 0, top + 0.028, -0.07);
      sightY = top + 0.028;
    } else if (d.sight === 'scope' || d.sight === 'longscope') {
      const sl = d.sight === 'longscope' ? 0.34 : 0.22;
      const r = d.sight === 'longscope' ? 0.026 : 0.021;
      put(cyl(r, sl, 12), m.dark, 0, top + 0.045, -0.06, Math.PI / 2);
      put(cyl(r * 1.35, 0.05, 12), m.dark, 0, top + 0.045, -0.06 - sl / 2, Math.PI / 2);
      put(cyl(r * 1.25, 0.04, 12), m.dark, 0, top + 0.045, -0.06 + sl / 2, Math.PI / 2);
      put(cyl(r * 1.2, 0.002, 12), m.glass, 0, top + 0.045, -0.06 - sl / 2 - 0.026, Math.PI / 2);
      put(box(0.02, 0.03, 0.02), m.dark, 0, top + 0.015, -0.06 - sl * 0.3);
      put(box(0.02, 0.03, 0.02), m.dark, 0, top + 0.015, -0.06 + sl * 0.3);
      sightY = top + 0.045;
    }
    supportZ = hgZ;
  }
  muzzle.position.set(0, d.kind === 'pistol' ? 0.022 : 0.008, front);
  return { group: g, mag, muzzle, sightY, supportZ, length: -front + 0.3 };
}
