# Regenerates launcher icons, splash screens and store graphics from the real 3D character:
#   npm run build && python3 scripts/art.py
import base64, functools, glob, http.server, io, os, threading
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

SKY = (58, 166, 255)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='www'))
threading.Thread(target=srv.serve_forever, daemon=True).start()

FONT = base64.b64encode(open('www/fonts/fredoka-700.woff2', 'rb').read()).decode()
CSS = f"""<style>@font-face{{font-family:F;src:url(data:font/woff2;base64,{FONT});font-weight:100 900}}
*{{margin:0;padding:0}}body{{overflow:hidden;font-family:F;background:transparent}}img{{position:absolute;display:block}}
.sky{{position:absolute;inset:0;overflow:hidden;background:linear-gradient(#1f8fff,#c6efff)}}
.rays{{position:absolute;left:-50%;top:-50%;width:200%;height:200%;background:repeating-conic-gradient(rgba(255,255,255,.2) 0 9deg,transparent 9deg 20deg)}}
.hill{{position:absolute;border-radius:50%;background:#72e04d;border:solid #33185c}}
b{{position:absolute;color:#fff;line-height:.95;-webkit-text-stroke:22px #33185c;paint-order:stroke fill;text-shadow:0 10px 0 rgba(51,24,92,.45)}}</style>"""

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    game = browser.new_page(viewport={'width': 360, 'height': 640})
    game.add_init_script('window.__hq = 1')
    game.goto(f'http://127.0.0.1:{srv.server_port}/index.html')
    game.wait_for_function('window.__loopflip', timeout=60000)
    pics = [game.evaluate(f'window.__loopflip.picture({i}, 900)') for i in range(6)]

    def draw(w, h, body, transparent=False):
        page = browser.new_page(viewport={'width': w, 'height': h})
        page.set_content(CSS + body)
        page.evaluate('Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())])')
        png = page.screenshot(omit_background=transparent)
        page.close()
        return Image.open(io.BytesIO(png)).convert('RGBA')

    def pic(i, x, y, size):   # centred on x, y
        return f'<img src="{pics[i]}" style="left:{x - size / 2}px;top:{y - size / 2}px;width:{size}px">'

    icon = draw(1024, 1024, '<div class="sky"><div class="rays"></div>'
                '<div class="hill" style="left:-130px;top:820px;width:1250px;height:600px;border-width:26px"></div></div>' + pic(0, 512, 500, 1130))
    front = draw(1024, 1024, pic(0, 512, 505, 850), transparent=True)
    feature = draw(1024, 500, '<div class="sky"><div class="rays"></div>'
                   '<div class="hill" style="left:-200px;top:400px;width:1500px;height:700px;border-width:9px"></div></div>'
                   + pic(2, 610, 300, 270) + pic(5, 955, 305, 260) + pic(3, 540, 385, 220) + pic(4, 915, 395, 230) + pic(1, 640, 400, 225) + pic(0, 785, 300, 430)
                   + '<b style="left:52px;top:80px;font-size:150px">LOOP</b><b style="left:52px;top:230px;font-size:150px;color:#ffd23f">FLIP</b>'
                   + '<b style="left:62px;top:405px;font-size:40px;-webkit-text-stroke-width:10px">3 games in 1</b>')
    browser.close()

res = 'android/app/src/main/res'
def circle(im):
    mask = Image.new('L', (1024, 1024), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, 1023, 1023], fill=255)
    out = im.copy(); out.putalpha(mask)
    return out

for dpi, k in [('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)]:
    d = f'{res}/mipmap-{dpi}'
    icon.resize((int(48 * k),) * 2, Image.LANCZOS).save(f'{d}/ic_launcher.png')
    circle(icon).resize((int(48 * k),) * 2, Image.LANCZOS).save(f'{d}/ic_launcher_round.png')
    front.resize((int(108 * k),) * 2, Image.LANCZOS).save(f'{d}/ic_launcher_foreground.png')   # inside the adaptive safe zone
for f in glob.glob(f'{res}/drawable*/splash.png'):
    w, h = Image.open(f).size
    s = Image.new('RGBA', (w, h), SKY + (255,))
    e = front.resize((int(min(w, h) * 0.62),) * 2, Image.LANCZOS)
    s.alpha_composite(e, ((w - e.width) // 2, (h - e.height) // 2))
    s.convert('RGB').save(f)
os.makedirs('store', exist_ok=True)
icon.resize((512, 512), Image.LANCZOS).save('store/icon-512.png')
feature.convert('RGB').save('store/feature-1024x500.png')
print('Icons, splash screens and store graphics written')
