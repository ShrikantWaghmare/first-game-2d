// AdMob wrapper. The plugin is injected so every ad callback order can be unit tested.
export function createAds({ AdMob, events, units, testing, hooks,
  setTimer = setTimeout, clearTimer = clearTimeout, now = () => Date.now() }) {
  let enabled = false, busy = false, initJob = null, lastInit = -Infinity, listening = false;
  let current = null, privacyRequired = false;
  let bannerWanted = false, bannerState = 'none', bannerQueue = Promise.resolve();

  function slot(kind, unit, prepare) {
    let ready = false, loading = false, loadedAt = 0, fails = 0, retry = null;
    const self = {
      kind,
      async load() {
        if (!enabled || !unit || ready || loading) return;
        clearTimer(retry);
        loading = true;
        try {
          await prepare({ adId: unit, isTesting: testing });
          ready = true; loadedAt = now(); fails = 0;
        } catch {
          fails += 1;
          retry = setTimer(() => self.load(), Math.min(60000, 5000 * 2 ** (fails - 1)));
        } finally { loading = false; }
      },
      isReady() {
        if (ready && now() - loadedAt > 55 * 60000) { ready = false; self.load(); } // ads expire after 1 h
        return ready;
      },
      consume() { ready = false; },
    };
    return self;
  }
  const rewarded = slot('rewarded', units.rewarded, (o) => AdMob.prepareRewardVideoAd(o));
  const inter = slot('interstitial', units.interstitial, (o) => AdMob.prepareInterstitial(o));

  async function listen() {
    if (listening) return;
    listening = true;
    const on = (name, s, fn) => AdMob.addListener(name, (data) => {
      if (current && current.slot === s) fn(current, data);
    });
    await on(events.reward.Showed, rewarded, (c) => c.showed());
    await on(events.reward.Rewarded, rewarded, (c) => c.reward());
    await on(events.reward.Dismissed, rewarded, (c) => c.finish(true));
    await on(events.reward.FailedToShow, rewarded, (c) => c.finish(false));
    await on(events.inter.Showed, inter, (c) => c.showed());
    await on(events.inter.Dismissed, inter, (c) => c.finish(true));
    await on(events.inter.FailedToShow, inter, (c) => c.finish(false));
    await AdMob.addListener(events.banner.SizeChanged, (s) => hooks.bannerHeight(bannerState === 'shown' ? Math.max(0, s?.height || 0) : 0));
    await AdMob.addListener(events.banner.FailedToLoad, () => { bannerState = 'none'; hooks.bannerHeight(0); });
  }

  function init() {
    if (enabled) return Promise.resolve();
    if (initJob) return initJob;
    lastInit = now();
    initJob = (async () => {
      await listen();
      let info;
      try {
        info = await AdMob.requestConsentInfo();
        if (info.status === 'REQUIRED' && info.isConsentFormAvailable) {
          hooks.adStart();                       // pauses a run so nobody dies behind the form
          try { info = { ...info, ...(await AdMob.showConsentForm()) }; } finally { hooks.adEnd(); }
        }
      } catch (error) {
        if (!testing) throw error;               // Google's sample app ID may have no consent form
        info = { canRequestAds: true };
      }
      privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
      if (!info.canRequestAds) return;
      await AdMob.initialize({ initializeForTesting: testing, maxAdContentRating: 'Teen' });
      enabled = true;
      rewarded.load();
      inter.load();
      syncBanner();
    })().catch(() => {}).finally(() => { initJob = null; });
    return initJob;
  }

  function syncBanner() {
    bannerQueue = bannerQueue.then(async () => {
      if (!enabled || !units.banner) return;
      if (bannerWanted && bannerState === 'none') {
        bannerState = 'shown';
        await AdMob.showBanner({ adId: units.banner, isTesting: testing, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 });
      } else if (bannerWanted && bannerState === 'hidden') {
        bannerState = 'shown'; await AdMob.resumeBanner();
      } else if (!bannerWanted && bannerState === 'shown') {
        bannerState = 'hidden'; await AdMob.hideBanner(); hooks.bannerHeight(0);
      }
    }).catch(() => { bannerState = 'none'; hooks.bannerHeight(0); });
    return bannerQueue;
  }

  function show(s, call) {
    if (busy || !s.isReady()) return Promise.resolve({ shown: false, earned: false });
    busy = true;
    s.consume();
    hooks.adStart();
    return new Promise((resolve) => {
      let shown = false, earned = false, done = false;
      let timer = null;
      const finish = (wasShown) => {
        if (done) return;
        done = true;
        clearTimer(timer);
        current = null; busy = false;
        hooks.adEnd();
        s.load();
        resolve({ shown: shown || wasShown, earned });
      };
      timer = setTimer(() => finish(false), 8000);        // never appeared
      current = {
        slot: s, finish,
        showed() { shown = true; clearTimer(timer); timer = setTimer(() => finish(true), 180000); },
        reward() { earned = true; },
      };
      Promise.resolve().then(call).then(
        () => { if (s.kind === 'rewarded') earned = true; },  // resolves only once the reward is earned
        () => { if (!earned) finish(false); },
      );
    });
  }

  return {
    init,
    rewardedReady: () => enabled && !busy && rewarded.isReady(),
    showRewarded: () => show(rewarded, () => AdMob.showRewardVideoAd()),
    showInterstitial: () => show(inter, () => AdMob.showInterstitial()),
    setBanner(visible) {
      bannerWanted = visible;
      if (visible && !enabled && now() - lastInit > 30000) init();
      return syncBanner();
    },
    privacyRequired: () => privacyRequired,
    showPrivacy: () => AdMob.showPrivacyOptionsForm().catch(() => {}),
  };
}
