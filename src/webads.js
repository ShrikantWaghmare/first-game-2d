// Browser preview only: stand-in ads so every flow can be tried. Never used in the Android app.
export function createWebAds({ hooks, delay = 1500 }) {
  let busy = false;
  const show = (label, rewardable) => new Promise((resolve) => {
    if (busy) { resolve({ shown: false, earned: false }); return; }
    busy = true;
    hooks.adStart();
    const el = document.createElement('div');
    el.className = 'fakead';
    el.innerHTML = `<b>Sample ${label} ad</b><span>Real ads appear in the Android app</span><button disabled>Close</button>`;
    document.body.appendChild(el);
    const btn = el.querySelector('button');
    const t0 = Date.now();
    const timer = setTimeout(() => { btn.disabled = false; btn.textContent = rewardable ? 'Claim reward' : 'Close'; }, delay);
    if (rewardable) {
      const skip = document.createElement('button');
      skip.textContent = 'Skip (no reward)';
      skip.className = 'skip';
      el.appendChild(skip);
      skip.onclick = () => end(false);
    }
    function end(earned) { clearTimeout(timer); el.remove(); busy = false; hooks.adEnd(); resolve({ shown: true, earned }); }
    btn.onclick = () => end(rewardable && Date.now() - t0 >= delay);
  });
  return {
    init: async () => {},
    rewardedReady: () => !busy,
    showRewarded: () => show('rewarded', true),
    showInterstitial: () => show('interstitial', false),
    setBanner: async (v) => {
      document.getElementById('fakebanner').hidden = !v;
      hooks.bannerHeight(v ? 50 : 0);
    },
    privacyRequired: () => false,
    showPrivacy: async () => {},
  };
}
