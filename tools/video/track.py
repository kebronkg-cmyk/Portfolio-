"""Find the black card in every frame: four corners (tl, tr, br, bl) in 0..1 frame coords, or None.
Sides are fitted as lines (so corners hidden by fingers are extrapolated), the card is followed
from frame to frame, and outliers are dropped and short gaps filled afterwards."""
import os, json
import numpy as np, cv2

R = '/tmp/claude-0/s/710641090683/scratchpad/vid/'
CLIPS = ['idle', 'side', 'catch', 'spin', 'flip', 'walk']


def inter(l1, l2):
    (vx1, vy1, x1, y1), (vx2, vy2, x2, y2) = l1, l2
    A = np.array([[vx1, -vx2], [vy1, -vy2]])
    if abs(np.linalg.det(A)) < 1e-6:
        return None
    t = np.linalg.solve(A, np.array([x2 - x1, y2 - y1]))
    return np.array([x1 + vx1 * t[0], y1 + vy1 * t[0]])


def fit_quad(cnt):
    hull = cv2.convexHull(cnt)
    peri = cv2.arcLength(hull, True)
    poly = cv2.approxPolyDP(hull, 0.006 * peri, True).reshape(-1, 2).astype(np.float64)
    c = poly.mean(0)
    groups = {'t': [], 'b': [], 'l': [], 'r': []}
    n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        d = b - a
        L = np.hypot(*d)
        if L < 6:
            continue
        m = (a + b) / 2
        if abs(d[0]) > abs(d[1]):
            k = 't' if m[1] < c[1] else 'b'
        else:
            k = 'l' if m[0] < c[0] else 'r'
        pts = np.linspace(a, b, max(2, int(L / 3)))
        groups[k].append((L, pts))
    # The top edge is almost never covered (the hands hold the sides and the bottom):
    # it gives the card's rotation; the box then spans everything dark along it.
    g = groups['t'] or groups['b']
    if not g:
        return None
    Lmax = max(L for L, _ in g)
    pts = np.vstack([p for L, p in g if L > 0.35 * Lmax]).astype(np.float32)
    vx, vy, _, _ = cv2.fitLine(pts, cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
    u = np.array([vx, vy]) * (1 if vx >= 0 else -1)
    nrm = np.array([-u[1], u[0]])
    P = poly
    a, b = P @ u, P @ nrm
    a0, a1, b0, b1 = a.min(), a.max(), b.min(), b.max()
    q = [u * a0 + nrm * b0, u * a1 + nrm * b0, u * a1 + nrm * b1, u * a0 + nrm * b1]
    return np.array(q)


def candidates(img):
    H, W = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    v = hsv[..., 2].astype(np.int32)
    s = hsv[..., 1].astype(np.int32)
    dark = ((v < 62) & (s < 120)).astype(np.uint8) * 255
    dark = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    # break thin bridges to hair / beard / trousers
    er = cv2.erode(dark, np.ones((13, 13), np.uint8))
    n, lab = cv2.connectedComponents(er)
    out = []
    for i in range(1, n):
        m = (lab == i).astype(np.uint8)
        if m.sum() < 0.012 * W * H:
            continue
        m = cv2.dilate(m, np.ones((15, 15), np.uint8)) & (dark > 0)
        cnts, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnts, key=cv2.contourArea)
        a = cv2.contourArea(c)
        x, y, w, h = cv2.boundingRect(c)
        if y + h > H * 0.985 or y < H * 0.04:
            continue
        q = fit_quad(c)
        if q is None:
            continue
        qa = cv2.contourArea(q.astype(np.float32).reshape(-1, 1, 2))
        if qa <= 0:
            continue
        ratio = a / qa
        wq = (np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[3])) / 2
        hq = (np.linalg.norm(q[3] - q[0]) + np.linalg.norm(q[2] - q[1])) / 2
        asp = wq / max(hq, 1)
        if not (0.6 < ratio < 1.08) or not (0.75 < asp < 2.0):
            continue
        if not cv2.isContourConvex(q.astype(np.float32).reshape(-1, 1, 2)):
            continue
        out.append((q / [W, H], a / (W * H), ratio))
    return out


def track(frames):
    res = []
    prev = None
    for img in frames:
        cs = candidates(img)
        best, bs = None, -1
        for q, a, ratio in cs:
            sc = a * ratio ** 4
            if prev is not None:
                d = np.abs(q - prev).mean()
                sc *= np.exp(-d / 0.05)
            if sc > bs:
                bs, best = sc, q
        res.append(best)
        prev = best if best is not None else prev
    return res


def clean(qs):
    n = len(qs)
    arr = [None if q is None else np.array(q) for q in qs]
    # drop jumps that do not agree with both neighbours
    for i in range(n):
        if arr[i] is None:
            continue
        nb = [arr[j] for j in (i - 1, i + 1) if 0 <= j < n and arr[j] is not None]
        if nb and all(np.abs(arr[i] - b).max() > 0.06 for b in nb):
            arr[i] = None
    # fill gaps of up to 2 frames
    i = 0
    while i < n:
        if arr[i] is None:
            j = i
            while j < n and arr[j] is None:
                j += 1
            if 0 < i and j < n and j - i <= 2:
                for k in range(i, j):
                    t = (k - i + 1) / (j - i + 1)
                    arr[k] = arr[i - 1] * (1 - t) + arr[j] * t
            i = j
        else:
            i += 1
    # light smoothing over valid runs (keeps the card from shivering)
    sm = list(arr)
    for i in range(n):
        if arr[i] is None:
            continue
        ws = [(arr[j], w) for j, w in ((i - 1, 1), (i, 2), (i + 1, 1)) if 0 <= j < n and arr[j] is not None]
        sm[i] = sum(q * w for q, w in ws) / sum(w for _, w in ws)
    return [None if q is None else q.round(4).tolist() for q in sm]


def main():
    out = {}
    for clip in CLIPS:
        d = R + 'raw/' + clip + '/'
        fs = sorted(os.listdir(d))
        qs = track([cv2.imread(d + f) for f in fs])
        out[clip] = clean(qs)
        print(clip, sum(x is not None for x in out[clip]), '/', len(fs), flush=True)
    json.dump(out, open(R + 'quads.json', 'w'))


if __name__ == '__main__':
    main()
