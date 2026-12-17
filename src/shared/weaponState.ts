/**
 * Machine à états d'une arme : cadence, munitions, rechargement, sortie d'arme.
 * Logique pure et déterministe (le temps est passé en paramètre) afin que le
 * futur serveur autoritaire puisse valider exactement les mêmes règles.
 */
import { WeaponDef } from './weapons';

export interface WeaponState {
  def: WeaponDef;
  mag: number;
  reserve: number;
  /** Instant (s) à partir duquel un tir est à nouveau possible. */
  nextFireAt: number;
  reloadEndsAt: number | null;
  drawEndsAt: number;
  /** Nombre de balles tirées dans la rafale courante (index du motif de recul). */
  burstIndex: number;
  lastShotAt: number;
  /** Pour les armes semi-auto : la gâchette doit être relâchée entre deux tirs. */
  triggerReleased: boolean;
}

export function createWeaponState(def: WeaponDef, now = 0): WeaponState {
  return {
    def,
    mag: def.magSize,
    reserve: def.reserve,
    nextFireAt: now,
    reloadEndsAt: null,
    drawEndsAt: now,
    burstIndex: 0,
    lastShotAt: -Infinity,
    triggerReleased: true,
  };
}

export const fireInterval = (def: WeaponDef) => 60 / def.rpm;

export function isReloading(s: WeaponState) {
  return s.reloadEndsAt !== null;
}

/** Fait avancer les minuteries. Termine le rechargement si son délai est écoulé. */
export function tickWeapon(s: WeaponState, now: number) {
  if (s.reloadEndsAt !== null && now >= s.reloadEndsAt) {
    const need = s.def.magSize - s.mag;
    const take = Math.min(need, s.reserve);
    s.mag += take;
    s.reserve -= take;
    s.reloadEndsAt = null;
  }
  // La rafale se réinitialise si l'on cesse de tirer un instant.
  if (now - s.lastShotAt > fireInterval(s.def) * 2.2) s.burstIndex = 0;
}

export type FireResult = 'fired' | 'empty' | 'cooldown' | 'busy' | 'trigger';

/**
 * Tente de tirer. `triggerDown` doit refléter l'état de la gâchette.
 * Retourne 'fired' si une balle part (le chargeur est décrémenté).
 */
export function tryFire(s: WeaponState, now: number, triggerDown: boolean): FireResult {
  if (!triggerDown) {
    s.triggerReleased = true;
    return 'trigger';
  }
  if (s.def.mode === 'semi' && !s.triggerReleased) return 'trigger';
  if (now < s.drawEndsAt || s.reloadEndsAt !== null) return 'busy';
  if (now < s.nextFireAt) return 'cooldown';
  if (s.mag <= 0) {
    s.triggerReleased = false;
    return 'empty';
  }
  s.mag -= 1;
  // Pas de cumul de « crédit » de tir si la gâchette était relâchée longtemps.
  // Cadence exacte d'une image à l'autre, sans cumuler de crédit après une pause.
  const iv = fireInterval(s.def);
  s.nextFireAt = now - s.nextFireAt < iv ? s.nextFireAt + iv : now + iv;
  s.lastShotAt = now;
  s.burstIndex += 1;
  s.triggerReleased = false;
  return 'fired';
}

/** Démarre un rechargement si utile et possible. */
export function startReload(s: WeaponState, now: number): boolean {
  if (s.reloadEndsAt !== null) return false;
  if (s.mag >= s.def.magSize || s.reserve <= 0) return false;
  if (now < s.drawEndsAt) return false;
  s.reloadEndsAt = now + s.def.reloadTime;
  s.burstIndex = 0;
  return true;
}

/** Sortir l'arme (changement d'arme) : annule un rechargement en cours. */
export function drawWeapon(s: WeaponState, now: number) {
  s.reloadEndsAt = null;
  s.drawEndsAt = now + s.def.drawTime;
  s.burstIndex = 0;
  s.triggerReleased = false;
}

/** Recharge complète (réapparition). */
export function refill(s: WeaponState, now: number) {
  s.mag = s.def.magSize;
  s.reserve = s.def.reserve;
  s.reloadEndsAt = null;
  s.nextFireAt = now;
  s.burstIndex = 0;
}
