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
  /** Gâchette enfoncée et depuis quand (charge, mise en rotation). */
  down: boolean;
  heldSince: number | null;
  /** Balles restant à tirer dans la rafale en cours (mode 'burst'). */
  burstLeft: number;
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
    down: false,
    heldSince: null,
    burstLeft: 0,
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

export type FireResult = 'fired' | 'empty' | 'cooldown' | 'busy' | 'trigger' | 'charging' | 'spinning';

/** Progression de la charge ou de la mise en rotation (0..1), ou null si sans objet. */
export function chargeProgress(s: WeaponState, now: number): number | null {
  const need = s.def.chargeTime ?? s.def.spinUp;
  if (!need || s.heldSince === null || s.reloadEndsAt !== null) return null;
  return Math.min(1, (now - s.heldSince) / need);
}

/**
 * Tente de tirer. `triggerDown` doit refléter l'état de la gâchette.
 * Retourne 'fired' si une balle part (le chargeur est décrémenté).
 * - semi : un tir par appui ;
 * - auto : tir continu ;
 * - burst : un appui déclenche une rafale complète de `burst` balles ;
 * - spinUp / chargeTime : la gâchette doit être tenue avant le tir.
 */
export function tryFire(s: WeaponState, now: number, triggerDown: boolean): FireResult {
  const def = s.def;
  if (triggerDown && !s.down) {
    s.down = true;
    s.heldSince = now;
    if (def.mode === 'burst' && s.burstLeft === 0 && s.triggerReleased) s.burstLeft = def.burst ?? 3;
  }
  if (!triggerDown) {
    s.down = false;
    s.heldSince = null;
    s.triggerReleased = true;
    if (def.mode !== 'burst' || s.burstLeft === 0) return 'trigger';
  }
  if (def.mode === 'burst' && s.burstLeft === 0) return 'trigger';
  if (def.mode === 'semi' && !s.triggerReleased) return 'trigger';
  if (now < s.drawEndsAt || s.reloadEndsAt !== null) {
    s.burstLeft = 0;
    return 'busy';
  }
  if (now < s.nextFireAt) return 'cooldown';
  if (s.mag <= 0) {
    s.triggerReleased = false;
    s.burstLeft = 0;
    return 'empty';
  }
  if (def.spinUp && s.heldSince !== null && now - s.heldSince < def.spinUp) return 'spinning';
  if (def.chargeTime && (s.heldSince === null || now - s.heldSince < def.chargeTime)) return 'charging';
  s.mag -= 1;
  // Cadence exacte d'une image à l'autre, sans cumuler de crédit après une pause.
  const iv = fireInterval(def);
  s.nextFireAt = now - s.nextFireAt < iv ? s.nextFireAt + iv : now + iv;
  s.lastShotAt = now;
  s.burstIndex += 1;
  if (def.mode === 'burst') {
    s.burstLeft -= 1;
    if (s.burstLeft <= 0) {
      s.burstLeft = 0;
      s.triggerReleased = false;
      s.nextFireAt = now + iv + 0.22; // pause entre deux rafales
    }
  } else {
    s.triggerReleased = def.mode === 'auto';
  }
  if (def.chargeTime) s.heldSince = null; // il faut recharger le tir suivant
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
  s.burstLeft = 0;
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
