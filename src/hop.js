// Sky Hop mode: bounce from island to island, drag to steer. Pure logic, deterministic per seed.
import { rng } from './rng.js';
export const HALF = 3;
export const GRAVITY = 30;
export const JUMP = 14;             // apex 3.27, island gaps are at most 2.4
export const SPRING = 23;
export const HEARTS = 3;
export const FALL = 7.5;            // distance below the camera that counts as a fall

export const padX = (p, t) => p.x + (p.amp ? p.amp * Math.sin(t * 1.4 + p.phase) : 0);
const pad = (y, x, w, type, amp = 0, phase = 0) => ({ y, x, w, type, amp, phase, used: -9, broken: 0 });

export function createHop(seed = Date.now()) {
  const g = {
    rand: rng(seed), t: 0, x: 0, tx: 0, y: 0, vy: JUMP, cam: 4, topY: 0, score: 0, gems: 0,
    hearts: HEARTS, invuln: 0, dead: false, revived: false,
    pads: [pad(0, 0, 3.4, 'grass')], stars: [], nextY: 2, spawned: 0, events: [],
  };
  spawn(g);
  return g;
}

function spawn(g) {
  while (g.nextY < g.cam + 14) {
    g.spawned += 1;
    const y = g.nextY;
    const w = 2.2 - Math.min(1, g.spawned / 150) * 0.7;
    let type = 'grass', amp = 0;
    const r = g.rand();
    if (g.spawned % 14 === 7) type = 'spring';
    else if (g.spawned > 20 && r < 0.2) { type = 'moving'; amp = 0.9; }
    else if (g.spawned > 35 && r < 0.32) type = 'crumble';
    const x = (g.rand() * 2 - 1) * Math.max(0, HALF - w / 2 - amp);
    g.pads.push(pad(y, x, w, type, amp, g.rand() * 6));
    if (g.rand() < 0.35) g.stars.push({ y: y + 1.1, x });
    g.nextY = y + 1.7 + g.rand() * 0.7;
  }
}

export function steer(g, dx) { g.tx = Math.max(-HALF, Math.min(HALF, g.tx + dx)); }

function rescue(g) {             // a cloud catches the player and throws them back up
  const p = pad(g.cam - 3, g.x, 2.4, 'cloud');
  p.broken = g.t || 0.001;
  g.pads.push(p);
  Object.assign(g, { y: p.y, vy: SPRING, tx: g.x, invuln: 1.2 });
}

export function stepHop(g, dt) {
  if (g.dead) return;
  g.t += dt;
  const m = 13 * dt;
  g.x = g.tx > g.x ? Math.min(g.tx, g.x + m) : Math.max(g.tx, g.x - m);
  const prev = g.y;
  g.vy -= GRAVITY * dt;
  g.y += g.vy * dt;
  if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
  if (g.vy <= 0) {
    for (const p of g.pads) {
      if (p.broken || prev < p.y || g.y > p.y || Math.abs(g.x - padX(p, g.t)) > p.w / 2 + 0.35) continue;
      g.y = p.y;
      g.vy = p.type === 'spring' ? SPRING : JUMP;
      p.used = g.t;
      if (p.type === 'crumble') p.broken = g.t;
      g.events.push({ type: p.type === 'spring' ? 'spring' : 'jump' });
      break;
    }
  }
  for (const s of g.stars) {
    if (!s.taken && Math.abs(s.x - g.x) < 0.8 && Math.abs(s.y - (g.y + 0.6)) < 0.9) {
      s.taken = true;
      g.gems += 1;
      g.events.push({ type: 'gem' });
    }
  }
  g.cam = Math.max(g.cam, g.y + 1);
  if (g.y > g.topY) {
    g.topY = g.y;
    const score = Math.floor(g.topY / 2);
    if (score > g.score) {
      if (Math.floor(score / 25) > Math.floor(g.score / 25)) g.events.push({ type: 'mile', at: score });
      g.score = score;
    }
  }
  if (g.y < g.cam - FALL) {
    g.hearts -= 1;
    if (g.hearts <= 0) { g.dead = true; g.events.push({ type: 'die' }); return; }
    rescue(g);
    g.events.push({ type: 'hit' });
  }
  g.pads = g.pads.filter((p) => p.y > g.cam - 11);
  g.stars = g.stars.filter((s) => !s.taken && s.y > g.cam - 11);
  spawn(g);
}

export function reviveHop(g) {
  if (!g.dead || g.revived) return false;
  Object.assign(g, { dead: false, revived: true, hearts: 2, events: [] });
  rescue(g);
  return true;
}
