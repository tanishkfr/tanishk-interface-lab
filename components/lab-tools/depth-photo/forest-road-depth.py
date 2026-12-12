"""
Builds the depth map that ships with the forest-road sample photo (forest-road-depth.png).

Run from the repository root:  python components/lab-tools/depth-photo/forest-road-depth.py

The map is not a guess from pixel values. It is a small model of the place, written down:

  * the road and the snow beside it are one ground plane; disparity on a ground plane grows
    linearly with the distance below its horizon line, so the road recedes exactly;
  * the forest on either side is a pair of walls, nearer the further they are from the
    vanishing point; a "box tunnel" is the max of ground, walls and an arching canopy;
  * the big shapes the tunnel cannot know about (the spruce, two trunks, the bush banks) are
    drawn by hand as soft regions with their own depth;
  * a local-contrast cue lifts sharp, dark structure and lets hazy, soft structure sink, which is
    what falling snow does to distance;
  * a guided filter then pulls every depth step onto an edge in the photograph itself.

Output: 8-bit grey PNG, 255 = nearest, 1200 x 800.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
SRC = ROOT / "public/lab/depth-photo/forest-road.jpg"
OUT = ROOT / "public/lab/depth-photo/forest-road-depth.png"
OUT_W, OUT_H = 1200, 800

img = Image.open(SRC).convert("RGB")
W, H = img.size
rgb = np.asarray(img, dtype=np.float32) / 255.0
L = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

def poly_mask(pts, feather=12):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in pts], fill=255)
    a = np.asarray(m, dtype=np.float32) / 255.0
    return ndi.gaussian_filter(a, feather) if feather else a

# ---- 1. the tunnel ---------------------------------------------------------------------------
VP_X, HORIZON = 960.0, 560.0
ground = np.clip((yy - HORIZON) / (H - HORIZON), 0, 1) * 0.84
wall_l = np.clip((VP_X - xx) / VP_X, 0, 1) ** 0.95 * 0.80
wall_r = np.clip((xx - (VP_X + 40)) / (W - VP_X - 40), 0, 1) ** 0.95 * 0.74
# overhead branches arch toward the camera as they leave the middle of the frame
arch = np.clip((330 - yy) / 330, 0, 1) ** 1.2 * (0.12 + 0.5 * np.clip(np.abs(xx - VP_X) / 700, 0, 1))
tunnel = np.maximum.reduce([ground, wall_l, wall_r, arch])
# between wall, ground and arch the surfaces meet in soft creases, not knife edges
tunnel = np.clip(ndi.gaussian_filter(tunnel, 6), 0, 1)

# the far end of the lane is a dark opening that sits well behind everything around it
far = poly_mask([(850, 560), (1060, 560), (1075, 700), (860, 700)], 40)
tunnel = tunnel * (1 - 0.55 * far)

D = tunnel.copy()

def paint(mask, depth, strength=1.0):
    """Blends a region toward `depth` (scalar or array)."""
    global D
    a = np.clip(mask * strength, 0, 1)
    D = D * (1 - a) + depth * a

# ---- 2. hand-placed structure ---------------------------------------------------------------
# bush banks stand on the ground, so their depth is the ground depth at their foot
def ground_at(y):
    return np.clip((y - HORIZON) / (H - HORIZON), 0, 1) * 0.84

# right bank: foot runs from the road bend (far) down to the corner (near)
foot_r = 800 + (xx - 1060) * (200 / 540)
bank_r = ndi.gaussian_filter(poly_mask([(1030, 690), (1600, 600), (1600, 1030), (1450, 975), (1300, 925), (1150, 860), (1050, 780)], 0), 10)
paint(bank_r * sstep(1030, 1160, xx), np.maximum(ground_at(foot_r), 0.3), 0.9)

# left bank: dense snow-laden bush hanging over the verge
foot_l = 870 + 0 * xx
bank_l = poly_mask([(0, 0), (330, 0), (400, 300), (440, 640), (420, 830), (300, 900), (0, 940)], 12)
paint(bank_l, 0.62 + 0.2 * np.clip((380 - xx) / 380, 0, 1), 0.85)
# lower left verge bushes
verge_l = poly_mask([(220, 760), (330, 730), (480, 770), (500, 840), (380, 890), (230, 880)], 10)
paint(verge_l, ground_at(850) + 0.03, 0.7)

# the spruce: one solid mass, a little nearer than the forest behind it
fir = poly_mask([(560, 0), (700, 0), (740, 120), (790, 280), (810, 430), (800, 540), (745, 600),
                 (600, 640), (470, 590), (385, 520), (420, 420), (455, 300), (490, 180), (520, 80)], 14)
dark = ndi.gaussian_filter((L < 0.5).astype(np.float32), 5)
fir_core = np.clip(fir * (0.55 + 0.6 * dark), 0, 1)
paint(fir_core, 0.40 + 0.04 * np.clip((yy - 200) / 400, 0, 1), 0.92)

# its trunk reaches the ground behind the verge
trunk_f = poly_mask([(572, 560), (612, 560), (606, 722), (574, 722)], 4)
paint(trunk_f, ground_at(718) + 0.12, 0.9)

# two oaks on the right, each with its own trunk depth; their limbs reach back toward the lane
trunk_r1 = poly_mask([(1228, 0), (1292, 0), (1298, 560), (1268, 720), (1236, 700), (1240, 400)], 6)
paint(trunk_r1, 0.46, 0.9)
trunk_r2 = poly_mask([(1442, 0), (1540, 0), (1545, 380), (1530, 730), (1470, 720), (1455, 420)], 6)
paint(trunk_r2, 0.7, 0.95)

# the thin far trunks at the left of the spruce
trunk_l = poly_mask([(414, 0), (448, 0), (446, 380), (414, 400)], 5)
paint(trunk_l, 0.34, 0.8)

# the long limb that sweeps from the right oak toward the spruce: near at its root, far at its tip
limb = poly_mask([(820, 120), (1000, 160), (1180, 200), (1450, 190), (1450, 340), (1180, 320), (1000, 250), (830, 190)], 16)
limb_d = 0.30 + 0.42 * np.clip((xx - 820) / 640, 0, 1)
paint(limb, limb_d, 0.55)

# ---- 3. what the photograph itself says about distance --------------------------------------
# local contrast: snowfall washes out distant structure, so crisp, dark detail reads near
hp = L - ndi.gaussian_filter(L, 3)
energy = np.sqrt(ndi.gaussian_filter(hp * hp, 10))
energy = ndi.gaussian_filter(energy, 14)
e = np.clip((energy - np.percentile(energy, 4)) / (np.percentile(energy, 96) - np.percentile(energy, 4)), 0, 1)
darkness = 1 - ndi.gaussian_filter(L, 12)
dd = np.clip((darkness - np.percentile(darkness, 3)) / (np.percentile(darkness, 97) - np.percentile(darkness, 3)), 0, 1)
cue = 0.7 * e + 0.3 * dd
D = D + (cue - 0.5) * 0.16 * (0.4 + 0.6 * sstep(0.0, 0.4, D))

# ---- 4. snap every depth step to an edge in the photo ---------------------------------------
def box(a, r):
    return ndi.uniform_filter(a, size=2 * r + 1, mode="nearest")

def guided(p, guide, r, eps):
    mi, mp = box(guide, r), box(p, r)
    cov = box(guide * p, r) - mi * mp
    var = box(guide * guide, r) - mi * mi
    a = cov / (var + eps)
    b = mp - a * mi
    return box(a, r) * guide + box(b, r)

Dg = guided(D.astype(np.float32), L.astype(np.float32), 9, 4e-3)
D = 0.35 * D + 0.65 * Dg
D = np.clip(D, 0, 1)
D = ndi.gaussian_filter(D, 1.2)

lo, hi = np.percentile(D, 0.5), np.percentile(D, 99.7)
D = np.clip((D - lo) / (hi - lo), 0, 1)

out = Image.fromarray((D * 255 + 0.5).astype(np.uint8), "L").resize((OUT_W, OUT_H), Image.LANCZOS)
out.save(OUT, optimize=True)

if "--preview" in sys.argv:
    prev = ROOT / ".shots"
    prev.mkdir(exist_ok=True)
    big = out.resize((W, H), Image.BILINEAR)
    big.save(prev / "forest-depth-big.png")
    # false colour over the photograph
    a = np.asarray(big, dtype=np.float32) / 255.0
    r = np.clip(a * 2 - 0.2, 0, 1)
    g = np.clip(1 - np.abs(a - 0.5) * 2.4, 0, 1)
    b = np.clip(1.1 - a * 2, 0, 1)
    col = np.stack([r, g, b], -1)
    over = np.asarray(img, dtype=np.float32) / 255.0 * 0.45 + col * 0.55
    Image.fromarray((over * 255).astype(np.uint8)).save(prev / "forest-depth-overlay.png")
print("wrote", OUT, OUT.stat().st_size, "bytes")
