# Round 11: turn each clip folder (numbered PNG frames from tools/round11.mjs) into an animated GIF and a contact sheet.
# Usage: python tools/round11-sheets.py [shots dir]   (needs Pillow)
import sys, os
from PIL import Image, ImageDraw
root = sys.argv[1] if len(sys.argv) > 1 else 'shots/round11'
for name in sorted(os.listdir(root)):
    d = os.path.join(root, name)
    if not os.path.isdir(d) or name == 'dev': continue
    frames = sorted(f for f in os.listdir(d) if f.endswith('.png'))
    if not frames: continue
    ims = [Image.open(os.path.join(d, f)).convert('RGB').resize((640, 360)) for f in frames]
    ims[0].save(os.path.join(root, name + '.gif'), save_all=True, append_images=ims[1:], duration=100, loop=0, optimize=True)
    pick = [ims[round(i * (len(ims) - 1) / 7)] for i in range(8)]
    sheet = Image.new('RGB', (4 * 480, 2 * 270))
    for i, im in enumerate(pick):
        t = im.resize((480, 270)); ImageDraw.Draw(t).text((8, 6), f'{name} {round(i * (len(ims) - 1) / 7)}', fill=(255, 255, 255))
        sheet.paste(t, ((i % 4) * 480, (i // 4) * 270))
    sheet.save(os.path.join(root, name + '-sheet.png'))
    print(name, len(ims), 'frames')
