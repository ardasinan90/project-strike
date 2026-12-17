import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_LIST, WEAPONS, CATEGORIES, displayStats } from '../src/shared/weapons';
import { computeDamage } from '../src/shared/damage';
import { createWeaponState, tryFire, tickWeapon } from '../src/shared/weaponState';

test('au moins 30 armes, toutes les catégories représentées', () => {
  assert.ok(WEAPON_LIST.length >= 30, `${WEAPON_LIST.length} armes`);
  for (const c of CATEGORIES) assert.ok(WEAPON_LIST.some((w) => w.category === c.id), c.label);
  assert.equal(new Set(WEAPON_LIST.map((w) => w.id)).size, WEAPON_LIST.length);
  assert.equal(new Set(WEAPON_LIST.map((w) => w.name)).size, WEAPON_LIST.length);
});

test('aucune arme n’est la copie d’une autre (statistiques distinctes)', () => {
  const sig = (w: (typeof WEAPON_LIST)[number]) => JSON.stringify([w.damage, w.rpm, w.magSize, w.reloadTime, w.mode, w.pellets ?? 1, w.price]);
  assert.equal(new Set(WEAPON_LIST.map(sig)).size, WEAPON_LIST.length);
});

test('progression des prix par catégorie', () => {
  const range: Record<string, [number, number]> = {
    pistol: [200, 800], smg: [700, 1200], rifle: [1500, 3800], sniper: [2600, 5500],
    shotgun: [900, 2400], lmg: [3200, 4200], special: [5500, 8000],
  };
  for (const w of WEAPON_LIST) {
    const [a, b] = range[w.category];
    assert.ok(w.price >= a && w.price <= b, `${w.name} : ${w.price}`);
  }
  // Seuls les pistolets vont dans l'emplacement secondaire
  for (const w of WEAPON_LIST) assert.equal(w.slot, w.category === 'pistol' ? 2 : 1, w.name);
});

test('sniper d’élite : tir à la tête mortel à toute distance, pas au corps', () => {
  const r = WEAPONS.requiem;
  assert.ok(computeDamage(r, 'head', 150) >= 100);
  assert.ok(computeDamage(r, 'body', 5) < 100);
  // Les autres snipers à verrou tuent aussi d'un tir à la tête à portée normale
  assert.ok(computeDamage(WEAPONS.herisson, 'head', 40) >= 100);
});

test('seule l’arme spéciale la plus chère tue d’un tir au corps, avec contreparties', () => {
  const oneShotBody = WEAPON_LIST.filter((w) => computeDamage(w, 'body', 10) * (w.pellets ? 1 : 1) >= 100 && !w.pellets);
  assert.deepEqual(oneShotBody.map((w) => w.id), ['jugement']);
  const j = WEAPONS.jugement;
  assert.equal(j.price, Math.max(...WEAPON_LIST.map((w) => w.price)));
  assert.equal(j.magSize, 1);
  assert.ok(j.reserve <= 3 && j.reloadTime >= 4 && j.rpm <= 30 && (j.chargeTime ?? 0) >= 0.8);
});

test('canon à charge : rien ne part avant la fin de la charge', () => {
  const s = createWeaponState(WEAPONS.jugement, 0);
  assert.equal(tryFire(s, 0, true), 'charging');
  assert.equal(tryFire(s, 0.5, true), 'charging');
  assert.equal(tryFire(s, 0.95, true), 'fired');
  assert.equal(s.mag, 0);
});

test('relâcher pendant la charge annule le tir', () => {
  const s = createWeaponState(WEAPONS.jugement, 0);
  tryFire(s, 0, true);
  tryFire(s, 0.5, false);
  assert.equal(tryFire(s, 0.6, true), 'charging');
  assert.equal(s.mag, 1);
});

test('rafale : un appui bref tire exactement 3 balles', () => {
  const s = createWeaponState(WEAPONS.nimbus, 0);
  let fired = 0;
  for (let i = 0; i < 120; i++) {
    const t = i / 120;
    tickWeapon(s, t);
    if (tryFire(s, t, i < 2) === 'fired') fired++;
  }
  assert.equal(fired, 3);
  assert.equal(s.mag, 27);
});

test('canon rotatif : délai de mise en rotation avant le premier tir', () => {
  const s = createWeaponState(WEAPONS.fleau, 0);
  assert.equal(tryFire(s, 0, true), 'spinning');
  assert.equal(tryFire(s, 0.5, true), 'spinning');
  assert.equal(tryFire(s, 0.75, true), 'fired');
});

test('fusil à pompe : dégâts répartis sur plusieurs plombs', () => {
  const b = WEAPONS.briseporte;
  assert.ok((b.pellets ?? 1) >= 6);
  assert.ok(displayStats(b).damage > 100, 'un tir complet à bout portant élimine');
  assert.ok(computeDamage(b, 'body', 25) * (b.pellets ?? 1) < 60, 'inefficace à distance');
});

test('statistiques affichées bornées et calculées', () => {
  for (const w of WEAPON_LIST) {
    const d = displayStats(w);
    for (const k of ['accuracy', 'recoil', 'mobility'] as const) assert.ok(d[k] >= 5 && d[k] <= 100, `${w.name} ${k}=${d[k]}`);
  }
});
