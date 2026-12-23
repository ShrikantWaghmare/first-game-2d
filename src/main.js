import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { AdMob, RewardAdPluginEvents, InterstitialAdPluginEvents, BannerAdPluginEvents } from '@capacitor-community/admob';
import { createGame, step, flip, revive, speedFor, STEP, R, TRACK, BALL_R, SPIKE_HALF, SPIKE_H, HORIZON, TAU } from './core.js';
import { SKINS, REVIVE_MIN_SCORE, interstitialDue, giftFor, dayNumber, pickSkin, loadSave, storeSave } from './rules.js';
import { createAds } from './ads.js';
import { createWebAds } from './webads.js';
import { createAudio } from './audio.js';
import { CONFIG, TEST_UNITS } from './config.js';

const native = Capacitor.isNativePlatform();
const $ = (sel) => document.querySelector(sel);
const save = loadSave();
const audio = createAudio();
audio.enabled = save.sound;

let screen = 'home', game = createGame(1), runId = 0;
let started = false, finalized = false, rewardedThisRun = false, doubled = false;
let busy = false, adHold = false, hidden = false;
let bestAtStart = 0;
let gamesSinceAd = 0, lastAdAt = Date.now();
let lockLeft = 0, countLeft = 0, dieLeft = 0, shake = 0, acc = 0, last = 0, clock = 0;
let particles = [], texts = [], trail = [];

const hooks = {
  adStart() { adHold = true; pause(); audio.hold(true); },
  adEnd() { adHold = false; audio.hold(hidden); last = 0; },
  bannerHeight(h) { document.documentElement.style.setProperty('--banner', `${h}px`); },
};
const ads = native
  ? createAds({
    AdMob, hooks, testing: CONFIG.TEST_ADS,
    units: CONFIG.TEST_ADS ? TEST_UNITS : CONFIG.AD_UNITS,
    events: { reward: RewardAdPluginEvents, inter: InterstitialAdPluginEvents, banner: BannerAdPluginEvents },
  })
  : createWebAds({ hooks });

// ---------- screens ----------
function updateBanner() { ads.setBanner(screen === 'home' || (screen === 'over' && lockLeft <= 0)); }

function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  lockLeft = name === 'over' || name === 'revive' ? 0.7 : 0;   // stops frantic taps hitting ad buttons
  document.querySelectorAll('[data-lock]').forEach((b) => { b.disabled = lockLeft > 0; });
  updateBanner();
  refresh();
}

function refresh() {
  document.querySelectorAll('[data-gems]').forEach((e) => { e.textContent = save.gems; });
  document.querySelectorAll('[data-best]').forEach((e) => { e.textContent = save.best; });
  const gift = giftFor(save);
  $('#gift').style.visibility = gift.available ? 'visible' : 'hidden';
  $('#gift').textContent = `Daily gift +${gift.amount} \u25C6`;
  $('#sound').textContent = `Sound: ${save.sound ? 'On' : 'Off'}`;
  $('#vibe').textContent = `Vibration: ${save.vibe ? 'On' : 'Off'}`;
  $('#privacy').hidden = !ads.privacyRequired();
  $('#policy').hidden = !CONFIG.PRIVACY_URL;
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

function buzz(strong) {
  if (!save.vibe) return;
  if (native) Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
  else if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(strong ? 60 : 8);
}

// ---------- run flow ----------
function newRun() {
  runId += 1;
  game = createGame((Math.random() * 2 ** 32) >>> 0);
  started = finalized = rewardedThisRun = doubled = false;
  bestAtStart = save.best;
  particles = []; texts = []; trail = []; acc = 0; shake = 0;
  $('#readyText').textContent = 'Tap to start';
  show('ready');
}

function bankRun() {
  if (finalized) return false;
  finalized = true;
  save.games += 1;
  gamesSinceAd += 1;
  save.gems += game.gems;
  const isBest = game.score > bestAtStart;
  save.best = Math.max(save.best, game.score);
  storeSave(save);
  return isBest;
}

function finishRun() {
  const isBest = bankRun();
  $('#overTitle').textContent = isBest ? 'New best!' : 'Game over';
  $('#overScore').textContent = game.score;
  $('#runGems').textContent = `+${game.gems}`;
  if (isBest) audio.best();
  show('over');
}

function goHome() {
  if (started) bankRun();
  runId += 1;
  game = createGame(1);
  started = false;
  particles = []; texts = []; trail = []; shake = 0;
  show('home');
}

function tapField() {
  audio.unlock();
  if (screen === 'ready') { started = true; acc = 0; show('playing'); }
  else if (screen === 'playing') { flip(game); drain(); }
}

function pause() { if (screen === 'playing') show('paused'); }

function pauseOrLeave() {
  if (screen === 'playing' || (screen === 'ready' && started)) show('paused');
  else if (screen === 'ready') goHome();
}

function resume() {
  if (screen !== 'paused') return;
  $('#readyText').textContent = 'Tap to resume';
  show('ready');
}

async function watchRevive() {
  if (busy || screen !== 'revive' || lockLeft > 0) return;
  busy = true;
  const id = runId;
  show('ad');
  const res = await ads.showRewarded();
  busy = false;
  if (res.shown) lastAdAt = Date.now();
  if (id !== runId) return;
  if (res.earned && revive(game)) {
    rewardedThisRun = true;
    trail = []; acc = 0;
    $('#readyText').textContent = 'Tap to continue';
    show('ready');
  } else {
    toast(res.shown ? 'Ad not completed' : 'Ad not available');
    finishRun();
  }
}

async function doubleGems() {
  if (busy || screen !== 'over' || lockLeft > 0 || doubled || !game.gems) return;
  busy = true;
  const id = runId;
  show('ad');
  const res = await ads.showRewarded();
  busy = false;
  if (res.shown) lastAdAt = Date.now();
  if (res.earned) {
    doubled = true;
    rewardedThisRun = true;
    save.gems += game.gems;
    storeSave(save);
  }
  if (id !== runId) return;
  if (res.earned) $('#runGems').textContent = `+${game.gems * 2}`;
  else toast(res.shown ? 'Ad not completed' : 'Ad not available');
  show('over');
}

async function leaveOver(next) {
  if (busy || screen !== 'over' || lockLeft > 0) return;
  busy = true;
  const due = interstitialDue({ totalGames: save.games, gamesSinceAd, msSinceAd: Date.now() - lastAdAt, rewardedThisRun });
  if (due) {
    show('ad');
    const res = await ads.showInterstitial();
    if (res.shown) { gamesSinceAd = 0; lastAdAt = Date.now(); }
  }
  busy = false;
  next();
}

function back() {
  if (screen === 'playing' || screen === 'ready') pauseOrLeave();
  else if (screen === 'revive') finishRun();
  else if (screen === 'over') leaveOver(goHome);
  else if (screen === 'paused' || screen === 'skins' || screen === 'settings') goHome();
  else if (screen === 'home' && native) App.exitApp();
}

// ---------- events from the simulation ----------
const point = (angle, radius) => [Math.cos(angle) * radius, Math.sin(angle) * radius];

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = speed * (0.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, color });
  }
}

function drain() {
  const events = game.events.splice(0);
  for (const e of events) {
    const [x, y] = point(game.theta, R + game.pos * TRACK);
    if (e.type === 'flip') { audio.flip(); buzz(false); }
    else if (e.type === 'pass') audio.pass(game.passed);
    else if (e.type === 'close') { audio.close(); texts.push({ t: 'CLOSE! +3', life: 0.9 }); }
    else if (e.type === 'gem') { audio.gem(); burst(x, y, '#7df9ff', 8, 70); }
    else if (e.type === 'die') {
      audio.die(); buzz(true);
      burst(x, y, SKINS[save.skin].color, 30, 160);
      shake = 0.35; dieLeft = 0.7;
      if (game.score > save.best) { save.best = game.score; storeSave(save); }   // survive an app kill
      show('dying');
    }
  }
}

// ---------- drawing ----------
const canvas = $('#game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, S = 1;
const THEMES = [
  { bg: '#151a3d', ring: '#5668c9', spike: '#ff4d6d' },
  { bg: '#062f2f', ring: '#2aa39a', spike: '#ffb000' },
  { bg: '#33113a', ring: '#a34fb5', spike: '#ffe14d' },
  { bg: '#3a1a0c', ring: '#c96a36', spike: '#6ee7ff' },
];

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  S = Math.min(W / 360, H / 540);
}

function dot(x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}

function draw(dt) {
  const theme = THEMES[Math.floor(game.passed / 10) % THEMES.length];
  const color = SKINS[save.skin].color;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  const jx = shake > 0 ? (Math.random() - 0.5) * shake * 30 : 0;
  const jy = shake > 0 ? (Math.random() - 0.5) * shake * 30 : 0;
  let cy = H * 0.5, scale = S, showRing = true;
  if (screen === 'home') {          // fit the menu ring into the gap between title and buttons
    const top = $('#home header').getBoundingClientRect().bottom;
    const free = $('#gift').getBoundingClientRect().top - top - 24;
    showRing = free > 90;
    cy = top + 12 + free / 2;
    scale = Math.min(S, free / (2 * (R + TRACK + BALL_R)));
  }
  if (!showRing) { ctx.restore(); return; }
  ctx.translate(W / 2 + jx, cy + jy);
  ctx.scale(scale, scale);

  ctx.strokeStyle = theme.ring;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();

  const inRun = screen !== 'home' && screen !== 'skins' && screen !== 'settings';
  if (inRun && (screen === 'ready' || screen === 'playing' || screen === 'dying' || screen === 'paused')) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 64px system-ui,Roboto,sans-serif';
    ctx.fillText(String(game.score), 0, 0);
    ctx.font = '700 18px system-ui,Roboto,sans-serif';
    ctx.fillStyle = '#7df9ff';
    ctx.fillText(`\u25C6 ${game.gems}`, 0, 46);
    for (const s of game.spikes) {
      const ahead = s.a - game.theta;
      const grow = Math.max(0, Math.min(1, (HORIZON - ahead) / 0.35));
      ctx.globalAlpha = ahead < 0 ? Math.max(0, 1 + ahead / 0.7) : 1;
      const half = SPIKE_HALF / R;
      const p1 = point(s.a - half, R + s.side * 2);
      const p2 = point(s.a + half, R + s.side * 2);
      const tip = point(s.a, R + s.side * (3 + SPIKE_H * grow));
      ctx.fillStyle = theme.spike;
      ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...tip); ctx.lineTo(...p2); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const m of game.gemList) {
      const [x, y] = point(m.a, R + m.side * TRACK);
      ctx.fillStyle = '#7df9ff';
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill();
    }
  }

  // ball (idles around the ring on menus)
  const angle = inRun ? game.theta : -Math.PI / 2 + clock * 1.4;
  const pos = inRun ? game.pos : 1;
  if (screen !== 'dying' && screen !== 'revive' && screen !== 'over') {
    if (screen === 'playing' || !inRun) { trail.push({ angle, pos }); if (trail.length > 16) trail.shift(); }
    trail.forEach((t, i) => dot(...point(t.angle, R + t.pos * TRACK), BALL_R * (i / 18), color, i / 50));
    const blink = game.invuln > 0 && Math.floor(game.invuln * 10) % 2 === 0;
    dot(...point(angle, R + pos * TRACK), BALL_R, color, blink ? 0.35 : 1);
  }

  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    dot(p.x, p.y, 3.5, p.color, Math.max(0, p.life / 0.7));
  }
  particles = particles.filter((p) => p.life > 0);
  for (const t of texts) {
    t.life -= dt;
    ctx.globalAlpha = Math.max(0, t.life / 0.9);
    ctx.fillStyle = '#ffe14d';
    ctx.textAlign = 'center';
    ctx.font = '900 26px system-ui,Roboto,sans-serif';
    ctx.fillText(t.t, 0, -50 - (0.9 - t.life) * 30);
    ctx.globalAlpha = 1;
  }
  texts = texts.filter((t) => t.life > 0);
  ctx.restore();
}

// ---------- main loop ----------
function tick(dt) {
  clock += dt;
  shake = Math.max(0, shake - dt);
  if (lockLeft > 0) {
    lockLeft -= dt;
    if (lockLeft <= 0) {
      document.querySelectorAll('[data-lock]').forEach((b) => { b.disabled = false; });
      updateBanner();
    }
  }
  if (screen === 'playing') {
    acc += dt;
    while (acc >= STEP && screen === 'playing') { step(game); acc -= STEP; drain(); }
  } else if (screen === 'dying') {
    dieLeft -= dt;
    if (dieLeft <= 0) {
      if (!game.revived && game.score >= REVIVE_MIN_SCORE && ads.rewardedReady()) {
        countLeft = 5; $('#count').textContent = '5'; show('revive');
      } else finishRun();
    }
  } else if (screen === 'revive') {
    countLeft -= dt;
    $('#count').textContent = String(Math.max(0, Math.ceil(countLeft)));
    if (countLeft <= 0) finishRun();
  } else if (screen === 'over') {
    $('#double').style.visibility = !doubled && game.gems > 0 && ads.rewardedReady() ? 'visible' : 'hidden';
  }
}

function frame(ts) {
  const dt = last && !hidden ? Math.min(0.1, Math.max(0, (ts - last) / 1000)) : 0;
  last = ts;
  tick(dt);
  draw(screen === 'paused' ? 0 : dt);
  requestAnimationFrame(frame);
}

// ---------- input ----------
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); tapField(); });
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' && (screen === 'ready' || screen === 'playing')) { e.preventDefault(); tapField(); }
  else if (e.code === 'Escape') back();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

const click = (sel, fn) => document.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => { audio.unlock(); el.blur(); fn(); }));
click('#play', () => { if (screen === 'home' && !busy) newRun(); });
click('#pause', pauseOrLeave);
click('#resume', resume);
click('#quit', () => { if (screen === 'paused') goHome(); });
click('#watch', watchRevive);
click('#skip', () => { if (screen === 'revive' && lockLeft <= 0) finishRun(); });
click('#double', doubleGems);
click('#again', () => leaveOver(newRun));
click('#toHome', () => leaveOver(goHome));
click('.back', goHome);
click('#openSkins', () => { renderSkins(); show('skins'); });
click('#openSettings', () => show('settings'));
click('#gift', () => {
  const gift = giftFor(save);
  if (!gift.available) return;
  save.gems += gift.amount; save.streak = gift.streak; save.giftDay = dayNumber();
  storeSave(save); audio.gem(); toast(`Day ${gift.streak}: +${gift.amount} gems`); refresh();
});
click('#sound', () => { save.sound = !save.sound; audio.enabled = save.sound; storeSave(save); refresh(); });
click('#vibe', () => { save.vibe = !save.vibe; storeSave(save); buzz(false); refresh(); });
click('#privacy', () => ads.showPrivacy());
click('#policy', () => window.open(CONFIG.PRIVACY_URL, '_blank'));

function renderSkins() {
  const grid = $('#grid');
  grid.textContent = '';
  SKINS.forEach((skin, i) => {
    const b = document.createElement('button');
    const owned = save.owned.includes(i);
    b.className = save.skin === i ? 'sel' : '';
    b.innerHTML = `<i style="background:${skin.color}"></i>${skin.name}<small>${save.skin === i ? 'Selected' : owned ? 'Owned' : `\u25C6 ${skin.cost}`}</small>`;
    b.onclick = () => {
      if (pickSkin(save, i)) { storeSave(save); renderSkins(); refresh(); }
      else toast(`Need ${skin.cost - save.gems} more gems`);
    };
    grid.appendChild(b);
  });
}

// ---------- lifecycle ----------
function setHidden(v) {
  hidden = v;
  last = 0;
  if (v) pause();
  audio.hold(v || adHold);
}
document.addEventListener('visibilitychange', () => setHidden(document.visibilityState === 'hidden'));
window.addEventListener('resize', resize);
if (native) {
  App.addListener('backButton', back);
  App.addListener('appStateChange', ({ isActive }) => setHidden(!isActive));
}

resize();
show('home');
requestAnimationFrame(frame);
ads.init().then(() => { updateBanner(); refresh(); });

if (!native) window.__loopflip = { get screen() { return screen; }, get game() { return game; }, save, back, speedFor };
