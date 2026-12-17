/**
 * Définitions d'armes (données pures). Les noms et statistiques sont originaux.
 * Phase 1 : un fusil d'assaut et un pistolet. SMG et sniper arrivent en Phase 2,
 * en ajoutant simplement des entrées ici.
 */

export type FireMode = 'auto' | 'semi';
export type HitZone = 'head' | 'body' | 'legs';

export interface WeaponDef {
  id: string;
  name: string;
  slot: 1 | 2 | 3;
  mode: FireMode;
  /** Coups par minute. */
  rpm: number;
  damage: number;
  zoneMultiplier: Record<HitZone, number>;
  /** Distance (m) à partir de laquelle les dégâts diminuent. */
  falloffStart: number;
  /** Fraction des dégâts perdue par tranche de 10 m au-delà de falloffStart. */
  falloffPer10m: number;
  minDamageFactor: number;
  magSize: number;
  reserve: number;
  reloadTime: number;
  drawTime: number;
  /** Dispersion (radians, demi-angle). */
  spread: {
    base: number;
    moving: number; // ajouté à pleine vitesse
    air: number;
    perShot: number;
    max: number;
    recovery: number; // rad/s
    crouchFactor: number;
    adsFactor: number;
  };
  /** Motif de recul : [montée en degrés, dérive latérale en degrés] par balle. */
  recoilPattern: Array<[number, number]>;
  recoilRecovery: number; // degrés/s
  /** Champ de vision horizontal en visée (degrés, référence 16:9). */
  adsFov: number;
  moveSpeedFactor: number;
}

function rifleRecoil(): Array<[number, number]> {
  // Motif original : montée verticale franche, puis dérive gauche, puis droite.
  const p: Array<[number, number]> = [];
  for (let i = 0; i < 30; i++) {
    let up: number;
    let side: number;
    if (i < 9) {
      up = 0.95 - i * 0.03;
      side = i % 2 ? 0.06 : -0.04;
    } else if (i < 18) {
      up = 0.28;
      side = -0.42;
    } else {
      up = 0.18;
      side = 0.48;
    }
    p.push([up, side]);
  }
  return p;
}

export const WEAPONS: Record<string, WeaponDef> = {
  vk7: {
    id: 'vk7',
    name: 'VK-7 Faucon',
    slot: 1,
    mode: 'auto',
    rpm: 600,
    damage: 34,
    zoneMultiplier: { head: 4, body: 1, legs: 0.75 },
    falloffStart: 25,
    falloffPer10m: 0.06,
    minDamageFactor: 0.7,
    magSize: 30,
    reserve: 90,
    reloadTime: 2.3,
    drawTime: 0.55,
    spread: {
      base: 0.0035,
      moving: 0.045,
      air: 0.14,
      perShot: 0.0045,
      max: 0.045,
      recovery: 0.12,
      crouchFactor: 0.7,
      adsFactor: 0.45,
    },
    recoilPattern: rifleRecoil(),
    recoilRecovery: 11,
    adsFov: 68,
    moveSpeedFactor: 0.94,
  },
  p9: {
    id: 'p9',
    name: 'P9 Vipère',
    slot: 2,
    mode: 'semi',
    rpm: 380,
    damage: 27,
    zoneMultiplier: { head: 4, body: 1, legs: 0.75 },
    falloffStart: 15,
    falloffPer10m: 0.12,
    minDamageFactor: 0.55,
    magSize: 12,
    reserve: 36,
    reloadTime: 1.6,
    drawTime: 0.35,
    spread: {
      base: 0.006,
      moving: 0.03,
      air: 0.1,
      perShot: 0.012,
      max: 0.05,
      recovery: 0.2,
      crouchFactor: 0.75,
      adsFactor: 0.6,
    },
    recoilPattern: Array.from({ length: 12 }, () => [1.4, 0] as [number, number]),
    recoilRecovery: 14,
    adsFov: 78,
    moveSpeedFactor: 1,
  },
};

export const LOADOUT = ['vk7', 'p9'] as const;
