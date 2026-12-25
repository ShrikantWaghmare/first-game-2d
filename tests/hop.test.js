import test from 'node:test';
import assert from 'node:assert/strict';
import { createHop, stepHop, reviveHop, steer, padX, GRAVITY, FALL, HALF } from '../src/hop.js';

const DT = 1 / 120;
// Steers for the highest island this jump can still reach.
function bot(g) {
  const apex = g.vy > 0 ? g.y + (g.vy * g.vy) / (2 * GRAVITY) : g.y;
  let best = null;
  for (const p of g.pads) if (!p.broken && p.y <= apex - 0.02 && (!best || p.y > best.y)) best = p;
  if (best) {
    const t = (g.vy + Math.sqrt(Math.max(0, g.vy * g.vy - 2 * GRAVITY * (best.y - g.y)))) / GRAVITY;
    g.tx = padX(best, g.t + t);
  }
  stepHop(g, DT);
  g.events.length = 0;
}

test('hop: 300 random skies can be climbed to 150 without falling', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const g = createHop(seed);
    for (let i = 0; i < 120 * 200 && !g.dead && g.score < 150; i++) bot(g);
    assert.ok(g.score >= 150 && g.hearts === 3, `seed ${seed}: score ${g.score}, lives ${g.hearts}`);
  }
});

test('hop: falls cost lives, the third ends the run, revive works once', () => {
  const g = createHop(4);
  const seen = [];
  const drop = () => { g.y = g.cam - FALL - 0.1; g.vy = -5; stepHop(g, DT); seen.push(...g.events.splice(0).map((e) => e.type)); };
  drop(); drop(); drop();
  assert.deepEqual(seen.filter((t) => t === 'hit' || t === 'die'), ['hit', 'hit', 'die']);
  assert.equal(reviveHop(g), true);
  for (let i = 0; i < 60; i++) stepHop(g, DT);
  assert.equal(g.dead, false);
  drop(); drop();
  assert.equal(g.dead, true);
  assert.equal(reviveHop(g), false);
});

test('hop: steering stays on screen', () => {
  const g = createHop(1);
  steer(g, 99);
  assert.equal(g.tx, HALF);
  steer(g, -99);
  assert.equal(g.tx, -HALF);
});
