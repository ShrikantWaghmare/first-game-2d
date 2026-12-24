// Pure game logic: no DOM, deterministic for a given seed, fixed time step.
export const TAU = Math.PI * 2;
export const R = 130;              // ring radius (design units)
export const TRACK = 17;           // ball centre offset from the ring
export const BALL_R = 11;
export const SPIKE_HALF = 10;      // spike half width along the ring
export const SPIKE_H = 24;
export const STEP = 1 / 120;       // physics step (s)
export const FLIP_TIME = 0.11;     // s to cross from one side to the other
export const HIT = (BALL_R * 0.55 + SPIKE_HALF * 0.5) / R;  // forgiving hit box (rad)
export const GEM_HIT = (BALL_R + 7) / R;
export const CLOSE_T = 0.2;
export const HEARTS = 3;          // lives per run       // late-flip window for the CLOSE bonus (s)
export const HORIZON = TAU * 0.8;  // how far ahead spikes appear (rad)
export const FIRST_SPIKE = 3.4;    // rad ahead of the start point
export const REVIVE_CLEAR = 2.4;   // rad cleared ahead after a revive

export const speedFor = (passed) => Math.min(2.7, 1.5 + passed * 0.018);
export const minGapTime = (n) => Math.max(0.62, 1.05 - n * 0.006);

export function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = Date.now()) {
  const start = -Math.PI / 2;
  const g = {
    rand: rng(seed), theta: start, side: 1, pos: 1,
    score: 0, passed: 0, gems: 0, spawned: 0, run: 0, lastSide: 0,
    spikes: [], gemList: [], nextA: start + FIRST_SPIKE,
    invuln: 0, hearts: HEARTS, dead: false, revived: false, events: [],
  };
  spawn(g);
  return g;
}

function spawn(g) {
  while (g.nextA < g.theta + HORIZON) {
    let side = g.rand() < 0.5 ? -1 : 1;
    if (side === g.lastSide && g.run >= 2) side = -side;   // never 3 alike in a row
    g.run = side === g.lastSide ? g.run + 1 : 1;
    g.lastSide = side;
    const a = g.nextA;
    g.spikes.push({ a, side, passed: false, close: false });
    g.spawned += 1;
    // Gap is sized for the speed the player will have there, so reaction time never drops below minGapTime.
    const gap = speedFor(g.spawned) * (minGapTime(g.spawned) + g.rand() * 0.45);
    if (g.rand() < 0.5) g.gemList.push({ a: a + gap / 2, side: g.rand() < 0.5 ? -1 : 1, taken: false });
    g.nextA = a + gap;
  }
}

export function flip(g) {
  if (g.dead) return false;
  const leaving = g.side;
  g.side = -g.side;
  const next = g.spikes.find((s) => !s.passed && s.a - g.theta > -HIT);
  if (next) {
    const t = (next.a - HIT - g.theta) / speedFor(g.passed);
    next.close = next.side === leaving && t >= 0 && t <= CLOSE_T;
  }
  g.events.push({ type: 'flip' });
  return true;
}

export function step(g, dt = STEP) {
  if (g.dead) return;
  g.theta += speedFor(g.passed) * dt;
  const move = (2 / FLIP_TIME) * dt;
  g.pos = g.side > g.pos ? Math.min(g.side, g.pos + move) : Math.max(g.side, g.pos - move);
  if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);

  for (const s of g.spikes) {
    if (s.passed) continue;
    const d = g.theta - s.a;
    if (Math.abs(d) < HIT && g.pos * s.side > 0.25 && g.invuln <= 0) {
      s.passed = true;
      g.hearts -= 1;
      g.invuln = 1.3;
      if (g.hearts <= 0) {
        g.dead = true;
        g.events.push({ type: 'die' });
        return;
      }
      g.events.push({ type: 'hit' });
      continue;
    }
    if (d >= HIT) {
      s.passed = true;
      g.passed += 1;
      g.score += s.close ? 3 : 1;
      g.events.push({ type: s.close ? 'close' : 'pass' });
    }
  }
  for (const m of g.gemList) {
    if (!m.taken && Math.abs(g.theta - m.a) < GEM_HIT && g.pos * m.side > 0.25) {
      m.taken = true;
      g.gems += 1;
      g.events.push({ type: 'gem', side: m.side });
    }
  }
  g.spikes = g.spikes.filter((s) => g.theta - s.a < 0.7);
  g.gemList = g.gemList.filter((m) => !m.taken && g.theta - m.a < 0.3);
  spawn(g);
}

export function revive(g) {
  if (!g.dead || g.revived) return false;
  g.dead = false;
  g.revived = true;
  g.hearts = 2;
  g.spikes = g.spikes.filter((s) => s.a - g.theta > REVIVE_CLEAR);
  g.gemList = g.gemList.filter((m) => m.a - g.theta > REVIVE_CLEAR);
  g.nextA = Math.max(g.nextA, g.theta + REVIVE_CLEAR);
  g.pos = g.side;
  g.invuln = 1.2;
  g.events = [];
  spawn(g);
  return true;
}
