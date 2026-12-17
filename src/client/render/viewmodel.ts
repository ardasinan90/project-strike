/**
 * Arme et mains en vue à la première personne.
 * Rendue dans une scène séparée avec sa propre caméra : l'arme ne traverse
 * jamais les murs et garde la même taille quel que soit le champ de vision.
 */
import * as THREE from 'three';

interface GunModel {
  group: THREE.Group;
  mag: THREE.Object3D;
  muzzle: THREE.Object3D;
  hip: THREE.Vector3;
  ads: THREE.Vector3;
}

function mkBox(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
}

function buildRifle(mats: Record<string, THREE.Material>): GunModel {
  const g = new THREE.Group();
  const { dark, mid, accent, glove, sleeve } = mats;
  g.add(mkBox(0.06, 0.085, 0.42, dark, 0, 0, 0)); // carcasse
  g.add(mkBox(0.064, 0.05, 0.3, mid, 0, 0.055, -0.03)); // dessus
  g.add(mkBox(0.07, 0.075, 0.22, mid, 0, -0.005, -0.3)); // garde-main
  g.add(mkBox(0.072, 0.012, 0.2, accent, 0, 0.033, -0.3)); // bande lumineuse
  g.add(mkBox(0.026, 0.026, 0.22, dark, 0, 0.005, -0.5)); // canon
  g.add(mkBox(0.04, 0.04, 0.06, dark, 0, 0.005, -0.62)); // cache-flamme
  g.add(mkBox(0.05, 0.11, 0.18, dark, 0, -0.01, 0.28)); // crosse
  g.add(mkBox(0.04, 0.11, 0.05, dark, 0, -0.09, 0.06)); // poignée
  // Viseur holographique
  g.add(mkBox(0.05, 0.012, 0.07, dark, 0, 0.087, 0.04));
  g.add(mkBox(0.008, 0.045, 0.07, dark, -0.022, 0.11, 0.04));
  g.add(mkBox(0.008, 0.045, 0.07, dark, 0.022, 0.11, 0.04));
  const dot = mkBox(0.006, 0.006, 0.002, accent, 0, 0.112, 0.01);
  g.add(dot);
  const mag = new THREE.Group();
  mag.add(mkBox(0.045, 0.16, 0.07, mid, 0, -0.1, 0));
  mag.position.set(0, -0.01, -0.08);
  mag.rotation.x = 0.18;
  g.add(mag);
  // Mains
  g.add(mkBox(0.07, 0.07, 0.11, glove, 0.0, -0.075, 0.07));
  g.add(mkBox(0.08, 0.08, 0.3, sleeve, 0.05, -0.12, 0.25));
  g.add(mkBox(0.075, 0.06, 0.12, glove, -0.02, -0.06, -0.3));
  g.add(mkBox(0.085, 0.085, 0.4, sleeve, -0.09, -0.12, -0.1));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.005, -0.66);
  g.add(muzzle);
  return {
    group: g,
    mag,
    muzzle,
    hip: new THREE.Vector3(0.17, -0.16, -0.33),
    ads: new THREE.Vector3(0, -0.112, -0.2),
  };
}

function buildPistol(mats: Record<string, THREE.Material>): GunModel {
  const g = new THREE.Group();
  const { dark, mid, accent, glove, sleeve } = mats;
  g.add(mkBox(0.04, 0.05, 0.2, mid, 0, 0.02, -0.02)); // glissière
  g.add(mkBox(0.042, 0.008, 0.16, accent, 0, 0.047, -0.02));
  g.add(mkBox(0.036, 0.04, 0.17, dark, 0, -0.018, -0.01));
  const grip = mkBox(0.038, 0.12, 0.055, dark, 0, -0.08, 0.06);
  grip.rotation.x = 0.25;
  g.add(grip);
  const mag = new THREE.Group();
  mag.add(mkBox(0.03, 0.1, 0.04, mid, 0, -0.06, 0));
  mag.position.set(0, -0.04, 0.065);
  mag.rotation.x = 0.25;
  g.add(mag);
  g.add(mkBox(0.075, 0.08, 0.1, glove, 0, -0.085, 0.07));
  g.add(mkBox(0.085, 0.085, 0.32, sleeve, 0.01, -0.12, 0.26));
  g.add(mkBox(0.008, 0.012, 0.008, dark, 0, 0.052, -0.11)); // guidon
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -0.14);
  g.add(muzzle);
  return {
    group: g,
    mag,
    muzzle,
    hip: new THREE.Vector3(0.15, -0.15, -0.34),
    ads: new THREE.Vector3(0, -0.07, -0.3),
  };
}

export interface ViewmodelPose {
  dt: number;
  ads: number; // 0..1
  moveSpeed: number;
  sprint: boolean;
  onGround: boolean;
  crouch: number;
  lookDX: number;
  lookDY: number;
  reload: number | null; // progression 0..1
  draw: number | null; // progression 0..1
}

export class Viewmodel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  private guns: Record<string, GunModel>;
  private current = 'vk7';
  private flash: THREE.Mesh;
  private flashLight: THREE.PointLight;
  private flashT = 0;
  private kick = 0;
  private kickSide = 0;
  private bobPhase = 0;
  private sway = new THREE.Vector2();
  private pos = new THREE.Vector3();
  private sprintBlend = 0;

  private mats: Record<'dark' | 'mid' | 'accent' | 'glove' | 'sleeve', THREE.MeshStandardMaterial>;

  constructor() {
    const mats = {
      dark: new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.45, metalness: 0.6 }),
      mid: new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.5, metalness: 0.45 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x9b5cff, emissive: 0x8a4dff, emissiveIntensity: 2 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.9 }),
      sleeve: new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 0.95 }),
    };
    this.mats = mats;
    this.guns = { vk7: buildRifle(mats), p9: buildPistol(mats) };
    for (const k in this.guns) {
      this.guns[k].group.visible = k === this.current;
      this.scene.add(this.guns[k].group);
    }
    this.scene.add(new THREE.HemisphereLight(0xe6efff, 0x4a4036, 1.6));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.2);
    key.position.set(-1, 2, 1);
    this.scene.add(key);
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.flashLight = new THREE.PointLight(0xffb060, 0, 1.5);
    this.scene.add(this.flash, this.flashLight);
  }

  /** Couleurs de manches et de bande lumineuse selon le skin équipé. */
  setColors(sleeve: number, accent: number) {
    this.mats.sleeve.color.setHex(sleeve);
    this.mats.accent.color.setHex(accent);
    this.mats.accent.emissive.setHex(accent);
  }

  setWeapon(id: string) {
    this.current = id;
    for (const k in this.guns) this.guns[k].group.visible = k === id;
  }

  fire() {
    this.flashT = 0.045;
    this.kick = Math.min(1, this.kick + (this.current === 'p9' ? 0.9 : 0.55));
    this.kickSide = (Math.random() - 0.5) * 0.6;
  }

  setAspect(a: number) {
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
  }

  update(p: ViewmodelPose) {
    const gun = this.guns[this.current];
    const dt = p.dt;
    this.kick = Math.max(0, this.kick - dt * 9);
    this.flashT = Math.max(0, this.flashT - dt);
    this.sprintBlend += ((p.sprint ? 1 : 0) - this.sprintBlend) * Math.min(1, dt * 10);

    const moving = p.onGround ? Math.min(1, p.moveSpeed / 5) : 0;
    this.bobPhase += dt * (6 + p.moveSpeed * 1.4) * (moving > 0.05 ? 1 : 0);
    const bobAmp = moving * (1 - p.ads * 0.85) * (1 + this.sprintBlend);
    const bobX = Math.sin(this.bobPhase) * 0.012 * bobAmp;
    const bobY = -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bobAmp;

    // Inertie de visée (l'arme traîne légèrement derrière le mouvement de caméra).
    const swayK = 1 - p.ads * 0.8;
    this.sway.x += (-p.lookDX * 0.9 * swayK - this.sway.x) * Math.min(1, dt * 12);
    this.sway.y += (p.lookDY * 0.9 * swayK - this.sway.y) * Math.min(1, dt * 12);
    this.sway.clampScalar(-0.04, 0.04);

    this.pos.copy(gun.hip).lerp(gun.ads, p.ads);
    let rx = 0;
    let ry = 0;
    let rz = 0;
    // Sprint : arme basculée
    this.pos.x += this.sprintBlend * 0.03;
    this.pos.y -= this.sprintBlend * 0.05;
    ry += this.sprintBlend * 0.7;
    rx -= this.sprintBlend * 0.25;
    // Recul visuel
    this.pos.z += this.kick * 0.06;
    rx += this.kick * (0.09 + p.ads * -0.05);
    ry += this.kickSide * this.kick * 0.04;
    // Rechargement : on abaisse et incline l'arme, le chargeur sort puis revient.
    if (p.reload !== null) {
      const r = p.reload;
      const dip = Math.sin(Math.min(1, r * 1.15) * Math.PI);
      this.pos.y -= dip * 0.08;
      rz += dip * 0.55;
      rx += dip * 0.2;
      const magOut = r > 0.2 && r < 0.75 ? Math.sin(((r - 0.2) / 0.55) * Math.PI) : 0;
      gun.mag.position.y = (this.current === 'p9' ? -0.04 : -0.01) - magOut * 0.18;
    } else {
      gun.mag.position.y = this.current === 'p9' ? -0.04 : -0.01;
    }
    // Sortie d'arme : l'arme monte depuis le bas.
    if (p.draw !== null) {
      const d = 1 - p.draw;
      this.pos.y -= d * d * 0.25;
      rx -= d * 0.6;
    }
    this.pos.x += bobX + this.sway.x;
    this.pos.y += bobY + this.sway.y - p.crouch * 0.005;

    gun.group.position.copy(this.pos);
    gun.group.rotation.set(rx, ry, rz);

    // Flash de bouche
    gun.muzzle.getWorldPosition(this.flash.position);
    const fm = this.flash.material as THREE.MeshBasicMaterial;
    fm.opacity = this.flashT > 0 ? 1 : 0;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar(this.current === 'p9' ? 0.7 : 1);
    this.flashLight.position.copy(this.flash.position);
    this.flashLight.intensity = this.flashT > 0 ? 3 : 0;
  }
}
