import { Matrix3, Texture, LinearFilter, NoColorSpace } from 'three';

/* The filmed clips of him, cut out frame by frame (public/clips/<d|m>/<clip>/NNN.webp)
   plus, per frame, where the black card in his hands is (four corners, y down).

   Scrolling only says where the film *should* be. The playhead then walks there at
   (about) the speed it was filmed, so every movement keeps its natural timing –
   a fast flick of the wheel does not turn him into a puppet. */

const FPS = 15;
const CACHE = 48; // decoded frames kept around the playhead

/* homography: unit square (y down) → quad (tl, tr, br, bl), returned inverted (quad → square) */
function squareToQuad(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dy1 = y1 - y2,
    dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    c = x0;
  const d = y1 - y0 + g * y1,
    e = y3 - y0 + h * y3,
    f = y0;
  // Matrix3.set takes row-major
  return new Matrix3().set(a, b, c, d, e, f, g, h, 1);
}

export async function createFootage({ base, mobile, onFirst }) {
  const meta = await fetch(`${base}clips/clips.json`).then((r) => r.json());
  const dir = `${base}clips/${mobile ? 'm' : 'd'}/`;
  const clips = {};
  for (const [name, m] of Object.entries(meta)) {
    clips[name] = { name, n: m.n, quads: m.quads, blobs: new Array(m.n), dur: (m.n - 1) / FPS };
  }

  // ---- downloads: everything, in the order it is needed (hero first)
  const order = ['idle', 'spin', 'side', 'catch', 'flip', 'walk'].filter((c) => clips[c]);
  let want = null; // clip to fetch next, set by the playhead
  const pending = [];
  for (const c of order) for (let i = 0; i < clips[c].n; i++) pending.push([c, i]);
  const fetchOne = async (c, i, tries = 3) => {
    const url = `${dir}${c}/${String(i).padStart(3, '0')}.webp`;
    for (let k = 0; k < tries; k++) {
      try {
        const r = await fetch(url);
        if (r.ok) return (clips[c].blobs[i] = await r.blob());
      } catch {}
      await new Promise((res) => setTimeout(res, 600));
    }
  };
  async function worker() {
    while (pending.length) {
      let k = 0;
      if (want) {
        const j = pending.findIndex(([c]) => c === want);
        if (j >= 0) k = j;
      }
      const [c, i] = pending.splice(k, 1)[0];
      await fetchOne(c, i);
    }
  }
  // the first clip must be there before the curtain goes up
  await Promise.all(Array.from({ length: clips.idle.n }, (_, i) => fetchOne('idle', i)));
  pending.splice(0, clips.idle.n);
  onFirst?.();
  for (let w = 0; w < 4; w++) worker();

  // ---- decoded frames (small LRU)
  const decoded = new Map(); // key -> {bmp, used}
  const decoding = new Set();
  let stamp = 0;
  function get(c, i) {
    const key = c + i;
    const d = decoded.get(key);
    if (d) {
      d.used = ++stamp;
      return d.bmp;
    }
    const blob = clips[c].blobs[i];
    if (blob && !decoding.has(key)) {
      decoding.add(key);
      createImageBitmap(blob)
        .then((bmp) => {
          decoded.set(key, { bmp, used: ++stamp });
          if (decoded.size > CACHE) {
            let old = null;
            for (const [k, v] of decoded) if (!old || v.used < old[1].used) old = [k, v];
            old[1].bmp.close?.();
            decoded.delete(old[0]);
          }
        })
        .catch(() => {})
        .finally(() => decoding.delete(key));
    }
    return null;
  }
  // ask for the frames just ahead of (and behind) the playhead
  function warm(c, i) {
    const n = clips[c].n;
    for (let k = -3; k <= 8; k++) {
      const j = i + k;
      if (j >= 0 && j < n) get(c, j);
    }
  }

  // ---- textures: two frames, cross-faded
  const mk = () => {
    const t = new Texture();
    t.colorSpace = NoColorSpace;
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
    t.magFilter = LinearFilter;
    return t;
  };
  const texA = mk(),
    texB = mk();
  const shown = { a: null, b: null };
  function show(tex, slot, bmp) {
    if (shown[slot] === bmp) return;
    shown[slot] = bmp;
    tex.image = bmp;
    tex.needsUpdate = true;
  }

  // ---- playhead
  const head = { clip: 'idle', t: 0, cut: 0 };
  const card = new Matrix3();
  const api = {
    texA,
    texB,
    mix: 0,
    card,
    cardOn: 0,
    clip: 'idle',
    ready: false,
    aspect: 9 / 16,
    clips,
    /**
     * target: { clip, t (seconds) } – or { clip, loop: true } for a slow ping-pong.
     * Returns true when a cut happened (the stage can cover it with a flicker).
     */
    update(dt, target, time, reduced) {
      const c = clips[target.clip] ? target.clip : 'idle';
      let cut = false;
      want = c;
      if (c !== head.clip) {
        head.clip = c;
        head.t = target.loop ? 0 : target.t;
        cut = true;
      } else if (target.loop) {
        const d = clips[c].dur;
        const ph = (time * 0.55) % (2 * d);
        head.t = ph < d ? ph : 2 * d - ph;
      } else {
        const diff = target.t - head.t;
        // natural speed; catches up a little faster when far behind
        const speed = reduced ? 50 : Math.min(2.6, 1 + Math.max(0, Math.abs(diff) - 0.6) * 1.2);
        const step = speed * dt;
        head.t = Math.abs(diff) <= step ? target.t : head.t + Math.sign(diff) * step;
      }
      const cl = clips[c];
      head.t = Math.max(0, Math.min(cl.dur, head.t));
      const f = head.t * FPS;
      let i0 = Math.floor(f);
      let i1 = Math.min(cl.n - 1, i0 + 1);
      let m = f - i0;
      warm(c, i0);
      let a = get(c, i0),
        b = get(c, i1);
      // missing frame: fall back to the nearest one we have
      if (!a) {
        for (let k = 1; k < 12 && !a; k++) a = get(c, i0 - k) || get(c, i0 + k);
        if (!a) return cut;
        b = a;
        m = 0;
        i1 = i0;
      }
      if (!b) {
        b = a;
        m = 0;
      }
      show(texA, 'a', a);
      show(texB, 'b', b);
      api.mix = m;
      api.aspect = a.width / a.height;
      api.ready = true;
      api.clip = c;
      api.t = head.t;
      api.dur = cl.dur;

      // the card: blend the two frames' corners, fade where it is not tracked
      const qa = cl.quads[i0],
        qb = cl.quads[i1];
      const q = qa && qb ? qa.map((p, k) => [p[0] + (qb[k][0] - p[0]) * m, p[1] + (qb[k][1] - p[1]) * m]) : qa || qb;
      const on = (qa ? 1 - m : 0) + (qb ? m : 0);
      if (q) {
        card.copy(squareToQuad(q)).invert();
        const len = (p, r) => Math.hypot((p[0] - r[0]) * 9, (p[1] - r[1]) * 16);
        api.cardAspect = (len(q[0], q[1]) + len(q[3], q[2])) / Math.max(1e-3, len(q[0], q[3]) + len(q[1], q[2]));
      }
      api.cardOn += (on - api.cardOn) * Math.min(1, dt * 14);
      if (cut) api.cardOn = on;
      api.quad = q;
      return cut;
    },
    /** is a point (frame uv, y down) on the card? */
    onCard(u, v) {
      if (!api.quad || api.cardOn < 0.6) return false;
      const e = card.elements; // column-major
      const x = e[0] * u + e[3] * v + e[6];
      const y = e[1] * u + e[4] * v + e[7];
      const w = e[2] * u + e[5] * v + e[8];
      const cu = x / w,
        cv = y / w;
      return cu > 0 && cu < 1 && cv > 0 && cv < 1;
    },
  };
  return api;
}
