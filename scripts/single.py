# One-file browser preview (sample ads only).
import base64
font = base64.b64encode(open('www/fonts/fredoka-700.woff2', 'rb').read()).decode()
css = open('www/style.css').read().replace('url(fonts/fredoka-700.woff2)', f'url(data:font/woff2;base64,{font})')
h = open('www/index.html').read()
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
h = h.replace('<script src="bundle.js"></script>', '<script>' + open('www/bundle.js').read().replace('</script', '<\\/script') + '</script>')
open('LoopFlip-play.html', 'w').write(h)
