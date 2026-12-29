"""Bakes the Ancient plate's rim and the line under each Ancient's name (R-ANCIENT-FIRST-DRAW-01). They used to be CSS
gradients, and the first time a browser drew each kind the graphics card held a frame for about 160 ms.
Run: python3 scripts/ancient-light-art.py   (needs Pillow and numpy). Colours: ANCIENTS in packages/sim/src/ancients.ts."""
import os
import numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '../packages/ui/src/art/ancients/plate')
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

def save(name, col, a):
    px = np.concatenate([col, a[..., None] * 255], -1)
    Image.fromarray(np.uint8(np.round(px)), 'RGBA').save(f'{OUT}/{name}.webp', lossless=True, exact=True, method=6)

N, SS = 384, 4
g = (np.arange(N * SS) + .5) / (N * SS) * 2 - 1
r = np.hypot(*np.meshgrid(g, g))
ring = np.interp(r, [.58, .62, .70, .73, .81, .90, .97], [0, .37, 1, 1, .37, .08, 0]).reshape(N, SS, N, SS).mean((1, 3))
for name, c in (('rim', '#ffb23c'), ('rim-flash', '#fff0bd')):
    save(name, np.broadcast_to(rgb(c), (N, N, 3)), ring)

W, H = 256, 4
x = (np.arange(W) + .5) / W
for name, c in dict(death='#1fa89a', fortune='#e3aa2b', war='#c9363b', genesis='#5aae3c', time='#2f8fd8', bonds='#9b5de5').items():
    pale = np.interp(x, [.25, .5, .75], [0, .6, 0])[:, None]
    line = rgb(c) * (1 - pale) + 255 * pale
    save(f'line-{name}', np.broadcast_to(line, (H, W, 3)), np.broadcast_to(np.interp(x, [0, .25, .75, 1], [0, 1, 1, 0]), (H, W)))
