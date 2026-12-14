import os, time, sys
LIMIT = int(sys.argv[1]) if len(sys.argv) > 1 else 10**9
done = 0
import numpy as np, cv2
from rembg import new_session, remove

R = '/tmp/claude-0/s/710641090683/scratchpad/vid/'
s = new_session('birefnet-general-lite')
for clip in ['idle', 'catch', 'side', 'flip', 'walk', 'spin']:
    src = R + 'raw/' + clip + '/'
    dst = R + 'matte/' + clip + '/'
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        if os.path.exists(dst + f):
            continue
        k = int(f[:3])
        if clip == 'spin' and not (12 <= k <= 62 or 108 <= k <= 136):
            continue
        if clip == 'catch' and k < 6:
            continue
        if done >= LIMIT:
            sys.exit(3)
        done += 1
        img = cv2.imread(src + f)
        a = np.array(remove(img, session=s, only_mask=True))
        cv2.imwrite(dst + f, a)
    print(clip, 'done', time.strftime('%X'), flush=True)
