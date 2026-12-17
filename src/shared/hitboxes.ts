/**
 * Zones de touche d'un personnage (tête, torse, jambes), utilisées par le
 * mannequin et par le serveur pour les joueurs. Elles ne dépendent jamais du
 * skin ; elles s'abaissent quand le joueur est accroupi.
 */
import { AABB, V3 } from './math';
import { HitZone } from './weapons';

export function bodyHitboxes(pos: V3, crouch = 0): Array<{ zone: HitZone; box: AABB }> {
  const [x, y, z] = pos;
  const k = 1 - crouch * 0.28; // un joueur accroupi mesure ~1,3 m
  return [
    { zone: 'head', box: { min: [x - 0.15, y + 1.5 * k, z - 0.15], max: [x + 0.15, y + 1.82 * k, z + 0.15] } },
    { zone: 'body', box: { min: [x - 0.27, y + 0.86 * k, z - 0.24], max: [x + 0.27, y + 1.5 * k, z + 0.24] } },
    { zone: 'legs', box: { min: [x - 0.24, y, z - 0.18], max: [x + 0.24, y + 0.86 * k, z + 0.18] } },
  ];
}
