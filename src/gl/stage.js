import {
  AlwaysDepth,
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Matrix3,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  TextureLoader,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { COMPOSITE_FRAG } from './compositeShader.js';
import { createFootage } from './footage.js';
import { createParticles, sampleText } from './particles.js';
import { createPost } from './post.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const NEAR = 0.1;
const FAR = 40;
const WALL_Z = -7;
const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

/* The film stands on a plane at z = 0: head near y ≈ 0, the cut at the legs well below the screen. */
const FIG_H = 3.3;
const FIG_Y = -2.55;

/* For each clip: when (seconds) the card is held still in front of him. */
export const HOLD = { spin: 4.55, side: 2.3, catch: 1.9, flip: 1.45, walk: 0 };

/* the three big words on the wall, each set to the full width */
function wordsTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  const font = (s) => `900 ${s}px "Geist Variable", sans-serif`;
  const rows = lines.map((l) => {
    ctx.font = font(100);
    const w = ctx.measureText(l).width;
    const size = (2040 / w) * 100;
    return { l, size, cap: size * 0.72 };
  });
  const gap = 34;
  const total = rows.reduce((a, r) => a + r.cap, 0) + gap * (rows.length - 1);
  const k = Math.min(1, 1010 / total);
  let y = (1024 - total * k) / 2;
  rows.forEach((r) => {
    ctx.font = font(r.size * k);
    y += r.cap * k;
    ctx.fillText(r.l, 4 + (2040 * (1 - k)) / 2 - r.size * k * 0.035, y);
    y += gap * k;
  });
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  return t;
}

export async function createStage({ canvas, base, projects, sheets, contactSheet, words, statement, mobile, reducedMotion, instant, onProgress }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // colours are authored display-referred
  let dpr = Math.min(window.devicePixelRatio || 1, mobile ? 2 : 1.5);

  const N = projects.length;
  const CONTACT = N;
  const clipOf = projects.map((p, i) => p.clip || ['spin', 'side', 'catch', 'flip'][i % 4]);
  onProgress?.(0.1);

  // ---- the film (the first clip is loaded before we go on)
  const footage = await createFootage({ base, mobile, onFirst: () => onProgress?.(0.5) });

  // ---- project pictures
  const loader = new TextureLoader();
  const load = (src, tries = 3) =>
    new Promise((res) =>
      loader.load(
        src,
        (t) => {
          t.colorSpace = NoColorSpace;
          t.minFilter = LinearFilter;
          t.generateMipmaps = false;
          t.anisotropy = 4;
          res(t);
        },
        undefined,
        () => (tries > 1 ? setTimeout(() => load(src + (src.includes('?') ? '&' : '?') + 'r=' + tries, tries - 1).then(res), 700) : res(null)),
      ),
    );
  const texes = await Promise.all(sheets.map((s) => load(s)));
  const contactTex = new CanvasTexture(contactSheet);
  contactTex.colorSpace = NoColorSpace;
  contactTex.minFilter = LinearFilter;
  contactTex.generateMipmaps = false;
  texes.push(contactTex);
  const aspectOf = (t) => (t?.image ? t.image.width / t.image.height : 1);
  onProgress?.(0.75);

  // ---- one camera for everything
  const cam = { pos: new Vector3(), mat: new Matrix3(), tan: 0.354, aspect: 1 };
  const camU = { uCamPos: { value: cam.pos }, uCamMat: { value: cam.mat }, uTanFov: { value: cam.tan }, uAspect: { value: 1 } };
  const cam3 = new PerspectiveCamera(40, 1, NEAR, FAR);

  const compMat = new ShaderMaterial({
    uniforms: {
      ...camU,
      tFrameA: { value: footage.texA },
      tFrameB: { value: footage.texB },
      uMix: { value: 0 },
      uFigRect: { value: new Vector4(-(FIG_H * 9) / 32, FIG_Y, (FIG_H * 9) / 16, FIG_H) },
      uCard: { value: footage.card },
      uCardOn: { value: 0 },
      uCardAspect: { value: 1 },
      tSheet: { value: texes[0] },
      uSheetAspect: { value: aspectOf(texes[0]) },
      uHover: { value: 0 },
      tWords: { value: wordsTexture(words) },
      uRes: { value: new Vector2(1, 1) },
      uGlow: { value: 0 },
      uFigDim: { value: 1 },
      uWordsRect: { value: [0, 0, 1, 1] },
      uWordsOn: { value: 1 },
      uWallZ: { value: WALL_Z },
      uNear: { value: NEAR },
      uFar: { value: FAR },
      uIntro: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: true,
    depthFunc: AlwaysDepth,
    depthWrite: true,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), compMat);
  quad.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(quad);
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const mainRT = new WebGLRenderTarget(4, 4, { type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
  mainRT.texture.colorSpace = NoColorSpace;

  // ---- the swarm and its one sentence
  const particles = createParticles({ count: mobile ? 7000 : 12000 });
  const pScene = new Scene();
  pScene.add(particles.points);
  function setStatement(lines) {
    particles.setText(sampleText(lines, particles.points.geometry.attributes.position.count));
  }
  setStatement(statement);
  onProgress?.(0.9);

  const post = createPost(renderer, mainRT.texture);
  post.material.uniforms.uQuality.value = mobile ? 0.6 : 1;
  post.material.uniforms.uPower.value = 0;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const s = new Vector2();
    renderer.getDrawingBufferSize(s);
    mainRT.setSize(s.x, s.y);
    compMat.uniforms.uRes.value.copy(s);
    post.material.uniforms.uRes.value.copy(s);
    cam.aspect = s.x / s.y;
    camU.uAspect.value = cam.aspect;
    particles.uniforms.uPixelRatio.value = s.y / h;
    api.aspect = cam.aspect;
  }

  const state = {
    hero: 0,
    pitch: 0,
    work: 0,
    sectors: 0,
    process: 0,
    contact: 0,
    section: 'hero',
    velocity: 0,
    pointer: new Vector2(),
    ps: new Vector2(),
    pointerAt: -10,
    hovered: false,
    active: -1,
    shown: 0,
    introStart: -1,
    running: true,
    glitch: 0,
    flash: 0,
    glow: 0,
    form: 0,
    sheetFade: 1,
    // smoothed camera parameters
    phi: 0,
    dist: mobile ? 5.4 : 4.7,
    pan: 0,
    look: -0.5,
    dim: 1,
    wordsOn: 1,
  };

  /* which project is up in the work section, and how far into it */
  function workSlot() {
    const u = clamp(state.work, 0, 0.9999) * N;
    const i = Math.floor(u);
    return { i, c: u - i };
  }

  /* where the film should be for this moment of the page */
  function filmTarget() {
    const s = state;
    if (s.section === 'work') {
      const { i, c } = workSlot();
      const clip = clipOf[i];
      const dur = footage.clips[clip]?.dur ?? 1;
      const hold = HOLD[clip] ?? dur * 0.6;
      const t = c < 0.5 ? ease(ramp(c, 0.03, 0.5)) * hold : hold + ramp(c, 0.5, 0.95) * (dur - hold);
      return { clip, t, sheet: i };
    }
    if (s.section === 'contact') {
      const dur = footage.clips.walk?.dur ?? 1;
      return { clip: 'walk', t: ease(ramp(s.contact, 0.04, 0.62)) * dur, sheet: CONTACT };
    }
    return { clip: 'idle', loop: true, sheet: -1 };
  }

  /* where the camera wants to be for each moment of the page */
  function cameraGoal() {
    const s = state;
    const wide = cam.aspect > 1.05;
    const g = { phi: 0, dist: wide ? 4.6 : 5.6, pan: 0, look: wide ? -0.45 : -0.75, dim: 1, words: 0 };
    switch (s.section) {
      case 'hero':
        g.words = 1;
        g.phi = (s.hero - 0.5) * 0.08;
        break;
      case 'pitch':
        g.phi = lerp(-0.08, 0.08, s.pitch);
        g.dist = wide ? 5.3 : 6.2;
        g.dim = lerp(1, 0.22, ramp(s.pitch, 0.03, 0.14)) + ramp(s.pitch, 0.88, 1) * 0.78;
        g.words = (1 - ramp(s.pitch, 0.02, 0.14)) * 0.4;
        break;
      case 'work': {
        const { c } = workSlot();
        const show = ease(ramp(c, 0.32, 0.55)) * (1 - ease(ramp(c, 0.95, 1)));
        g.dist = lerp(wide ? 4.8 : 5.7, wide ? 4.05 : 4.6, show);
        g.look = lerp(wide ? -0.45 : -0.7, wide ? -0.65 : -0.95, show);
        g.pan = wide ? lerp(-0.45, -0.6, show) : 0;
        g.words = 0.25;
        break;
      }
      case 'sectors':
      case 'process':
        g.pan = wide ? -1.35 : 0;
        g.dist = wide ? 4.8 : 6.4;
        g.dim = wide ? 0.55 : 0.22;
        g.words = 0.2;
        break;
      default:
        g.dist = wide ? 4.9 : 5.8;
        g.look = wide ? -0.5 : -0.8;
        g.words = 0.3;
    }
    return g;
  }

  const R = new Vector3(),
    Uv = new Vector3(),
    F = new Vector3(),
    target = new Vector3(),
    UP = new Vector3(0, 1, 0);
  function setCamera() {
    const ps = state.ps;
    const phi = state.phi + ps.x * 0.035;
    target.set(state.pan + ps.x * 0.02, state.look, 0);
    cam.pos.set(target.x + Math.sin(phi) * state.dist, state.look + ps.y * 0.06, Math.cos(phi) * state.dist);
    F.copy(target).sub(cam.pos).normalize();
    R.crossVectors(F, UP).normalize();
    Uv.crossVectors(R, F);
    cam.mat.set(R.x, Uv.x, F.x, R.y, Uv.y, F.y, R.z, Uv.z, F.z);
    cam.tan = Math.tan(((cam.aspect > 1.05 ? 39 : 46) * Math.PI) / 360);
    camU.uTanFov.value = cam.tan;
    cam3.position.copy(cam.pos);
    cam3.up.copy(UP);
    cam3.lookAt(target);
    cam3.fov = (Math.atan(cam.tan) * 360) / Math.PI;
    cam3.aspect = cam.aspect;
    cam3.updateProjectionMatrix();
    cam3.updateMatrixWorld();
  }

  /* screen point → point on the film (uv, y down), or null */
  const ld = new Vector3();
  function filmUv(x, y) {
    ld.copy(F).addScaledVector(R, x * cam.aspect * cam.tan).addScaledVector(Uv, y * cam.tan).normalize();
    const t = -cam.pos.z / ld.z;
    if (!(t > 0)) return null;
    const r = compMat.uniforms.uFigRect.value;
    const u = (cam.pos.x + ld.x * t - r.x) / r.z;
    const v = (cam.pos.y + ld.y * t - r.y) / r.w;
    return [u, 1 - v];
  }

  let last = performance.now();
  let time = 0;
  let raf = 0;
  let frames = 0,
    fpsT = 0,
    low = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!state.running) return;
    const real = (now - last) / 1000;
    const dt = Math.min(0.05, real);
    last = now;
    time += dt;

    // fps watchdog (real time): lower the screen's resolution on weak devices
    frames++;
    fpsT += real;
    if (fpsT > 1) {
      const fps = frames / fpsT;
      api.fps = fps;
      frames = 0;
      fpsT = 0;
      if (fps < 40) {
        if ((++low >= 2 || fps < 12) && dpr > 1) {
          dpr = Math.max(1, dpr - 0.25);
          resize();
          low = 0;
        }
      } else low = 0;
    }

    const idle = time - state.pointerAt > 3.5;
    if (idle) state.pointer.set(Math.sin(time * 0.3) * 0.3, Math.sin(time * 0.21 + 1) * 0.15);
    state.ps.lerp(state.pointer, Math.min(1, dt * (idle ? 1 : 3)));

    // ---- the film
    const ft = filmTarget();
    const cut = footage.update(dt, ft, time, reducedMotion);
    if (cut && state.introStart >= 0) state.glitch = Math.max(state.glitch, 0.45);
    // the card's picture changes only while nobody can see it
    if (ft.sheet >= 0 && ft.sheet !== state.shown) {
      if (footage.cardOn < 0.05 || cut) state.shown = ft.sheet;
    }
    const sheetTex = texes[state.shown];
    const cu = compMat.uniforms;
    if (sheetTex && cu.tSheet.value !== sheetTex) {
      cu.tSheet.value = sheetTex;
      cu.uSheetAspect.value = aspectOf(sheetTex);
    }
    const cardWanted = ft.sheet >= 0 && ft.sheet === state.shown ? 1 : 0;
    state.sheetFade += (cardWanted - state.sheetFade) * Math.min(1, dt * 10);
    cu.uMix.value = footage.mix;
    cu.uCardOn.value = footage.cardOn * state.sheetFade;
    cu.uCardAspect.value = footage.cardAspect || 1;
    const presenting = footage.cardOn * state.sheetFade;
    api.presenting = presenting;
    if (state.section === 'work') {
      const { i } = workSlot();
      if (i !== state.active) {
        state.active = i;
        api.onActive?.(i);
      }
    }

    // ---- camera + world
    const g = cameraGoal();
    const k = reducedMotion ? 1 : Math.min(1, dt * 2.4);
    state.phi += (g.phi - state.phi) * k;
    state.dist += (g.dist - state.dist) * k;
    state.pan += (g.pan - state.pan) * k;
    state.look += (g.look - state.look) * k;
    state.dim += (g.dim - state.dim) * Math.min(1, dt * 4);
    state.wordsOn += (g.words - state.wordsOn) * Math.min(1, dt * 3);
    state.glow += ((state.section === 'work' ? 1 : 0) - state.glow) * Math.min(1, dt * 3);
    setCamera();

    const wide = cam.aspect > 1.05;
    // desktop: three lines across the wall; phones: the same block, stretched tall, filling the screen
    cu.uWordsRect.value = wide ? [-6.2, -3.1, 12.4, 6.2] : [-2.6, -3.0, 5.2, 7.6];
    cu.uWordsOn.value = state.wordsOn;
    cu.uGlow.value = state.glow;
    cu.uFigDim.value = state.dim;
    cu.uHover.value += ((state.hovered ? 1 : 0) - cu.uHover.value) * Math.min(1, dt * 8);
    cu.uTime.value = time;
    let intro = 0;
    if (state.introStart >= 0) intro = instant ? 1 : clamp((time - state.introStart) / 1.4);
    cu.uIntro.value = intro;

    // ---- the one sentence: it assembles by itself once you are there (and lets go when you leave)
    const here = state.section === 'pitch' && state.pitch > 0.08 && state.pitch < 0.86;
    state.form = clamp(state.form + (here ? dt / (reducedMotion ? 0.3 : 2.4) : -dt / 0.7));
    const z = 1.4;
    const vw = 2 * ((wide ? 5.3 : 6.2) - z) * cam.tan * cam.aspect;
    const pu = particles.uniforms;
    pu.uXf.value.set(0, (wide ? -0.45 : -0.75) + (wide ? 0.12 : 0.5), z, vw * (wide ? 0.78 : 0.9));
    pu.uForm.value = state.form;
    pu.uTime.value = time;
    pu.uSize.value = mobile ? 0.9 : 1;
    api.formed = state.form > 0.86;

    // ---- post
    state.glitch *= Math.pow(0.015, dt);
    state.flash *= Math.pow(0.004, dt);
    const po = post.material.uniforms;
    po.uTime.value = time;
    po.uGlitch.value = reducedMotion ? 0 : state.glitch;
    po.uFlash.value = reducedMotion ? 0 : state.flash;
    const vel = reducedMotion ? 0 : clamp(state.velocity / 80, -1, 1);
    po.uVelocity.value += (vel - po.uVelocity.value) * Math.min(1, dt * 6);
    if (state.introStart >= 0) po.uPower.value = clamp((time - state.introStart) / 0.35);

    renderer.setRenderTarget(mainRT);
    renderer.autoClear = true;
    renderer.render(quadScene, ortho);
    renderer.autoClear = false;
    renderer.render(pScene, cam3);
    renderer.autoClear = true;
    post.render();
  }

  document.addEventListener('visibilitychange', () => {
    state.running = !document.hidden;
    last = performance.now();
  });

  const api = {
    fps: 60,
    aspect: 1,
    presenting: 0,
    formed: false,
    onActive: null,
    footage,
    start() {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    boot() {
      state.introStart = time;
      state.flash = 0.5;
      state.glitch = 0.7;
    },
    setProgress(p) {
      if (p.section !== state.section) state.glitch = Math.max(state.glitch, 0.35);
      Object.assign(state, p);
    },
    setPointer(x, y) {
      state.pointer.set(x, y);
      state.pointerAt = time;
    },
    glitch(a = 0.4) {
      state.glitch = Math.max(state.glitch, a);
    },
    /* index of the project on the card under the point, 'contact', or null */
    pick(x, y) {
      if (api.presenting < 0.7) return null;
      const uv = filmUv(x, y);
      if (!uv || !footage.onCard(uv[0], uv[1])) return null;
      return state.shown === CONTACT ? 'contact' : state.shown;
    },
    setHovered(v) {
      state.hovered = !!v;
    },
    setContactSheet(c) {
      contactTex.image = c;
      contactTex.needsUpdate = true;
    },
    setStatement,
    destroy() {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
  window.addEventListener('resize', resize);
  resize();
  setCamera();
  onProgress?.(1);
  return api;
}
