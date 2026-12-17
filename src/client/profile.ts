/**
 * Profil du joueur, enregistré dans ce navigateur (localStorage).
 * Tant que les comptes en ligne n'existent pas (Phase 4), la progression est
 * locale à l'appareil : c'est indiqué clairement dans l'interface.
 */
import { REWARDS, killReward, levelFromXp } from '../shared/progression';
import type { Stats } from './hud';

export interface Notice {
  id: number;
  text: string;
  at: number; // horodatage (ms)
  read: boolean;
}

export interface Profile {
  name: string;
  xp: number;
  credits: number;
  crystals: number;
  totals: Stats & { seconds: number; sessions: number };
  notices: Notice[];
}

const KEY = 'project-strike.profile.v1';

export function newProfile(): Profile {
  return {
    name: 'Recrue',
    xp: 0,
    credits: 0,
    crystals: 0,
    totals: { kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, damage: 0, seconds: 0, sessions: 0 },
    notices: [{ id: 1, text: 'Bienvenue dans Project Strike. Gagnez de l’XP et des crédits en duel d’entraînement.', at: Date.now(), read: false }],
  };
}

export class ProfileStore {
  data: Profile;
  private timeXpThisSession = 0;
  private timeAcc = 0;
  onChange: (() => void) | null = null;
  /** Appelé quand un niveau est franchi (pour l'animation). */
  onLevelUp: ((level: number) => void) | null = null;

  constructor() {
    this.data = newProfile();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Profile>;
        this.data = { ...this.data, ...saved, totals: { ...this.data.totals, ...(saved.totals ?? {}) } };
      }
    } catch {
      /* stockage indisponible : profil temporaire */
    }
  }

  get level() {
    return levelFromXp(this.data.xp);
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignoré */
    }
    this.onChange?.();
  }

  notify(text: string) {
    const id = (this.data.notices[0]?.id ?? 0) + 1;
    this.data.notices.unshift({ id, text, at: Date.now(), read: false });
    this.data.notices = this.data.notices.slice(0, 20);
  }

  markRead() {
    this.data.notices.forEach((n) => (n.read = true));
    this.save();
  }

  unread() {
    return this.data.notices.filter((n) => !n.read).length;
  }

  private addXp(xp: number) {
    const before = this.level.level;
    this.data.xp += xp;
    const after = this.level.level;
    for (let l = before + 1; l <= after; l++) {
      this.data.crystals += REWARDS.crystalsPerLevel;
      this.notify(`Niveau ${l} atteint : +${REWARDS.crystalsPerLevel} cristaux.`);
      this.onLevelUp?.(l);
    }
  }

  /** Récompense d'élimination ; renvoie ce qui a été gagné pour l'afficher. */
  rewardKill(headshot: boolean) {
    const r = killReward(headshot);
    this.data.credits += r.credits;
    this.addXp(r.xp);
    this.save();
    return r;
  }

  /** XP de temps de jeu, appelée chaque image pendant une partie. */
  tickPlay(dt: number) {
    this.data.totals.seconds += dt;
    this.timeAcc += dt;
    if (this.timeAcc >= 60) {
      this.timeAcc -= 60;
      const gain = Math.min(REWARDS.xpPerMinute, REWARDS.maxTimeXpPerSession - this.timeXpThisSession);
      if (gain > 0) {
        this.timeXpThisSession += gain;
        this.addXp(gain);
      }
      this.save();
    }
  }

  startSession() {
    this.data.totals.sessions += 1;
    this.timeXpThisSession = 0;
    this.timeAcc = 0;
    this.save();
  }

  /** Ajoute les statistiques d'une session terminée (ou interrompue). */
  commitStats(s: Stats) {
    const t = this.data.totals;
    t.kills += s.kills;
    t.deaths += s.deaths;
    t.shots += s.shots;
    t.hits += s.hits;
    t.headshots += s.headshots;
    t.damage += s.damage;
    this.save();
  }

  reset() {
    this.data = newProfile();
    this.save();
  }
}
