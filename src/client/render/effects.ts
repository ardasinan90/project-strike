/**
 * Effets visuels réutilisés par pools (aucune allocation pendant le combat) :
 * traçantes, impacts sur les murs, étincelles, gerbes de touche.
 */
import * as THREE from 'three';
import { blobTexture } from './textures';
import type { V3 } from '../../shared/math';

const MAX_TRACERS = 24;
const MAX_DECALS = 80;
const MAX_SPARKS = 160;

export class Effects {
  private tracerGeo: THREE.BufferGeometry;
  private tracerLife = new Float32Array(MAX_TRACERS);
  private tracerEnemy = new Uint8Array(MAX_TRACERS);
  private tracerColors: Float32Array;
  private tracerIdx = 0;
  private decals: THREE.Mesh[] = [];
  private decalIdx = 0;
  private sparkPos: Float32Array;
  private sparkVel = new Float32Array(MAX_SPARKS * 3);
  private sparkLife = new Float32Array(MAX_SPARKS);
  private sparkColor: Float32Array;
  private sparkGeo: THREE.BufferGeometry;
  private sparkIdx = 0;
  private laserLine: THREE.Line;


  constructor(scene: THREE.Scene) {
    // Traçantes : segments de ligne en couleurs atténuées progressivement.
    this.tracerGeo = new THREE.BufferGeometry();
    this.tracerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 6), 3));
    this.tracerColors = new Float32Array(MAX_TRACERS * 6);
    this.tracerGeo.setAttribute('color', new THREE.BufferAttribute(this.tracerColors, 3));
    const lines = new THREE.LineSegments(
      this.tracerGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    lines.frustumCulled = false;
    scene.add(lines);

    // Impacts : petits quads orientés selon la face touchée.
    const decalMat = new THREE.MeshBasicMaterial({
      map: blobTexture('rgba(15,12,10,0.95)', 'rgba(15,12,10,0)'),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const decalGeo = new THREE.PlaneGeometry(0.14, 0.14);
    for (let i = 0; i < MAX_DECALS; i++) {
      const m = new THREE.Mesh(decalGeo, decalMat);
      m.visible = false;
      m.matrixAutoUpdate = false;
      scene.add(m);
      this.decals.push(m);
    }

    // Étincelles et éclats.
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkPos = new Float32Array(MAX_SPARKS * 3);
    this.sparkColor = new Float32Array(MAX_SPARKS * 3);
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColor, 3));
    const pts = new THREE.Points(
      this.sparkGeo,
      new THREE.PointsMaterial({
        size: 0.09,
        vertexColors: true,
        map: blobTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pts.frustumCulled = false;
    scene.add(pts);
    for (let i = 0; i < MAX_SPARKS; i++) this.sparkPos[i * 3 + 1] = -100;

    // Rayon d'avertissement des armes à charge (visible par tous).
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.laserLine = new THREE.Line(
      lg,
      new THREE.LineBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.laserLine.frustumCulled = false;
    scene.add(this.laserLine);
  }

  /** Affiche (ou masque avec null) le rayon de visée d'une arme en charge. */
  laser(from: V3 | null, to: V3 | null, intensity: number) {
    const m = this.laserLine.material as THREE.LineBasicMaterial;
    if (!from || !to) {
      m.opacity = 0;
      return;
    }
    const a = this.laserLine.geometry.attributes.position.array as Float32Array;
    a.set([...from, ...to]);
    this.laserLine.geometry.attributes.position.needsUpdate = true;
    m.opacity = 0.35 + intensity * 0.65 * (0.7 + Math.random() * 0.3);
  }

  tracer(from: THREE.Vector3, to: V3, enemy = false) {
    const i = this.tracerIdx++ % MAX_TRACERS;
    const p = this.tracerGeo.attributes.position.array as Float32Array;
    // On ne trace qu'un tronçon de la trajectoire pour un effet « balle ».
    const dx = to[0] - from.x;
    const dy = to[1] - from.y;
    const dz = to[2] - from.z;
    p.set([from.x + dx * 0.05, from.y + dy * 0.05, from.z + dz * 0.05, to[0], to[1], to[2]], i * 6);
    this.tracerLife[i] = 1;
    this.tracerEnemy[i] = enemy ? 1 : 0;
    this.tracerGeo.attributes.position.needsUpdate = true;
  }

  impact(point: V3, normal: V3, color: [number, number, number] = [1, 0.8, 0.45]) {
    const m = this.decals[this.decalIdx++ % MAX_DECALS];
    const n = new THREE.Vector3(...normal);
    const pos = new THREE.Vector3(...point).addScaledVector(n, 0.01);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * Math.PI));
    const s = 0.7 + Math.random() * 0.6;
    m.matrix.compose(pos, q, new THREE.Vector3(s, s, s));
    m.visible = true;
    this.burst(point, normal, 6, color, 3.5);
  }

  /** Gerbe de particules (étincelles sur le métal, éclats sur la cible). */
  burst(point: V3, normal: V3, count: number, color: [number, number, number], speed: number) {
    for (let k = 0; k < count; k++) {
      const i = this.sparkIdx++ % MAX_SPARKS;
      this.sparkPos.set(point, i * 3);
      const vx = normal[0] * speed + (Math.random() - 0.5) * speed * 1.4;
      const vy = normal[1] * speed + Math.random() * speed * 0.8;
      const vz = normal[2] * speed + (Math.random() - 0.5) * speed * 1.4;
      this.sparkVel.set([vx, vy, vz], i * 3);
      this.sparkLife[i] = 0.25 + Math.random() * 0.25;
      this.sparkColor.set(color, i * 3);
    }
  }

  update(dt: number) {
    for (let i = 0; i < MAX_TRACERS; i++) {
      const r = (this.tracerLife[i] = Math.max(0, this.tracerLife[i] - dt * 8));
      const enemy = this.tracerEnemy[i] === 1;
      this.tracerColors.set(enemy ? [r, r * 0.35, r * 0.3, r * 0.6, r * 0.2, r * 0.15] : [r * 0.9, r * 0.8, r * 0.5, r, r * 0.95, r * 0.75], i * 6);
    }
    this.tracerGeo.attributes.color.needsUpdate = true;
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      const j = i * 3;
      this.sparkVel[j + 1] -= 14 * dt;
      this.sparkPos[j] += this.sparkVel[j] * dt;
      this.sparkPos[j + 1] += this.sparkVel[j + 1] * dt;
      this.sparkPos[j + 2] += this.sparkVel[j + 2] * dt;
      if (this.sparkLife[i] <= 0) this.sparkPos[j + 1] = -100;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;
  }

  clearDecals() {
    for (const d of this.decals) d.visible = false;
  }
}
