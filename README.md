# Loop Flip

Cartoon-style 3D one-finger arcade game with three modes and six original characters.
Capacitor 9 + three.js + AdMob. Portrait, Android 8+.

- **Sky Hop:** drag to steer and bounce up through floating islands. 3 lives.
- **Rush:** tap left or right to change lane. 3 lives.
- **Munch:** slide to move, eat snacks, grow, then gobble the giant cake before time runs out. Endless levels.

## Play it now
Open `LoopFlip-play.html` in any browser. Ads there are placeholders.

## Get an installable APK (no Android Studio)
1. Create a private GitHub repository.
2. Upload this whole folder with GitHub Desktop (keeps the hidden `.github` folder).
3. Open the Actions tab, wait for "Android build", download `loopflip-test-apk`.
4. Install it on your phone. It shows Google test ads.

With Android Studio instead: install Node 24, run `npm ci`, `npm run sync`, open `android/`.

## Test on the phone before release
- [ ] All three modes run smoothly (try your oldest phone)
- [ ] Banner on home and game-over screens, not covering buttons
- [ ] "Watch ad to continue" revives; closing the ad early does not
- [ ] "Double gems" pays once
- [ ] Interstitial appears only after 3+ games and 60 s
- [ ] Back button, incoming call, app switch: game pauses, sound stops
- [ ] Airplane mode: game still playable

## Before publishing
1. Search Play Store and the trademark register for the name. The package ID
   `com.shrikant.loopflip` cannot change after publishing; edit it now if needed
   (`capacitor.config.json`, `android/app/build.gradle`, `strings.xml`, and the
   `MainActivity.java` package and folder).
2. AdMob: create the app and 3 ad units (banner, interstitial, rewarded).
   Create a consent message under Privacy & messaging.
3. Put the 3 ad unit IDs in `src/config.js`, set `TEST_ADS: false`.
   Put the App ID (with `~`) in `android/app/src/main/res/values/strings.xml`.
4. Fill in `store/privacy-policy.html`, host it at a public https address, and set `PRIVACY_URL`.
5. Make a signing key (keep it and its passwords safe, never commit it):
   `keytool -genkeypair -v -keystore release.jks -alias loopflip -keyalg RSA -keysize 2048 -validity 10000`
6. For closed testing, run Actions > Android build > Run workflow with `production` off (test ads).
   For the public release tick `production` (needs steps 2-4). Version codes increase automatically.

   Signing secrets: add GitHub secrets `KEYSTORE_BASE64` (`base64 -w0 release.jks`), `KEYSTORE_PASSWORD`,
   `KEY_ALIAS`, `KEY_PASSWORD`. Download `loopflip-release-aab`.
7. Never tap your own live ads. AdMob can suspend the account.

## Play Console
- Developer account: one-time US$25.
- Personal account created after 13 Nov 2023: closed test with 12+ testers opted in
  for 14 days in a row before you can apply for production.
- Declare: contains ads; advertising ID used; target audience 13+.
- Data safety (AdMob): approximate location, app interactions, diagnostics, device IDs.
  Confirm against Google's current AdMob data disclosure page.
- Graphics are in `store/`; text is in `store/listing.txt`. Regenerate them with
  `python3 scripts/art.py` and `python3 scripts/store_shots.py` after `npm run build`.
- After release, publish `app-ads.txt` on your developer website (AdMob gives the line).
- Exact form answers: `store/play-console-answers.md`.

## Tests
`npm test` (game logic, ad handling) and `python3 tests/browser_test.py` (full UI, needs Playwright).

The font in `www/fonts/` is Fredoka, under the SIL Open Font License (`OFL.txt`).
