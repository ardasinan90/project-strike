/**
 * Carte prototype « Forge-7 » : zone industrielle compacte, deux sites (A et B).
 * Données pures (boîtes alignées sur les axes) partagées entre client et futur serveur.
 *
 * Repère : X vers l'est, Z vers le sud, Y vers le haut. Unités en mètres.
 * Attaquants au sud (Z+), défenseurs au nord (Z-).
 */
import { AABB, V3 } from './math';

export type Mat =
  | 'floor' | 'concrete' | 'building' | 'metal' | 'crate'
  | 'containerRed' | 'containerBlue' | 'containerYellow' | 'hazard' | 'platform';

export interface MapBox extends AABB {
  mat: Mat;
  /** Décor sans collision (bandes, enseignes…). */
  deco?: boolean;
}

export interface SiteZone {
  id: 'A' | 'B';
  min: [number, number];
  max: [number, number];
  label: V3; // position du grand marquage
  labelYaw: number;
}

export interface Spot {
  pos: V3;
  yaw: number;
  name: string;
}

const boxes: MapBox[] = [];

/** Ajoute une boîte : x0..x1, z0..z1, hauteur h depuis y0. */
function B(x0: number, z0: number, x1: number, z1: number, h: number, mat: Mat, y0 = 0, deco = false) {
  boxes.push({
    min: [Math.min(x0, x1), y0, Math.min(z0, z1)],
    max: [Math.max(x0, x1), y0 + h, Math.max(z0, z1)],
    mat,
    deco,
  });
}

// --- Sol et enceinte -------------------------------------------------------
B(-41, -35, 41, 35, 1, 'floor', -1);
B(-41, -35, -40, 35, 9, 'concrete'); // ouest
B(40, -35, 41, 35, 9, 'concrete'); // est
B(-40, -35, 40, -34, 9, 'concrete'); // nord
B(-40, 34, 40, 35, 9, 'concrete'); // sud

// --- Bâtiments centraux (séparent les longues et le mid) -------------------
B(-24, -4, -7, 16, 8, 'building');
B(7, -4, 24, 16, 8, 'building');
// Coins sud (encadrent la zone de départ attaquante)
B(-40, 24, -26, 34, 7, 'building');
B(26, 24, 40, 34, 7, 'building');
// Bâtiment nord central (entre les deux sites, devant l'apparition défenseure)
B(-10, -24, 10, -12, 7, 'building');

// --- Portes du mid ---------------------------------------------------------
B(-7, -6, -2, -4, 4.5, 'concrete');
B(2, -6, 7, -4, 4.5, 'concrete');
B(-2, -6, 2, -4, 1.2, 'concrete', 3.3); // linteau

// --- Murs de site (avec une porte côté défenseurs) -------------------------
B(-16, -34, -14, -29, 6, 'concrete');
B(-16, -23, -14, -14, 6, 'concrete');
B(14, -34, 16, -29, 6, 'concrete');
B(14, -23, 16, -14, 6, 'concrete');

// --- Site A -----------------------------------------------------------------
B(-28, -22, -25, -19, 1.3, 'crate');
B(-27.5, -21.5, -25.5, -19.5, 1.1, 'crate', 1.3);
B(-37.5, -31, -35, -24, 2.6, 'containerRed');
B(-22, -14, -19.5, -8, 2.6, 'containerBlue');
B(-33, -14, -31, -12, 1.1, 'crate');
B(-30, -31, -27, -29.5, 1.0, 'metal');

// --- Site B (plateforme surélevée + escalier) ------------------------------
B(26, -31, 37, -24, 1.6, 'platform');
// 3 marches de 40 cm (hauteur max franchissable : 45 cm)
for (let i = 0; i < 3; i++) B(28, -24 + i, 33, -23 + i, 1.2 - 0.4 * i, 'metal');
B(34.5, -30, 36.5, -27, 1.1, 'crate', 1.6);
B(16.5, -31, 19, -25, 2.6, 'containerBlue');
B(20, -15, 23, -12, 1.3, 'crate');
B(30, -14, 32.5, -8, 2.6, 'containerYellow');

// --- Longue A ---------------------------------------------------------------
B(-38, -2, -35.5, 4, 2.6, 'containerRed');
B(-34, 8, -32, 10, 1.2, 'crate');
B(-29, 18, -27, 20, 1.2, 'crate');
B(-29, 18.5, -27.5, 19.8, 1.0, 'crate', 1.2);

// --- Longue B ---------------------------------------------------------------
B(35.5, 4, 38, 10, 2.6, 'containerYellow');
B(27, 0, 29, 2, 1.2, 'crate');
B(32, 16, 34, 18, 1.2, 'crate');

// --- Mid ---------------------------------------------------------------------
B(-2, 10, 0, 12, 1.1, 'crate');
B(2, 2, 4, 4, 1.6, 'crate');
B(-5, 18, -2.5, 18.6, 1.0, 'concrete');
// Cour nord (entre portes du mid et bâtiment nord)
B(-5, -10, -3, -8, 1.1, 'crate');
B(4, -11, 6.5, -9, 1.3, 'metal');

// --- Zone de départ ----------------------------------------------------------
B(-12, 29, -10, 31, 1.2, 'crate');
B(10, 26, 12, 28, 1.2, 'crate');

// --- Décor sans collision : bandes de sécurité au pied des bâtiments --------
B(-24.02, -4.02, -6.98, 15.98, 0.5, 'hazard', 0.02, true);
B(6.98, -4.02, 24.02, 15.98, 0.5, 'hazard', 0.02, true);
B(-10.02, -24.02, 10.02, -11.98, 0.5, 'hazard', 0.02, true);

export const MAP_BOXES: readonly MapBox[] = boxes;
export const SOLIDS: readonly AABB[] = boxes.filter((b) => !b.deco);

export const MAP_BOUNDS = { minX: -40, maxX: 40, minZ: -34, maxZ: 34 };

export const SITES: SiteZone[] = [
  { id: 'A', min: [-40, -34], max: [-16, -6], label: [-20, 4.5, -4.05], labelYaw: Math.PI },
  { id: 'B', min: [16, -34], max: [40, -6], label: [20, 4.5, -4.05], labelYaw: Math.PI },
];

export const SPAWN_ATTACK: Spot = { pos: [0, 0, 29], yaw: 0, name: 'Départ attaque' };
export const SPAWN_DEFEND: Spot = { pos: [0, 0, -29], yaw: Math.PI, name: 'Départ défense' };

/** Positions du mannequin d'entraînement pour le duel. yaw : orientation de face. */
export const DUEL_SPOTS: Spot[] = [
  { pos: [0, 0, 6], yaw: 0, name: 'Mid' },
  { pos: [-27, 0, -16], yaw: 0, name: 'Site A' },
  { pos: [31, 1.6, -27], yaw: 0, name: 'Plateforme B' },
  { pos: [-31, 0, 2], yaw: 0, name: 'Longue A' },
  { pos: [31, 0, 6], yaw: 0, name: 'Longue B' },
  { pos: [0, 0, -9], yaw: 0, name: 'Cour nord' },
];

/** Points d'apparition du Deathmatch : répartis sur toute la carte. */
export const DM_SPAWNS: Spot[] = [
  { pos: [0, 0, 29], yaw: 0, name: 'Départ sud' },
  { pos: [0, 0, -29], yaw: Math.PI, name: 'Départ nord' },
  { pos: [-33, 0, 20], yaw: 0, name: 'Longue A sud' },
  { pos: [33, 0, 20], yaw: 0, name: 'Longue B sud' },
  { pos: [-27, 0, -26], yaw: Math.PI / 2, name: 'Site A' },
  { pos: [31, 1.6, -27], yaw: -Math.PI / 2, name: 'Plateforme B' },
  { pos: [-33, 0, -6], yaw: 0, name: 'Entrée A' },
  { pos: [33, 0, -2], yaw: 0, name: 'Entrée B' },
  { pos: [0, 0, 8], yaw: Math.PI, name: 'Mid' },
  { pos: [-12, 0, -9], yaw: -Math.PI / 2, name: 'Cour ouest' },
  { pos: [12, 0, -9], yaw: Math.PI / 2, name: 'Cour est' },
  { pos: [-14, 0, 27], yaw: 0, name: 'Départ ouest' },
];
