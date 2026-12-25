import test from 'node:test';
import assert from 'node:assert/strict';
import { createRush, stepRush, move, reviveRush, speedFor, HIT_Z } from '../src/rush.js';
import { createCrowd, stepCrowd, reviveCrowd, applyGate, obstacleX, speedFor as crowdSpeed, HALF } from '../src/crowd.js';
import { sanitize } from '../src/rules.js';

const DT = 1 / 120;

function rushBot(g) {
  const r = g.rows.find((x) => !x.passed);
  if (r && r.blocked.includes(g.lane) && (r.z - HIT_Z - g.dist) / speedFor(g.dist) < 0.45) {
    const free = [-1, 0, 1].filter((l) => !r.blocked.includes(l)).sort((a, b) => Math.abs(a - g.lane) - Math.abs(b - g.lane))[0];
    move(g, Math.sign(free - g.lane));
  }
  stepRush(g, DT);
  g.events.length = 0;
}

test('rush: 500 random tracks are survivable without losing a life', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const g = createRush(seed);
    while (!g.dead && g.passed < 200) rushBot(g);
    assert.equal(g.hearts >= 3, true, `seed ${seed} lost a life at row ${g.passed}`);
  }
});

test('rush: standing still loses, revive works once', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const g = createRush(seed);
    for (let i = 0; i < 120 * 90 && !g.dead; i++) stepRush(g, DT);
    assert.equal(g.dead, true);
    assert.equal(move(g, 1), false);
    assert.equal(reviveRush(g), true);
    for (let i = 0; i < 120; i++) stepRush(g, DT);
    assert.equal(g.dead, false);
    for (let i = 0; i < 120 * 90 && !g.dead; i++) stepRush(g, DT);
    assert.equal(reviveRush(g), false);
  }
});

// Picks the better gate and steps around rollers.
function crowdBot(g) {
  const gate = g.gates.find((x) => !x.done);
  const ob = g.obstacles.find((o) => !o.done && o.z > g.z - 0.6 && (!gate || o.z < gate.z));
  if (ob) {
    const at = obstacleX(ob, g.t + Math.max(0, ob.z - g.z) / crowdSpeed(g.level));
    g.tx = at > 0 ? -HALF + 0.6 : HALF - 0.6;
  } else if (gate) g.tx = applyGate(g.count, gate.left) >= applyGate(g.count, gate.right) ? -1.6 : 1.6;
  stepCrowd(g, DT);
  g.events.length = 0;
}
const finish = (g, play) => { for (let i = 0; i < 120 * 120 && !g.dead && !g.won; i++) play(g); return g; };

test('crowd: every level from 1 to 200 can be won', () => {
  for (let level = 1; level <= 200; level++) {
    const g = finish(createCrowd(level), crowdBot);
    assert.equal(g.won, true, `level ${level} lost with ${g.count} vs ${g.boss.hp}`);
    assert.ok(g.gems > 0);
  }
});

test('crowd: first two levels are won even without steering', () => {
  for (const level of [1, 2]) assert.equal(finish(createCrowd(level), (g) => stepCrowd(g, DT)).won, true);
});

test('crowd: a level is the same on every retry', () => {
  assert.deepEqual(createCrowd(9), createCrowd(9));
});

test('crowd: losing the boss fight can be revived once and then wins', () => {
  const g = createCrowd(5);
  g.z = g.boss.z - 2.6; g.count = 3; g.gates.forEach((x) => { x.done = true; });
  finish(g, (s) => stepCrowd(s, DT));
  assert.equal(g.dead, true);
  assert.equal(reviveCrowd(g), true);
  finish(g, (s) => stepCrowd(s, DT));
  assert.equal(g.won, true);
  assert.equal(reviveCrowd(g), false);
});

test('new save fields are repaired', () => {
  assert.deepEqual([sanitize(null).level, sanitize({ mode: 'loop', level: -4 }).mode, sanitize({ level: 7.9 }).level], [1, 'hop', 7]);
});
