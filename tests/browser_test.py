# End-to-end test of the real UI in headless Chromium:  python3 tests/browser_test.py
import functools, http.server, os, sys, threading, random
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
SHOTS = os.environ.get('SHOTS', '/tmp/shots')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/index.html'
errors, passed = [], []

def check(cond, name):
    if not cond: raise AssertionError(name)
    passed.append(name)

BOT = """() => { window.__bot = true; const L = window.__loopflip;
  const run = () => { if (!window.__bot) return; const g = L.game;
    if (L.screen === 'playing') { const n = g.spikes.find(s => !s.passed);
      if (n && n.side === g.side && (n.a - 0.105 - g.theta) / L.speedFor(g.passed) <= 0.2)
        window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'})); }
    requestAnimationFrame(run); }; run(); }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    def new_page(w=390, h=844, init=None):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2)
        c.add_init_script("window.__off=0; const n=Date.now.bind(Date); Date.now=()=>n()+window.__off;")
        if init: c.add_init_script(init)
        pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type in ('error', 'warning') and errors.append(m.text))
        pg.goto(URL); pg.wait_for_function('window.__loopflip')
        return pg
    screen = lambda pg: pg.evaluate('window.__loopflip.screen')
    until = lambda pg, s, t=20000: pg.wait_for_function(f"window.__loopflip.screen === '{s}'", timeout=t)
    def tap(pg): pg.mouse.click(195, 250)
    def press(pg, sel):
        pg.wait_for_function(f"!document.querySelector('{sel}').disabled"); pg.click(sel)

    pg = new_page()
    check(screen(pg) == 'home', 'starts on home')
    pg.screenshot(path=f'{SHOTS}/1_home.png')
    pg.click('#gift'); check(pg.evaluate('window.__loopflip.save.gems') == 10, 'daily gift adds 10')
    check(not pg.is_visible('#gift'), 'gift only once a day')
    pg.click('#play'); check(screen(pg) == 'ready', 'play -> ready')
    tap(pg); check(screen(pg) == 'playing', 'tap starts')
    side = pg.evaluate('window.__loopflip.game.side'); tap(pg)
    check(pg.evaluate('window.__loopflip.game.side') == -side, 'tap flips exactly once')

    # pause / background / back button
    pg.click('#pause'); check(screen(pg) == 'paused', 'pause button')
    th = pg.evaluate('window.__loopflip.game.theta'); pg.wait_for_timeout(300)
    check(pg.evaluate('window.__loopflip.game.theta') == th, 'frozen while paused')
    pg.click('#resume'); check(screen(pg) == 'ready', 'resume waits for a tap')
    pg.click('#pause'); check(screen(pg) == 'paused', 'pause from resume screen keeps run')
    pg.click('#resume'); tap(pg)
    pg.evaluate("Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.dispatchEvent(new Event('visibilitychange'))")
    check(screen(pg) == 'paused', 'auto-pause in background')
    pg.evaluate("Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'}); document.dispatchEvent(new Event('visibilitychange'))")
    pg.evaluate('window.__loopflip.back()'); check(screen(pg) == 'home', 'back: paused -> home')

    # full run, revive via rewarded ad, second death, double gems
    pg.click('#play'); tap(pg); pg.evaluate(BOT)
    pg.wait_for_function('window.__loopflip.game.score >= 12', timeout=60000)
    pg.screenshot(path=f'{SHOTS}/2_play.png')
    pg.evaluate('window.__bot=false'); until(pg, 'revive'); pg.screenshot(path=f'{SHOTS}/3_revive.png')
    check(pg.is_disabled('#watch'), 'buttons locked briefly after death')
    check(pg.evaluate("JSON.parse(localStorage.getItem('loopflip.save.v1')).best") >= 12, 'best stored before the revive choice')
    score = pg.evaluate('window.__loopflip.game.score')
    press(pg, '#watch'); pg.wait_for_selector('.fakead')
    pg.click('.fakead button:not(.skip):not([disabled])')
    until(pg, 'ready'); check(pg.evaluate('window.__loopflip.game.score') == score, 'revive keeps score')
    tap(pg); until(pg, 'over')
    check(pg.query_selector('#revive:visible') is None, 'second death goes straight to over')
    gems_run = pg.evaluate('window.__loopflip.game.gems'); wallet = pg.evaluate('window.__loopflip.save.gems')
    check(pg.evaluate('window.__loopflip.save.best') >= 12, 'best saved')
    check(pg.text_content('#overTitle') == 'New best!', 'new best title after revive')
    pg.screenshot(path=f'{SHOTS}/4_over.png')
    if gems_run:
        press(pg, '#double'); pg.click('.fakead button:not(.skip):not([disabled])'); until(pg, 'over')
        check(pg.evaluate('window.__loopflip.save.gems') == wallet + gems_run, 'double gems pays once')
        check(not pg.is_visible('#double'), 'double button gone after use')

    # revive declined by countdown / skip
    press(pg, '#again'); until(pg, 'ready'); tap(pg); pg.evaluate(BOT)
    pg.wait_for_function('window.__loopflip.game.score >= 6', timeout=60000)
    pg.evaluate('window.__bot=false'); until(pg, 'revive'); until(pg, 'over', 8000); check(True, 'countdown expires to over')
    press(pg, '#again'); until(pg, 'ready'); tap(pg); pg.evaluate(BOT)
    pg.wait_for_function('window.__loopflip.game.score >= 6', timeout=60000)
    pg.evaluate('window.__bot=false'); until(pg, 'revive'); press(pg, '#watch'); pg.click('.fakead .skip')
    until(pg, 'over'); check(True, 'skipped reward ad gives no revive')

    # interstitial: not before 60 s, shown after
    press(pg, '#again'); until(pg, 'ready'); check(pg.query_selector('.fakead') is None, 'no interstitial early')
    for i in range(3):
        tap(pg); until(pg, 'over')
        if i < 2: press(pg, '#again'); until(pg, 'ready')
    pg.evaluate('window.__off = 70000')
    press(pg, '#again'); pg.wait_for_selector('.fakead'); check(True, 'interstitial after 3 games and 60 s')
    pg.click('.fakead button:not([disabled])'); until(pg, 'ready'); check(True, 'game continues after interstitial')
    pg.evaluate('window.__loopflip.back()'); check(screen(pg) == 'home', 'back: ready -> home')

    # shop, settings, persistence
    pg.evaluate('window.__loopflip.save.gems = 500')
    pg.click('#openSkins'); pg.screenshot(path=f'{SHOTS}/5_skins.png')
    pg.click('#grid button:nth-child(2)'); check(pg.evaluate('window.__loopflip.save.skin') == 1, 'buy skin')
    pg.click('#grid button:nth-child(6)'); check(pg.evaluate('window.__loopflip.save.skin') == 1, 'cannot overspend')
    pg.click('#skins .back'); pg.click('#openSettings'); pg.click('#sound'); pg.click('#vibe')
    pg.click('#settings .back'); pg.reload(); pg.wait_for_function('window.__loopflip')
    s = pg.evaluate('window.__loopflip.save')
    check(s['skin'] == 1 and s['sound'] is False and s['vibe'] is False, 'progress survives restart')

    # corrupted or blocked storage
    bad = new_page(init="localStorage.setItem('loopflip.save.v1','{oops')")
    check(screen(bad) == 'home', 'corrupt save handled')
    blocked = new_page(init="Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    blocked.click('#play'); tap(blocked); check(screen(blocked) == 'playing', 'blocked storage handled')

    # screen sizes: every home button on screen
    for w, h in [(320, 568), (360, 800), (430, 932), (800, 1280), (915, 412)]:
        v = new_page(w, h)
        for sel in ['#play', '#openSkins', '#openSettings']:
            v.locator(sel).scroll_into_view_if_needed()
            box = v.locator(sel).bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= w and box['y'] + box['height'] <= h - 50, (w, h, sel, box)
        v.screenshot(path=f'{SHOTS}/size_{w}x{h}.png')
        check(True, f'layout {w}x{h}')

    # monkey test: 700 random clicks and back presses
    m = new_page(360, 740); random.seed(3)
    for i in range(700):
        r = random.random()
        if r < 0.04: m.evaluate('window.__loopflip.screen !== "home" && window.__loopflip.back()')
        else: m.mouse.click(random.randint(5, 355), random.randint(5, 735))
        if i % 9 == 0: m.wait_for_timeout(120)
    m.wait_for_timeout(500)
    check(m.evaluate('window.__loopflip.screen') in ['home','ready','playing','paused','dying','revive','over','skins','settings','ad'], 'monkey test stays valid')
    b.close()

print(f'{len(passed)} checks passed'); print('errors:', errors)
sys.exit(1 if errors else 0)
