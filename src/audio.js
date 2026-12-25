// Synthesised sound effects: no asset files, no licensing.
export function createAudio() {
  let ctx = null, on = true, held = false;
  function unlock() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended' && !held) ctx.resume().catch(() => {});
    } catch { ctx = null; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
    if (!ctx || !on || held || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }
  return {
    unlock,
    set enabled(v) { on = v; },
    hold(v) {
      held = v;
      if (!ctx) return;
      (v ? ctx.suspend() : ctx.resume()).catch(() => {});
    },
    flip: () => tone(320, 0.07, 'triangle', 0.12, 160),
    chomp: (tier, combo) => tone(330 - tier * 45 + Math.min(combo, 16) * 22, 0.07 + tier * 0.02, 'triangle', 0.1, 140),
    tick: () => tone(980, 0.05, 'square', 0.06),
    jump: () => tone(260, 0.09, 'sine', 0.1, 260),
    spring: () => { tone(240, 0.3, 'triangle', 0.14, 700); tone(360, 0.3, 'sine', 0.08, 900, 0.05); },
    pass: (n) => tone(440 + (n % 12) * 35, 0.08, 'sine', 0.09),
    gem: () => { tone(880, 0.08, 'square', 0.05); tone(1320, 0.12, 'square', 0.05, 0, 0.06); },
    close: () => { tone(660, 0.1, 'triangle', 0.12); tone(990, 0.16, 'triangle', 0.12, 0, 0.07); },
    die: () => tone(220, 0.45, 'sawtooth', 0.16, -180),
    hit: () => tone(160, 0.22, 'square', 0.1, -90),
    good: () => [620, 830, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, 0, i * 0.05)),
    best: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.09)),
  };
}
