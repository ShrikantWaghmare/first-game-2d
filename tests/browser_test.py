# End-to-end test of the real UI in headless Chromium:  python3 tests/browser_test.py
import functools, http.server, os, sys, threading, random
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
SHOTS = os.environ.get('SHOTS', '/tmp/shots')
os.makedirs(SHOTS, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/index.html'
errors, passed = [], []

def check(cond, name):
    if not cond: raise AssertionError(name)
    passed.append(name); print('ok', name, flush=True)

# Bots read the game state and press keys like a player would.
BOT = """() => { window.__bot = true; const L = window.__loopflip;
  const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', {code}));
  const run = () => { if (!window.__bot) return; const g = L.game;
    if (L.screen === 'playing') {
      if (L.save.mode === 'hop') { const apex = g.vy > 0 ? g.y + g.vy * g.vy / 60 : g.y; let best = null;
        for (const q of g.pads) if (!q.broken && q.y <= apex - 0.02 && (!best || q.y > best.y)) best = q;
        if (best) { const t = (g.vy + Math.sqrt(Math.max(0, g.vy * g.vy - 60 * (best.y - g.y)))) / 30;
          g.tx = best.x + (best.amp ? best.amp * Math.sin((g.t + t) * 1.4 + best.phase) : 0); } }
      else if (L.save.mode === 'rush') { const r = g.rows.find(x => !x.passed);
        if (r && r.blocked.includes(g.lane) && (r.z - g.dist) / 13 < 0.6) {
          const free = [-1,0,1].filter(l => !r.blocked.includes(l)).sort((a,b) => Math.abs(a-g.lane) - Math.abs(b-g.lane))[0];
          key(free > g.lane ? 'ArrowRight' : 'ArrowLeft'); } }
      else { const need = [0, .07, .18, .34, .55]; let t = { x: 0, z: -3 }, best = 1e9;       // munch: nearest snack, then cake
        if (!g.full) for (const it of g.items) { if (g.mass < need[it.tier] * g.goal) continue;
          const d = (it.x - g.x) ** 2 + (it.z - g.z) ** 2 - it.tier * 6; if (d < best) { best = d; t = it; } }
        let dx = t.x - g.x, dz = t.z - g.z; const cx = -g.x, cz = -3 - g.z;
        if (!g.full && Math.hypot(cx, cz) < 3.8 && dx * cx + dz * cz > 0) { const side = cx * dz - cz * dx > 0 ? 1 : -1; dx = -cz * side; dz = cx * side; }
        const len = Math.hypot(dx, dz) || 1; g.ix = dx / len; g.iz = dz / len; }
    }
    requestAnimationFrame(run); }; run(); }"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    def new_page(w=390, h=844, init=None):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True)
        c.add_init_script("window.__off=0; const n=Date.now.bind(Date); Date.now=()=>n()+window.__off;")
        if init: c.add_init_script(init)
        pg = c.new_page()
        pg.set_default_timeout(90000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type in ('error', 'warning') and 'GPU stall' not in m.text and errors.append(m.text))
        pg.goto(URL); pg.wait_for_function('window.__loopflip')
        return pg
    screen = lambda pg: pg.evaluate('window.__loopflip.screen')
    G = lambda pg, expr: pg.evaluate(f'window.__loopflip.{expr}')
    until = lambda pg, s, t=90000: pg.wait_for_function(f"window.__loopflip.screen === '{s}'", timeout=t)
    tap = lambda pg, x=300: pg.mouse.click(x, 300)
    def press(pg, sel):
        pg.wait_for_function(f"!document.querySelector('{sel}').disabled"); pg.click(sel)
    claim = lambda pg: pg.click('.fakead button:not(.skip):not([disabled])')

    pg = new_page()
    check(screen(pg) == 'home', 'starts on home')
    check(pg.locator('.mode').count() == 3, 'three modes offered')
    pg.click('#gift'); check(G(pg, 'save.gems') == 10, 'daily gift adds 10')
    check(not pg.is_visible('#gift'), 'gift only once a day')

    # ---- sky hop ----
    pg.click('#play'); check(screen(pg) == 'ready', 'play -> ready')
    tap(pg); check(screen(pg) == 'playing', 'tap starts')
    pg.mouse.move(200, 500); pg.mouse.down(); pg.mouse.move(280, 500, steps=4); pg.mouse.up()
    check(G(pg, 'game.tx') > 1, 'hop: drag steers right')
    pg.keyboard.press('ArrowLeft'); check(G(pg, 'game.tx') < 2.1, 'hop: arrow keys steer')
    pg.click('#pause'); check(screen(pg) == 'paused', 'pause button')
    height = G(pg, 'game.y'); pg.wait_for_timeout(400); check(G(pg, 'game.y') == height, 'frozen while paused')
    pg.click('#resume'); check(screen(pg) == 'ready', 'resume waits for a tap')
    pg.click('#pause'); check(screen(pg) == 'paused', 'pause from resume screen keeps run')
    pg.click('#resume'); tap(pg)
    pg.evaluate("Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.dispatchEvent(new Event('visibilitychange'))")
    check(screen(pg) == 'paused', 'auto-pause in background')
    pg.evaluate("Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'}); document.dispatchEvent(new Event('visibilitychange'))")
    pg.evaluate('window.__loopflip.back()'); check(screen(pg) == 'home', 'back: paused -> home')

    pg.click('#play'); tap(pg); pg.evaluate(BOT)
    pg.wait_for_function('window.__loopflip.game.score >= 7')
    pg.screenshot(path=f'{SHOTS}/hop.png')
    pg.evaluate('window.__bot=false')
    pg.evaluate('(() => { const g = window.__loopflip.game; g.tx = g.x; g.pads = []; g.nextY = 1e9; })()')
    pg.wait_for_function('window.__loopflip.game.hearts < 3'); check(screen(pg) == 'playing', 'hop: first fall only costs a life')
    until(pg, 'revive'); check(pg.is_disabled('#watch'), 'revive buttons locked briefly')
    check(pg.evaluate("JSON.parse(localStorage.getItem('loopflip.save.v1')).bestHop") >= 7, 'best stored before revive choice')
    score = G(pg, 'game.score'); press(pg, '#watch'); claim(pg); until(pg, 'ready')
    check(G(pg, 'game.score') == score and G(pg, 'game.hearts') == 2, 'hop: revive keeps score, gives 2 lives')
    tap(pg); until(pg, 'over'); check(True, 'second death goes to game over')
    check(pg.text_content('#overTitle') == 'New best!', 'new best title')
    gems, wallet = G(pg, 'game.gems'), G(pg, 'save.gems')
    pg.screenshot(path=f'{SHOTS}/over.png')
    if gems:
        press(pg, '#double'); claim(pg); until(pg, 'over')
        check(G(pg, 'save.gems') == wallet + gems, 'double gems pays once')
        check(not pg.is_visible('#double'), 'double button gone after use')
    press(pg, '#toHome'); until(pg, 'home')

    # ---- rush ----
    pg.click('.mode[data-mode=rush]'); check(G(pg, 'save.mode') == 'rush', 'select rush')
    pg.click('#play'); tap(pg)
    tap(pg, 60); check(G(pg, 'game.lane') == -1, 'rush: tap left')
    tap(pg, 340); tap(pg, 340); check(G(pg, 'game.lane') == 1, 'rush: tap right')
    pg.evaluate(BOT); pg.wait_for_function('window.__loopflip.game.score >= 7')
    pg.screenshot(path=f'{SHOTS}/rush.png')
    pg.evaluate('window.__bot=false'); until(pg, 'revive'); press(pg, '#watch'); pg.click('.fakead .skip')
    until(pg, 'over'); check(True, 'skipped reward ad gives no revive')
    check(G(pg, 'save.bestRush') >= 7, 'rush best saved')

    # ---- interstitial ----
    press(pg, '#again'); until(pg, 'ready'); check(pg.query_selector('.fakead') is None, 'no interstitial before 60 s')
    tap(pg); until(pg, 'revive') if False else None
    pg.wait_for_function("['revive','over'].includes(window.__loopflip.screen)")
    if screen(pg) == 'revive': press(pg, '#skip')
    until(pg, 'over'); pg.evaluate('window.__off = 70000')
    press(pg, '#again'); pg.wait_for_selector('.fakead'); check(True, 'interstitial after enough games and 60 s')
    pg.click('.fakead button:not([disabled])'); until(pg, 'ready'); check(True, 'game continues after interstitial')
    pg.evaluate('window.__loopflip.back()'); check(screen(pg) == 'home', 'back: ready -> home')

    # ---- munch ----
    closead = lambda pg: (pg.wait_for_timeout(500), pg.query_selector('.fakead') and pg.click('.fakead button:not([disabled])'))
    pg.click('.mode[data-mode=munch]'); pg.click('#play'); check('Level 1' in pg.text_content('#readyText'), 'munch level 1')
    tap(pg)
    pg.mouse.move(200, 600); pg.mouse.down(); pg.mouse.move(290, 600, steps=4)
    stick = lambda: not pg.evaluate("document.querySelector('#stick').hidden")
    check(G(pg, 'game.ix') > 0.9 and stick(), 'munch: sliding steers, joystick shown')
    pg.mouse.up(); check(G(pg, 'game.ix') == 0 and not stick(), 'munch: letting go stops')
    pg.keyboard.down('ArrowUp'); check(G(pg, 'game.iz') < -0.9, 'munch: arrow key steers')
    pg.keyboard.up('ArrowUp'); check(G(pg, 'game.iz') == 0, 'munch: key release stops')
    pg.evaluate(BOT); pg.wait_for_function('window.__loopflip.game.mass > 40'); pg.screenshot(path=f'{SHOTS}/munch.png')
    pg.evaluate('window.__loopflip.back()'); left = G(pg, 'game.left'); pg.wait_for_timeout(700)
    check(screen(pg) == 'paused' and G(pg, 'game.left') == left, 'munch: pause stops the clock')
    pg.click('#resume'); tap(pg)
    pg.wait_for_function('window.__loopflip.game.full'); pg.wait_for_function("!document.querySelector('#bubble').hidden")
    pg.screenshot(path=f'{SHOTS}/cake.png')
    until(pg, 'over'); check(G(pg, 'game.won') and G(pg, 'save.level') == 2, 'munch: level 1 won, level 2 unlocked')
    check(pg.text_content('#again') == 'Next level', 'next level button')
    pg.screenshot(path=f'{SHOTS}/win.png')
    press(pg, '#again'); closead(pg)
    until(pg, 'ready'); check(G(pg, 'game.level') == 2, 'level 2 loads')
    # run out of time, continue with an ad, then finish the level
    pg.evaluate('window.__bot=false'); tap(pg)
    pg.evaluate("(() => { const g = window.__loopflip.game; g.mass = g.goal * 0.6; g.left = 0.05; })()")
    until(pg, 'revive'); check('+20' in pg.text_content('#watch'), 'revive offers more time')
    press(pg, '#watch'); claim(pg); until(pg, 'ready'); check(G(pg, 'game.left') == 20, 'ad gives 20 seconds'); tap(pg)
    pg.evaluate("(() => { const g = window.__loopflip.game; g.mass = g.goal; g.x = 0; g.z = -3; })()")
    until(pg, 'over'); check(G(pg, 'game.won') and G(pg, 'save.level') == 3, 'munch: revived run can be won')
    press(pg, '#again'); closead(pg); until(pg, 'ready'); tap(pg)
    pg.evaluate("window.__loopflip.game.left = 0.05"); until(pg, 'over')
    check('Time' in pg.text_content('#overTitle') and G(pg, 'save.level') == 3, 'munch: time up keeps the level')
    press(pg, '#toHome'); closead(pg)
    until(pg, 'home')

    # ---- shop, settings, persistence ----
    pg.evaluate('window.__loopflip.save.gems = 500')
    pg.click('#openSkins'); pg.click('#grid button:nth-child(2)'); check(G(pg, 'save.skin') == 1, 'buy a character')
    check(pg.evaluate("[...document.querySelectorAll('#grid img')].filter(i => i.complete && i.naturalWidth > 100).length") == 6, 'six character pictures drawn')
    pg.click('#grid button:nth-child(6)'); check(G(pg, 'save.skin') == 1, 'cannot overspend')
    pg.click('#skins .back'); pg.click('#openSettings'); pg.click('#sound'); pg.click('#vibe')
    pg.click('#settings .back'); pg.reload(); pg.wait_for_function('window.__loopflip')
    s = pg.evaluate('window.__loopflip.save')
    check(s['skin'] == 1 and not s['sound'] and not s['vibe'] and s['level'] == 3 and s['mode'] == 'munch', 'progress survives restart')

    bad = new_page(init="localStorage.setItem('loopflip.save.v1','{oops')")
    check(screen(bad) == 'home', 'corrupt save handled')
    blocked = new_page(init="Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    blocked.click('#play'); tap(blocked); check(screen(blocked) == 'playing', 'blocked storage handled')

    for w, h in [(320, 568), (360, 640), (360, 800), (430, 932), (800, 1280)]:
        v = new_page(w, h)
        for sel in ['.mode >> nth=0', '.mode >> nth=2', '#play', '#openSkins', '#openSettings']:
            box = v.locator(sel).bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= w and box['y'] + box['height'] <= h - 50, (w, h, sel, box)
        title, mode = v.locator('#gift').bounding_box(), v.locator('#modes').bounding_box()
        assert title['y'] + title['height'] < mode['y'], (w, h, 'overlap', title, mode)
        v.screenshot(path=f'{SHOTS}/size_{w}x{h}.png')
        v.click('#openSkins'); v.wait_for_timeout(300)
        for sel in ['#skins h2', '#grid button >> nth=0', '#grid button >> nth=5', '#skins .back']:
            box = v.locator(sel).bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= w and box['y'] >= 0 and box['y'] + box['height'] <= h, (w, h, sel, box)
        v.screenshot(path=f'{SHOTS}/shop_{w}x{h}.png'); v.context.close()
        check(True, f'layout {w}x{h}')

    m = new_page(360, 740); random.seed(3)
    for i in range(350):
        if random.random() < 0.04: m.evaluate('window.__loopflip.screen !== "home" && window.__loopflip.back()')
        else: m.mouse.click(random.randint(5, 355), random.randint(5, 735))
    m.wait_for_timeout(500)
    check(screen(m) in ['home','ready','playing','paused','dying','revive','over','skins','settings','ad'], 'random tapping stays valid')
    b.close()

print(f'{len(passed)} checks passed'); print('errors:', errors[:5])
sys.exit(1 if errors else 0)
