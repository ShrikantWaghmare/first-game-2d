// EDIT BEFORE RELEASE (see README). The release check fails while TEST_ADS is true.
export const CONFIG = {
  TEST_ADS: true,
  AD_UNITS: {            // your real AdMob ad unit IDs
    banner: '',
    interstitial: '',
    rewarded: '',
  },
  PRIVACY_URL: 'https://shrikantwaghmare.github.io/privacy-policy.html',  // page must be live before upload
};

// Google's official sample ad units (safe to click while testing).
export const TEST_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
};
