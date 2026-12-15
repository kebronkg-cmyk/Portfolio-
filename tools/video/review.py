import os, json, sys
import numpy as np, cv2

R = '/tmp/claude-0/s/710641090683/scratchpad/vid/'
qfile = sys.argv[1] if len(sys.argv) > 1 else 'quads_raw.json'
Q = json.load(open(R + qfile))
os.makedirs(R + 'review', exist_ok=True)
for clip, qs in Q.items():
    d = R + 'raw/' + clip + '/'
    fs = sorted(os.listdir(d))
    tiles = []
    for i, f in enumerate(fs):
        img = cv2.resize(cv2.imread(d + f), (144, 256))
        q = qs[i]
        if q:
            p = (np.array(q) * [144, 256]).astype(np.int32)
            cv2.polylines(img, [p.reshape(-1, 1, 2)], True, (0, 255, 0), 1)
            cv2.circle(img, tuple(p[0]), 3, (0, 0, 255), -1)
        cv2.putText(img, str(i), (3, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 255), 1)
        tiles.append(img)
    cols = 14
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
    cv2.imwrite(R + 'review/' + clip + '.jpg', np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 80])
