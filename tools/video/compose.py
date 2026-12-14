"""Cut-out frames for the site: grey picture + alpha matte as WebP, card pixels set to pure black.
Usage: compose.py <clip> [<clip> ...]  (writes into the repo's public/clips)"""
import os, sys, json
import numpy as np, cv2
from PIL import Image

R = '/tmp/claude-0/s/710641090683/scratchpad/vid/'
OUT = '/home/user/Portfolio-/public/clips/'
SIZES = {'d': (432, 768), 'm': (288, 512)}
Q = json.load(open(R + 'quads.json')) if os.path.exists(R + 'quads.json') else {}

# frames where the card box is wrong (checked by eye on the review sheets)
DROP = {'side': [31, 32]}


def valid_quads(clip):
    qs = [None] * 1000  # version 8: nothing in his hands, no card to track
    for i in DROP.get(clip, []):
        qs[i] = None
    n = len(qs)
    # a lone detection would just flicker
    for i in range(n):
        if qs[i] is not None and not any(0 <= j < n and qs[j] is not None for j in (i - 1, i + 1)):
            qs[i] = None
    return qs


clahe = cv2.createCLAHE(clipLimit=1.6, tileGridSize=(6, 6))


def frame(clip, i, q):
    f = '%03d.png' % i
    img = cv2.imread(R + 'raw/' + clip + '/' + f)
    a = cv2.imread(R + 'matte/' + clip + '/' + f, cv2.IMREAD_GRAYSCALE)
    H, W = a.shape
    # keep only what is connected to him (bits of the chair behind his arm go)
    n, lab, stats, _ = cv2.connectedComponentsWithStats((a > 100).astype(np.uint8))
    if n > 2:
        big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        keep = cv2.dilate((lab == big).astype(np.uint8), np.ones((9, 9), np.uint8))
        a = (a * keep).astype(np.uint8)
    # luminance with a little local contrast so the face reads in the dark scene
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    L = clahe.apply(lab[..., 0])
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lum = cv2.addWeighted(L, 0.55, g, 0.45, 0)
    card = np.zeros((H, W), np.uint8)
    if q is not None:
        poly = (np.array(q) * [W, H]).astype(np.int32)
        region = np.zeros((H, W), np.uint8)
        cv2.fillConvexPoly(region, poly, 255)
        region = cv2.dilate(region, np.ones((7, 7), np.uint8))
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        dark = ((hsv[..., 2] < 78) & (hsv[..., 1] < 140)).astype(np.uint8) * 255
        card = cv2.bitwise_and(region, dark)
        card = cv2.morphologyEx(card, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        a = np.maximum(a, card)
    out = {}
    for k, (w, h) in SIZES.items():
        l = cv2.resize(lum, (w, h), interpolation=cv2.INTER_AREA)
        bl = cv2.GaussianBlur(l, (0, 0), 1.1)
        l = cv2.addWeighted(l, 1.6, bl, -0.6, 0)  # sharpen
        l = np.clip(l, 16, 255).astype(np.uint8)  # the person never reaches pure black...
        c = cv2.resize(card, (w, h), interpolation=cv2.INTER_AREA)
        l = np.where(c > 128, 0, l).astype(np.uint8)  # ...so pure black means "card"
        aa = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
        rgba = np.dstack([l, l, l, aa])
        out[k] = Image.fromarray(rgba, 'RGBA')
    return out


# which source frames each clip uses (spin: the long balance is shortened)
SEQ = {
    'idle': [range(30, 60)],
    'spin': [range(12, 63), range(108, 137)],
    'side': [range(0, 50)],
    'catch': [range(6, 66)],
    'flip': [range(0, 51)],
    'walk': [range(0, 62)],
}
meta = json.load(open(OUT + 'clips.json')) if os.path.exists(OUT + 'clips.json') else {}
for clip in sys.argv[1:]:
    qs = valid_quads(clip)
    src = [i for r in SEQ[clip] for i in r]
    for k in SIZES:
        os.makedirs(OUT + k + '/' + clip, exist_ok=True)
    for j, i in enumerate(src):
        for k, im in frame(clip, i, qs[i]).items():
            im.save(OUT + k + '/' + clip + '/%03d.webp' % j, 'WEBP', quality=80, method=5, alpha_quality=90)
    meta[clip] = {'n': len(src), 'fps': 15, 'quads': [qs[i] for i in src]}
    print(clip, len(src), flush=True)
json.dump(meta, open(OUT + 'clips.json', 'w'), separators=(',', ':'))
