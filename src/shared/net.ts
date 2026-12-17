/**
 * Protocole réseau client ↔ serveur (JSON sur WebSocket).
 *
 * Principe : le serveur fait autorité. Le client n'envoie que ses commandes
 * (déplacement, regard, gâchette…) ; le serveur simule tout le monde avec le
 * même code partagé, décide des tirs, des dégâts, des morts et du score, puis
 * renvoie des instantanés. Le client prédit son propre joueur et interpole
 * les autres.
 */
import type { V3 } from './math';

export const PROTOCOL = 1;
export const TICK_RATE = 30; // simulation serveur (Hz)
export const SNAPSHOT_RATE = 20; // instantanés envoyés (Hz)
export const INTERP_DELAY = 0.1; // retard d'affichage des autres joueurs (s)
export const MAX_REWIND = 0.25; // compensation de latence maximale (s)
export const MAX_PLAYERS = 10;

export type RoomKind = 'public' | 'private';
export type MatchMode = 'deathmatch';

export interface RoomRules {
  mode: MatchMode;
  killTarget: number;
  minutes: number;
}

export const DEFAULT_RULES: RoomRules = { mode: 'deathmatch', killTarget: 30, minutes: 10 };

/** Une commande du joueur pour une image (dt secondes). */
export interface NetInput {
  seq: number;
  dt: number;
  mx: number;
  my: number;
  yaw: number;
  pitch: number;
  /** Bits : 1 tir, 2 visée, 4 accroupi, 8 sprint, 16 saut, 32 recharger */
  b: number;
  /** Index de l'arme tenue. */
  w: number;
  /** Instant serveur que le client voyait à l'écran (compensation de latence). */
  vt: number;
}

export const BTN = { fire: 1, ads: 2, crouch: 4, sprint: 8, jump: 16, reload: 32 } as const;

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; skin: string | null; token: string }
  | { t: 'quick' }
  | { t: 'create'; rules: RoomRules }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'start' }
  | { t: 'loadout'; primary: string | null; secondary: string }
  | { t: 'in'; list: NetInput[] }
  | { t: 'ping'; c: number; r: number };

export interface RoomPlayer {
  id: number;
  name: string;
  skin: string | null;
  kills: number;
  deaths: number;
  ping: number;
  connected: boolean;
}

export interface RoomInfo {
  code: string;
  kind: RoomKind;
  rules: RoomRules;
  host: number;
  state: 'lobby' | 'playing' | 'ended';
  endsAt: number; // temps serveur (s)
  players: RoomPlayer[];
}

/** État d'un joueur dans un instantané. */
export interface NetPlayer {
  id: number;
  p: V3; // position des pieds
  y: number; // lacet
  x: number; // tangage
  c: number; // accroupi 0..1
  a: boolean; // vivant
  w: string; // arme tenue
  s: number; // vitesse horizontale (animation)
  g: boolean; // au sol
}

/** État propre au destinataire (pour corriger sa prédiction). */
export interface NetSelf {
  ack: number; // dernière commande traitée
  p: V3;
  v: V3;
  g: boolean;
  c: number;
  hp: number;
  mag: number;
  res: number;
  cur: number;
  load: string[];
}

export type GameEvent =
  | { e: 'shot'; by: number; from: V3; to: V3[]; w: string }
  | { e: 'hit'; by: number; target: number; dmg: number; head: boolean; at: V3 }
  | { e: 'kill'; by: number; target: number; w: string; head: boolean }
  | { e: 'spawn'; id: number; p: V3; y: number }
  | { e: 'impact'; at: V3; n: V3 };

export type ServerMsg =
  | { t: 'welcome'; id: number; time: number }
  | { t: 'error'; msg: string }
  | { t: 'room'; room: RoomInfo | null }
  | { t: 'snap'; time: number; players: NetPlayer[]; self: NetSelf | null; ev: GameEvent[] }
  | { t: 'end'; winner: number | null; room: RoomInfo }
  | { t: 'pong'; c: number; s: number };

/** Codes de salle lisibles (sans 0/O ni 1/I). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const isRoomCode = (s: string) => /^[A-HJ-NP-Z2-9]{5}$/.test(s);

/** Nettoie un nom de joueur (affiché aux autres : longueur et caractères limités). */
export function cleanName(s: unknown): string {
  const n = String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return n || 'Joueur';
}
