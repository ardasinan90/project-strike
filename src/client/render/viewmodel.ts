/**
 * Arme et mains en vue à la première personne.
 * Rendue dans une scène séparée avec sa propre caméra : l'arme ne traverse
 * jamais les murs et garde la même taille quel que soit le champ de vision.
 * Chaque arme utilise son modèle de gunModels.ts, construit à la demande.
 */
import * as THREE from 'three';
import { GUN_MODELS, buildGun, BuiltGun } from './gunModels';

interface GunEntry {
  root: THREE.Group;
  gun: BuiltGun;
  hip: THREE.Vector3;
  ads: THREE.Vector3;
  magY: number;
  spin: THREE.Object3D | null;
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
  spinning?: boolean;
}

export class Viewmodel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  private guns = new Map<string, GunEntry>();
  private current = '';
  private flash: THREE.Mesh;
  private flashLight: THREE.PointLight;
  private flashT = 0;
  private kick = 0;
  private kickSide = 0;
  private bobPhase = 0;
  private sway = new THREE.Vector2();
  private pos = new THREE.Vector3();
  private sprintBlend = 0;
  private spinSpeed = 0;
  private mats = {
    glove: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.9 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 0.95 }),
    band: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 1.6 }),
  };

  constructor() {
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
    this.setWeapon('vk7');
  }

  /** Couleurs de manches et de bande lumineuse selon le skin équipé. */
  setColors(sleeve: number, accent: number) {
    this.mats.sleeve.color.setHex(sleeve);
    this.mats.band.color.setHex(accent);
    this.mats.band.emissive.setHex(accent);
  }

  private build(id: string): GunEntry {
    const desc = GUN_MODELS[id] ?? GUN_MODELS.vk7;
    const gun = buildGun(desc);
    const root = new THREE.Group();
    root.add(gun.group);
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      root.add(b);
    };
    const pistol = desc.kind === 'pistol' || desc.kind === 'revolver';
    // Main droite sur la poignée, main gauche sur le garde-main (ou sous la poignée pour un pistolet)
    box(0.07, 0.075, 0.1, this.mats.glove, 0, -0.08, 0.07);
    box(0.082, 0.082, 0.32, this.mats.sleeve, 0.04, -0.12, 0.26);
    box(0.084, 0.012, 0.06, this.mats.band, 0.04, -0.075, 0.18);
    if (pistol) {
      box(0.075, 0.07, 0.09, this.mats.glove, -0.025, -0.095, 0.075);
      box(0.085, 0.085, 0.32, this.mats.sleeve, -0.07, -0.13, 0.26);
    } else {
      box(0.075, 0.06, 0.12, this.mats.glove, -0.02, -0.06, gun.supportZ);
      box(0.085, 0.085, 0.42, this.mats.sleeve, -0.1, -0.12, gun.supportZ + 0.22);
    }
    this.scene.add(root);
    const hip = pistol ? new THREE.Vector3(0.15, -0.15, -0.34) : new THREE.Vector3(0.17, -0.16 - (desc.bulk ?? 1) * 0.01, -0.32);
    const ads = new THREE.Vector3(0, -gun.sightY, pistol ? -0.3 : -0.2);
    return { root, gun, hip, ads, magY: gun.mag.position.y, spin: gun.group.getObjectByName('spin') ?? null };
  }

  setWeapon(id: string) {
    if (!this.guns.has(id)) this.guns.set(id, this.build(id));
    this.current = id;
    for (const [k, e] of this.guns) e.root.visible = k === id;
  }

  fire() {
    this.flashT = 0.045;
    const desc = GUN_MODELS[this.current];
    const heavy = !!desc && (desc.kind === 'pistol' || desc.kind === 'revolver' || desc.kind === 'double' || desc.kind === 'rail');
    this.kick = Math.min(1, this.kick + (heavy ? 0.9 : 0.5));
    this.kickSide = (Math.random() - 0.5) * 0.6;
  }

  setAspect(a: number) {
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
  }

  update(p: ViewmodelPose) {
    const e = this.guns.get(this.current);
    if (!e) return;
    const dt = p.dt;
    this.kick = Math.max(0, this.kick - dt * 9);
    this.flashT = Math.max(0, this.flashT - dt);
    this.sprintBlend += ((p.sprint ? 1 : 0) - this.sprintBlend) * Math.min(1, dt * 10);

    const moving = p.onGround ? Math.min(1, p.moveSpeed / 5) : 0;
    this.bobPhase += dt * (6 + p.moveSpeed * 1.4) * (moving > 0.05 ? 1 : 0);
    const bobAmp = moving * (1 - p.ads * 0.85) * (1 + this.sprintBlend);
    const bobX = Math.sin(this.bobPhase) * 0.012 * bobAmp;
    const bobY = -Math.abs(Math.cos(this.bobPhase)) * 0.012 * bobAmp;

    const swayK = 1 - p.ads * 0.8;
    this.sway.x += (-p.lookDX * 0.9 * swayK - this.sway.x) * Math.min(1, dt * 12);
    this.sway.y += (p.lookDY * 0.9 * swayK - this.sway.y) * Math.min(1, dt * 12);
    this.sway.clampScalar(-0.04, 0.04);

    this.pos.copy(e.hip).lerp(e.ads, p.ads);
    let rx = 0;
    let ry = 0;
    let rz = 0;
    this.pos.x += this.sprintBlend * 0.03;
    this.pos.y -= this.sprintBlend * 0.05;
    ry += this.sprintBlend * 0.7;
    rx -= this.sprintBlend * 0.25;
    this.pos.z += this.kick * 0.06;
    rx += this.kick * (0.09 + p.ads * -0.05);
    ry += this.kickSide * this.kick * 0.04;
    if (p.reload !== null) {
      const r = p.reload;
      const dip = Math.sin(Math.min(1, r * 1.15) * Math.PI);
      this.pos.y -= dip * 0.08;
      rz += dip * 0.55;
      rx += dip * 0.2;
      const magOut = r > 0.2 && r < 0.75 ? Math.sin(((r - 0.2) / 0.55) * Math.PI) : 0;
      e.gun.mag.position.y = e.magY - magOut * 0.18;
    } else {
      e.gun.mag.position.y = e.magY;
    }
    if (p.draw !== null) {
      const d = 1 - p.draw;
      this.pos.y -= d * d * 0.25;
      rx -= d * 0.6;
    }
    this.pos.x += bobX + this.sway.x;
    this.pos.y += bobY + this.sway.y - p.crouch * 0.005;
    e.root.position.copy(this.pos);
    e.root.rotation.set(rx, ry, rz);

    // Canon rotatif
    const target = p.spinning || this.flashT > 0 ? 40 : 0;
    this.spinSpeed += (target - this.spinSpeed) * Math.min(1, dt * 3);
    if (e.spin) e.spin.rotation.z += this.spinSpeed * dt;

    e.gun.muzzle.getWorldPosition(this.flash.position);
    const fm = this.flash.material as THREE.MeshBasicMaterial;
    fm.opacity = this.flashT > 0 ? 1 : 0;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flashLight.position.copy(this.flash.position);
    this.flashLight.intensity = this.flashT > 0 ? 3 : 0;
  }
}
