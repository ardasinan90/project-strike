import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newBuyState, buyWeapon, sellBack, closeBuyPhase, roundIncome, addFunds, ECONOMY } from '../src/shared/economy';
import { WEAPONS } from '../src/shared/weapons';

test('on ne peut pas dépenser plus que son solde', () => {
  const s = newBuyState(ECONOMY.startFunds);
  assert.equal(buyWeapon(s, 'vk7'), 'funds');
  assert.equal(s.funds, 800);
  assert.equal(s.primary, null);
  assert.equal(buyWeapon(s, 'brigand'), 'ok');
  assert.equal(s.funds, 100);
  assert.equal(s.secondary.id, 'brigand');
});

test('remplacer une arme achetée pendant la phase la rembourse', () => {
  const s = newBuyState(3000);
  assert.equal(buyWeapon(s, 'kodiak'), 'ok'); // 2200
  assert.equal(s.funds, 800);
  assert.equal(buyWeapon(s, 'vk7'), 'ok'); // +2200 -2700
  assert.equal(s.funds, 300);
  assert.equal(s.primary?.id, 'vk7');
  assert.equal(buyWeapon(s, 'vk7'), 'owned');
});

test('annulation pendant la phase, impossible après', () => {
  const s = newBuyState(3000);
  buyWeapon(s, 'talon');
  assert.equal(sellBack(s, 'primary'), true);
  assert.equal(s.funds, 3000);
  buyWeapon(s, 'talon');
  closeBuyPhase(s);
  assert.equal(sellBack(s, 'primary'), false);
  assert.equal(buyWeapon(s, 'hornet'), 'closed');
  assert.equal(s.primary?.id, 'talon');
});

test('l’arme achetée est celle qui sera équipée (emplacement correct)', () => {
  const s = newBuyState(9000);
  buyWeapon(s, 'requiem');
  buyWeapon(s, 'dard');
  assert.equal(WEAPONS[s.primary!.id].slot, 1);
  assert.equal(WEAPONS[s.secondary.id].slot, 2);
});

test('mode illimité : achats sans débit', () => {
  const s = newBuyState(0, true);
  assert.equal(buyWeapon(s, 'jugement'), 'ok');
  assert.equal(s.funds, 0);
});

test('revenus de manche identiques pour tous et plafond', () => {
  assert.equal(roundIncome(true, 0), 3000);
  assert.deepEqual([1, 2, 3, 4, 7].map((n) => roundIncome(false, n)), [1900, 2400, 2900, 3400, 3400]);
  assert.equal(addFunds(8500, 3000), ECONOMY.maxFunds);
});
