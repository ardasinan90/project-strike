/**
 * Skins de personnage : catalogue, raretés, prix et règles d'achat.
 * Strictement cosmétique : ces données ne contiennent AUCUNE valeur de jeu
 * (dégâts, vitesse, santé, hitbox). Un test le vérifie.
 */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const RARITY: Record<Rarity, { label: string; price: number; color: string }> = {
  common: { label: 'Commun', price: 500, color: '#b8c0c8' },
  rare: { label: 'Rare', price: 1000, color: '#4f8dff' },
  epic: { label: 'Épique', price: 2000, color: '#b45cff' },
  legendary: { label: 'Légendaire', price: 4000, color: '#f2b318' },
  mythic: { label: 'Mythique', price: 7500, color: '#ff3b3b' },
};

export interface SkinDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
}

export const SKINS: SkinDef[] = [
  { id: 'shadow', name: 'Shadow', rarity: 'rare', description: 'Tenue noire furtive, capuche et regard rouge. Pensée pour les opérations de nuit.' },
  { id: 'phoenix', name: 'Phoenix', rarity: 'epic', description: 'Armure rouge et orange parcourue de lignes incandescentes.' },
  { id: 'frost', name: 'Frost', rarity: 'rare', description: 'Armure blanche et bleue de montagne, visière glacée intégrale.' },
  { id: 'cyber', name: 'Cyber', rarity: 'epic', description: 'Combinaison noire futuriste traversée de néons violets.' },
  { id: 'ghost', name: 'Ghost', rarity: 'common', description: 'Tenue tactique grise et masque intégral à motif de crâne.' },
  { id: 'viper', name: 'Viper', rarity: 'rare', description: 'Armure militaire verte, masque filtrant et équipement de terrain.' },
  { id: 'titan', name: 'Titan', rarity: 'legendary', description: 'Armure lourde noire aux renforts dorés.' },
  { id: 'spectre', name: 'Spectre', rarity: 'epic', description: 'Tenue sombre aux détails holographiques qui scintillent.' },
  { id: 'elite', name: 'Elite', rarity: 'legendary', description: 'Uniforme militaire de prestige, noir et rouge.' },
  { id: 'dragon', name: 'Dragon', rarity: 'mythic', description: 'Armure légendaire noire et or, ornée d’écailles et de cornes de dragon.' },
];

export const skinPrice = (s: SkinDef) => RARITY[s.rarity].price;
export const findSkin = (id: string | null) => SKINS.find((s) => s.id === id) ?? null;

export interface Wallet {
  credits: number;
  owned: string[];
  equipped: string | null; // null = tenue standard
}

export type BuyResult = 'ok' | 'owned' | 'funds' | 'unknown';

/** Achat d'un skin avec des crédits gagnés en jeu. Modifie le portefeuille si 'ok'. */
export function buySkin(w: Wallet, id: string): BuyResult {
  const s = findSkin(id);
  if (!s) return 'unknown';
  if (w.owned.includes(id)) return 'owned';
  const price = skinPrice(s);
  if (w.credits < price) return 'funds';
  w.credits -= price;
  w.owned.push(id);
  return 'ok';
}

/** Équiper un skin possédé (ou null pour la tenue standard). */
export function equipSkin(w: Wallet, id: string | null): boolean {
  if (id !== null && !w.owned.includes(id)) return false;
  w.equipped = id;
  return true;
}
