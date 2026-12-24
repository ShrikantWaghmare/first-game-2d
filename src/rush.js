// Rush mode: three-lane runner. Pure logic, deterministic per seed.
import { rng } from './core.js';
export const HEARTS = 3;
export const HIT_Z = 0.7;
export const CLOSE_T = 0.3;
export const LANE_TIME = 0.1;
export const speedFor = (dist) => Math.min(22, 11 + dist * 0.007);
export const rowTime = (n) => Math.max(0.8, 1.35 - n * 0.009);

export function createRush(seed = Date.now()) {
  const g = {
    rand: rng(seed), dist: 0, lane: 0, x: 0, score: 0, passed: 0, gems: 0, hearts: HEARTS, invuln: 0,
    dead: false, revived: false, rows: [], items: [], nextZ: 30, spawned: 0, free: 0, events: [],
  };
  spawn(g);
  return g;
}

const pick = (g, list) => list[Math.floor(g.rand() * list.length)];

function spawn(g) {
  while (g.nextZ < g.dist + 90) {
    g.spawned += 1;
    const two = g.spawned > 8 && g.rand() < Math.min(0.4, (g.spawned - 8) * 0.012);
    let blocked;
    if (two) {                       // the gap is never more than one lane from the last gap
      g.free = pick(g, [-1, 0, 1].filter((l) => Math.abs(l - g.free) <= 1));
      blocked = [-1, 0, 1].filter((l) => l !== g.free);
    } else {
      const b = g.rand() < 0.6 ? g.free : pick(g, [-1, 0, 1]);
      if (b === g.free) g.free = pick(g, [-1, 0, 1].filter((l) => Math.abs(l - b) === 1));
      blocked = [b];
    }
    const z = g.nextZ;
    g.rows.push({ z, blocked, type: Math.floor(g.rand() * 3), passed: false, close: false });
    const gap = speedFor(z) * (rowTime(g.spawned) + g.rand() * 0.35);
    if (g.spawned % 20 === 0) g.items.push({ z: z + gap / 2, lane: g.free, kind: 'heart' });
    else if (g.rand() < 0.65) {
      for (let i = -1; i <= 1; i++) g.items.push({ z: z + gap / 2 + i * 1.3, lane: g.free, kind: 'gem' });
    }
    g.nextZ = z + gap;
  }
}

export function move(g, dir) {
  if (g.dead) return false;
  const to = Math.max(-1, Math.min(1, g.lane + dir));
  if (to === g.lane) return false;
  const next = g.rows.find((r) => !r.passed && r.z - g.dist > -HIT_Z);
  if (next && next.blocked.includes(g.lane) && !next.blocked.includes(to)) {
    const t = (next.z - HIT_Z - g.dist) / speedFor(g.dist);
    next.close = t >= 0 && t <= CLOSE_T;
  }
  g.lane = to;
  g.events.push({ type: 'move' });
  return true;
}

export function stepRush(g, dt) {
  if (g.dead) return;
  g.dist += speedFor(g.dist) * dt;
  const m = dt / LANE_TIME;
  g.x = g.lane > g.x ? Math.min(g.lane, g.x + m) : Math.max(g.lane, g.x - m);
  if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
  for (const r of g.rows) {
    if (r.passed) continue;
    const d = g.dist - r.z;
    if (Math.abs(d) < HIT_Z && g.invuln <= 0 && r.blocked.some((l) => Math.abs(g.x - l) < 0.55)) {
      r.passed = true;
      r.hit = true;
      g.hearts -= 1;
      g.invuln = 1.3;
      if (g.hearts <= 0) { g.dead = true; g.events.push({ type: 'die' }); return; }
      g.events.push({ type: 'hit' });
    } else if (d >= HIT_Z) {
      r.passed = true;
      g.passed += 1;
      g.score += r.close ? 3 : 1;
      g.events.push({ type: r.close ? 'close' : 'pass' });
    }
  }
  for (const it of g.items) {
    if (!it.taken && Math.abs(g.dist - it.z) < 0.8 && Math.abs(g.x - it.lane) < 0.6) {
      it.taken = true;
      if (it.kind === 'gem') g.gems += 1; else g.hearts = Math.min(HEARTS, g.hearts + 1);
      g.events.push({ type: it.kind });
    }
  }
  g.rows = g.rows.filter((r) => g.dist - r.z < 8);
  g.items = g.items.filter((i) => !i.taken && g.dist - i.z < 4);
  spawn(g);
}

export function reviveRush(g) {
  if (!g.dead || g.revived) return false;
  const clear = g.dist + speedFor(g.dist) * 2;
  Object.assign(g, { dead: false, revived: true, hearts: 2, invuln: 1.2, events: [] });
  g.rows = g.rows.filter((r) => r.z > clear);
  g.items = g.items.filter((i) => i.z > clear);
  g.nextZ = Math.max(g.nextZ, clear);
  spawn(g);
  return true;
}
