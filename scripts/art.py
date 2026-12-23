# Regenerates launcher icons, splash screens and store graphics:  python3 scripts/art.py
import glob, math, os
from PIL import Image, ImageDraw, ImageFont
NAVY, RING, PINK, WHITE = (21,26,61,255), (86,104,201,255), (255,77,109,255), (255,255,255,255)

def emblem(size, bg=None, scale=1.0, round_=False):
    n = 1024; im = Image.new('RGBA', (n, n), (0,0,0,0)); d = ImageDraw.Draw(im); c = n/2
    if bg:
        (d.ellipse if round_ else d.rectangle)([0,0,n-1,n-1], fill=bg)
    r = 300*scale
    d.ellipse([c-r-22*scale, c-r-22*scale, c+r+22*scale, c+r+22*scale], outline=RING, width=int(44*scale))
    pt = lambda a, rad: (c+math.cos(a)*rad, c+math.sin(a)*rad)
    for a in (math.radians(140), math.radians(30)):
        d.polygon([pt(a-0.24, r+10*scale), pt(a, r+140*scale), pt(a+0.24, r+10*scale)], fill=PINK)
    x, y = pt(math.radians(-55), r+78*scale); b = 72*scale
    d.ellipse([x-b, y-b, x+b, y+b], fill=WHITE)
    return im.resize((size, size), Image.LANCZOS)

res = 'android/app/src/main/res'
for dpi, k in [('mdpi',1), ('hdpi',1.5), ('xhdpi',2), ('xxhdpi',3), ('xxxhdpi',4)]:
    d = f'{res}/mipmap-{dpi}'
    emblem(int(48*k), NAVY).save(f'{d}/ic_launcher.png')
    emblem(int(48*k), NAVY, round_=True).save(f'{d}/ic_launcher_round.png')
    emblem(int(108*k), scale=0.7).save(f'{d}/ic_launcher_foreground.png')   # inside the adaptive safe zone
for f in glob.glob(f'{res}/drawable*/splash.png'):
    w, h = Image.open(f).size; s = Image.new('RGBA', (w, h), NAVY); e = emblem(int(min(w, h)*0.5))
    s.alpha_composite(e, ((w-e.width)//2, (h-e.height)//2)); s.convert('RGB').save(f)
os.makedirs('store', exist_ok=True)
emblem(512, NAVY).save('store/icon-512.png')
g = Image.new('RGBA', (1024, 500), NAVY); g.alpha_composite(emblem(420), (40, 40)); d = ImageDraw.Draw(g)
font = lambda s: ImageFont.truetype(glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True)[0], s)
d.text((500, 110), 'LOOP', font=font(130), fill=WHITE); d.text((500, 250), 'FLIP', font=font(130), fill=PINK)
g.convert('RGB').save('store/feature-1024x500.png')
