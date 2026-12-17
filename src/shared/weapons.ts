/**
 * Arsenal (données pures, partagées avec le futur serveur).
 * 31 armes originales réparties en 7 catégories. Chaque arme a un rôle
 * distinct : prix, puissance, cadence, précision, recul, portée, mobilité,
 * chargeur et rechargement. Les skins d'armes ne modifient jamais ces valeurs.
 *
 * Pour ajouter une arme : une entrée dans DEFS (et un modèle 3D dans
 * client/render/gunModels.ts). Les tests vérifient la cohérence de l'ensemble.
 */
import type { Rarity } from './cosmetics';

export type FireMode = 'auto' | 'semi' | 'burst';
export type HitZone = 'head' | 'body' | 'legs';
export type Category = 'pistol' | 'smg' | 'rifle' | 'sniper' | 'shotgun' | 'lmg' | 'special';

export const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: 'pistol', label: 'Pistolets' },
  { id: 'smg', label: 'SMG' },
  { id: 'rifle', label: 'Fusils d’assaut' },
  { id: 'sniper', label: 'Précision' },
  { id: 'shotgun', label: 'Pompes' },
  { id: 'lmg', label: 'Mitrailleuses' },
  { id: 'special', label: 'Spéciales' },
];

export interface WeaponDef {
  id: string;
  name: string;
  category: Category;
  /** Prix en crédits de manche (mode compétitif). */
  price: number;
  tier: Rarity;
  description: string;
  slot: 1 | 2; // 1 = principale, 2 = pistolet
  mode: FireMode;
  /** Coups par minute (dans une rafale pour le mode 'burst'). */
  rpm: number;
  /** Balles par rafale (mode 'burst'). */
  burst?: number;
  /** Plombs par tir (fusils à pompe) et ouverture du cône de plombs (rad). */
  pellets?: number;
  pelletSpread?: number;
  /** Temps de mise en rotation avant le premier tir (s). */
  spinUp?: number;
  /** Temps de charge avant chaque tir (s) ; l'arme signale sa charge aux adversaires. */
  chargeTime?: number;
  /** Lunette : affiche une vue zoomée en visée. */
  scoped?: boolean;
  damage: number;
  zoneMultiplier: Record<HitZone, number>;
  falloffStart: number;
  falloffPer10m: number;
  minDamageFactor: number;
  magSize: number;
  reserve: number;
  reloadTime: number;
  drawTime: number;
  spread: {
    base: number;
    moving: number;
    air: number;
    perShot: number;
    max: number;
    recovery: number;
    crouchFactor: number;
    adsFactor: number;
  };
  recoilPattern: Array<[number, number]>;
  recoilRecovery: number;
  /** Champ de vision horizontal en visée (degrés, référence 16:9). */
  adsFov: number;
  moveSpeedFactor: number;
}

/** Motif de recul déterministe : montée, puis dérive gauche/droite propre à l'arme. */
function pattern(n: number, up: number, drift: number, seed: number): Array<[number, number]> {
  const p: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const climb = i < 6 ? up * (1 - i * 0.06) : up * 0.32;
    const phase = Math.sin((i + seed) * 0.55) * drift;
    const side = i < 4 ? (i % 2 ? 0.05 : -0.04) * up : phase;
    p.push([+climb.toFixed(3), +side.toFixed(3)]);
  }
  return p;
}

type Spread = WeaponDef['spread'];
const SPREAD: Record<Category, Spread> = {
  pistol: { base: 0.006, moving: 0.03, air: 0.1, perShot: 0.012, max: 0.05, recovery: 0.2, crouchFactor: 0.75, adsFactor: 0.6 },
  smg: { base: 0.008, moving: 0.018, air: 0.09, perShot: 0.004, max: 0.04, recovery: 0.15, crouchFactor: 0.8, adsFactor: 0.6 },
  rifle: { base: 0.0035, moving: 0.045, air: 0.14, perShot: 0.0045, max: 0.045, recovery: 0.12, crouchFactor: 0.7, adsFactor: 0.45 },
  sniper: { base: 0.035, moving: 0.08, air: 0.2, perShot: 0.02, max: 0.08, recovery: 0.1, crouchFactor: 0.8, adsFactor: 0.02 },
  shotgun: { base: 0.01, moving: 0.02, air: 0.06, perShot: 0.005, max: 0.03, recovery: 0.2, crouchFactor: 0.9, adsFactor: 0.8 },
  lmg: { base: 0.006, moving: 0.06, air: 0.16, perShot: 0.0035, max: 0.05, recovery: 0.08, crouchFactor: 0.6, adsFactor: 0.55 },
  special: { base: 0.012, moving: 0.05, air: 0.15, perShot: 0.003, max: 0.06, recovery: 0.1, crouchFactor: 0.7, adsFactor: 0.4 },
};
const FALLOFF: Record<Category, [number, number, number]> = {
  pistol: [15, 0.12, 0.55], smg: [12, 0.14, 0.5], rifle: [25, 0.06, 0.7], sniper: [60, 0.03, 0.85],
  shotgun: [6, 0.45, 0.15], lmg: [30, 0.06, 0.7], special: [40, 0.05, 0.8],
};
const ADS_FOV: Record<Category, number> = { pistol: 78, smg: 74, rifle: 68, sniper: 22, shotgun: 80, lmg: 70, special: 60 };
const MOVE: Record<Category, number> = { pistol: 1, smg: 1, rifle: 0.94, sniper: 0.86, shotgun: 0.95, lmg: 0.82, special: 0.76 };

interface Spec {
  id: string; name: string; c: Category; price: number; tier: Rarity; d: string;
  mode: FireMode; rpm: number; dmg: number; head?: number; legs?: number; burst?: number;
  mag: number; res?: number; rl: number; up: number; drift?: number;
  extra?: Partial<WeaponDef>; spread?: Partial<Spread>;
}

const DEFS: Spec[] = [
  // ------------------------------------------------------------ Pistolets (200–800)
  { id: 'p9', name: 'P9 Vipère', c: 'pistol', price: 200, tier: 'common', d: 'Pistolet de service fiable, offert en début de partie.', mode: 'semi', rpm: 380, dmg: 27, mag: 12, rl: 1.6, up: 1.4 },
  { id: 'kestrel', name: 'Kestrel P2', c: 'pistol', price: 300, tier: 'common', d: 'Grand chargeur et tir précis, dégâts modestes.', mode: 'semi', rpm: 420, dmg: 24, mag: 17, rl: 1.5, up: 1.1, spread: { base: 0.004 } },
  { id: 'mamba', name: 'Mamba MP-R', c: 'pistol', price: 500, tier: 'rare', d: 'Pistolet-mitrailleur compact : rafales rapides, peu précis.', mode: 'auto', rpm: 900, dmg: 18, mag: 20, rl: 1.7, up: 0.9, drift: 0.5, spread: { base: 0.012, perShot: 0.006 } },
  { id: 'brigand', name: 'Brigand .45', c: 'pistol', price: 700, tier: 'rare', d: 'Pistolet lourd : une balle à la tête élimine, recul marqué.', mode: 'semi', rpm: 260, dmg: 48, head: 3.5, mag: 7, rl: 2.1, up: 3.2 },
  { id: 'dard', name: 'Dard 357', c: 'pistol', price: 800, tier: 'epic', d: 'Revolver puissant et précis, cadence lente et six coups.', mode: 'semi', rpm: 140, dmg: 62, head: 3, mag: 6, rl: 2.6, up: 4.5, spread: { base: 0.003 } },
  // ------------------------------------------------------------ SMG (700–1 200)
  { id: 'wasp', name: 'Wasp K', c: 'smg', price: 700, tier: 'common', d: 'Cadence très élevée pour le combat rapproché, recul nerveux.', mode: 'auto', rpm: 1050, dmg: 17, mag: 30, rl: 2.0, up: 0.55, drift: 0.45 },
  { id: 'hornet', name: 'Hornet 7', c: 'smg', price: 900, tier: 'common', d: 'SMG polyvalent, bon en mouvement.', mode: 'auto', rpm: 850, dmg: 22, mag: 30, rl: 2.1, up: 0.6, drift: 0.35 },
  { id: 'coyote', name: 'Coyote SM3', c: 'smg', price: 1000, tier: 'rare', d: 'Rafales de trois balles précises, efficace à moyenne distance.', mode: 'burst', burst: 3, rpm: 900, dmg: 25, mag: 30, rl: 2.2, up: 0.5, spread: { base: 0.005 } },
  { id: 'raptor', name: 'Raptor 9', c: 'smg', price: 1100, tier: 'rare', d: 'Dégâts élevés pour un SMG, chargeur réduit.', mode: 'auto', rpm: 780, dmg: 26, mag: 25, rl: 2.2, up: 0.7, drift: 0.3 },
  { id: 'sentinelle', name: 'Sentinelle PDW', c: 'smg', price: 1200, tier: 'rare', d: 'Chargeur de 50 balles, idéal pour tenir une zone.', mode: 'auto', rpm: 820, dmg: 23, mag: 50, rl: 2.8, up: 0.55, drift: 0.4 },
  // ------------------------------------------------------------ Fusils d'assaut (1 500–3 800)
  { id: 'talon', name: 'Talon AR', c: 'rifle', price: 1500, tier: 'common', d: 'Fusil d’entrée de gamme, facile à contrôler.', mode: 'auto', rpm: 620, dmg: 30, mag: 25, rl: 2.2, up: 0.7, drift: 0.3 },
  { id: 'kodiak', name: 'Kodiak 556', c: 'rifle', price: 2200, tier: 'rare', d: 'Fusil standard équilibré, recul régulier.', mode: 'auto', rpm: 680, dmg: 31, mag: 30, rl: 2.3, up: 0.8, drift: 0.38 },
  { id: 'orage', name: 'Orage AR-12', c: 'rifle', price: 2600, tier: 'rare', d: 'Calibre lourd : élimine d’une balle à la tête, recul exigeant.', mode: 'auto', rpm: 540, dmg: 38, mag: 25, rl: 2.5, up: 1.15, drift: 0.55 },
  { id: 'vk7', name: 'VK-7 Faucon', c: 'rifle', price: 2700, tier: 'epic', d: 'Le fusil de référence : précis en coup par coup, motif de recul en « 7 ».', mode: 'auto', rpm: 600, dmg: 34, mag: 30, rl: 2.3, up: 0.95, drift: 0.45 },
  { id: 'nimbus', name: 'Nimbus B3', c: 'rifle', price: 2800, tier: 'epic', d: 'Fusil à rafales de trois balles, redoutable à distance.', mode: 'burst', burst: 3, rpm: 950, dmg: 33, mag: 30, rl: 2.4, up: 0.6, spread: { base: 0.0028 } },
  { id: 'valkyr', name: 'Valkyr AX', c: 'rifle', price: 3200, tier: 'epic', d: 'Lunette ×2 intégrée et grande précision, plus lent à manier.', mode: 'auto', rpm: 640, dmg: 35, mag: 30, rl: 2.6, up: 0.75, drift: 0.3, extra: { adsFov: 45, moveSpeedFactor: 0.9 }, spread: { base: 0.0025, adsFactor: 0.35 } },
  { id: 'spectrex', name: 'Spectre-X', c: 'rifle', price: 3800, tier: 'legendary', d: 'Fusil avancé à faible recul et forte cadence.', mode: 'auto', rpm: 700, dmg: 36, mag: 30, rl: 2.4, up: 0.65, drift: 0.25 },
  // ------------------------------------------------------------ Précision (2 600–5 500)
  { id: 'pique', name: 'Pique DMR', c: 'sniper', price: 2600, tier: 'rare', d: 'Fusil de tireur semi-automatique, lunette ×3.', mode: 'semi', rpm: 300, dmg: 55, head: 3, mag: 15, rl: 2.6, up: 1.6, extra: { adsFov: 38, moveSpeedFactor: 0.9 }, spread: { base: 0.02, adsFactor: 0.08 } },
  { id: 'herisson', name: 'Hérisson SR', c: 'sniper', price: 4000, tier: 'epic', d: 'Fusil à verrou : un tir à la tête élimine, le corps non.', mode: 'semi', rpm: 48, dmg: 85, head: 2.5, legs: 0.8, mag: 5, res: 20, rl: 3.2, up: 4 },
  { id: 'echo', name: 'Écho Mk2', c: 'sniper', price: 4500, tier: 'epic', d: 'Sniper semi-automatique : tirs rapides, dégâts plus faibles.', mode: 'semi', rpm: 200, dmg: 72, head: 2.5, mag: 10, rl: 3.0, up: 2.6, extra: { adsFov: 30 } },
  { id: 'faucheur', name: 'Faucheur .338', c: 'sniper', price: 5000, tier: 'legendary', d: 'Sniper lourd : tir à la tête mortel, 95 dégâts au corps.', mode: 'semi', rpm: 42, dmg: 95, head: 3, mag: 5, res: 15, rl: 3.5, up: 4.5, extra: { adsFov: 20 } },
  { id: 'requiem', name: 'Requiem .50 Élite', c: 'sniper', price: 5500, tier: 'mythic', d: 'Le sniper d’élite : tir à la tête mortel à toute distance, sans perte de dégâts. 4 balles, rechargement long.', mode: 'semi', rpm: 36, dmg: 99, head: 3, legs: 0.85, mag: 4, res: 12, rl: 3.8, up: 5, extra: { adsFov: 18, moveSpeedFactor: 0.8, minDamageFactor: 1, falloffPer10m: 0 } },
  // ------------------------------------------------------------ Pompes (900–2 400)
  { id: 'briseporte', name: 'Brise-Porte 12', c: 'shotgun', price: 900, tier: 'common', d: 'Fusil à pompe : 8 plombs, dévastateur à bout portant.', mode: 'semi', rpm: 70, dmg: 17, mag: 6, rl: 2.6, up: 3.5, extra: { pellets: 8, pelletSpread: 0.07 } },
  { id: 'molosse', name: 'Molosse DB', c: 'shotgun', price: 1200, tier: 'rare', d: 'Double canon : deux tirs rapides, puis rechargement.', mode: 'semi', rpm: 240, dmg: 15, mag: 2, res: 24, rl: 2.4, up: 4, extra: { pellets: 10, pelletSpread: 0.085 } },
  { id: 'sabre', name: 'Sabre Auto-12', c: 'shotgun', price: 1800, tier: 'rare', d: 'Semi-automatique à 8 cartouches, plus resserré.', mode: 'semi', rpm: 180, dmg: 14, mag: 8, rl: 2.8, up: 2.8, extra: { pellets: 7, pelletSpread: 0.055 } },
  { id: 'tempete', name: 'Tempête SG', c: 'shotgun', price: 2400, tier: 'epic', d: 'Pompe automatique à chargeur, cadence élevée et portée courte.', mode: 'auto', rpm: 300, dmg: 13, mag: 12, rl: 2.5, up: 1.8, drift: 0.5, extra: { pellets: 6, pelletSpread: 0.075 } },
  // ------------------------------------------------------------ Mitrailleuses (3 200–4 200)
  { id: 'rempart', name: 'Rempart LMG', c: 'lmg', price: 3200, tier: 'rare', d: 'Mitrailleuse de 100 balles pour arroser les angles.', mode: 'auto', rpm: 650, dmg: 31, mag: 100, res: 100, rl: 5.2, up: 0.6, drift: 0.5 },
  { id: 'mistral', name: 'Mistral SAW', c: 'lmg', price: 3400, tier: 'epic', d: 'Cadence élevée et 120 balles, lente à recharger.', mode: 'auto', rpm: 780, dmg: 28, mag: 120, res: 120, rl: 5.6, up: 0.55, drift: 0.6, extra: { moveSpeedFactor: 0.84 } },
  { id: 'colosse', name: 'Colosse 7', c: 'lmg', price: 4200, tier: 'legendary', d: 'Gros calibre : dégâts élevés, très lourde.', mode: 'auto', rpm: 560, dmg: 40, mag: 80, res: 80, rl: 6, up: 0.85, drift: 0.5, extra: { moveSpeedFactor: 0.78 } },
  // ------------------------------------------------------------ Spéciales (6 500–8 000)
  { id: 'fleau', name: 'Fléau M6', c: 'special', price: 6500, tier: 'legendary', d: 'Canon rotatif : 0,7 s de mise en rotation, puis 1 500 coups/min. Très lent.', mode: 'auto', rpm: 1500, dmg: 20, mag: 200, res: 200, rl: 7, up: 0.35, drift: 0.6, extra: { spinUp: 0.7, moveSpeedFactor: 0.7 }, spread: { base: 0.02, perShot: 0.002, max: 0.07 } },
  { id: 'jugement', name: 'Jugement RG', c: 'special', price: 8000, tier: 'mythic', d: 'Canon électromagnétique : élimine d’un tir au corps, mais 0,9 s de charge visible et audible par l’adversaire, 1 coup par chargeur, 3 en réserve, rechargement de 4,5 s. Ne traverse pas les murs.', mode: 'semi', rpm: 25, dmg: 150, head: 2, legs: 0.6, mag: 1, res: 3, rl: 4.5, up: 6, extra: { chargeTime: 0.9, scoped: false, adsFov: 50, moveSpeedFactor: 0.75 }, spread: { base: 0.004, adsFactor: 0.5 } },
];

function build(s: Spec): WeaponDef {
  const [fs, fp, fm] = FALLOFF[s.c];
  const def: WeaponDef = {
    id: s.id,
    name: s.name,
    category: s.c,
    price: s.price,
    tier: s.tier,
    description: s.d,
    slot: s.c === 'pistol' ? 2 : 1,
    mode: s.mode,
    rpm: s.rpm,
    damage: s.dmg,
    zoneMultiplier: { head: s.head ?? 4, body: 1, legs: s.legs ?? 0.75 },
    falloffStart: fs,
    falloffPer10m: fp,
    minDamageFactor: fm,
    magSize: s.mag,
    reserve: s.res ?? s.mag * 3,
    reloadTime: s.rl,
    drawTime: s.c === 'pistol' ? 0.35 : s.c === 'lmg' || s.c === 'special' ? 1.0 : s.c === 'sniper' ? 0.8 : 0.55,
    spread: { ...SPREAD[s.c], ...s.spread },
    recoilPattern: pattern(Math.min(s.mag, 40), s.up, s.drift ?? 0.2, s.id.length),
    recoilRecovery: s.c === 'sniper' || s.c === 'special' ? 9 : s.c === 'pistol' ? 14 : 11,
    adsFov: ADS_FOV[s.c],
    moveSpeedFactor: MOVE[s.c],
    scoped: s.c === 'sniper',
    ...s.extra,
  };
  if (s.mode === 'burst') def.burst = s.burst ?? 3;
  return def;
}

export const WEAPON_LIST: WeaponDef[] = DEFS.map(build);
export const WEAPONS: Record<string, WeaponDef> = Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w]));

/** Armement par défaut : fusil de référence + pistolet de départ. */
export const LOADOUT = ['vk7', 'p9'] as const;
export const DEFAULT_SECONDARY = 'p9';

/** Statistiques affichées (calculées à partir des données, jamais saisies à la main). */
export interface DisplayStats {
  damage: number; // par tir au corps (tous plombs)
  fireRate: number; // coups/min
  accuracy: number; // 0–100
  recoil: number; // 0–100
  range: number; // m avant atténuation
  mobility: number; // %
  magSize: number;
  reloadTime: number;
  power: number; // dégâts par seconde au corps
}

export function displayStats(w: WeaponDef): DisplayStats {
  const pellets = w.pellets ?? 1;
  const perShot = w.damage * pellets;
  const avgUp = w.recoilPattern.slice(0, 10).reduce((a, [u]) => a + u, 0) / Math.min(10, w.recoilPattern.length);
  const aim = w.scoped ? w.spread.base * w.spread.adsFactor : w.spread.base + (w.pelletSpread ?? 0) * 0.5;
  return {
    damage: perShot,
    fireRate: w.rpm,
    accuracy: Math.round(Math.max(5, Math.min(100, 100 - aim * 2200))),
    recoil: Math.round(Math.max(5, Math.min(100, avgUp * 18))),
    range: w.minDamageFactor >= 1 ? 999 : w.falloffStart,
    mobility: Math.round(w.moveSpeedFactor * 100),
    magSize: w.magSize,
    reloadTime: w.reloadTime,
    power: Math.round((perShot * Math.min(w.rpm, w.chargeTime ? 60 / (w.chargeTime + 60 / w.rpm) : w.rpm)) / 60),
  };
}
