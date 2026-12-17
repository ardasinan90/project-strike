import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelFromXp, xpForNext, killReward, REWARDS } from '../src/shared/progression';

test('niveau 1 au départ, passage au niveau 2 à 1000 XP', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, intoLevel: 0, needed: 1000 });
  assert.equal(levelFromXp(999).level, 1);
  assert.equal(levelFromXp(1000).level, 2);
  assert.equal(levelFromXp(1000).intoLevel, 0);
});

test('chaque niveau demande un peu plus d’XP', () => {
  for (let l = 1; l < 50; l++) assert.ok(xpForNext(l + 1) > xpForNext(l));
});

test('récompense d’élimination avec bonus de tir à la tête', () => {
  assert.deepEqual(killReward(false), { xp: REWARDS.killXp, credits: REWARDS.killCredits });
  const hs = killReward(true);
  assert.equal(hs.xp, REWARDS.killXp + REWARDS.headshotBonusXp);
  assert.equal(hs.credits, REWARDS.killCredits + REWARDS.headshotBonusCredits);
});

test('XP négative ou fractionnaire gérée', () => {
  assert.equal(levelFromXp(-50).level, 1);
  assert.equal(levelFromXp(1500.7).intoLevel, 500);
});
