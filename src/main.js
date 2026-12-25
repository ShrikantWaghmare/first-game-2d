import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { AdMob, RewardAdPluginEvents, InterstitialAdPluginEvents, BannerAdPluginEvents } from '@capacitor-community/admob';
import { MODES } from './modes.js';
import { progress } from './crowd.js';
import { SKINS, interstitialDue, giftFor, dayNumber, pickSkin, loadSave, storeSave } from './rules.js';
import { createAds } from './ads.js';
import { createWebAds } from './webads.js';
import { createAudio } from './audio.js';
import { createView } from './view3d.js';
import { CONFIG, TEST_UNITS } from './config.js';

const STEP = 1 / 120;
const native = Capacitor.isNativePlatform();
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const save = loadSave();
const audio = createAudio();
audio.enabled = save.sound;

let screen = 'home', game = MODES[save.mode].create(save), runId = 0;
let started = false, finalized = false, rewardedThisRun = false, doubled = false;
let busy = false, adHold = false, hidden = false;
let bestAtStart = 0, gamesSinceAd = 0, lastAdAt = Date.now();
let lockLeft = 0, countLeft = 0, dieLeft = 0, acc = 0, last = 0;
let dragId = null, lastX = 0;

let view = null;
try { view = createView($('#game')); } catch { document.body.classList.add('no3d'); }
const mode = () => MODES[save.mode];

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
  $$('[data-lock]').forEach((b) => { b.disabled = lockLeft > 0; });
  updateBanner();
  refresh();
}

function refresh() {
  document.body.dataset.mode = save.mode;
  $$('[data-gems]').forEach((e) => { e.textContent = save.gems; });
  $('[data-stat=hop]').textContent = `Best ${save.bestHop}`;
  $('[data-stat=rush]').textContent = `Best ${save.bestRush}`;
  $('[data-stat=crowd]').textContent = `Level ${save.level}`;
  $$('.mode').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === save.mode)));
  const gift = giftFor(save);
  $('#gift').style.visibility = gift.available ? 'visible' : 'hidden';
  $('#gift').textContent = `\u{1F381} +${gift.amount} \u25C6`;
  $('#sound').textContent = `Sound: ${save.sound ? 'On' : 'Off'}`;
  $('#vibe').textContent = `Vibration: ${save.vibe ? 'On' : 'Off'}`;
  $('#privacy').hidden = !ads.privacyRequired();
  $('#policy').hidden = !CONFIG.PRIVACY_URL;
  if (view) $('#heroPic').src = view.thumbnail(save.skin);
}

const bestFor = (key) => (key === 'rush' ? save.bestRush : save.bestHop);

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

function pop(text, kind = '') {
  const el = document.createElement('b');
  el.textContent = text;
  el.className = kind;
  $('#pop').replaceChildren(el);
  el.addEventListener('animationend', () => el.remove());
}

function buzz(strong) {
  if (!save.vibe) return;
  if (native) Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
  else if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(strong ? 60 : 8);
}

// ---------- run flow ----------
function fresh() {
  game = mode().create(save);
  view?.clear();
  $('#pop').replaceChildren();
}

function newRun() {
  runId += 1;
  fresh();
  started = finalized = rewardedThisRun = doubled = false;
  bestAtStart = bestFor(save.mode);
  acc = 0;
  $('#readyText').textContent = save.mode === 'crowd' ? `Level ${game.level}: tap to start` : 'Tap to start';
  $('#readyHint').textContent = mode().hint;
  show('ready');
}

function record() {          // saved as soon as it happens, so an app kill cannot lose it
  if (save.mode === 'hop') save.bestHop = Math.max(save.bestHop, game.score);
  else if (save.mode === 'rush') save.bestRush = Math.max(save.bestRush, game.score);
  else if (game.won) save.level = Math.max(save.level, game.level + 1);
  storeSave(save);
}

function bankRun() {
  if (finalized) return false;
  finalized = true;
  save.games += 1;
  gamesSinceAd += 1;
  save.gems += game.gems;
  const isBest = save.mode !== 'crowd' && game.score > bestAtStart;
  record();
  return isBest;
}

function finishRun() {
  const isBest = bankRun();
  const crowd = save.mode === 'crowd';
  $('#overTitle').textContent = crowd ? (game.won ? `Level ${game.level} complete!` : 'So close!') : isBest ? 'New best!' : 'Game over';
  $('#overScore').textContent = crowd ? (game.won ? `\u2605 ${game.count}` : `${Math.round(progress(game) * 100)}%`) : game.score;
  $('#overSub').textContent = crowd ? (game.won ? `Next: level ${save.level}` : 'Try the level again') : `Best ${bestFor(save.mode)}`;
  $('#again').textContent = crowd && game.won ? 'Next level' : 'Play again';
  $('#runGems').textContent = `+${game.gems}`;
  if (isBest) { audio.best(); view?.confetti(); }
  show('over');
}

function goHome() {
  if (started) bankRun();
  runId += 1;
  started = false;
  fresh();
  show('home');
}

function selectMode(key) {
  if (screen !== 'home' || !MODES[key] || key === save.mode) return;
  save.mode = key;
  storeSave(save);
  fresh();
  refresh();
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
  if (res.earned && mode().revive(game)) {
    rewardedThisRun = true;
    acc = 0;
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
  if (interstitialDue({ totalGames: save.games, gamesSinceAd, msSinceAd: Date.now() - lastAdAt, rewardedThisRun })) {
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
function drain() {
  for (const e of game.events.splice(0)) {
    if (e.type === 'move') { audio.flip(); buzz(false); }
    else if (e.type === 'jump') audio.jump();
    else if (e.type === 'spring') { audio.spring(); buzz(false); view?.punch(); pop('BOING!'); }
    else if (e.type === 'mile') { audio.good(); view?.confetti(); pop(`${e.at} m!`, 'good'); }
    else if (e.type === 'pass') audio.pass(game.passed);
    else if (e.type === 'close') { audio.close(); view?.punch(); pop('CLOSE! +3'); }
    else if (e.type === 'gem') { audio.gem(); view?.burst(0x3ff0ff, 5, 3); }
    else if (e.type === 'heart') { audio.good(); pop('+1 \u2665', 'good'); }
    else if (e.type === 'gate') {
      const text = `${e.diff >= 0 ? '+' : '\u2212'}${Math.abs(e.diff)}`;
      if (e.good) { audio.good(); view?.punch(); view?.burst([0xffffff, 0x3ff0ff], 20, 5); pop(text, 'good'); }
      else { audio.hit(); buzz(true); view?.shake(); pop(text, 'bad'); }
    } else if (e.type === 'hit') {
      audio.hit(); buzz(true); view?.shake(); view?.burst(0xff2f62, 16, 5);
      pop(e.diff ? `\u2212${-e.diff}` : save.mode === 'hop' ? 'Saved!' : 'Ouch!', 'bad');
    } else if (e.type === 'fight') { pop('FIGHT!'); view?.punch(); }
    else if (e.type === 'win') {
      audio.best(); view?.confetti(); pop('YOU WIN!', 'good'); record();
      dieLeft = 1.6; show('dying');
    } else if (e.type === 'die') {
      audio.die(); buzz(true); view?.shake(); view?.burst(SKINS[save.skin].color, 60, 7); record();
      dieLeft = 0.9; show('dying');
    }
  }
}

// ---------- HUD ----------
const hud = { score: '', hearts: '', bar: -1, sky: '' };
function drawHud() {
  const crowd = save.mode === 'crowd';
  // the sky changes the higher you climb
  const high = save.mode === 'hop' && screen !== 'home' && screen !== 'skins' ? game.score : 0;
  const sky = high >= 140 ? 'night' : high >= 60 ? 'sunset' : 'day';
  if (sky !== hud.sky) { hud.sky = sky; document.body.dataset.sky = sky; }
  const score = crowd ? `Level ${game.level}` : String(game.score);
  if (score !== hud.score) { hud.score = score; $('#score').textContent = score; }
  const hearts = crowd ? '' : '\u2665'.repeat(Math.max(0, game.hearts)) + '\u2661'.repeat(Math.max(0, 3 - game.hearts));
  if (hearts !== hud.hearts) { hud.hearts = hearts; $('#hearts').textContent = hearts; }
  if (crowd) {
    const bar = Math.round(progress(game) * 100);
    if (bar !== hud.bar) { hud.bar = bar; $('#progress i').style.width = `${bar}%`; }
    const bubble = $('#bubble');
    bubble.hidden = !view || game.count <= 0 || !(screen === 'ready' || screen === 'playing' || screen === 'paused' || screen === 'dying');
    if (!bubble.hidden) {
      const p = view.project(game.fighting ? -0.3 : 1.5);   // clear of the boss's face
      bubble.textContent = game.count;
      bubble.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    }
  } else $('#bubble').hidden = true;
}

// ---------- main loop ----------
function tick(dt) {
  if (lockLeft > 0) {
    lockLeft -= dt;
    if (lockLeft <= 0) {
      $$('[data-lock]').forEach((b) => { b.disabled = false; });
      updateBanner();
    }
  }
  if (screen === 'playing') {
    acc += dt;
    while (acc >= STEP && screen === 'playing') { mode().step(game, STEP); acc -= STEP; drain(); }
  } else if (screen === 'dying') {
    dieLeft -= dt;
    if (dieLeft <= 0) {
      if (game.dead && !game.revived && mode().canRevive(game) && ads.rewardedReady()) {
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
  view?.render({ mode: save.mode, screen, game, dt: screen === 'paused' ? 0 : dt, skin: save.skin, record: bestAtStart });
  drawHud();
  requestAnimationFrame(frame);
}

// ---------- input ----------
const canvas = $('#game');
function press(x) {
  audio.unlock();
  if (screen === 'ready') { started = true; acc = 0; show('playing'); }
  else if (screen === 'playing') { mode().press(game, x); drain(); }
}
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  dragId = e.pointerId; lastX = e.clientX;
  canvas.setPointerCapture?.(e.pointerId);
  press(e.clientX / window.innerWidth);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragId) return;
  if (screen === 'playing') mode().drag?.(game, (e.clientX - lastX) / window.innerWidth);
  lastX = e.clientX;
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => { if (e.pointerId === dragId) dragId = null; });
window.addEventListener('keydown', (e) => {
  const playable = screen === 'ready' || screen === 'playing';
  if (e.code === 'Escape' && !e.repeat) back();
  if (!playable) return;
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); press(0.75); }
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    const right = e.code === 'ArrowRight';
    if (mode().drag && screen === 'playing') mode().drag(game, right ? 0.06 : -0.06);
    else if (!e.repeat) press(right ? 0.75 : 0.25);
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

const click = (sel, fn) => $$(sel).forEach((el) => el.addEventListener('click', () => { audio.unlock(); el.blur(); fn(el); }));
click('#play', () => { if (screen === 'home' && !busy && view) newRun(); });
click('.mode', (el) => selectMode(el.dataset.mode));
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
    b.innerHTML = `<img alt="" src="${view ? view.thumbnail(i) : ''}"><b>${skin.name}</b><small>${save.skin === i ? '\u2713' : owned ? 'Use' : `\u25C6 ${skin.cost}`}</small>`;
    b.onclick = () => {
      if (pickSkin(save, i)) { audio.unlock(); audio.good(); storeSave(save); renderSkins(); refresh(); view?.confetti(); }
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
const resize = () => view?.resize(window.innerWidth, window.innerHeight);
document.addEventListener('visibilitychange', () => setHidden(document.visibilityState === 'hidden'));
window.addEventListener('resize', resize);
if (native) {
  App.addListener('backButton', back);
  App.addListener('appStateChange', ({ isActive }) => setHidden(!isActive));
}

document.fonts?.load('700 100px Fredoka').catch(() => {});   // gate numbers are drawn on canvas
resize();
show('home');
requestAnimationFrame(frame);
ads.init().then(() => { updateBanner(); refresh(); });

if (!native) window.__loopflip = { get screen() { return screen; }, get game() { return game; }, save, back, picture: (i, size) => view.thumbnail(i, size) };
