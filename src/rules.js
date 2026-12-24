// Economy, save data and ad-frequency rules (pure, unit tested).
export const SKINS = [
  { name: 'Sunny', color: '#ffb21f', cost: 0 },
  { name: 'Snow', color: '#ffffff', cost: 40 },
  { name: 'Mint', color: '#2ee6a6', cost: 100 },
  { name: 'Coral', color: '#ff5c5c', cost: 200 },
  { name: 'Violet', color: '#a259ff', cost: 350 },
  { name: 'Midnight', color: '#2b2766', cost: 600 },
];
export const REVIVE_MIN_SCORE = 5;
export const INTERSTITIAL = { firstAfterGames: 3, everyGames: 3, minGapMs: 60000 };

export function interstitialDue({ totalGames, gamesSinceAd, msSinceAd, rewardedThisRun }) {
  return !rewardedThisRun && totalGames >= INTERSTITIAL.firstAfterGames &&
    gamesSinceAd >= INTERSTITIAL.everyGames && msSinceAd >= INTERSTITIAL.minGapMs;
}

const int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function sanitize(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const owned = [...new Set([0, ...(Array.isArray(o.owned) ? o.owned : [])])]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < SKINS.length);
  return {
    best: int(o.best), bestRush: int(o.bestRush), level: Math.max(1, int(o.level)),
    mode: ['loop', 'rush', 'crowd'].includes(o.mode) ? o.mode : 'loop', gems: int(o.gems), games: int(o.games), owned,
    skin: owned.includes(o.skin) ? o.skin : 0,
    sound: o.sound !== false, vibe: o.vibe !== false,
    giftDay: int(o.giftDay), streak: int(o.streak),
  };
}

export const dayNumber = (date = new Date()) =>
  Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);

export function giftFor(save, today = dayNumber()) {
  if (today <= save.giftDay) return { available: false, amount: 0, streak: save.streak };
  const streak = today - save.giftDay === 1 ? save.streak + 1 : 1;
  return { available: true, streak, amount: 10 * Math.min(streak, 7) };
}

export function pickSkin(save, i) {
  if (!SKINS[i]) return false;
  if (!save.owned.includes(i)) {
    if (save.gems < SKINS[i].cost) return false;
    save.gems -= SKINS[i].cost;
    save.owned.push(i);
  }
  save.skin = i;
  return true;
}

const KEY = 'loopflip.save.v1';
export function loadSave() {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY))); } catch { return sanitize(null); }
}
export function storeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked: keep in memory */ }
}
