// Scenery and game objects, built from the kit. Every function returns a reusable model.
import * as THREE from 'three';
import { INK, ball, block, tube, cone, ring, line, shape, model } from './kit.js';

const PI = Math.PI;
const SIDES = [-1, 1];
const range = (n) => Array.from({ length: n }, (_, i) => i);

function pyramid(r, h, color, o) {
  const g = new THREE.ConeGeometry(r, h, 4).toNonIndexed();
  g.computeVertexNormals();
  return shape(g, color, o);
}

const treeParts = (leaf, x, y, z, s = 1) => [
  tube(0.13 * s, 0.19 * s, 0.9 * s, '#9a6040', { at: [x, y + 0.45 * s, z] }, 9),
  ball(0.6 * s, leaf, { at: [x, y + 1.25 * s, z] }, 14),
  ball(0.42 * s, leaf, { at: [x + 0.36 * s, y + 0.96 * s, z + 0.16 * s] }, 12),
  ball(0.38 * s, leaf, { at: [x - 0.36 * s, y + 1.02 * s, z + 0.1 * s] }, 12),
];

export function gem() {
  return model([shape(new THREE.OctahedronGeometry(0.32), '#45efff', { size: [1, 1.3, 1] })], 0.05);
}

export function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.4);
  s.bezierCurveTo(-0.72, 0.04, -0.38, 0.6, 0, 0.2);
  s.bezierCurveTo(0.38, 0.6, 0.72, 0.04, 0, -0.4);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.08, bevelSegments: 3 });
  g.translate(0, 0, -0.07);
  return model([shape(g, '#ff3f74')], 0.05);
}

export function cloud() {
  return model([
    ball(0.9, '#ffffff', { size: [1.2, 0.8, 0.9] }, 14),
    ball(0.66, '#ffffff', { at: [1.05, -0.16, 0] }, 12),
    ball(0.62, '#ffffff', { at: [-1.05, -0.2, 0.1] }, 12),
    ball(0.52, '#ffffff', { at: [0.42, 0.44, 0.1] }, 12),
    ball(0.44, '#ffffff', { at: [-0.5, 0.34, 0.2] }, 12),
  ], 0);
}

export function island(leaf = '#3fc45a') {
  return model([
    tube(2.2, 2.0, 0.5, '#6fdc4c', {}, 18),
    cone(2.02, 2.4, '#c07b4f', { at: [0, -1.45, 0], rot: [PI, 0, 0] }, 9),
    cone(0.9, 1.7, '#9a5a45', { at: [0.7, -1.35, 0.5], rot: [PI, 0, 0] }, 7),
    ...treeParts(leaf, -0.7, 0.2, -0.2, 1),
    ...treeParts('#2fae6a', 0.85, 0.2, 0.3, 0.65),
  ], 0.07);
}

export function islet(kind) {          // small sandy island for the roadsides
  const base = [
    tube(1.5, 1.9, 0.7, '#ffd98a', { at: [0, -0.35, 0] }, 16),
    tube(1.3, 1.4, 0.24, '#7edb52', { at: [0, 0.05, 0] }, 16),
  ];
  if (kind === 'palm') {
    const top = [0.5, 2.0, 0];
    base.push(line([[0, 0, 0], [0.14, 0.9, 0], [0.5, 1.95, 0]], 0.15, '#b97a45'));
    range(6).forEach((i) => {
      const a = (i / 6) * PI * 2;
      base.push(cone(0.3, 1.35, i % 2 ? '#2fbf62' : '#45d36e', { at: [top[0] + Math.cos(a) * 0.58, top[1] - 0.1, Math.sin(a) * 0.58], rot: [0, -a, -(PI / 2 + 0.3)], size: [0.28, 1, 1] }, 6));
    });
    base.push(ball(0.17, '#8a5028', { at: [0.4, 1.82, 0.14] }, 8), ball(0.17, '#8a5028', { at: [0.66, 1.84, -0.1] }, 8));
  } else if (kind === 'tree') {
    base.push(...treeParts('#3fc45a', -0.3, 0.1, 0, 1), ...treeParts('#ff8fc2', 0.7, 0.1, 0.4, 0.55));
  } else {
    const [wall, roof] = kind === 'house' ? ['#fff0c9', '#ff5c6a'] : ['#e8f4ff', '#6c5ce7'];
    base.push(
      block(1.35, 1.05, 1.15, 0.12, wall, { at: [0, 0.68, 0] }),
      pyramid(1.15, 0.85, roof, { at: [0, 1.62, 0], rot: [0, PI / 4, 0] }),
      block(0.34, 0.55, 0.08, 0.04, '#8a5028', { at: [0, 0.44, 0.58] }),
      ...SIDES.map((k) => block(0.28, 0.28, 0.07, 0.03, '#7fd6ff', { at: [k * 0.42, 0.8, 0.58] })),
    );
  }
  return model(base, 0.06);
}

export function pad(type, w) {
  if (type === 'spring') {             // a big bouncy mushroom
    const r = w / 2, h = 0.48, base = -0.42;
    const dots = [[0, 0.35], [-0.55, -0.1], [0.55, -0.05], [-0.15, -0.55], [0.3, 0.72], [-0.68, 0.45]].map(([u, v]) => {
      const x = u * r, z = v * r * 0.85;
      return ball(0.15, '#ffffff', { at: [x, base + h * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (r * r))) - 0.02, z], size: [1, 0.45, 1] }, 10);
    });
    return model([
      shape(new THREE.SphereGeometry(r, 30, 10, 0, PI * 2, 0, PI / 2), '#ff4f5e', { at: [0, base, 0], size: [1, h / r, 1] }),
      tube(r * 0.99, r * 0.86, 0.13, '#ffe9c9', { at: [0, base - 0.05, 0] }, 30),
      tube(0.26, 0.38, 0.62, '#fff3df', { at: [0, base - 0.4, 0] }, 16),
      ...dots,
    ], 0.05);
  }
  if (type === 'moving') {             // a flying wooden raft
    const n = Math.max(3, Math.round(w / 0.45));
    return model([
      ...range(n).map((i) => block(w / n - 0.035, 0.28, 1.2, 0.08, i % 2 ? '#eeaa55' : '#d98d3f', { at: [-w / 2 + ((i + 0.5) * w) / n, -0.14, 0] })),
      block(w * 0.9, 0.12, 0.9, 0.05, '#8a4f2a', { at: [0, -0.32, 0] }),
      ...SIDES.flatMap((k) => [
        ball(0.22, '#4cc9f0', { at: [k * w * 0.3, -0.5, 0.1], size: [1, 0.9, 1] }, 12),
        cone(0.14, 0.42, '#ffd23f', { at: [k * w * 0.3, -0.86, 0.1], rot: [PI, 0, 0] }, 8),
      ]),
    ], 0.05);
  }
  const fringe = Math.round(w / 0.33);
  return model([                       // grass island
    block(w, 0.34, 1.2, 0.16, '#72e04d', { at: [0, -0.17, 0] }),
    cone(w * 0.45, 0.95, '#c07b4f', { at: [0, -0.76, 0], rot: [PI, 0, 0], size: [1, 1, 0.56] }, 9),
    cone(w * 0.2, 0.72, '#9a5a45', { at: [w * 0.19, -0.74, 0.12], rot: [PI, 0, 0], size: [1, 1, 0.7] }, 7),
    ...range(fringe).map((i) => ball(0.13, '#55c93c', { at: [-w / 2 + ((i + 0.5) * w) / fringe, -0.29, 0.5], size: [1.15, i % 2 ? 1 : 0.7, 0.8] }, 8)),
    ...[[-0.33, '#ffffff'], [0.3, '#ffd23f'], [0.06, '#ff7bb0']].map(([x, color]) => ball(0.09, color, { at: [x * w, 0.05, -0.36], size: [1, 0.75, 1] }, 8)),
  ], 0.05);
}

export function crumbleHalf(w, side) {
  const crack = (x, y, a) => block(0.045, 0.2, 0.05, 0.01, '#8a5a3a', { at: [side * w * x, y, 0.63], rot: [0, 0, side * a] }, 1);
  return model([
    block(w / 2 - 0.035, 0.32, 1.25, 0.1, '#f3d29a', { at: [(side * w) / 4, -0.16, 0] }),
    crack(0.14, -0.1, 0.55), crack(0.2, -0.22, -0.6), crack(0.37, -0.13, 0.35),
    cone(w * 0.17, 0.55, '#c99f66', { at: [side * w * 0.24, -0.57, 0], rot: [PI, 0, 0] }, 6),
  ], 0.045);
}

export function flag(color) {
  return model([
    tube(0.055, 0.055, 1.3, '#eef3ff', { at: [0, 0.65, 0] }, 8),
    block(0.72, 0.44, 0.07, 0.03, color, { at: [-0.38, 1.04, 0] }),
    ball(0.11, '#ffd23f', { at: [0, 1.36, 0] }, 10),
  ], 0.04);
}

export function car(color) {
  return model([
    block(1.62, 0.6, 1.9, 0.26, color, { at: [0, 0.56, 0] }),
    block(1.3, 0.62, 1.05, 0.24, color, { at: [0, 1.08, -0.2] }),
    block(1.1, 0.38, 0.08, 0.04, '#bff0ff', { at: [0, 1.11, 0.31] }),
    ...SIDES.map((k) => block(0.08, 0.34, 0.72, 0.04, '#bff0ff', { at: [k * 0.63, 1.12, -0.2] })),
    ...SIDES.flatMap((k) => [-1, 1].flatMap((j) => [
      tube(0.31, 0.31, 0.26, '#2a2140', { at: [k * 0.78, 0.31, j * 0.62], rot: [0, 0, PI / 2] }, 14),
      tube(0.13, 0.13, 0.28, '#dbe6f5', { at: [k * 0.79, 0.31, j * 0.62], rot: [0, 0, PI / 2] }, 10),
    ])),
    ...SIDES.map((k) => ball(0.17, '#fff6a8', { at: [k * 0.48, 0.66, 0.94], size: [1, 1, 0.55] }, 12)),
    ...SIDES.map((k) => ball(0.065, INK, { at: [k * 0.46, 0.64, 1.035] }, 8)),
    block(1.45, 0.17, 0.16, 0.07, '#eef3ff', { at: [0, 0.34, 0.96] }),
  ], 0.05);
}

export function barrier() {
  return model([
    ...SIDES.map((k) => block(0.2, 1.2, 0.22, 0.07, '#eef3ff', { at: [k * 0.74, 0.6, 0] })),
    ...[0.95, 0.45].flatMap((y) => range(5).map((i) => block(0.32, 0.36, 0.17, 0.035, i % 2 ? '#ffffff' : '#ff4f5e', { at: [-0.62 + 0.31 * i, y, 0.07] }, 1))),
    ...SIDES.map((k) => ball(0.16, '#ffd23f', { at: [k * 0.74, 1.3, 0] }, 12)),
  ], 0.045);
}

const crate = (x, y, s) => [
  block(s, s, s, 0.06, '#e6a652', { at: [x, y, 0] }),
  ...SIDES.map((k) => block(s, 0.1, 0.06, 0.02, '#a8682e', { at: [x, y + k * (s / 2 - 0.08), s / 2] }, 1)),
  ...SIDES.map((k) => block(0.1, s - 0.2, 0.06, 0.02, '#a8682e', { at: [x + k * (s / 2 - 0.07), y, s / 2] }, 1)),
  block(0.09, s * 1.05, 0.05, 0.02, '#a8682e', { at: [x, y, s / 2], rot: [0, 0, PI / 4] }, 1),
];
export function crates() {
  return model([...crate(-0.4, 0.4, 0.78), ...crate(0.41, 0.38, 0.74), ...crate(0.02, 1.14, 0.7)], 0.045);
}

export function arch() {
  return model([
    ...range(12).map((i) => ring(4.3, 0.34, i % 2 ? '#ffffff' : '#ff5c8a', { rot: [0, 0, (i * PI) / 12] }, PI / 12 + 0.004, 4)),
    ...SIDES.map((k) => ball(0.6, '#ffd23f', { at: [k * 4.3, 0.1, 0] }, 14)),
  ], 0.06);
}

export function balloon(a, b) {
  return model([
    ball(0.9, a, { size: [1, 1.14, 1] }, 20),
    ring(0.9, 0.09, b, { rot: [PI / 2, 0, 0] }),
    block(0.4, 0.32, 0.4, 0.07, '#a8682e', { at: [0, -1.55, 0] }),
    ...SIDES.map((k) => block(0.03, 0.62, 0.03, 0.01, INK, { at: [k * 0.16, -1.15, 0] }, 1)),
  ], 0.05);
}

export function stage() {              // the island on the home screen
  return model([
    tube(2.45, 2.32, 0.46, '#72e04d', { at: [0, -0.23, 0] }, 40),
    ring(2.4, 0.13, '#55c93c', { at: [0, -0.1, 0], rot: [PI / 2, 0, 0] }, PI * 2, 44),
    tube(2.25, 1.95, 0.5, '#c07b4f', { at: [0, -0.7, 0] }, 24),
    cone(1.98, 2.1, '#a8663f', { at: [0, -1.99, 0], rot: [PI, 0, 0] }, 11),
    cone(0.85, 1.4, '#8a4f3f', { at: [0.95, -1.55, 0.5], rot: [PI, 0, 0] }, 7),
    tube(1.05, 1.12, 0.08, '#ffe9a8', { at: [0, 0.02, 0.4] }, 30),
    ...treeParts('#3fc45a', -1.62, 0, -1.05, 0.95),
    ...treeParts('#ff8fc2', 1.72, 0, -0.95, 0.66),
    ...[[-1.8, 0.75, '#ffffff'], [-1.3, 1.45, '#ffd23f'], [1.65, 0.9, '#ff7bb0'], [1.95, 0.1, '#ffffff'], [0.5, -1.9, '#ffd23f']].map(([x, z, color]) => ball(0.12, color, { at: [x, 0.07, z], size: [1, 0.7, 1] }, 10)),
    ball(0.3, '#c9c4dd', { at: [-2.0, 0.08, -0.15], size: [1.2, 0.75, 1] }, 9),
  ], 0.05);
}

// ---------- munch: snacks, the giant cake and the island ----------
const RED = '#ff2f4f';

export function cherry() {
  return model([
    ball(0.19, RED, { at: [-0.14, 0.2, 0] }, 10),
    ball(0.19, RED, { at: [0.15, 0.21, 0.05] }, 10),
    line([[-0.14, 0.34, 0], [-0.08, 0.52, 0], [0.04, 0.66, 0]], 0.028, '#3a8f3a', 6),
    line([[0.15, 0.36, 0.05], [0.13, 0.54, 0.02], [0.04, 0.66, 0]], 0.028, '#3a8f3a', 6),
    ball(0.11, '#5ee06a', { at: [0.16, 0.67, 0], size: [1.3, 0.35, 0.8] }, 8),
  ], 0.035);
}

export function donut() {
  const flatways = [PI / 2, 0, 0];
  return model([
    ring(0.28, 0.16, '#e8a456', { at: [0, 0.16, 0], rot: flatways }, PI * 2, 18),
    ring(0.28, 0.145, '#ff6fb0', { at: [0, 0.23, 0], rot: flatways, size: [1.01, 1.01, 0.8] }, PI * 2, 18),
    ...range(7).map((i) => {
      const a = (i / 7) * PI * 2;
      return block(0.11, 0.04, 0.04, 0.015, ['#ffffff', '#ffd23f', '#3ff0ff'][i % 3], { at: [Math.cos(a) * 0.28, 0.35, Math.sin(a) * 0.28], rot: [0, i * 1.7, 0] }, 1);
    }),
  ], 0.04);
}

export function cupcake() {
  return model([
    tube(0.45, 0.33, 0.5, '#4cc9f0', { at: [0, 0.25, 0] }, 10),
    ball(0.52, '#fff0f6', { at: [0, 0.58, 0], size: [1, 0.55, 1] }, 12),
    ball(0.38, '#ffb3d1', { at: [0, 0.81, 0], size: [1, 0.65, 1] }, 12),
    ball(0.23, '#fff0f6', { at: [0, 1.0, 0] }, 10),
    ball(0.13, RED, { at: [0, 1.22, 0] }, 10),
  ], 0.04);
}

export function icecream() {
  return model([
    cone(0.42, 1.0, '#e9a44f', { at: [0, 0.5, 0], rot: [PI, 0, 0] }, 10),
    ball(0.52, '#ff8fb8', { at: [0, 1.17, 0] }, 14),
    ...range(6).map((i) => {
      const a = (i / 6) * PI * 2;
      return ball(0.14, '#ff8fb8', { at: [Math.cos(a) * 0.4, 0.93, Math.sin(a) * 0.4] }, 8);
    }),
    ball(0.4, '#9be8c2', { at: [0, 1.67, 0] }, 14),
    ball(0.11, RED, { at: [0, 2.1, 0] }, 8),
  ], 0.045);
}

export function melon() {
  return model([
    ball(0.93, '#2f9e4f', { at: [0, 0.85, 0], size: [1, 0.92, 1] }, 18),
    ...range(5).map((i) => ring(0.92, 0.055, '#8fe07a', { at: [0, 0.85, 0], rot: [0, (i / 5) * PI, 0], size: [1.005, 0.925, 1] }, PI * 2, 22)),
    line([[0, 1.68, 0], [0.04, 1.86, 0], [0.2, 1.96, 0]], 0.055, '#8a5028', 6),
  ], 0.055);
}

export function cake() {
  const drips = (r, y, color, n, size) => range(n).map((i) => {
    const a = (i / n) * PI * 2;
    return ball(size, color, { at: [Math.cos(a) * r, y - (i % 2) * size * 0.6, Math.sin(a) * r], size: [1, i % 2 ? 1.5 : 1, 1] }, 8);
  });
  return model([
    tube(1.95, 1.85, 0.16, '#eef3ff', { at: [0, 0.08, 0] }, 36),
    tube(1.62, 1.66, 0.85, '#8a4f32', { at: [0, 0.58, 0] }, 32),
    tube(1.68, 1.68, 0.16, '#ffd9e8', { at: [0, 1.06, 0] }, 32),
    ...drips(1.62, 1.0, '#ffd9e8', 18, 0.16),
    tube(1.18, 1.2, 0.75, '#ff8fb8', { at: [0, 1.5, 0] }, 28),
    tube(1.23, 1.23, 0.14, '#ffffff', { at: [0, 1.93, 0] }, 28),
    ...drips(1.17, 1.88, '#ffffff', 14, 0.13),
    tube(0.74, 0.76, 0.62, '#fff0c9', { at: [0, 2.31, 0] }, 24),
    tube(0.79, 0.79, 0.12, '#ff5c8a', { at: [0, 2.66, 0] }, 24),
    ...drips(0.74, 2.62, '#ff5c8a', 10, 0.1),
    ...range(5).flatMap((i) => {
      const a = (i / 5) * PI * 2 + 0.3, x = Math.cos(a) * 0.48, z = Math.sin(a) * 0.48;
      return [tube(0.055, 0.055, 0.42, '#4cc9f0', { at: [x, 2.92, z] }, 8), cone(0.09, 0.22, '#ffb01f', { at: [x, 3.25, z] }, 8)];
    }),
    ball(0.23, RED, { at: [0, 2.9, 0] }, 12),
  ], 0.06);
}

export function arrow() {
  return model([
    tube(0.24, 0.24, 0.7, '#ffd23f', { at: [0, 0.85, 0] }, 10),
    cone(0.58, 0.66, '#ffd23f', { at: [0, 0.2, 0], rot: [PI, 0, 0] }, 12),
  ], 0.07);
}

export function magnet() {
  return model([
    ring(0.28, 0.11, '#ff3f54', { at: [0, 0.66, 0] }, PI, 14),
    ...SIDES.flatMap((k) => [
      tube(0.11, 0.11, 0.3, '#ff3f54', { at: [k * 0.28, 0.52, 0] }, 10),
      tube(0.115, 0.115, 0.17, '#eef3ff', { at: [k * 0.28, 0.29, 0] }, 10),
    ]),
  ], 0.045);
}

export function meadowTop() {          // flat details on the grass: no outlines
  const tiles = range(100).filter((i) => (Math.floor(i / 10) + i) % 2).map((i) =>
    block(2, 0.02, 2, 0.006, '#74d24a', { at: [-9 + (i % 10) * 2, 0.002, -9 + Math.floor(i / 10) * 2] }, 1));
  const blankets = [[-6, 4], [6.2, -7], [5.5, 6]].flatMap(([x, z]) => range(9).map((i) =>
    block(0.8, 0.02, 0.8, 0.006, i % 2 ? '#ffffff' : '#ff8a8f', { at: [x + ((i % 3) - 1) * 0.8, 0.012, z + (Math.floor(i / 3) - 1) * 0.8] }, 1)));
  const flowers = range(46).map((i) => {
    const u = Math.sin(i * 91.7) * 43758.5, v = Math.sin(i * 47.3) * 24634.6;
    return ball(0.11, ['#ffffff', '#ffd23f', '#ff7bb0'][i % 3], { at: [(u - Math.floor(u)) * 19 - 9.5, 0.02, (v - Math.floor(v)) * 19 - 9.5], size: [1, 0.4, 1] }, 8);
  });
  return model([...tiles, ...blankets, ...flowers], 0);
}

export function meadowIsland() {       // the floating park the snack hunt happens on
  const fence = range(11).flatMap((i) => {
    const t = -10.5 + i * 2.1;
    return [[t, -10.55], [t, 10.55], [-10.55, t], [10.55, t]].flatMap(([x, z]) => [
      block(0.24, 0.62, 0.24, 0.08, '#fff0c9', { at: [x, 0.31, z] }, 1),
      ball(0.17, '#ff8a5c', { at: [x, 0.68, z] }, 8),
    ]);
  });
  const rails = [-10.55, 10.55].flatMap((k) => [
    block(21, 0.1, 0.1, 0.03, '#f7e2b5', { at: [0, 0.42, k] }, 1),
    block(0.1, 0.1, 21, 0.03, '#f7e2b5', { at: [k, 0.42, 0] }, 1),
  ]);
  return model([
    block(23.4, 0.7, 23.4, 0.3, '#7edb52', { at: [0, -0.36, 0] }),
    block(22.8, 1.3, 22.8, 0.4, '#c07b4f', { at: [0, -1.2, 0] }),
    pyramid(14.6, 8, '#a8663f', { at: [0, -5.8, 0], rot: [PI, PI / 4, 0] }),
    ...fence, ...rails,
    ...[-11.1, -6, 0, 6, 11.1].flatMap((x, i) => treeParts(i % 2 ? '#ff8fc2' : '#3fc45a', x, 0, -11.2, 1.15)),
    ...SIDES.flatMap((k) => [-6, -1, 4].flatMap((z, i) => treeParts(i === 1 ? '#2fae6a' : '#3fc45a', k * 11.15, 0, z, 0.8))),
    ...[-11, -7, -2, 3, 8, 11].map((x, i) => ball(0.42, i % 2 ? '#2fae6a' : '#3fc45a', { at: [x, 0.2, 11.15], size: [1.2, 0.8, 0.9] }, 10)),
  ], 0.07);
}
