# 1080x1920 Play Store screenshots from the real game:  python3 scripts/store_shots.py
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory='www'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BOT = """() => { const L = window.__loopflip; const run = () => { const g = L.game;
  if (L.screen === 'playing') { const n = g.spikes.find(s => !s.passed);
    if (n && n.side === g.side && (n.a - 0.105 - g.theta) / L.speedFor(g.passed) <= 0.2)
      window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'})); }
  requestAnimationFrame(run); }; run(); }"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':360,'height':640}, device_scale_factor=3)
    pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); pg.wait_for_function('window.__loopflip')
    pg.add_style_tag(content='#fakebanner{display:none!important}')
    pg.screenshot(path='store/shot1-home.png')
    pg.click('#play'); pg.mouse.click(180, 200); pg.evaluate(BOT)
    for i, score in enumerate([6, 16, 26], 2):
        pg.wait_for_function(f'window.__loopflip.game.score >= {score}', timeout=60000)
        pg.screenshot(path=f'store/shot{i}-play.png')
    b.close()
