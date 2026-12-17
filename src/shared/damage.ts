import { HitZone, WeaponDef } from './weapons';

/** Dégâts infligés par une balle selon la zone touchée et la distance. Arrondi à l'entier. */
export function computeDamage(def: WeaponDef, zone: HitZone, distance: number): number {
  let dmg = def.damage * def.zoneMultiplier[zone];
  if (distance > def.falloffStart) {
    const steps = (distance - def.falloffStart) / 10;
    const factor = Math.max(def.minDamageFactor, 1 - steps * def.falloffPer10m);
    dmg *= factor;
  }
  return Math.round(dmg);
}

export interface HealthState {
  hp: number;
  max: number;
  dead: boolean;
}

/** Applique des dégâts ; renvoie true si le coup élimine la cible. */
export function applyDamage(h: HealthState, amount: number): boolean {
  if (h.dead || amount <= 0) return false;
  h.hp = Math.max(0, h.hp - amount);
  if (h.hp === 0) {
    h.dead = true;
    return true;
  }
  return false;
}
