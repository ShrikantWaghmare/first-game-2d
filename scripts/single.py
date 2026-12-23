# One-file browser preview (sample ads only).
h = open('www/index.html').read()
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + open('www/style.css').read() + '</style>')
h = h.replace('<script src="bundle.js"></script>', '<script>' + open('www/bundle.js').read().replace('</script', '<\\/script') + '</script>')
open('LoopFlip-play.html', 'w').write(h)
