/**
 * Catalogue des modes de jeu et leurs illustrations (SVG originaux, sans fichier).
 * `available` indique honnêtement ce qui fonctionne aujourd'hui.
 */

export interface ModeInfo {
  id: 'competitive' | 'quick' | 'deathmatch' | 'training' | 'custom';
  name: string;
  tagline: string;
  players: string;
  duration: string;
  available: boolean;
  lockReason?: string;
  color: string;
}

const SERVER = 'Nécessite le serveur multijoueur, qui n’est pas encore en ligne. Ce mode ouvrira avec le salon multijoueur.';

export const MODES: ModeInfo[] = [
  { id: 'competitive', name: 'Compétitif', tagline: 'Attaque / défense, manches et classement', players: '5 contre 5', duration: '≈ 35 min · 13 manches gagnantes', available: false, lockReason: SERVER, color: '#e8251a' },
  { id: 'quick', name: 'Partie rapide', tagline: 'Règles classiques, sans classement', players: '5 contre 5', duration: '≈ 20 min · 7 manches gagnantes', available: false, lockReason: SERVER, color: '#3d8bff' },
  { id: 'deathmatch', name: 'Deathmatch', tagline: 'Chacun pour soi, réapparition rapide', players: 'Jusqu’à 10 joueurs', duration: '10 min ou 40 éliminations', available: false, lockReason: SERVER, color: '#ff8a1a' },
  { id: 'training', name: 'Entraînement', tagline: 'Stand de tir, mannequins et test des 31 armes', players: 'Solo · hors ligne', duration: 'Sans limite', available: true, color: '#7dfc6a' },
  { id: 'custom', name: 'Personnalisée', tagline: 'Salle privée avec code, carte et règles au choix', players: '2 à 10 joueurs', duration: 'Au choix', available: false, lockReason: SERVER, color: '#a66bff' },
];

/** Illustration propre à chaque mode (scène stylisée en SVG). */
export function modeArt(id: ModeInfo['id'], color: string): string {
  const bg = `<defs><linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".55"/><stop offset="1" stop-color="#07080b"/></linearGradient>
    <radialGradient id="r-${id}" cx=".5" cy=".38" r=".6"><stop offset="0" stop-color="${color}" stop-opacity=".8"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
    <rect width="200" height="260" fill="url(#g-${id})"/><circle cx="100" cy="100" r="110" fill="url(#r-${id})"/>
    <g fill="#0b0c10" opacity=".85"><rect x="0" y="170" width="40" height="90"/><rect x="34" y="150" width="30" height="110"/><rect x="150" y="160" width="50" height="100"/><rect x="128" y="182" width="26" height="78"/></g>`;
  // Silhouette de soldat réutilisée (casque, buste, arme)
  const soldier = (x: number, s: number, flip = false) =>
    `<g transform="translate(${x} 0) scale(${flip ? -s : s} ${s})" fill="#0d0e12" stroke="${color}" stroke-width="${1.6 / s}" stroke-opacity=".7">
      <path d="M-14 60 q14 -22 28 0 v8 h-28z"/><rect x="-11" y="66" width="22" height="14" rx="4"/>
      <path d="M-26 82 q26 -10 52 0 l6 70 h-64z"/><rect x="-8" y="96" width="64" height="9" rx="2"/><rect x="40" y="92" width="22" height="4"/>
      <path d="M-22 152 l6 70 h14 l4 -60 l4 60 h14 l6 -70z"/></g>`;
  const art: Record<ModeInfo['id'], string> = {
    competitive: `${soldier(100, 1.05)}<g transform="translate(158 46) scale(.9)"><path d="M-22 -14 L0 -26 L22 -14 L22 6 L0 20 L-22 6Z" fill="#1a0a0a" stroke="#f2c318" stroke-width="3"/><path d="M-10 -4 L0 -12 L10 -4 M-10 6 L0 -2 L10 6" fill="none" stroke="#f2c318" stroke-width="3"/></g>`,
    quick: `${soldier(70, 0.85)}${soldier(132, 0.85, true)}<path d="M108 40 L88 92 H104 L94 140 L124 78 H108 L120 40Z" fill="#fff" opacity=".9"/>`,
    deathmatch: `${soldier(100, 0.95)}${[[40, 60], [160, 80], [36, 150], [166, 160]].map(([x, y]) => `<g transform="translate(${x} ${y})" stroke="#fff" stroke-width="2" opacity=".85"><circle r="12" fill="none"/><path d="M0 -18 V-6 M0 6 V18 M-18 0 H-6 M6 0 H18"/></g>`).join('')}`,
    training: `<g transform="translate(100 112)">${[46, 34, 22, 10].map((r, i) => `<circle r="${r}" fill="${i % 2 ? '#0d0e12' : color}" opacity="${i % 2 ? 0.9 : 0.75}"/>`).join('')}</g>
      <g fill="#0d0e12" stroke="${color}" stroke-width="2"><circle cx="100" cy="182" r="9"/><rect x="88" y="192" width="24" height="40" rx="4"/><rect x="96" y="232" width="8" height="24"/></g>
      <path d="M150 70 l20 -6 M152 84 l22 2" stroke="#fff" stroke-width="2" opacity=".7"/>`,
    custom: `${soldier(100, 0.95)}<g transform="translate(100 34) scale(.8)"><rect x="-56" y="-16" width="112" height="32" rx="6" fill="#0d0e12" stroke="${color}" stroke-width="2"/><text y="7" text-anchor="middle" font-family="Rajdhani, Arial" font-weight="700" font-size="20" fill="#fff" letter-spacing="4">K7-4Q</text></g>`,
  };
  return `<svg viewBox="0 0 200 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${bg}${art[id]}</svg>`;
}
