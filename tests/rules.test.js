import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, giftFor, pickSkin, interstitialDue, SKINS } from '../src/rules.js';

test('interstitial frequency cap', () => {
  const ok = { totalGames: 5, gamesSinceAd: 3, msSinceAd: 60000, rewardedThisRun: false };
  assert.equal(interstitialDue(ok), true);
  for (const bad of [{ totalGames: 2 }, { gamesSinceAd: 2 }, { msSinceAd: 59999 }, { rewardedThisRun: true }]) {
    assert.equal(interstitialDue({ ...ok, ...bad }), false);
  }
});

test('broken save data is repaired', () => {
  for (const raw of [null, 5, 'x', [], { bestHop: -3, gems: NaN, owned: 'no', skin: 99 }]) {
    const s = sanitize(raw);
    assert.deepEqual([s.bestHop, s.gems, s.skin, s.owned, s.sound], [0, 0, 0, [0], true]);
  }
});

test('daily gift and skin shop', () => {
  const s = sanitize(null);
  assert.equal(giftFor(s, 20000).amount, 10);
  s.giftDay = 20000; s.streak = 1;
  assert.equal(giftFor(s, 20000).available, false);
  assert.equal(giftFor(s, 19999).available, false); // clock set back
  assert.equal(giftFor(s, 20001).amount, 20);
  assert.equal(giftFor(s, 20005).amount, 10);
  assert.equal(pickSkin(s, 1), false);
  s.gems = SKINS[1].cost;
  assert.equal(pickSkin(s, 1), true);
  assert.equal(s.gems, 0);
  assert.equal(pickSkin(s, 0), true);
  assert.equal(pickSkin(s, 99), false);
});

