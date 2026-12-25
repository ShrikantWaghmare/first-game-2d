// One interface over the three game modes.
import { createHop, stepHop, reviveHop, steer as steerHop } from './hop.js';
import { createRush, stepRush, move, reviveRush } from './rush.js';
import { createCrowd, stepCrowd, steer, reviveCrowd, progress } from './crowd.js';
import { REVIVE_MIN_SCORE } from './rules.js';

const seed = () => (Math.random() * 2 ** 32) >>> 0;

export const MODES = {
  hop: {
    hint: 'Drag left or right. Bounce as high as you can!',
    create: () => createHop(seed()), step: stepHop, revive: reviveHop,
    press: () => {},
    drag: (g, dx) => steerHop(g, dx * 10),
    canRevive: (g) => g.score >= REVIVE_MIN_SCORE,
  },
  rush: {
    hint: 'Tap left or right to change lane',
    create: () => createRush(seed()), step: stepRush, revive: reviveRush,
    press: (g, x) => move(g, x < 0.5 ? -1 : 1),
    canRevive: (g) => g.score >= REVIVE_MIN_SCORE,
  },
  crowd: {
    hint: 'Drag to steer. Pick the best gates!',
    create: (save) => createCrowd(save.level), step: stepCrowd, revive: reviveCrowd,
    press: () => {},
    drag: (g, dx) => steer(g, dx * 9),
    canRevive: (g) => progress(g) > 0.3,
  },
};
