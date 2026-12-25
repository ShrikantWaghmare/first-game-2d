# 1080x1920 Play Store screenshots from the real game:  npm run build && python3 scripts/store_shots.py
import functools, http.server, threading
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory='www'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
# climbs on its own so the picture shows real play
CLIMB = """(() => { const L = window.__loopflip; const run = () => { if (L.save.mode !== 'hop') return; const g = L.game;
  if (L.screen === 'playing') { let best = null; const apex = g.vy > 0 ? g.y + g.vy * g.vy / 60 : g.y;
    for (const q of g.pads) if (!q.broken && q.y <= apex - 0.02 && (!best || q.y > best.y)) best = q;
    if (best) { const t = (g.vy + Math.sqrt(Math.max(0, g.vy * g.vy - 60 * (best.y - g.y)))) / 30;
      g.tx = best.x + (best.amp ? best.amp * Math.sin((g.t + t) * 1.4 + best.phase) : 0); } }
  requestAnimationFrame(run); }; run(); })()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 360, 'height': 640}, device_scale_factor=3)
    pg.add_init_script('window.__hq = 1')
    pg.set_default_timeout(400000)
    pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); pg.wait_for_function('window.__loopflip')
    pg.add_style_tag(content='#fakebanner{display:none!important}')
    shot = lambda name: pg.screenshot(path=f'store/{name}.png')
    home = lambda: (pg.evaluate('window.__loopflip.back()'), pg.evaluate('window.__loopflip.back()'))
    def start(mode):
        pg.click(f'.mode[data-mode={mode}]'); pg.click('#play'); pg.mouse.click(300, 200)
    pg.wait_for_timeout(2500); shot('shot1-home')
    start('hop'); pg.evaluate(CLIMB); pg.wait_for_function('window.__loopflip.game.score >= 17'); shot('shot2-hop'); home()
    start('rush'); pg.wait_for_timeout(2300); shot('shot3-rush'); home()
    start('crowd'); pg.evaluate('window.__loopflip.game.tx = -1.6')
    pg.wait_for_function('window.__loopflip.game.z > 12'); shot('shot4-crowd')
    pg.evaluate("(() => { const g = window.__loopflip.game; g.gates.forEach(x => x.done = true); g.obstacles = []; g.z = g.boss.z - 9; g.count = 60 })()")
    pg.wait_for_function('window.__loopflip.game.z > window.__loopflip.game.boss.z - 6'); shot('shot5-boss'); home()
    pg.evaluate('window.__loopflip.save.gems = 500'); pg.click('#openSkins'); pg.wait_for_timeout(1800); shot('shot6-characters')
    b.close()
print('Screenshots written to store/')
