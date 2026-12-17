/**
 * Mannequin d'entraînement (adversaire du duel local).
 * Trois modes : statique, mobile (pas chassés), riposte (se déplace et tire).
 * Ce n'est pas encore une IA de bot (prévue en Phase 2) : il ne se déplace
 * pas d'une zone à l'autre et ne cherche pas le joueur.
 */
import { AABB, V3, rayAABB } from '../shared/math';
import { Body, moveAndCollide } from '../shared/collision';
import { HealthState } from '../shared/damage';
import { HitZone } from '../shared/weapons';
import { DUEL_SPOTS, Spot } from '../shared/mapData';
import { MOVE, BODY } from '../shared/constants';
import type { DummyMode } from './settings';

export interface DummyShot {
  from: V3;
  to: V3;
  hit: boolean;
  damage: number;
}

export class Dummy {
  body: Body;
  yaw = 0;
  health: HealthState = { hp: 100, max: 100, dead: false };
  spotIndex = 0;
  respawnAt = 0;
  private strafeDir = 1;
  private strafeUntil = 0;
  private seenSince: number | null = null;
  private nextShotAt = 0;
  private burstLeft = 0;
  private regenAt = 0;
  speed = 0;

  constructor(private solids: readonly AABB[]) {
    this.body = { pos: [0, 0, 0], vel: [0, 0, 0], radius: BODY.radius, height: BODY.height, onGround: true };
    this.placeAt(DUEL_SPOTS[0]);
  }

  placeAt(s: Spot) {
    this.body.pos = [s.pos[0], s.pos[1] + 0.02, s.pos[2]];
    this.body.vel = [0, 0, 0];
    this.yaw = s.yaw;
    this.health = { hp: 100, max: 100, dead: false };
    this.seenSince = null;
  }

  nextSpot(): Spot {
    this.spotIndex = (this.spotIndex + 1) % DUEL_SPOTS.length;
    const s = DUEL_SPOTS[this.spotIndex];
    this.placeAt(s);
    return s;
  }

  /** Boîtes de touche (tête, torse, jambes), légèrement généreuses pour compenser la rotation. */
  hitboxes(): Array<{ zone: HitZone; box: AABB }> {
    const [x, y, z] = this.body.pos;
    return [
      { zone: 'head', box: { min: [x - 0.15, y + 1.5, z - 0.15], max: [x + 0.15, y + 1.82, z + 0.15] } },
      { zone: 'body', box: { min: [x - 0.27, y + 0.86, z - 0.24], max: [x + 0.27, y + 1.5, z + 0.24] } },
      { zone: 'legs', box: { min: [x - 0.24, y, z - 0.18], max: [x + 0.24, y + 0.86, z + 0.18] } },
    ];
  }

  eye(): V3 {
    return [this.body.pos[0], this.body.pos[1] + BODY.eye, this.body.pos[2]];
  }

  /** Mets à jour le mouvement et éventuellement tire sur le joueur. */
  update(
    dt: number,
    now: number,
    mode: DummyMode,
    playerEye: V3,
    playerSpeed: number,
    playerAlive: boolean,
  ): DummyShot | null {
    if (this.health.dead) {
      this.speed = 0;
      return null;
    }
    // Régénération hors combat, pour s'entraîner sans compter les balles.
    if (mode !== 'duel' && now > this.regenAt && this.health.hp < 100) this.health.hp = 100;

    const toP: V3 = [playerEye[0] - this.body.pos[0], 0, playerEye[2] - this.body.pos[2]];
    this.yaw = Math.atan2(-toP[0], -toP[2]);

    // Déplacement latéral (pas chassés) en modes mobile et riposte.
    let vx = 0;
    let vz = 0;
    if (mode !== 'static') {
      if (now > this.strafeUntil) {
        this.strafeDir = Math.random() < 0.5 ? -1 : 1;
        this.strafeUntil = now + 0.5 + Math.random() * 1.1;
      }
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      const sp = MOVE.walkSpeed * 0.85;
      vx = rx * this.strafeDir * sp;
      vz = rz * this.strafeDir * sp;
      // Rester près de son point d'origine.
      const home = DUEL_SPOTS[this.spotIndex].pos;
      const ox = this.body.pos[0] - home[0];
      const oz = this.body.pos[2] - home[2];
      if (Math.hypot(ox, oz) > 3.5 && ox * vx + oz * vz > 0) {
        vx = -vx;
        vz = -vz;
        this.strafeDir *= -1;
      }
    }
    this.body.vel[0] = vx;
    this.body.vel[2] = vz;
    this.body.vel[1] = Math.max(-MOVE.maxFall, this.body.vel[1] - MOVE.gravity * dt);
    const before = [this.body.pos[0], this.body.pos[2]];
    moveAndCollide(this.body, dt, this.solids);
    this.speed = Math.hypot(this.body.pos[0] - before[0], this.body.pos[2] - before[1]) / Math.max(dt, 1e-4);
    if (this.speed < 0.5 && mode !== 'static') this.strafeUntil = 0; // bloqué : change de sens

    if (mode !== 'duel' || !playerAlive) {
      this.seenSince = null;
      return null;
    }

    // Riposte : temps de réaction, rafales courtes, précision réduite si le joueur bouge.
    const eye = this.eye();
    const visible = this.lineOfSight(eye, playerEye);
    const range = Math.hypot(playerEye[0] - eye[0], playerEye[2] - eye[2]);
    if (!visible || range > 45) {
      this.seenSince = null;
      return null;
    }
    if (this.seenSince === null) {
      this.seenSince = now;
      this.nextShotAt = now + 0.7 + Math.random() * 0.3;
      this.burstLeft = 3 + Math.floor(Math.random() * 3);
    }
    if (now < this.nextShotAt) return null;
    const dist = Math.hypot(playerEye[0] - eye[0], playerEye[1] - eye[1], playerEye[2] - eye[2]);
    const chance = Math.max(0.1, Math.min(0.4, 0.48 - dist * 0.008 - playerSpeed * 0.045));
    const hit = Math.random() < chance;
    this.burstLeft -= 1;
    if (this.burstLeft <= 0) {
      this.nextShotAt = now + 0.8 + Math.random() * 0.6;
      this.burstLeft = 3 + Math.floor(Math.random() * 3);
    } else {
      this.nextShotAt = now + 0.15;
    }
    const miss = hit ? 0 : 0.6 + Math.random() * 0.8;
    const to: V3 = [
      playerEye[0] + (Math.random() - 0.5) * miss,
      playerEye[1] - 0.35 + (Math.random() - 0.5) * miss,
      playerEye[2] + (Math.random() - 0.5) * miss,
    ];
    return { from: eye, to, hit, damage: hit ? 15 : 0 };
  }

  takeHit(now: number) {
    this.regenAt = now + 2.5;
    // Être touché raccourcit le temps de réaction suivant (il « vous a repéré »).
    if (this.seenSince !== null) this.nextShotAt = Math.min(this.nextShotAt, now + 0.2);
  }

  lineOfSight(a: V3, b: V3): boolean {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(d[0], d[1], d[2]);
    if (len < 1e-3) return true;
    const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
    for (const s of this.solids) {
      const h = rayAABB(a, dir, s, 0, len);
      if (h && h.t < len) return false;
    }
    return true;
  }
}
