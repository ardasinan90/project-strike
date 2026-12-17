import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SKINS, RARITY, skinPrice, buySkin, equipSkin, Wallet } from '../src/shared/cosmetics';

test('exactement 10 skins, identifiants uniques', () => {
  assert.equal(SKINS.length, 10);
  assert.equal(new Set(SKINS.map((s) => s.id)).size, 10);
});

test('prix fixés par la rareté', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(RARITY).map(([k, v]) => [k, v.price])), {
    common: 500, rare: 1000, epic: 2000, legendary: 4000, mythic: 7500,
  });
  for (const s of SKINS) assert.equal(skinPrice(s), RARITY[s.rarity].price);
  // Toutes les raretés sont représentées
  assert.equal(new Set(SKINS.map((s) => s.rarity)).size, 5);
});

test('les skins ne contiennent aucune donnée de gameplay', () => {
  const allowed = ['id', 'name', 'rarity', 'description'];
  for (const s of SKINS) assert.deepEqual(Object.keys(s).sort(), [...allowed].sort());
});

test('achat : crédits débités une seule fois, refus si fonds insuffisants', () => {
  const w: Wallet = { credits: 1200, owned: [], equipped: null };
  assert.equal(buySkin(w, 'shadow'), 'ok');
  assert.equal(w.credits, 200);
  assert.deepEqual(w.owned, ['shadow']);
  assert.equal(buySkin(w, 'shadow'), 'owned');
  assert.equal(w.credits, 200);
  assert.equal(buySkin(w, 'ghost'), 'funds');
  assert.equal(buySkin(w, 'inconnu'), 'unknown');
});

test('équiper seulement un skin possédé, retour à la tenue standard', () => {
  const w: Wallet = { credits: 0, owned: ['ghost'], equipped: null };
  assert.equal(equipSkin(w, 'dragon'), false);
  assert.equal(w.equipped, null);
  assert.equal(equipSkin(w, 'ghost'), true);
  assert.equal(w.equipped, 'ghost');
  assert.equal(equipSkin(w, null), true);
  assert.equal(w.equipped, null);
});
