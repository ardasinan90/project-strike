/**
 * Simulation d'un joueur : regard, déplacements, accroupi, sprint, visée,
 * dispersion et recul. Code pur partagé : le client l'exécute pour prédire
 * son propre joueur, le serveur l'exécute pour faire autorité.
 */
import { AABB, DEG, V3, clamp, dirFromAngles } from './math';
import { Body, moveAndCollide, canStand } from './collision';
import { MOVE, BODY, PLAYER_MAX_HEALTH } from './constants';
import { WEAPONS, LOADOUT, WeaponDef } from './weapons';
import { WeaponState, createWeaponState, tickWeapon, drawWeapon, refill } from './weaponState';
import { HealthState } from './damage';
import { InputState } from './input';
import { Spot } from './mapData';

export class Player {
  body: Body;
  yaw = 0;
  pitch = 0;
  /** Décalage de visée dû au recul (radians), récupéré progressivement. */
  recoilPitch = 0;
  recoilYaw = 0;
  bloom = 0;
  crouch = 0; // 0 debout … 1 accroupi (interpolé)
  wantsCrouch = false;
  sprinting = false;
  adsBlend = 0;
  ads = false;
  health: HealthState = { hp: PLAYER_MAX_HEALTH, max: PLAYER_MAX_HEALTH, dead: false };
  weapons: WeaponState[];
  current = 0;
  hSpeed = 0;
  landed = false;
  private stepDist = 0;
  stepped = false;

  constructor(private solids: readonly AABB[]) {
    this.body = { pos: [0, 0, 0], vel: [0, 0, 0], radius: BODY.radius, height: BODY.height, onGround: false };
    this.weapons = LOADOUT.map((id) => createWeaponState(WEAPONS[id]));
  }

  /** Remplace l'armement (achat / choix en entraînement). primary peut être absent. */
  setLoadout(primary: string | null, secondary: string, now: number) {
    const ids = [primary, secondary].filter((x): x is string => !!x && !!WEAPONS[x]);
    this.weapons = ids.map((id) => createWeaponState(WEAPONS[id], now));
    this.current = 0;
    drawWeapon(this.weapon, now);
    this.bloom = 0;
  }

  get weapon(): WeaponState {
    return this.weapons[this.current];
  }

  get def(): WeaponDef {
    return this.weapon.def;
  }

  spawn(s: Spot, now: number) {
    this.body.pos = [s.pos[0], s.pos[1] + 0.05, s.pos[2]];
    this.body.vel = [0, 0, 0];
    this.yaw = s.yaw;
    this.pitch = 0;
    this.recoilPitch = this.recoilYaw = this.bloom = 0;
    this.health = { hp: PLAYER_MAX_HEALTH, max: PLAYER_MAX_HEALTH, dead: false };
    this.weapons.forEach((w) => refill(w, now));
    this.current = 0;
    drawWeapon(this.weapon, now);
    this.weapon.drawEndsAt = now + 0.2;
  }

  eyeHeight(): number {
    return BODY.eye + (BODY.crouchEye - BODY.eye) * this.crouch;
  }

  eye(): V3 {
    return [this.body.pos[0], this.body.pos[1] + this.eyeHeight(), this.body.pos[2]];
  }

  /** Angles de visée effectifs (regard + recul). */
  aimYaw() {
    return this.yaw + this.recoilYaw;
  }
  aimPitch() {
    return clamp(this.pitch + this.recoilPitch, -89 * DEG, 89 * DEG);
  }

  switchWeapon(index: number, now: number): boolean {
    if (index === this.current || index < 0 || index >= this.weapons.length) return false;
    this.current = index;
    drawWeapon(this.weapon, now);
    this.bloom = 0;
    return true;
  }

  update(dt: number, now: number, input: InputState) {
    this.landed = false;
    this.stepped = false;
    if (this.health.dead) return;

    // --- Regard
    this.yaw -= input.lookYaw;
    this.pitch = clamp(this.pitch - input.lookPitch, -88 * DEG, 88 * DEG);
    this.simulateMove(dt, input);

    // --- Arme : minuteries, dispersion et récupération du recul
    tickWeapon(this.weapon, now);
    const sp = this.def.spread;
    this.bloom = Math.max(0, this.bloom - sp.recovery * dt);
    const sinceShot = now - this.weapon.lastShotAt;
    if (sinceShot > 60 / this.def.rpm * 1.2) {
      const rec = this.def.recoilRecovery * DEG * dt;
      this.recoilPitch = approach(this.recoilPitch, 0, rec);
      this.recoilYaw = approach(this.recoilYaw, 0, rec);
    }
  }

  /**
   * Déplacement seul (accroupi, visée, marche, saut, collisions) pour dt secondes.
   * Utilisé aussi pour rejouer les entrées non confirmées par le serveur.
   */
  simulateMove(dt: number, input: InputState) {
    // --- Accroupi (se relever seulement s'il y a la place)
    this.wantsCrouch = input.crouch;
    const target = this.wantsCrouch ? 1 : canStand(this.body.pos, BODY.radius, BODY.height, this.solids) ? 0 : 1;
    this.crouch += (target - this.crouch) * Math.min(1, dt * 12);
    if (Math.abs(this.crouch - target) < 0.01) this.crouch = target;
    this.body.height = BODY.height + (BODY.crouchHeight - BODY.height) * this.crouch;

    // --- Visée
    this.ads = input.ads && !this.sprinting;
    this.adsBlend += ((this.ads ? 1 : 0) - this.adsBlend) * Math.min(1, dt * 14);

    // --- Déplacement
    const mx = input.moveX;
    const my = input.moveY;
    const mlen = Math.min(1, Math.hypot(mx, my));
    this.sprinting =
      input.sprint && my > 0.3 && this.crouch < 0.5 && !input.ads && !input.fire && (this.body.onGround || this.sprinting);
    let maxSpeed: number = this.sprinting ? MOVE.sprintSpeed : MOVE.walkSpeed;
    maxSpeed *= this.def.moveSpeedFactor;
    if (this.crouch > 0.5) maxSpeed = MOVE.crouchSpeed;
    if (this.ads) maxSpeed *= MOVE.adsSpeedFactor;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // avant = (-sin, -cos), droite = (cos, -sin)
    let wx = -sin * my + cos * mx;
    let wz = -cos * my - sin * mx;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) {
      wx /= wl;
      wz /= wl;
    }
    const wishSpeed = maxSpeed * mlen;
    const v = this.body.vel;
    if (this.body.onGround) {
      // Frottement puis accélération (sensation nette, arrêt rapide pour viser).
      const sp = Math.hypot(v[0], v[2]);
      if (sp > 0) {
        const drop = Math.max(sp - MOVE.friction * dt * Math.max(sp, 1.5), 0) / sp;
        v[0] *= drop;
        v[2] *= drop;
      }
      accelerate(v, wx, wz, wishSpeed, MOVE.groundAccel, dt);
      if (input.jump && this.crouch < 0.5) {
        v[1] = MOVE.jumpVelocity;
        this.body.onGround = false;
      }
    } else {
      accelerate(v, wx, wz, wishSpeed, MOVE.airAccel, dt);
    }
    v[1] = Math.max(-MOVE.maxFall, v[1] - MOVE.gravity * dt);

    const wasGround = this.body.onGround;
    const fallSpeed = v[1];
    moveAndCollide(this.body, dt, this.solids);
    if (!wasGround && this.body.onGround && fallSpeed < -4) this.landed = true;
    this.hSpeed = Math.hypot(v[0], v[2]);

    // Bruits de pas (silencieux accroupi, comme attendu en FPS tactique).
    if (this.body.onGround && this.crouch < 0.5) {
      this.stepDist += this.hSpeed * dt;
      if (this.stepDist > (this.sprinting ? 2.4 : 2.0)) {
        this.stepDist = 0;
        this.stepped = true;
      }
    }
  }

  /** Dispersion courante (demi-angle en radians). */
  spread(): number {
    const sp = this.def.spread;
    let s = sp.base + this.bloom;
    const moveFrac = clamp(this.hSpeed / MOVE.walkSpeed, 0, 1.4);
    s += sp.moving * Math.max(0, moveFrac - 0.15);
    if (!this.body.onGround) s += sp.air;
    if (this.crouch > 0.5) s *= sp.crouchFactor;
    s *= 1 + (sp.adsFactor - 1) * this.adsBlend;
    return s;
  }

  /** Applique le recul et la dispersion d'un tir ; renvoie la direction de la balle. */
  shotDirection(): V3 {
    const def = this.def;
    const spread = this.spread();
    // La balle part selon la visée actuelle, avant le recul de ce tir.
    const baseYaw = this.aimYaw();
    const basePitch = this.aimPitch();
    const idx = Math.min(this.weapon.burstIndex - 1, def.recoilPattern.length - 1);
    const [up, side] = def.recoilPattern[Math.max(0, idx)];
    const adsK = 1 - 0.25 * this.adsBlend;
    this.recoilPitch += up * DEG * adsK;
    this.recoilYaw -= side * DEG * adsK;
    this.bloom = Math.min(def.spread.max, this.bloom + def.spread.perShot);
    // Dispersion aléatoire uniforme dans un cône.
    const r = spread * Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    return dirFromAngles(baseYaw + Math.cos(a) * r, basePitch + Math.sin(a) * r);
  }
}

function accelerate(v: number[], wx: number, wz: number, wishSpeed: number, accel: number, dt: number) {
  const cur = v[0] * wx + v[2] * wz;
  const add = wishSpeed - cur;
  if (add <= 0) return;
  const a = Math.min(accel * dt * wishSpeed, add);
  v[0] += a * wx;
  v[2] += a * wz;
}

function approach(v: number, target: number, step: number) {
  if (v < target) return Math.min(target, v + step);
  return Math.max(target, v - step);
}
