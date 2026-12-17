/**
 * Mathématiques minimales partagées client/serveur.
 * Aucune dépendance à Three.js : ce module pourra tourner tel quel sur le
 * serveur autoritaire (Phase 3).
 */

export type V3 = [number, number, number];

export interface AABB {
  min: V3;
  max: V3;
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const DEG = Math.PI / 180;

export function v3(x = 0, y = 0, z = 0): V3 {
  return [x, y, z];
}

export function len(v: V3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function normalize(v: V3): V3 {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Direction de visée à partir du lacet (yaw) et du tangage (pitch), en radians. -Z = avant. */
export function dirFromAngles(yaw: number, pitch: number): V3 {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

export interface RayHit {
  t: number;
  /** Normale de la face touchée (axe-alignée). */
  normal: V3;
}

/**
 * Intersection rayon / boîte (méthode des « slabs »).
 * Renvoie la distance d'entrée (>= tMin) ou null.
 */
export function rayAABB(origin: V3, dir: V3, box: AABB, tMin = 0, tMax = Infinity): RayHit | null {
  let tNear = tMin;
  let tFar = tMax;
  let axis = -1;
  let sign = 0;
  for (let i = 0; i < 3; i++) {
    const o = origin[i];
    const d = dir[i];
    if (Math.abs(d) < 1e-9) {
      if (o < box.min[i] || o > box.max[i]) return null;
      continue;
    }
    const inv = 1 / d;
    let t1 = (box.min[i] - o) * inv;
    let t2 = (box.max[i] - o) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tNear) {
      tNear = t1;
      axis = i;
      sign = s;
    }
    if (t2 < tFar) tFar = t2;
    if (tNear > tFar) return null;
  }
  if (axis === -1) {
    // Origine à l'intérieur de la boîte : on ne compte pas de collision.
    return null;
  }
  const normal: V3 = [0, 0, 0];
  normal[axis] = sign;
  return { t: tNear, normal };
}

export function aabbOverlap(a: AABB, b: AABB): boolean {
  return (
    a.min[0] < b.max[0] && a.max[0] > b.min[0] &&
    a.min[1] < b.max[1] && a.max[1] > b.min[1] &&
    a.min[2] < b.max[2] && a.max[2] > b.min[2]
  );
}

/** Perturbe une direction dans un cône (plombs de fusil à pompe). */
export function jitter(d: V3, cone: number): V3 {
  const r = cone * Math.sqrt(Math.random());
  const a = Math.random() * Math.PI * 2;
  // Base orthonormée autour de d
  const up: V3 = Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const ux = d[1] * up[2] - d[2] * up[1];
  const uy = d[2] * up[0] - d[0] * up[2];
  const uz = d[0] * up[1] - d[1] * up[0];
  const ul = Math.hypot(ux, uy, uz) || 1;
  const u: V3 = [ux / ul, uy / ul, uz / ul];
  const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const cx = Math.cos(a) * r;
  const cy = Math.sin(a) * r;
  const x = d[0] + u[0] * cx + v[0] * cy;
  const y = d[1] + u[1] * cx + v[1] * cy;
  const z = d[2] + u[2] * cx + v[2] * cy;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
