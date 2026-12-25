// The six playable characters. All original designs, about 1.5 units tall, feet at y = 0, facing +z.
import * as THREE from 'three';
import { INK, ball, block, tube, cone, ring, line, model, place, paint, glow } from './kit.js';

const PI = Math.PI;
const SIDES = [-1, 1];
const DARK = '#24123f';

// height of an ellipsoid's front surface, so mouths and cheeks sit on the skin
const front = (c, r, x, y) => c[2] + r[2] * Math.sqrt(Math.max(0, 1 - ((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2));

function eyes(x, z, r, s) {
  return SIDES.flatMap((k) => [
    ball(r, '#ffffff', { at: [k * x, 0, z], size: [1, 1.18, 0.62] }, s),
    ball(r * 0.64, DARK, { at: [k * x * 0.95, -r * 0.05, z + r * 0.45], size: [1, 1.15, 0.55] }, s),
    ball(r * 0.23, '#ffffff', { at: [k * x * 0.95 + r * 0.2, r * 0.32, z + r * 0.78] }, 8),
  ]);
}

// s = sphere detail, q = rounded box detail
const SPECS = [
  function pip(s, q) {
    const c = [0, 0.78, 0], rad = [0.62, 0.66, 0.59];
    return {
      body: [
        ball(0.62, '#ffd23f', { at: c, size: [1, 1.06, 0.95] }, s),
        ball(0.46, '#ffec94', { at: [0, 0.6, 0.2], size: [0.95, 0.85, 0.9] }, s),
        cone(0.17, 0.3, '#ff8f1f', { at: [0, 0.84, 0.68], rot: [PI / 2, 0, 0], size: [1.2, 1, 0.75] }),
        ...SIDES.map((k) => ball(0.09, '#ff8a9c', { at: [k * 0.39, 0.82, front(c, rad, 0.39, 0.82) - 0.02], size: [1, 0.7, 0.5] }, 10)),
        cone(0.08, 0.34, '#ffad1f', { at: [0, 1.52, 0] }),
        ...SIDES.map((k) => cone(0.07, 0.26, '#ffad1f', { at: [k * 0.11, 1.46, 0], rot: [0, 0, -k * 0.6] })),
        cone(0.18, 0.34, '#ffad1f', { at: [0, 0.66, -0.62], rot: [-PI / 2 - 0.5, 0, 0], size: [1.3, 1, 0.6] }),
      ],
      eyes: eyes(0.22, 0.48, 0.17, s), eyeY: 1.05,
      hand: () => [ball(0.21, '#ffbe2b', { size: [0.45, 1, 0.85] }, s)], handAt: [0.63, 0.74, 0],
      foot: () => [block(0.26, 0.13, 0.38, 0.06, '#ff8f1f', {}, q)], footAt: [0.24, 0.07, 0.12],
    };
  },
  function mochi(s, q) {
    const c = [0, 0.78, 0], rad = [0.63, 0.63, 0.58];
    const tail = [[0, 0.42, -0.55], [0.14, 0.5, -0.74], [0.27, 0.66, -0.78], [0.34, 0.84, -0.76]];
    return {
      body: [
        ball(0.62, '#ffb7c9', { at: c, size: [1.02, 1.02, 0.94] }, s),
        ball(0.44, '#fff2f6', { at: [0, 0.55, 0.22], size: [0.95, 0.8, 0.9] }, s),
        ...SIDES.map((k) => cone(0.23, 0.44, '#ffb7c9', { at: [k * 0.37, 1.37, 0], rot: [0, 0, -k * 0.45] })),
        ...SIDES.map((k) => cone(0.12, 0.28, '#ff6f91', { at: [k * 0.365, 1.36, 0.11], rot: [0, 0, -k * 0.45], size: [1, 1, 0.6] })),
        ...SIDES.map((k) => ball(0.13, '#ffffff', { at: [k * 0.1, 0.8, 0.52], size: [1.1, 0.82, 0.75] }, s)),
        ball(0.06, '#ff4f7b', { at: [0, 0.88, 0.63], size: [1.2, 0.85, 1] }, 10),
        ...SIDES.flatMap((k) => [-1, 1].map((j) => block(0.3, 0.025, 0.025, 0.012, INK, { at: [k * 0.47, 0.82 + j * 0.055, 0.45], rot: [0, k * 0.55, k * j * 0.14] }, 1))),
        ball(0.2, '#ff9a4a', { at: [0.24, 1.13, 0.1], size: [1, 0.85, 1] }, s),
        ...tail.map((p, i) => ball(0.13 - i * 0.008, i === 3 ? '#ff9a4a' : '#ffb7c9', { at: p }, 12)),
      ],
      eyes: eyes(0.23, 0.47, 0.155, s), eyeY: 1.05,
      hand: () => [ball(0.14, '#ffd6e0', {}, s)], handAt: [0.62, 0.6, 0.12],
      foot: () => [ball(0.17, '#ffffff', { size: [1, 0.62, 1.3] }, s)], footAt: [0.25, 0.1, 0.12],
    };
  },
  function bolt(s, q) {
    return {
      body: [
        block(1.08, 1.04, 0.9, 0.28, '#4cc9f0', { at: [0, 0.8, 0] }, q),
        block(0.88, 0.46, 0.16, 0.08, '#182a55', { at: [0, 0.99, 0.41] }, q),
        block(0.46, 0.22, 0.1, 0.04, '#eefaff', { at: [0, 0.51, 0.43] }, q),
        ...['#ff5c6a', '#5ee06a', '#ffd23f'].map((color, i) => ball(0.048, color, { at: [(i - 1) * 0.13, 0.51, 0.49] }, 8)),
        ...SIDES.map((k) => tube(0.14, 0.14, 0.12, '#ffd23f', { at: [k * 0.56, 0.99, 0], rot: [0, 0, PI / 2] })),
        tube(0.035, 0.035, 0.32, '#c9d6e8', { at: [0, 1.46, 0] }, 8),
        ball(0.11, '#ff4f5e', { at: [0, 1.65, 0] }, 12),
        block(0.62, 0.56, 0.22, 0.09, '#2b6fd4', { at: [0, 0.74, -0.5] }, q),
      ],
      eyes: SIDES.map((k) => block(0.16, 0.22, 0.06, 0.075, '#7df9ff', { at: [k * 0.21, 0, 0.5] }, q)), eyeY: 1.0, glowEyes: true,
      hand: () => [ball(0.15, '#dbe6f5', {}, s)], handAt: [0.67, 0.62, 0.05],
      foot: () => [block(0.32, 0.2, 0.44, 0.08, '#2b3a67', {}, q)], footAt: [0.27, 0.11, 0.07],
    };
  },
  function fern(s, q) {
    const c = [0, 0.7, 0], rad = [0.68, 0.61, 0.59];
    const belly = [0, 0.52, 0.22], brad = [0.48, 0.37, 0.39];
    const mouth = [-0.26, -0.15, 0, 0.15, 0.26].map((x) => {
      const y = 0.96 - 0.14 * (1 - (x / 0.26) ** 2);
      return [x, y, Math.max(front(c, rad, x, y), front(belly, brad, x, y)) + 0.012];
    });
    return {
      body: [
        ball(0.62, '#5ed15e', { at: c, size: [1.1, 0.98, 0.95] }, s),
        ball(0.46, '#e8ffc4', { at: belly, size: [1.05, 0.8, 0.85] }, s),
        ...SIDES.map((k) => ball(0.27, '#5ed15e', { at: [k * 0.3, 1.21, 0.14] }, s)),
        line(mouth, 0.03, INK),
        ...SIDES.map((k) => ball(0.1, '#ff8a9c', { at: [k * 0.45, 0.9, front(c, rad, 0.45, 0.9) - 0.02], size: [1, 0.65, 0.5] }, 10)),
      ],
      eyes: eyes(0.3, 0.35, 0.165, s), eyeY: 1.27,
      hand: () => [ball(0.14, '#3fb54a', {}, s)], handAt: [0.69, 0.55, 0.16],
      foot: () => [ball(0.2, '#3fb54a', { size: [1.15, 0.48, 1.4] }, s)], footAt: [0.34, 0.09, 0.2],
    };
  },
  function ember(s, q) {
    const tail = [[0, 0.45, -0.56, 0.17], [0.2, 0.58, -0.74, 0.23], [0.38, 0.82, -0.8, 0.27], [0.48, 1.1, -0.76, 0.2]];
    return {
      body: [
        ball(0.6, '#ff7a30', { at: [0, 0.76, 0], size: [1, 1.05, 0.93] }, s),
        ball(0.42, '#fff2df', { at: [0, 0.55, 0.22], size: [0.9, 0.85, 0.9] }, s),
        ball(0.24, '#fff2df', { at: [0, 0.8, 0.46], size: [1.3, 0.72, 0.95] }, s),
        ball(0.08, DARK, { at: [0, 0.88, 0.68], size: [1.2, 0.9, 1] }, 10),
        ...SIDES.map((k) => cone(0.24, 0.5, '#ff7a30', { at: [k * 0.36, 1.38, 0], rot: [0, 0, -k * 0.4] })),
        ...SIDES.map((k) => cone(0.112, 0.23, '#5a2a1a', { at: [k * 0.415, 1.51, 0], rot: [0, 0, -k * 0.4] })),
        ...SIDES.map((k) => cone(0.12, 0.3, '#fff2df', { at: [k * 0.345, 1.33, 0.11], rot: [0, 0, -k * 0.4], size: [1, 1, 0.55] })),
        ...tail.map(([x, y, z, r], i) => ball(r, i === 3 ? '#fff2df' : '#ff7a30', { at: [x, y, z] }, 12)),
      ],
      eyes: eyes(0.22, 0.46, 0.145, s), eyeY: 1.07,
      hand: () => [ball(0.13, '#5a2a1a', {}, s)], handAt: [0.61, 0.6, 0.15],
      foot: () => [ball(0.17, '#5a2a1a', { size: [1, 0.62, 1.3] }, s)], footAt: [0.24, 0.1, 0.12],
    };
  },
  function waddle(s, q) {
    return {
      body: [
        ball(0.6, '#4459b8', { at: [0, 0.8, 0], size: [1, 1.14, 0.93] }, s),
        ball(0.5, '#ffffff', { at: [0, 0.66, 0.14], size: [0.9, 1, 0.9] }, s),
        ...SIDES.map((k) => ball(0.22, '#ffffff', { at: [k * 0.17, 1.09, 0.34], size: [1, 1.05, 0.76] }, s)),
        cone(0.14, 0.28, '#ff9a1f', { at: [0, 0.95, 0.62], rot: [PI / 2, 0, 0], size: [1.35, 1, 0.7] }),
        ring(0.52, 0.09, '#ff4f5e', { at: [0, 0.75, 0], rot: [PI / 2, 0, 0], size: [1.14, 1.07, 1] }),
        block(0.19, 0.38, 0.09, 0.04, '#ff4f5e', { at: [0.26, 0.55, 0.61], rot: [0, 0, 0.18] }, q),
        cone(0.075, 0.25, '#4459b8', { at: [0.02, 1.53, 0], rot: [0, 0, -0.55] }),
      ],
      eyes: eyes(0.19, 0.47, 0.13, s), eyeY: 1.14,
      hand: () => [ball(0.23, '#4459b8', { size: [0.42, 1.1, 0.75], rot: [0, 0, 0] }, s)], handAt: [0.63, 0.72, 0],
      foot: () => [block(0.3, 0.11, 0.4, 0.05, '#ff9a1f', {}, q)], footAt: [0.23, 0.06, 0.15],
    };
  },
];

export const HERO_COUNT = SPECS.length;

export function makeHero(index, outline = 0.045) {
  const spec = SPECS[index](20, 3);
  const root = new THREE.Group(), inner = new THREE.Group();
  root.add(inner);
  place(model(spec.body, outline), inner);
  const eyeMesh = place(model(spec.eyes, 0.022), inner, { mat: spec.glowEyes ? glow : paint, cast: false, at: [0, spec.eyeY, 0] });
  const footModel = model(spec.foot(), outline), handModel = model(spec.hand(), outline);
  const pair = (m, at) => SIDES.map((k) => place(m, inner, { at: [k * at[0], at[1], at[2]] }));
  return {
    root, inner, eyes: eyeMesh, feet: pair(footModel, spec.footAt), hands: pair(handModel, spec.handAt),
    footAt: spec.footAt, handAt: spec.handAt, offset: index * 1.3,
  };
}

// run: 0..1 running legs, air: 0..1 jumping pose, wave: 0..1 raised waving hand, squash: height factor
export function animateHero(h, t, { run = 0, air = 0, wave = 0, squash = 1 } = {}) {
  h.eyes.scale.y = (t + h.offset + 1.5) % 3.1 < 0.12 ? 0.12 : 1;
  const phase = t * 14;
  h.inner.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
  h.feet.forEach((foot, i) => {
    const k = i ? 1 : -1, swing = Math.sin(phase) * k;
    foot.position.z = h.footAt[2] + run * swing * 0.27;
    foot.position.y = h.footAt[1] + run * Math.max(0, Math.cos(phase) * k) * 0.22 + air * 0.07;
    foot.rotation.x = run * -swing * 0.5 + air * 0.45;
  });
  h.hands.forEach((hand, i) => {
    const k = i ? 1 : -1, up = i ? wave : 0;
    hand.position.set(
      k * (h.handAt[0] + air * 0.08 + up * 0.08 + run * 0.1),
      h.handAt[1] + air * 0.3 + up * (0.45 + Math.sin(t * 11) * 0.1),
      h.handAt[2] - run * Math.sin(phase) * k * 0.24,
    );
    hand.rotation.z = -k * (air * 0.9 + up * 1.4 + run * (0.7 + Math.sin(phase * 2) * 0.5)) + (up ? Math.sin(t * 11) * 0.3 : 0);
  });
}

// One merged, lighter model for drawing many followers at once.
export function crowdModel(index) {
  const spec = SPECS[index](9, 1);
  const moved = (parts, x, y, z) => parts.map((p) => p.translate(x, y, z));
  return model([
    ...spec.body,
    ...moved(spec.eyes, 0, spec.eyeY, 0),
    ...SIDES.flatMap((k) => moved(spec.foot(), k * spec.footAt[0], spec.footAt[1], spec.footAt[2])),
    ...SIDES.flatMap((k) => moved(spec.hand(), k * spec.handAt[0], spec.handAt[1], spec.handAt[2])),
  ], 0.055);
}
