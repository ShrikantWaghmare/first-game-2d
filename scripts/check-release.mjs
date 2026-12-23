// Stops a release build that would ship test ads or placeholders.
import { readFileSync } from 'node:fs';
import { CONFIG } from '../src/config.js';

const xml = readFileSync('android/app/src/main/res/values/strings.xml', 'utf8');
const appId = xml.match(/name="admob_app_id">([^<]*)</)?.[1] ?? '';
const TEST = 'ca-app-pub-3940256099942544';
const problems = [];
if (CONFIG.TEST_ADS) problems.push('src/config.js: TEST_ADS is still true');
for (const [name, id] of Object.entries(CONFIG.AD_UNITS)) {
  if (!/^ca-app-pub-\d{16}\/\d{10}$/.test(id) || id.startsWith(TEST)) problems.push(`src/config.js: AD_UNITS.${name} is not your real ad unit ID`);
}
if (!/^ca-app-pub-\d{16}~\d{10}$/.test(appId) || appId.startsWith(TEST)) problems.push('strings.xml: admob_app_id is not your real AdMob app ID');
if (!CONFIG.PRIVACY_URL.startsWith('https://')) problems.push('src/config.js: PRIVACY_URL is missing');
if (problems.length) { console.error('NOT READY FOR RELEASE:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('Release settings OK');
