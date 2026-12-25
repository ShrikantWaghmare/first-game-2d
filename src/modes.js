// One interface over the three game modes.
import { createHop, stepHop, reviveHop, steer as steerHop } from './hop.js';
import { createRush, stepRush, move, reviveRush } from './rush.js';
import { createMunch, stepMunch, reviveMunch, setDirection, progress } from './munch.js';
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
  munch: {
    hint: 'Touch and slide to move. Eat, grow, then gobble the giant cake!',
    create: (save) => createMunch(save.level), step: stepMunch, revive: reviveMunch,
    press: () => {},
    stick: setDirection,
    canRevive: (g) => progress(g) > 0.3,
  },
};
