import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, flip, revive, speedFor, HIT, STEP, CLOSE_T } from '../src/core.js';
import { sanitize, giftFor, pickSkin, interstitialDue, SKINS } from '../src/rules.js';

// Bot taps `lead` seconds before a spike on its own side.
function botStep(g, lead = 0.2) {
  const n = g.spikes.find((s) => !s.passed);
  if (n && n.side === g.side && (n.a - HIT - g.theta) / speedFor(g.passed) <= lead) flip(g);
  step(g);
  g.events.length = 0;
}

test('1000 random levels are all survivable to 300 spikes', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const g = createGame(seed);
    while (!g.dead && g.passed < 300) botStep(g);
    assert.equal(g.dead, false, `seed ${seed} died at ${g.passed}`);
  }
});

test('survivable with sloppy early or late tapping', () => {
  for (const lead of [0.09, 0.3]) {
    for (let seed = 1; seed <= 200; seed++) {
      const g = createGame(seed);
      while (!g.dead && g.passed < 200) botStep(g, lead);
      assert.equal(g.dead, false, `lead ${lead} seed ${seed} died at ${g.passed}`);
    }
  }
});

test('spikes are never closer than 0.45 s', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = createGame(seed);
    let prev = null;
    while (g.passed < 150) {
      const n = g.spikes.find((s) => !s.passed);
      if (n !== prev) {
        if (prev) assert.ok((n.a - prev.a) / speedFor(g.passed) > 0.619);
        prev = n;
      }
      g.invuln = 1;
      step(g);
    }
  }
});

test('doing nothing ends the run', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = createGame(seed);
    for (let i = 0; i < 120 * 90 && !g.dead; i++) step(g);
    assert.equal(g.dead, true);
  }
});

test('same seed gives the same level', () => {
  const a = createGame(42), b = createGame(42);
  for (let i = 0; i < 2000; i++) { botStep(a); botStep(b); }
  assert.equal(a.theta, b.theta);
  assert.equal(a.score, b.score);
});

test('late tap scores the CLOSE bonus', () => {
  const g = createGame(7);
  while (g.score < 40 && !g.dead) botStep(g, CLOSE_T - 0.05);
  assert.equal(g.dead, false);
  assert.ok(g.score > g.passed, 'bonus points were added');
});

test('revive works once and leaves breathing room', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = createGame(seed);
    while (g.passed < 40) botStep(g);
    while (!g.dead) step(g);
    assert.equal(flip(g), false);
    assert.equal(revive(g), true);
    for (let t = 0; t < 0.6; t += STEP) step(g);
    assert.equal(g.dead, false);
    while (!g.dead && g.passed < 80) botStep(g);
    assert.equal(g.dead, false, `seed ${seed} unfair after revive`);
    while (!g.dead) step(g);
    assert.equal(revive(g), false);
  }
});

test('interstitial frequency cap', () => {
  const ok = { totalGames: 5, gamesSinceAd: 3, msSinceAd: 60000, rewardedThisRun: false };
  assert.equal(interstitialDue(ok), true);
  for (const bad of [{ totalGames: 2 }, { gamesSinceAd: 2 }, { msSinceAd: 59999 }, { rewardedThisRun: true }]) {
    assert.equal(interstitialDue({ ...ok, ...bad }), false);
  }
});

test('broken save data is repaired', () => {
  for (const raw of [null, 5, 'x', [], { best: -3, gems: NaN, owned: 'no', skin: 99 }]) {
    const s = sanitize(raw);
    assert.deepEqual([s.best, s.gems, s.skin, s.owned, s.sound], [0, 0, 0, [0], true]);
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

test('three lives: two hits keep playing, the third ends the run', () => {
  const g = createGame(5);
  const hits = [];
  for (let i = 0; i < 120 * 90 && !g.dead; i++) {
    step(g);
    for (const e of g.events.splice(0)) if (e.type === 'hit' || e.type === 'die') hits.push(e.type);
  }
  assert.deepEqual(hits, ['hit', 'hit', 'die']);
});
