/**
 * Tests de la logique partagée (dégâts, munitions, collisions, rayons).
 * Lancement : npm test   (node:test + tsx, sans navigateur)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/shared/weapons';
import { computeDamage, applyDamage } from '../src/shared/damage';
import { createWeaponState, tryFire, tickWeapon, startReload, drawWeapon, fireInterval } from '../src/shared/weaponState';
import { moveAndCollide, collidesAt, Body } from '../src/shared/collision';
import { rayAABB, AABB } from '../src/shared/math';
import { SOLIDS, SPAWN_ATTACK, DUEL_SPOTS } from '../src/shared/mapData';
import { MOVE, BODY } from '../src/shared/constants';

const rifle = WEAPONS.vk7;
const pistol = WEAPONS.p9;

// ---------------------------------------------------------------- Dégâts
test('dégâts par zone à courte portée', () => {
  assert.equal(computeDamage(rifle, 'body', 10), 34);
  assert.equal(computeDamage(rifle, 'head', 10), 136);
  assert.equal(computeDamage(rifle, 'legs', 10), 26); // 25,5 arrondi
});

test('atténuation avec la distance, plafonnée', () => {
  const near = computeDamage(rifle, 'body', 25);
  const far = computeDamage(rifle, 'body', 45);
  const veryFar = computeDamage(rifle, 'body', 500);
  assert.ok(far < near);
  assert.equal(veryFar, Math.round(rifle.damage * rifle.minDamageFactor));
});

test('application des dégâts et élimination unique', () => {
  const h = { hp: 100, max: 100, dead: false };
  assert.equal(applyDamage(h, 34), false);
  assert.equal(h.hp, 66);
  assert.equal(applyDamage(h, 136), true);
  assert.equal(h.hp, 0);
  assert.equal(applyDamage(h, 50), false, 'une cible morte ne meurt pas deux fois');
});

// ---------------------------------------------------------------- Munitions
test('cadence de tir respectée (600 cpm = 0,1 s)', () => {
  const s = createWeaponState(rifle, 0);
  let shots = 0;
  // 1 seconde simulée à 144 images/s, gâchette maintenue
  for (let i = 0; i <= 144; i++) {
    tickWeapon(s, i / 144);
    if (tryFire(s, i / 144, true) === 'fired') shots++;
  }
  assert.ok(shots >= 10 && shots <= 11, `tirs = ${shots}`);
  assert.equal(fireInterval(rifle), 0.1);
});

test('chargeur vide puis rechargement depuis la réserve', () => {
  const s = createWeaponState(rifle, 0);
  let t = 0;
  while (s.mag > 0) {
    t += 0.1;
    tickWeapon(s, t);
    tryFire(s, t, true);
  }
  assert.equal(tryFire(s, t + 1, true), 'empty');
  assert.equal(startReload(s, t + 1), true);
  assert.equal(tryFire(s, t + 1.5, true), 'busy', 'pas de tir pendant le rechargement');
  tickWeapon(s, t + 1 + rifle.reloadTime);
  assert.equal(s.mag, 30);
  assert.equal(s.reserve, 60);
});

test('rechargement partiel ne prend que le nécessaire', () => {
  const s = createWeaponState(rifle, 0);
  s.mag = 25;
  startReload(s, 0);
  tickWeapon(s, rifle.reloadTime + 0.01);
  assert.equal(s.mag, 30);
  assert.equal(s.reserve, 85);
});

test('réserve vide : pas de rechargement', () => {
  const s = createWeaponState(rifle, 0);
  s.mag = 3;
  s.reserve = 0;
  assert.equal(startReload(s, 0), false);
});

test('arme semi-auto : il faut relâcher la gâchette', () => {
  const s = createWeaponState(pistol, 0);
  assert.equal(tryFire(s, 0, true), 'fired');
  assert.equal(tryFire(s, 1, true), 'trigger');
  tryFire(s, 1.01, false);
  assert.equal(tryFire(s, 1.02, true), 'fired');
});

test('changer d’arme annule le rechargement', () => {
  const s = createWeaponState(rifle, 0);
  s.mag = 10;
  startReload(s, 0);
  drawWeapon(s, 0.5);
  tickWeapon(s, 5);
  assert.equal(s.mag, 10);
});

// ---------------------------------------------------------------- Rayons
test('rayon contre boîte : distance et normale', () => {
  const box: AABB = { min: [-1, -1, -6], max: [1, 1, -4] };
  const hit = rayAABB([0, 0, 0], [0, 0, -1], box);
  assert.ok(hit);
  assert.equal(hit!.t, 4);
  assert.deepEqual(hit!.normal, [0, 0, 1]);
  assert.equal(rayAABB([0, 0, 0], [0, 0, 1], box), null);
});

// ---------------------------------------------------------------- Collisions
function body(x: number, y: number, z: number): Body {
  return { pos: [x, y, z], vel: [0, 0, 0], radius: BODY.radius, height: BODY.height, onGround: false };
}

function simulate(b: Body, seconds: number, vx: number, vz: number) {
  const dt = 1 / 60;
  for (let i = 0; i < seconds * 60; i++) {
    b.vel[0] = vx;
    b.vel[2] = vz;
    b.vel[1] = Math.max(-MOVE.maxFall, b.vel[1] - MOVE.gravity * dt);
    moveAndCollide(b, dt, SOLIDS);
  }
}

test('le joueur tombe et se pose sur le sol', () => {
  const b = body(0, 3, 29);
  simulate(b, 2, 0, 0);
  assert.ok(b.onGround);
  assert.ok(Math.abs(b.pos[1]) < 0.01);
});

test('impossible de traverser un mur, même très vite', () => {
  // Bâtiment ouest : x ∈ [-24, -7]. On fonce vers l'ouest depuis le mid.
  const b = body(-4, 0, 6);
  simulate(b, 2, -200, 0);
  assert.ok(b.pos[0] >= -7 + BODY.radius - 0.01, `x = ${b.pos[0]}`);
  assert.equal(collidesAt(b.pos, b.radius, b.height, SOLIDS), null);
});

test('glissement le long d’un mur en diagonale', () => {
  const b = body(-4, 0, 6);
  simulate(b, 1, -10, -3);
  assert.ok(b.pos[2] < 6 - 2, 'le joueur continue sur Z');
});

test('monter l’escalier jusqu’à la plateforme B', () => {
  const b = body(30.5, 0, -20);
  simulate(b, 3, 0, -3);
  assert.ok(b.pos[1] > 1.55, `y = ${b.pos[1]}`);
});

test('une caisse de 1,1 m ne se franchit pas en marchant', () => {
  // Caisse mid x ∈ [-2,0], z ∈ [10,12]
  const b = body(-1, 0, 14);
  simulate(b, 2, 0, -4);
  assert.ok(b.pos[2] > 12, `z = ${b.pos[2]}`);
});

test('les points d’apparition et de duel ne sont pas dans un mur', () => {
  for (const s of [SPAWN_ATTACK, ...DUEL_SPOTS]) {
    const p: [number, number, number] = [s.pos[0], s.pos[1] + 0.01, s.pos[2]];
    assert.equal(collidesAt(p, BODY.radius, BODY.height, SOLIDS), null, s.name);
  }
});
