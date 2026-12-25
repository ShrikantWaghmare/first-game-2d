// Munch mode: eat snacks to grow, then gobble the giant cake before time runs out. Pure logic.
import { rng } from './rng.js';

export const HALF = 10;                 // the island spans -HALF..HALF both ways
export const TIME = 60;
export const EXTRA_TIME = 20;
export const CAKE = { x: 0, z: -3, r: 1.7 };
export const START_AT = { x: 0, z: 5.5 };
export const TIERS = [                  // need: share of the goal you must have eaten before it fits
  { name: 'cherry', r: 0.32, mass: 1, need: 0, count: 80 },
  { name: 'donut', r: 0.45, mass: 3, need: 0.07, count: 34 },
  { name: 'cupcake', r: 0.6, mass: 6, need: 0.18, count: 20 },
  { name: 'icecream', r: 0.7, mass: 10, need: 0.34, count: 12 },
  { name: 'melon', r: 1.0, mass: 18, need: 0.55, count: 8 },
];

export const goalFor = (level) => Math.min(290, 170 + level * 10);
export const rivalsFor = (level) => (level === 1 ? 1 : level < 4 ? 2 : 3);
export const sizeFor = (mass, goal) => 0.55 + 1.45 * Math.sqrt(Math.min(1.15, mass / goal));
export const progress = (g) => Math.min(1, g.mass / g.goal);
export const canEat = (mass, tier, goal) => mass >= TIERS[tier].need * goal;

const far = (a, b, d) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 >= d * d;
const clamp = (v, lim) => Math.max(-lim, Math.min(lim, v));

// a free spot: not on the cake, not on other food, not under `avoid`
function spot(g, r, avoid, gap) {
  for (let tries = 0; tries < 40; tries++) {
    const p = { x: (g.rand() * 2 - 1) * (HALF - r - 0.3), z: (g.rand() * 2 - 1) * (HALF - r - 0.3) };
    if (far(p, CAKE, CAKE.r + r + 0.5) && (!avoid || far(p, avoid, gap)) && g.items.every((it) => far(p, it, r + TIERS[it.tier].r + 0.15))) return p;
  }
  return null;
}

function addItem(g, tier, p) { if (p) g.items.push({ tier, x: p.x, z: p.z, born: g.t }); }

export function createMunch(level = 1, seed = level * 6151 + 29) {
  const g = {
    level, goal: goalFor(level), rand: rng(seed), t: 0, left: TIME,
    x: START_AT.x, z: START_AT.z, vx: 0, vz: 0, ix: 0, iz: 0, mass: 0,
    items: [], gemsAt: [], rivals: [], eaten: [], magnetAt: null, magnet: 0, nextMagnet: 8, refill: 0,
    combo: 0, comboAt: -9, bumpAt: -9, invuln: 0, full: false, turn: 0,
    gems: 0, score: level, dead: false, won: false, revived: false, events: [],
  };
  for (let i = 0; i < 12; i++) {        // an easy first mouthful right next to the start
    const a = (i / 12) * Math.PI * 2, d = 1.4 + (i % 3) * 0.5;
    addItem(g, 0, { x: START_AT.x + Math.cos(a) * d, z: START_AT.z + Math.sin(a) * d });
  }
  for (let tier = TIERS.length - 1; tier >= 0; tier--) {
    for (let i = tier === 0 ? 12 : 0; i < TIERS[tier].count; i++) addItem(g, tier, spot(g, TIERS[tier].r, START_AT, 2.6));
  }
  for (let i = 0; i < 6; i++) { const p = spot(g, 0.4, START_AT, 3); if (p) g.gemsAt.push(p); }
  for (let i = 0; i < rivalsFor(level); i++) {
    g.rivals.push({ x: [-7, 7, 0][i], z: [-6, -6, -8.5][i], vx: 0, vz: 0, mass: 0, stun: 0, target: null, think: i * 0.1 });
  }
  return g;
}

export function setDirection(g, x, z) {
  const len = Math.hypot(x, z);
  g.ix = len > 1 ? x / len : x;
  g.iz = len > 1 ? z / len : z;
}

// keeps a round body out of another one
function pushOut(body, from, dist) {
  const dx = body.x - from.x, dz = body.z - from.z, d = Math.hypot(dx, dz) || 0.001;
  if (d >= dist) return false;
  body.x = from.x + (dx / d) * dist;
  body.z = from.z + (dz / d) * dist;
  return true;
}

function grow(g, amount) {
  const before = g.mass;
  g.mass += amount;
  TIERS.forEach((tier, i) => {
    const at = tier.need * g.goal;
    if (i && before < at && g.mass >= at) g.events.push({ type: 'grow', tier: i });
  });
  if (!g.full && g.mass >= g.goal) { g.full = true; g.events.push({ type: 'ready' }); }
}

function bump(g, cake = false) {
  if (g.t - g.bumpAt < 1.6) return;
  g.bumpAt = g.t;
  g.events.push({ type: 'bump', cake });
}

function eatFood(g, r) {
  g.items = g.items.filter((it) => {
    const tier = TIERS[it.tier];
    const d = Math.hypot(g.x - it.x, g.z - it.z);
    if (!canEat(g.mass, it.tier, g.goal)) {
      // too big to eat: you shove it aside, so it can never pen you in
      if (pushOut(it, g, r * 0.6 + tier.r * 0.75)) {
        it.x = clamp(it.x, HALF - tier.r * 0.5);
        it.z = clamp(it.z, HALF - tier.r * 0.5);
        bump(g);
      }
      return true;
    }
    if (d > r * 0.85 + tier.r * 0.5) return true;
    g.eaten.push({ tier: it.tier, x: it.x, z: it.z, at: g.t });
    g.combo = g.t - g.comboAt < 1.1 ? g.combo + 1 : 1;
    g.comboAt = g.t;
    g.events.push({ type: 'eat', tier: it.tier });
    if (g.combo % 8 === 0) g.events.push({ type: 'combo', n: g.combo });
    grow(g, tier.mass);
    return false;
  });
}

const RIVAL_CAP = 0.5;
const rivalWants = (g, o, it) => it.tier <= 2 && canEat(o.mass, it.tier, g.goal);   // the big treats are yours

function moveRival(g, o, dt) {
  const r = sizeFor(o.mass, g.goal);
  if (o.stun > 0) { o.stun = Math.max(0, o.stun - dt); o.vx *= 0.9; o.vz *= 0.9; }
  else {
    o.think -= dt;
    if (o.think <= 0 || !o.target || !g.items.includes(o.target)) {
      o.think = 0.5;
      let best = null, bestD = Infinity;
      for (const it of g.items) {
        if (!rivalWants(g, o, it)) continue;
        const d = (it.x - o.x) ** 2 + (it.z - o.z) ** 2;
        if (d < bestD) { bestD = d; best = it; }
      }
      o.target = best;
    }
    if (o.target) {
      const dx = o.target.x - o.x, dz = o.target.z - o.z, d = Math.hypot(dx, dz) || 0.001;
      const speed = 2.3 + Math.min(1.2, g.level * 0.12);
      const k = Math.min(1, 5 * dt);
      o.vx += ((dx / d) * speed - o.vx) * k;
      o.vz += ((dz / d) * speed - o.vz) * k;
    }
  }
  o.x = clamp(o.x + o.vx * dt, HALF - 0.5);
  o.z = clamp(o.z + o.vz * dt, HALF - 0.5);
  pushOut(o, CAKE, CAKE.r + r * 0.5);
  if (o.mass >= g.goal * RIVAL_CAP) return;       // full: stops emptying the island
  g.items = g.items.filter((it) => {
    if (!rivalWants(g, o, it) || Math.hypot(o.x - it.x, o.z - it.z) > r * 0.85 + TIERS[it.tier].r * 0.5) return true;
    o.mass = Math.min(g.goal * RIVAL_CAP, o.mass + TIERS[it.tier].mass * 0.6);
    return false;
  });
}

function meetRival(g, o) {
  const mine = sizeFor(g.mass, g.goal), theirs = sizeFor(o.mass, g.goal);
  if (Math.hypot(g.x - o.x, g.z - o.z) >= (mine + theirs) * 0.72) return;
  const dx = o.x - g.x, dz = o.z - g.z, d = Math.hypot(dx, dz) || 0.001;
  if (mine > theirs * 1.1 && o.stun <= 0) {
    const lost = Math.ceil(o.mass * 0.35);
    o.mass -= lost;
    Object.assign(o, { stun: 1.6, vx: (dx / d) * 9, vz: (dz / d) * 9 });
    grow(g, Math.max(3, Math.round(lost * 0.6)));
    g.events.push({ type: 'bonk' });
  } else if (theirs > mine * 1.1 && g.invuln <= 0 && o.stun <= 0) {
    g.mass -= Math.ceil(g.mass * 0.15);
    g.invuln = 2.5;
    Object.assign(g, { vx: (-dx / d) * 9, vz: (-dz / d) * 9 });
    g.events.push({ type: 'hit' });
  } else {
    pushOut(o, g, (mine + theirs) * 0.72);
  }
}

export function stepMunch(g, dt) {
  if (g.dead || g.won) return;
  g.t += dt;
  const was = Math.ceil(g.left);
  g.left = Math.max(0, g.left - dt);
  if (g.left <= 10 && Math.ceil(g.left) < was && g.left > 0) g.events.push({ type: 'tick' });
  if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
  if (g.magnet > 0) g.magnet = Math.max(0, g.magnet - dt);

  const r = sizeFor(g.mass, g.goal);
  const speed = 4.8 + 1.4 * progress(g);
  const k = Math.min(1, 11 * dt);
  g.vx += (g.ix * speed - g.vx) * k;
  g.vz += (g.iz * speed - g.vz) * k;
  g.x = clamp(g.x + g.vx * dt, HALF - r * 0.4);
  g.z = clamp(g.z + g.vz * dt, HALF - r * 0.4);

  if (g.magnet > 0) {                    // food that fits flies towards you
    for (const it of g.items) {
      const dx = g.x - it.x, dz = g.z - it.z, d = Math.hypot(dx, dz);
      if (d < 0.01 || d > r + 3.2 || !canEat(g.mass, it.tier, g.goal)) continue;
      const m = Math.min(d, 9 * dt);
      it.x += (dx / d) * m;
      it.z += (dz / d) * m;
    }
  }
  eatFood(g, r);
  for (const o of g.rivals) { moveRival(g, o, dt); meetRival(g, o); }

  g.gemsAt = g.gemsAt.filter((p) => {
    if (!far(p, g, r + 0.3)) { g.gems += 1; g.events.push({ type: 'gem' }); return false; }
    return true;
  });
  if (!g.magnetAt && g.t >= g.nextMagnet) g.magnetAt = spot(g, 0.5, g, 4);
  if (g.magnetAt && !far(g.magnetAt, g, r + 0.4)) {
    g.magnetAt = null;
    g.magnet = 6;
    g.nextMagnet = g.t + 18;
    g.events.push({ type: 'magnet' });
  }

  g.refill -= dt;                        // the island never runs out of food
  if (g.refill <= 0) {
    g.refill = 0.2;
    g.turn = (g.turn + 1) % 12;
    const have = TIERS.map(() => 0);
    for (const it of g.items) have[it.tier] += 1;
    TIERS.forEach((tier, i) => {
      // small snacks come back fast, big treats slowly
      if ((i < 2 || g.turn % (i * 2) === 0) && have[i] < tier.count * 0.7) addItem(g, i, spot(g, tier.r, g, 5));
    });
  }
  g.eaten = g.eaten.filter((e) => g.t - e.at < 0.25);

  if (g.mass >= g.goal) {
    if (Math.hypot(g.x - CAKE.x, g.z - CAKE.z) < r * 0.8 + CAKE.r * 0.8) {
      g.won = true;
      g.gems += 5 + Math.floor(g.left / 5);
      g.events.push({ type: 'win' });
      return;
    }
  } else if (pushOut(g, CAKE, CAKE.r + r * 0.55)) bump(g, true);
  if (g.left === 0) { g.dead = true; g.events.push({ type: 'die' }); }
}

export function reviveMunch(g) {
  if (!g.dead || g.revived) return false;
  Object.assign(g, { dead: false, revived: true, left: EXTRA_TIME, ix: 0, iz: 0, magnet: 6, events: [] });
  return true;
}
