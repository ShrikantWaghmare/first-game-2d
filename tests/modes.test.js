import test from 'node:test';
import assert from 'node:assert/strict';
import { createRush, stepRush, move, reviveRush, speedFor, HIT_Z } from '../src/rush.js';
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

test('new save fields are repaired', () => {
  assert.deepEqual([sanitize(null).level, sanitize({ mode: 'loop', level: -4 }).mode, sanitize({ level: 7.9 }).level], [1, 'hop', 7]);
  assert.deepEqual([sanitize({ mode: 'munch' }).mode, sanitize({ mode: 'crowd' }).mode], ['munch', 'hop']);
});
