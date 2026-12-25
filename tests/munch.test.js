import test from 'node:test';
import assert from 'node:assert/strict';
import { createMunch, stepMunch, reviveMunch, setDirection, canEat, sizeFor, TIERS, CAKE, HALF, TIME, EXTRA_TIME } from '../src/munch.js';

const DT = 1 / 60;
const run = (g, s) => { for (let i = 0; i < s / DT; i++) stepMunch(g, DT); };

// A simple player: nearest food that fits, the cake once big enough, somewhere else when stuck.
function play(g, seconds = TIME) {
  let last = { x: g.x, z: g.z }, detour = 0, other = CAKE, tries = 0;
  for (let i = 0; i < seconds / DT && !g.won && !g.dead; i++) {
    const food = g.items.filter((it) => canEat(g.mass, it.tier, g.goal));
    if (i % 30 === 29) {
      if (Math.hypot(g.x - last.x, g.z - last.z) < 0.5) { detour = 60; tries += 1; other = food[(tries * 37) % food.length]; }
      last = { x: g.x, z: g.z };
    }
    let to = CAKE;
    if (detour > 0) { detour -= 1; to = other; } else if (g.mass < g.goal) {
      const d = (it) => (it.x - g.x) ** 2 + (it.z - g.z) ** 2;
      to = food.reduce((a, b) => (d(b) < d(a) ? b : a), food[0]);
    }
    const dx = to.x - g.x, dz = to.z - g.z, len = Math.hypot(dx, dz) || 1;
    setDirection(g, dx / len, dz / len);
    stepMunch(g, DT);
    g.events.length = 0;
  }
}

test('munch: the first 25 levels can all be won with time to spare', () => {
  for (let level = 1; level <= 25; level++) {
    const g = createMunch(level);
    play(g);
    assert.ok(g.won, `level ${level}: ${Math.round(g.mass)}/${g.goal}, ${g.left.toFixed(1)} s left`);
    assert.ok(g.left > 8, `level ${level} is too tight: ${g.left.toFixed(1)} s left`);
    assert.ok(g.gems >= 5);
  }
});

test('munch: many random islands are winnable', () => {
  let won = 0;
  for (let seed = 1; seed <= 100; seed++) { const g = createMunch(1 + (seed % 8), seed); play(g); if (g.won) won += 1; }
  assert.equal(won, 100);
});

test('munch: you can only eat what fits, and the cake needs the full size', () => {
  const g = createMunch(1);
  g.rivals = [];
  g.items = [{ tier: 4, x: g.x + 0.5, z: g.z, born: 0 }];
  g.refill = 99;
  stepMunch(g, DT);
  assert.equal(g.items.length, 1);
  assert.ok(Math.hypot(g.x - g.items[0].x, g.z - g.items[0].z) > TIERS[4].r * 0.7, 'shoved aside');
  Object.assign(g, { x: CAKE.x, z: CAKE.z + 1 });
  stepMunch(g, DT);
  assert.equal(g.won, false);
  g.mass = g.goal;
  Object.assign(g, { x: CAKE.x, z: CAKE.z + 2 });
  stepMunch(g, DT);
  assert.equal(g.won, true);
  assert.ok(sizeFor(g.goal, g.goal) > CAKE.r);
});

test('munch: time runs out, extra time works once', () => {
  const g = createMunch(2);
  run(g, TIME + 1);
  assert.equal(g.dead, true);
  assert.equal(reviveMunch(g), true);
  assert.equal(g.left, EXTRA_TIME);
  run(g, EXTRA_TIME + 1);
  assert.equal(g.dead, true);
  assert.equal(reviveMunch(g), false);
});

test('munch: bigger rival takes size, smaller rival gets bonked', () => {
  const g = createMunch(1);
  g.items = []; g.refill = 99; g.mass = 10;
  Object.assign(g.rivals[0], { x: g.x + 0.5, z: g.z, mass: 90 });
  stepMunch(g, DT);
  assert.ok(g.mass < 10 && g.events.some((e) => e.type === 'hit'));
  g.events = []; g.mass = 100;
  Object.assign(g.rivals[0], { x: g.x + 0.5, z: g.z, mass: 20, stun: 0 });
  stepMunch(g, DT);
  assert.ok(g.mass > 100 && g.rivals[0].mass < 20 && g.events.some((e) => e.type === 'bonk'));
});

test('munch: food you cannot eat yet never pens you in', () => {
  const g = createMunch(1);
  g.rivals = []; g.refill = 99;
  Object.assign(g, { x: -9, z: 9 });            // corner, walled in by big treats
  g.items = [[-7.8, 9], [-9, 7.8], [-7.9, 7.9]].map(([x, z]) => ({ tier: 4, x, z, born: 0 }));
  setDirection(g, 1, -1);
  run(g, 3);
  assert.ok(g.x > -6 && g.z < 6, `still stuck at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`);
  assert.equal(g.items.length, 3);
});

test('munch: stays on the island', () => {
  const g = createMunch(1);
  setDirection(g, 5, 5);
  assert.ok(Math.hypot(g.ix, g.iz) <= 1.0001);
  run(g, 8);
  assert.ok(Math.abs(g.x) <= HALF && Math.abs(g.z) <= HALF);
});
