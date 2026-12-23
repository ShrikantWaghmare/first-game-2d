import test from 'node:test';
import assert from 'node:assert/strict';
import { createAds } from '../src/ads.js';

const events = {
  reward: { Showed: 'rS', Rewarded: 'rR', Dismissed: 'rD', FailedToShow: 'rF' },
  inter: { Showed: 'iS', Dismissed: 'iD', FailedToShow: 'iF' },
  banner: { SizeChanged: 'bS', FailedToLoad: 'bF' },
};
const tick = () => new Promise((r) => setImmediate(r));

function setup({ consent = {}, failLoads = 0, consentThrows = false, testing = true } = {}) {
  const log = [], listeners = {}, timers = new Map();
  let id = 0, fails = failLoads, pending = null, clock = 0;
  const emit = (n, d) => (listeners[n] || []).forEach((f) => f(d));
  const prepare = (name) => async () => { log.push(name); if (fails > 0) { fails--; throw new Error('no fill'); } };
  const AdMob = {
    addListener: async (n, f) => { (listeners[n] ||= []).push(f); },
    requestConsentInfo: async () => {
      if (consentThrows) throw new Error('offline');
      return { status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED', ...consent };
    },
    showConsentForm: async () => { log.push('form'); return { canRequestAds: true, status: 'OBTAINED', privacyOptionsRequirementStatus: 'REQUIRED' }; },
    initialize: async () => { log.push('init'); },
    prepareRewardVideoAd: prepare('loadR'),
    prepareInterstitial: prepare('loadI'),
    showRewardVideoAd: () => new Promise((res, rej) => { pending = { res, rej }; }),
    showInterstitial: async () => {},
    showBanner: async () => { log.push('show'); }, hideBanner: async () => { log.push('hide'); }, resumeBanner: async () => { log.push('resume'); },
  };
  let holds = 0;
  const ads = createAds({
    AdMob, events, units: { banner: 'b', interstitial: 'i', rewarded: 'r' }, testing,
    hooks: { adStart: () => holds++, adEnd: () => holds--, bannerHeight: () => {} },
    setTimer: (fn, ms) => { timers.set(++id, { fn, ms }); return id; },
    clearTimer: (i) => timers.delete(i), now: () => clock,
  });
  const fire = (ms) => [...timers].filter(([, t]) => t.ms === ms).forEach(([i, t]) => { timers.delete(i); t.fn(); });
  return { ads, log, emit, fire, pending: () => pending, holds: () => holds, advance: (ms) => { clock += ms; } };
}

async function ready(opts) { const s = setup(opts); await s.ads.init(); await tick(); return s; }

test('reward is granted only after the ad closes', async () => {
  const s = await ready();
  let done = null;
  s.ads.showRewarded().then((r) => { done = r; });
  await tick();
  s.emit('rS'); s.emit('rR'); s.pending().res({}); await tick();
  assert.equal(done, null, 'still on screen');
  s.emit('rD'); await tick();
  assert.deepEqual(done, { shown: true, earned: true });
  assert.equal(s.holds(), 0);
});

test('closing early gives no reward', async () => {
  const s = await ready();
  const p = s.ads.showRewarded(); await tick();
  s.emit('rS'); s.pending().rej(new Error('cancelled')); await tick(); s.emit('rD');
  assert.deepEqual(await p, { shown: true, earned: false });
  assert.equal(s.holds(), 0);
});

test('failed or missing ad never freezes the game', async () => {
  const s = await ready();
  let p = s.ads.showRewarded(); await tick();
  s.pending().rej(new Error('boom'));
  assert.deepEqual(await p, { shown: false, earned: false });
  await tick();
  p = s.ads.showInterstitial(); await tick();
  s.fire(8000);
  assert.deepEqual(await p, { shown: false, earned: false });
  await tick();
  p = s.ads.showInterstitial(); await tick();
  s.emit('iF');
  assert.deepEqual(await p, { shown: false, earned: false });
  assert.equal(s.holds(), 0);
});

test('only one full-screen ad at a time, then reload', async () => {
  const s = await ready();
  const first = s.ads.showInterstitial();
  assert.equal(s.ads.rewardedReady(), false);
  assert.deepEqual(await s.ads.showRewarded(), { shown: false, earned: false });
  s.emit('iS'); s.emit('iD');
  assert.deepEqual(await first, { shown: true, earned: false });
  await tick();
  assert.equal(s.log.filter((x) => x === 'loadI').length, 2);
});

test('load failure retries', async () => {
  const s = await ready({ failLoads: 2 });
  assert.equal(s.ads.rewardedReady(), false);
  s.fire(5000); await tick();
  assert.equal(s.ads.rewardedReady(), true);
});

test('old ads are refreshed', async () => {
  const s = await ready();
  s.advance(56 * 60000);
  assert.equal(s.ads.rewardedReady(), false);
  await tick();
  assert.equal(s.ads.rewardedReady(), true);
});

test('consent form is shown when required', async () => {
  const s = await ready({ consent: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false } });
  assert.ok(s.log.indexOf('form') < s.log.indexOf('init'));
  assert.equal(s.ads.privacyRequired(), true);
});

test('test builds still get ads if the consent lookup fails', async () => {
  const s = setup({ consentThrows: true });
  await s.ads.init(); await tick();
  assert.equal(s.log.includes('init'), true);
});

test('no ads without consent or network, and no crash', async () => {
  for (const o of [{ consent: { canRequestAds: false } }, { consentThrows: true, testing: false }]) {
    const s = await ready(o);
    await s.ads.setBanner(true);
    assert.equal(s.log.includes('init'), false);
    assert.equal(s.log.includes('show'), false);
    assert.equal(s.ads.rewardedReady(), false);
  }
});

test('banner calls stay in order', async () => {
  const s = await ready();
  s.ads.setBanner(true); await s.ads.setBanner(true);
  await s.ads.setBanner(false);
  await s.ads.setBanner(true);
  assert.deepEqual(s.log.filter((x) => ['show', 'hide', 'resume'].includes(x)), ['show', 'hide', 'resume']);
});
