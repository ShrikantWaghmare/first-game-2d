# 1080x1920 Play Store screenshots from the real game:  python3 scripts/store_shots.py
import functools, http.server, threading
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory='www'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 360, 'height': 640}, device_scale_factor=3)
    pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); pg.wait_for_function('window.__loopflip', timeout=60000)
    pg.add_style_tag(content='#fakebanner{display:none!important}')
    pg.wait_for_timeout(800); pg.screenshot(path='store/shot1-home.png')
    for n, (mode, wait) in enumerate([('loop', 2600), ('rush', 2000), ('crowd', 900)], 2):
        pg.click(f'.mode[data-mode={mode}]'); pg.click('#play'); pg.mouse.click(300, 200); pg.wait_for_timeout(wait)
        pg.screenshot(path=f'store/shot{n}-{mode}.png')
        pg.evaluate('window.__loopflip.back()'); pg.evaluate('window.__loopflip.back()')
    b.close()
