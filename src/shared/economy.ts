/**
 * Économie de manche (mode compétitif) : budget identique pour les deux
 * équipes, achats limités au solde, revente possible pendant la phase d'achat.
 * Logique pure : en multijoueur, c'est le serveur qui l'exécute et confirme
 * chaque achat (Phase 6). En entraînement, le client l'exécute localement.
 */
import { WEAPONS, DEFAULT_SECONDARY } from './weapons';

export const ECONOMY = {
  startFunds: 800,
  maxFunds: 9000,
  winIncome: 3000,
  lossIncome: [1900, 2400, 2900, 3400],
  killReward: 200,
  buyPhaseSeconds: 30,
} as const;

/** Revenu de fin de manche : victoire fixe, défaite croissante avec la série de défaites. */
export function roundIncome(won: boolean, lossStreak: number): number {
  if (won) return ECONOMY.winIncome;
  const i = Math.max(0, Math.min(ECONOMY.lossIncome.length - 1, lossStreak - 1));
  return ECONOMY.lossIncome[i];
}

export function addFunds(funds: number, amount: number): number {
  return Math.min(ECONOMY.maxFunds, Math.max(0, funds + amount));
}

export interface Purchase {
  id: string;
  price: number;
  /** Acheté pendant la phase en cours (donc remboursable). */
  refundable: boolean;
}

export interface BuyState {
  funds: number;
  /** Solde illimité (entraînement « libre »). */
  unlimited: boolean;
  open: boolean;
  primary: Purchase | null;
  secondary: Purchase;
}

export function newBuyState(funds: number, unlimited = false): BuyState {
  return {
    funds,
    unlimited,
    open: true,
    primary: null,
    secondary: { id: DEFAULT_SECONDARY, price: 0, refundable: false },
  };
}

export type BuyResult = 'ok' | 'funds' | 'closed' | 'unknown' | 'owned';

/**
 * Achète une arme. Si l'emplacement contient déjà une arme achetée pendant
 * cette phase, elle est revendue au prix d'achat (remplacement).
 */
export function buyWeapon(s: BuyState, id: string): BuyResult {
  const w = WEAPONS[id];
  if (!w) return 'unknown';
  if (!s.open) return 'closed';
  const slot = w.slot === 2 ? 'secondary' : 'primary';
  const current = s[slot];
  if (current && current.id === id) return 'owned';
  const refund = current && current.refundable ? current.price : 0;
  if (!s.unlimited && s.funds + refund < w.price) return 'funds';
  if (!s.unlimited) s.funds = s.funds + refund - w.price;
  const p: Purchase = { id, price: w.price, refundable: true };
  if (slot === 'primary') s.primary = p;
  else s.secondary = p;
  return 'ok';
}

/** Annule l'achat d'un emplacement pendant la phase (remboursement intégral). */
export function sellBack(s: BuyState, slot: 'primary' | 'secondary'): boolean {
  if (!s.open) return false;
  const cur = s[slot];
  if (!cur || !cur.refundable) return false;
  if (!s.unlimited) s.funds += cur.price;
  if (slot === 'primary') s.primary = null;
  else s.secondary = { id: DEFAULT_SECONDARY, price: 0, refundable: false };
  return true;
}

/** Fin de la phase d'achat : les achats deviennent définitifs pour la manche. */
export function closeBuyPhase(s: BuyState) {
  s.open = false;
  if (s.primary) s.primary.refundable = false;
  s.secondary.refundable = false;
}
