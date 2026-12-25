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

export function gatePosts() {
  return model([
    ...[-3.3, 0, 3.3].flatMap((x) => [
      tube(0.16, 0.2, 2.5, '#ffffff', { at: [x, 1.25, 0] }, 12),
      ball(0.26, '#ffd23f', { at: [x, 2.66, 0] }, 14),
    ]),
    block(6.6, 0.17, 0.17, 0.07, '#ffd23f', { at: [0, 2.4, 0] }),
  ], 0.05);
}

export function roller() {
  return model([
    tube(0.36, 0.36, 1.6, '#b06a30', { rot: [0, 0, PI / 2] }, 14),
    ...SIDES.map((k) => tube(0.43, 0.43, 0.14, '#7a4322', { at: [k * 0.83, 0, 0], rot: [0, 0, PI / 2] }, 14)),
    ...[-0.46, 0, 0.46].flatMap((x, col) => range(6).map((i) => {
      const a = (i / 6) * PI * 2 + col * 0.5;
      return cone(0.14, 0.36, '#f4f7ff', { at: [x, Math.cos(a) * 0.49, Math.sin(a) * 0.49], rot: [a, 0, 0] }, 8);
    })),
  ], 0.045);
}

export function bossBody() {
  const horn = (k) => cone(0.3, 0.95, '#fff2df', { at: [k * 1.12, 2.86, 0], rot: [0, 0, -k * 0.65] });
  return model([
    ball(1.5, '#8f52dd', { at: [0, 1.55, 0], size: [1.05, 1, 0.95] }, 28),
    ball(1.05, '#d3b0ff', { at: [0, 1.12, 0.6], size: [1, 0.85, 0.76] }, 22),
    ...SIDES.map((k) => ball(0.38, '#ffffff', { at: [k * 0.5, 2.17, 1.17], size: [1, 1, 0.7] }, 18)),
    ...SIDES.map((k) => ball(0.17, '#2a0b33', { at: [k * 0.45, 2.12, 1.4], size: [1, 1, 0.6] }, 12)),
    ...SIDES.map((k) => block(0.82, 0.18, 0.24, 0.08, INK, { at: [k * 0.52, 2.56, 1.24], rot: [0, 0, k * 0.42] })),
    block(1.15, 0.38, 0.22, 0.11, '#4a0f4a', { at: [0, 1.6, 1.34] }),
    ...SIDES.map((k) => cone(0.11, 0.22, '#ffffff', { at: [k * 0.3, 1.69, 1.47], rot: [PI, 0, 0] }, 8)),
    ...SIDES.map((k) => cone(0.09, 0.18, '#ffffff', { at: [k * 0.14, 1.5, 1.47] }, 8)),
    horn(-1), horn(1),
    tube(0.66, 0.56, 0.32, '#ffd23f', { at: [0, 3.08, 0] }, 20),
    ...range(5).flatMap((i) => {
      const a = (i / 5) * PI * 2 + PI / 2, x = Math.cos(a) * 0.54, z = Math.sin(a) * 0.54;
      return [cone(0.17, 0.46, '#ffd23f', { at: [x, 3.45, z] }, 10), ball(0.09, '#ff4f5e', { at: [x, 3.7, z] }, 8)];
    }),
    ...SIDES.map((k) => ball(0.46, '#6c36b0', { at: [k * 0.72, 0.2, 0.45], size: [1, 0.5, 1.3] }, 14)),
  ], 0.08);
}

export function bossArm() {             // right arm, pivot at the shoulder
  return model([
    line([[0, 0, 0], [0.55, -0.15, 0.15], [0.85, -0.75, 0.35]], 0.23, '#8f52dd'),
    ball(0.44, '#8f52dd', { at: [0.9, -0.92, 0.4] }, 16),
    ...[-1, 0, 1].map((i) => cone(0.09, 0.26, '#fff2df', { at: [0.9 + i * 0.2, -1.33, 0.5], rot: [PI, 0, 0] }, 8)),
  ], 0.07);
}

export function castle() {
  return model([
    block(7.4, 2.6, 1.4, 0.2, '#f4e6ff', { at: [0, 1.3, 0] }),
    ...range(7).map((i) => block(0.6, 0.5, 1.4, 0.1, '#f4e6ff', { at: [-2.7 + i * 0.9, 2.8, 0] })),
    ...SIDES.flatMap((k) => [
      tube(1.0, 1.15, 4.4, '#e5ceff', { at: [k * 3.9, 2.2, 0] }, 16),
      cone(1.4, 1.9, '#ff5c8a', { at: [k * 3.9, 5.3, 0] }, 16),
      tube(0.05, 0.05, 0.8, '#eef3ff', { at: [k * 3.9, 6.5, 0] }, 6),
      block(0.7, 0.4, 0.07, 0.03, '#ffd23f', { at: [k * 3.9 + 0.36, 6.66, 0] }),
      block(0.45, 0.8, 0.12, 0.2, '#6c4bb8', { at: [k * 3.9, 3.0, 1.06] }),
    ]),
    block(1.9, 2.0, 0.24, 0.7, '#8a5028', { at: [0, 0.95, 0.66] }),
  ], 0.08);
}
