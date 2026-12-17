/**
 * Règles de progression (pures, testables, réutilisables côté serveur en Phase 4).
 * Les récompenses sont fixes et publiques : aucune valeur n'est cachée.
 */

export const REWARDS = {
  killXp: 100,
  headshotBonusXp: 50,
  killCredits: 25,
  headshotBonusCredits: 10,
  /** XP par minute de jeu active (plafonnée par session). */
  xpPerMinute: 20,
  maxTimeXpPerSession: 600,
  crystalsPerLevel: 50,
} as const;

/** XP nécessaire pour passer du niveau `level` au suivant. Croissance douce. */
export function xpForNext(level: number): number {
  return Math.round(1000 + (level - 1) * 150);
}

export interface LevelInfo {
  level: number;
  intoLevel: number; // XP acquise dans le niveau courant
  needed: number; // XP nécessaire pour le niveau suivant
}

export function levelFromXp(totalXp: number): LevelInfo {
  let level = 1;
  let rest = Math.max(0, Math.floor(totalXp));
  while (rest >= xpForNext(level) && level < 200) {
    rest -= xpForNext(level);
    level++;
  }
  return { level, intoLevel: rest, needed: xpForNext(level) };
}

export interface KillReward {
  xp: number;
  credits: number;
}

export function killReward(headshot: boolean): KillReward {
  return {
    xp: REWARDS.killXp + (headshot ? REWARDS.headshotBonusXp : 0),
    credits: REWARDS.killCredits + (headshot ? REWARDS.headshotBonusCredits : 0),
  };
}
