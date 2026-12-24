// Crowd mode: steer through gates, dodge rollers, beat the boss. Each level is fixed (seeded by number).
import { rng } from './core.js';
export const HALF = 3;            // road half width
export const START = 10;
export const MAX = 999;
export const speedFor = (level) => Math.min(13, 10 + level * 0.15);

export const applyGate = (count, gate) => Math.max(0, Math.min(MAX,
  gate.op === '+' ? count + gate.val : gate.op === '-' ? count - gate.val
    : gate.op === 'x' ? count * gate.val : Math.ceil(count / gate.val)));

export const obstacleX = (o, t) => o.x + o.amp * Math.sin(t * 2 + o.phase);

export function createCrowd(level = 1) {
  const rand = rng(level * 7919 + 17);
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pairs = Math.min(7, 3 + Math.floor(level / 2));
  const gates = [], obstacles = [], items = [];
  let best = START;
  for (let i = 0; i < pairs; i++) {
    const z = 22 + i * 22;
    const good = () => (rand() < 0.2 ? { op: 'x', val: 2 } : { op: '+', val: int(6, 12 + Math.min(level, 20) * 2) });
    const bad = () => (rand() < 0.3 ? { op: '/', val: 2 } : { op: '-', val: int(4, 8 + Math.min(level, 12)) });
    let a = good();
    let b = level <= 2 || i === 0 || rand() < 0.3 ? good() : bad();
    if (rand() < 0.5) [a, b] = [b, a];
    gates.push({ z, left: a, right: b, done: false });
    best = Math.max(applyGate(best, a), applyGate(best, b));
    if (i < pairs - 1 && level > 1 && rand() < Math.min(0.75, 0.25 + level * 0.06)) {
      obstacles.push({ z: z + 11, x: (rand() - 0.5) * 3.4, w: 1.6, amp: level >= 4 ? 0.8 : 0, phase: rand() * 6, done: false });
    }
    for (let k = 0; k < 3; k++) items.push({ z: z + 5 + k * 1.4, x: ((i % 3) - 1) * 1.6 });
  }
  const strength = Math.max(6, Math.floor(best * Math.min(0.65, 0.3 + level * 0.02)));
  return {
    level, z: 0, t: 0, x: 0, tx: 0, count: START, gates, obstacles, items,
    boss: { z: 22 + pairs * 22, hp: strength, start: strength },
    gems: 0, score: level, dead: false, won: false, revived: false, fighting: false, fightAcc: 0, events: [],
  };
}

export function steer(g, dx) { g.tx = Math.max(-HALF + 0.6, Math.min(HALF - 0.6, g.tx + dx)); }

export const progress = (g) => Math.min(1, g.z / g.boss.z);

function die(g) { g.dead = true; g.events.push({ type: 'die' }); }

export function stepCrowd(g, dt) {
  if (g.dead || g.won) return;
  g.t += dt;
  if (g.fighting) {
    g.x -= g.x * Math.min(1, 5 * dt);             // line up with the boss
    g.fightAcc += Math.max(15, g.boss.start / 1.2) * dt;
    const n = Math.floor(g.fightAcc);
    g.fightAcc -= n;
    g.count = Math.max(0, g.count - n);
    g.boss.hp = Math.max(0, g.boss.hp - n);
    if (g.boss.hp === 0) {
      g.won = true;
      g.gems += 5 + Math.min(20, Math.floor(g.count / 10));
      g.events.push({ type: 'win' });
    } else if (g.count === 0) die(g);
    return;
  }
  g.z += speedFor(g.level) * dt;
  const m = 14 * dt;
  g.x = g.tx > g.x ? Math.min(g.tx, g.x + m) : Math.max(g.tx, g.x - m);
  for (const gate of g.gates) {
    if (gate.done || g.z < gate.z) continue;
    gate.done = true;
    const side = g.x < 0 ? gate.left : gate.right;
    const before = g.count;
    g.count = applyGate(g.count, side);
    g.events.push({ type: 'gate', good: g.count >= before, diff: g.count - before });
    if (g.count === 0) return die(g);
  }
  for (const o of g.obstacles) {
    if (o.done || Math.abs(g.z - o.z) > 0.6 || Math.abs(g.x - obstacleX(o, g.t)) > o.w / 2 + 0.4) continue;
    o.done = true;
    const lost = Math.min(g.count, Math.ceil(g.count * 0.2) + 2);
    g.count -= lost;
    g.events.push({ type: 'hit', diff: -lost });
    if (g.count === 0) return die(g);
  }
  g.items = g.items.filter((it) => {
    if (Math.abs(g.z - it.z) < 0.7 && Math.abs(g.x - it.x) < 1) { g.gems += 1; g.events.push({ type: 'gem' }); return false; }
    return it.z - g.z > -4;
  });
  if (g.z >= g.boss.z - 2.6) { g.fighting = true; g.events.push({ type: 'fight' }); }
}

export function reviveCrowd(g) {
  if (!g.dead || g.revived) return false;
  Object.assign(g, { dead: false, revived: true, events: [] });
  if (g.fighting) g.count = Math.min(MAX, g.boss.hp + 5);   // reinforcements finish the boss
  else {
    g.count = 25;
    g.obstacles.forEach((o) => { if (o.z - g.z < 15) o.done = true; });
  }
  return true;
}
