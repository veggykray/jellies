# Round 13: contact sheet of the 3-frame drift sequences from tools/round13.mjs (rows = views, columns = frames).
# Usage: python tools/round13-sheet.py <dir> <out.png> name1 name2 ...   (needs Pillow)
import sys, os
from PIL import Image, ImageDraw
d, outp, names = sys.argv[1], sys.argv[2], sys.argv[3:]
rows = [[f for f in (os.path.join(d, f'{n}-{i}.png') for i in (1, 2, 3)) if os.path.exists(f)] for n in names]
W, H = 640, 360
sheet = Image.new('RGB', (W * 3, H * len(rows)))
for r, (n, fs) in enumerate(zip(names, rows)):
    for c, f in enumerate(fs):
        im = Image.open(f).convert('RGB').resize((W, H)); ImageDraw.Draw(im).text((8, 6), f'{n} {c + 1}', fill=(255, 255, 255))
        sheet.paste(im, (c * W, r * H))
sheet.save(outp)
