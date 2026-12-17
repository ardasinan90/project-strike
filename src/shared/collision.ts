/**
 * Collisions du joueur contre une carte composée de boîtes alignées sur les axes.
 * Le joueur est une boîte verticale (rayon r, hauteur h) posée sur ses pieds.
 *
 * Résolution axe par axe : X puis Z puis Y, ce qui donne un glissement naturel
 * le long des murs et empêche de traverser la géométrie, même à grande vitesse
 * (le déplacement est découpé en sous-pas plus petits que le rayon du joueur).
 */
import { AABB, V3 } from './math';
import { MOVE } from './constants';

export interface Body {
  pos: V3; // position des pieds
  vel: V3;
  radius: number;
  height: number;
  onGround: boolean;
}

function bodyBox(p: V3, r: number, h: number): AABB {
  return { min: [p[0] - r, p[1], p[2] - r], max: [p[0] + r, p[1] + h, p[2] + r] };
}

function overlaps(b: AABB, w: AABB): boolean {
  const e = 1e-6;
  return (
    b.min[0] < w.max[0] - e && b.max[0] > w.min[0] + e &&
    b.min[1] < w.max[1] - e && b.max[1] > w.min[1] + e &&
    b.min[2] < w.max[2] - e && b.max[2] > w.min[2] + e
  );
}

/** Teste si le corps chevauche un solide à la position p. */
export function collidesAt(p: V3, r: number, h: number, world: readonly AABB[]): AABB | null {
  const b = bodyBox(p, r, h);
  for (const w of world) if (overlaps(b, w)) return w;
  return null;
}

/** Déplace sur un axe horizontal avec gestion des marches. */
function moveHorizontal(body: Body, axis: 0 | 2, delta: number, world: readonly AABB[]) {
  if (delta === 0) return;
  const p = body.pos;
  const next: V3 = [p[0], p[1], p[2]];
  next[axis] += delta;
  const hit = collidesAt(next, body.radius, body.height, world);
  if (!hit) {
    p[axis] = next[axis];
    return;
  }
  // Tentative de monter une marche si on est au sol.
  if (body.onGround) {
    const stepTop = hit.max[1];
    const rise = stepTop - p[1];
    if (rise > 0 && rise <= MOVE.stepHeight) {
      const up: V3 = [next[0], stepTop + 1e-4, next[2]];
      if (!collidesAt(up, body.radius, body.height, world)) {
        p[0] = up[0];
        p[1] = up[1];
        p[2] = up[2];
        return;
      }
    }
  }
  // Collé contre le mur : on se place au contact et on annule la vitesse sur cet axe.
  const r = body.radius;
  const prev = p[axis];
  p[axis] = delta > 0 ? hit.min[axis] - r - 1e-4 : hit.max[axis] + r + 1e-4;
  // Sécurité : si le point de contact chevauche un autre solide (coin), on garde
  // la position précédente, qui était sans collision. On ne recule jamais au-delà.
  if ((delta > 0 && p[axis] < prev) || (delta < 0 && p[axis] > prev) || collidesAt(p, body.radius, body.height, world)) {
    p[axis] = prev;
  }
  body.vel[axis] = 0;
}

function moveVertical(body: Body, delta: number, world: readonly AABB[]) {
  const p = body.pos;
  const next: V3 = [p[0], p[1] + delta, p[2]];
  const hit = collidesAt(next, body.radius, body.height, world);
  if (!hit) {
    p[1] = next[1];
    body.onGround = false;
    return;
  }
  if (delta < 0) {
    p[1] = hit.max[1] + 1e-4;
    body.onGround = true;
  } else {
    p[1] = hit.min[1] - body.height - 1e-4;
  }
  body.vel[1] = 0;
}

/**
 * Intègre la vitesse du corps sur dt secondes en respectant la géométrie.
 * La gravité doit déjà avoir été appliquée à body.vel par l'appelant.
 */
export function moveAndCollide(body: Body, dt: number, world: readonly AABB[]) {
  const dx = body.vel[0] * dt;
  const dy = body.vel[1] * dt;
  const dz = body.vel[2] * dt;
  const maxStep = body.radius * 0.5;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / maxStep));
  const wasGround = body.onGround;
  for (let i = 0; i < steps; i++) {
    moveHorizontal(body, 0, dx / steps, world);
    moveHorizontal(body, 2, dz / steps, world);
    moveVertical(body, dy / steps, world);
  }
  // Coller au sol en descendant une petite marche (évite de « décoller » dans les escaliers).
  if (wasGround && !body.onGround && body.vel[1] <= 0) {
    const probe: V3 = [body.pos[0], body.pos[1] - MOVE.stepHeight, body.pos[2]];
    const below = collidesAt(probe, body.radius, body.height, world);
    if (below && below.max[1] <= body.pos[1] + 1e-3) {
      body.pos[1] = below.max[1] + 1e-4;
      body.onGround = true;
      body.vel[1] = 0;
    }
  }
}

/** Vérifie s'il y a de la place pour se relever. */
export function canStand(pos: V3, radius: number, standHeight: number, world: readonly AABB[]): boolean {
  return !collidesAt(pos, radius, standHeight, world);
}
