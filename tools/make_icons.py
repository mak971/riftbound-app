"""Génère les icônes PNG de l'appli (même dessin que icons/icon.svg)."""
from PIL import Image, ImageDraw
import sys
BG, GOLD = (14, 19, 32), (217, 164, 65)
def icon(size, maskable=False):
    s = 4  # suréchantillonnage pour lisser
    S = size * s
    im = Image.new('RGB', (S, S), BG) if maskable else Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if not maskable:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 96 / 512), fill=BG)
    k = (0.78 if maskable else 1.0) * S / 512
    c = S / 2
    P = lambda pts: [(c + (x - 256) * k, c + (y - 256) * k) for x, y in pts]
    d.line(P([(256, 76), (400, 256), (256, 436), (112, 256), (256, 76)]), fill=GOLD, width=int(28 * k), joint='curve')
    d.polygon(P([(256, 170), (330, 256), (256, 342), (182, 256)]), fill=GOLD)
    return im.resize((size, size), Image.LANCZOS)
out = sys.argv[1] if len(sys.argv) > 1 else 'icons'
icon(192).save(f'{out}/icon-192.png')
icon(512).save(f'{out}/icon-512.png')
icon(512, True).save(f'{out}/icon-512-maskable.png')
