import { site, projects, copy } from './content.js';
import { applyLang, getLang, setLangStored, t } from './ui/i18n.js';
import { createPreloader } from './ui/preloader.js';
import { createCursor } from './ui/cursor.js';
import { scramble } from './ui/scramble.js';

const BASE = import.meta.env.BASE_URL;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const pad = (n) => String(n).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => innerWidth < 860;
const debug = new URLSearchParams(location.search).has('debug');

let lang = getLang();
applyLang(lang);

const preloader = createPreloader();
const cursor = createCursor();
const imageUrls = (i) => projects[i].images.map((f) => `${BASE}projects/${projects[i].slug}/${f}`);

/* ---------------------------------------------------------------------------
   Layout: one screen per step. "Work" holds every project plus the one sentence.
   --------------------------------------------------------------------------- */
const N = projects.length;
// the sentence sits between the second and the third project
const SLOTS = projects.map((_, i) => i);
SLOTS.splice(Math.min(2, N), 0, 'statement');
$('.sec--work').style.setProperty('--len', SLOTS.length * 100);
$('.js-card-total').textContent = pad(N);

// the sites themselves, large: the desktop view with the phone view in front
const host = (p) => (p.url || p.slug).replace(/^https?:\/\//, '').replace(/\/$/, '');
$('.js-show').innerHTML = projects
  .map(
    (p, i) => `<figure class="shot" data-i="${i}"><div class="shot__wrap">
  <div class="shot__site"><div class="shot__bar"><i></i><i></i><i></i><span>${host(p)}</span></div><img src="${BASE}projects/${p.slug}/${p.images[0]}" alt="" decoding="async" /></div>
  <div class="shot__phone"><img src="${BASE}projects/${p.slug}/m.jpg" alt="" decoding="async" /></div>
</div></figure>`,
  )
  .join('');
const shots = $$('.shot');
// the little tags sit in the hero's text box, so nothing covers the big words
$('.hero__right').prepend($('.js-hero-meta'));
$('.js-show').addEventListener('click', (e) => {
  const f = e.target.closest('.shot.is-in');
  if (f) openProject(+f.dataset.i);
});

/* ---------------------------------------------------------------------------
   Sections + progress
   --------------------------------------------------------------------------- */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const html = document.documentElement;
const sections = $$('.sec').map((el) => ({ el, name: el.dataset.section, top: 0, len: 1 }));
function measure() {
  const vh = innerHeight;
  sections.forEach((s) => {
    s.top = s.el.offsetTop;
    s.len = Math.max(1, s.el.offsetHeight - vh);
  });
}
measure();

let stage = null;
let current = 'hero';
let activeProject = 0;
let slot = -1;
const progress = { hero: 0, work: 0, sectors: 0, process: 0, contact: 0 };

const show = (els, on) => [].concat(els).forEach((el) => el && el.classList.toggle('is-hidden', !on));

/* "Who for" and "process": the whole topic comes in at once (staggered) and stays. */
const groupOn = { sectors: null, process: null };
function setGroup(key, root, on) {
  if (groupOn[key] === on) return;
  groupOn[key] = on;
  const el = $(root);
  el.classList.toggle('is-in', on);
  const big = $('.js-bigword', el);
  big.classList.toggle('is-on', on);
  if (on) scramble(big, t(lang, key + 'Label').toUpperCase());
}

/* which slot of "work" is up: the old site flies out, the next one flies in */
function setSlot(k) {
  if (k === slot) return;
  slot = k;
  const at = SLOTS.indexOf.bind(SLOTS);
  shots.forEach((el) => {
    const s = at(+el.dataset.i);
    el.classList.toggle('is-in', s === k);
    el.classList.toggle('is-past', s < k);
  });
  const p = SLOTS[k];
  if (typeof p === 'number' && p !== activeProject) setActive(p);
}

let targetY = 0;
function update(scroll) {
  const mid = scroll + innerHeight * 0.5;
  for (const s of sections) {
    progress[s.name] = clamp((scroll - s.top) / s.len);
    if (mid >= s.top && mid < s.top + s.el.offsetHeight) current = s.name;
  }
  const is = (n) => current === n;
  const work = sections.find((s) => s.name === 'work');
  // while gliding, the slot follows where we are going, so the next site is already on its way
  const ref = animating ? targetY : scroll;
  const k = Math.round(clamp((ref - work.top) / work.len) * (SLOTS.length - 1));
  setSlot(is('work') ? k : ref < work.top ? -1 : SLOTS.length);
  const statement = is('work') && SLOTS[k] === 'statement';

  show($$('.sec--hero .js-reveal'), is('hero'));
  show($$('.js-work-ui'), is('work') && !statement);
  setGroup('sectors', '.js-sectors', is('sectors'));
  setGroup('process', '.js-process', is('process'));
  show($('.js-contact'), is('contact'));
  show($('.js-footer'), is('contact'));

  stage?.setProgress({ ...progress, pitch: 0.5, section: statement ? 'pitch' : current, velocity: 0 });
  statementOn = statement;
}
let statementOn = false;

/* ---------------------------------------------------------------------------
   Steps: one wheel turn, one swipe or one key = exactly one step.
   --------------------------------------------------------------------------- */
let steps = [0];
function computeStops() {
  const at = (name, p) => {
    const s = sections.find((x) => x.name === name);
    return Math.round(s.top + s.len * p);
  };
  steps = [0, ...SLOTS.map((_, k) => at('work', k / (SLOTS.length - 1))), at('sectors', 0), at('process', 0), at('contact', 0)];
}
let idx = 0,
  animating = false,
  ready = false,
  tween = 0;
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const nearest = (y) => steps.reduce((b, v, i) => (Math.abs(v - y) < Math.abs(steps[b] - y) ? i : b), 0);
function go(i, dur) {
  idx = clamp(Math.round(i), 0, steps.length - 1);
  const from = scrollY;
  const to = (targetY = steps[idx]);
  cancelAnimationFrame(tween);
  const d = reduced ? 0.01 : (dur ?? clamp(0.55 + (Math.abs(to - from) / innerHeight) * 0.25, 0.75, 1.5));
  if (Math.abs(to - from) < 1) {
    animating = false;
    return update(scrollY);
  }
  animating = true;
  const t0 = performance.now();
  const stepT = (now) => {
    const x = clamp((now - t0) / (d * 1000));
    scrollTo(0, from + (to - from) * easeIO(x));
    update(scrollY);
    if (x < 1) tween = requestAnimationFrame(stepT);
    else {
      animating = false;
      doneAt = performance.now();
      update(scrollY);
    }
  };
  tween = requestAnimationFrame(stepT);
}
const blocked = () => overlays.some((o) => o.el.classList.contains('is-open'));

let doneAt = 0,
  lastWheel = 0,
  lastMag = 0;
addEventListener(
  'wheel',
  (e) => {
    if (blocked() || e.ctrlKey) return;
    e.preventDefault();
    const now = performance.now();
    const gap = now - lastWheel;
    const mag = Math.abs(e.deltaY);
    lastWheel = now;
    // a new gesture, not the tail of the last one (trackpads keep sending for a while)
    const fresh = gap > 180 || mag > lastMag * 2.2 + 4;
    lastMag = mag;
    // a short pause after each step swallows what is left of the swing
    if (!ready || animating || now - doneAt < 380 || !fresh || mag < 2) return;
    go(idx + Math.sign(e.deltaY));
  },
  { passive: false },
);
let ty = null,
  tx = 0;
addEventListener(
  'touchstart',
  (e) => {
    if (blocked()) return;
    ty = e.touches[0].clientY;
    tx = e.touches[0].clientX;
  },
  { passive: true },
);
addEventListener(
  'touchmove',
  (e) => {
    if (ty !== null && !blocked()) e.preventDefault();
  },
  { passive: false },
);
addEventListener(
  'touchend',
  (e) => {
    if (ty === null) return;
    const dy = ty - e.changedTouches[0].clientY;
    const dx = tx - e.changedTouches[0].clientX;
    ty = null;
    if (ready && !animating && Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) go(idx + Math.sign(dy));
  },
  { passive: true },
);
addEventListener('keydown', (e) => {
  if (!ready || blocked() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  let d = 0;
  if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) d = 1;
  else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) d = -1;
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    return go(e.key === 'Home' ? 0 : steps.length - 1);
  }
  if (!d || (e.key === ' ' && e.target.tagName === 'BUTTON')) return;
  e.preventDefault();
  if (!animating) go(idx + d);
});
// scrollbar, find-in-page & co.: let it happen, then settle on the nearest step
let settleT = 0;
addEventListener(
  'scroll',
  () => {
    if (animating) return;
    update(scrollY);
    clearTimeout(settleT);
    settleT = setTimeout(() => !animating && ready && !blocked() && go(nearest(scrollY)), 180);
  },
  { passive: true },
);
addEventListener('resize', () => {
  measure();
  computeStops();
  if (!animating) scrollTo(0, (targetY = steps[idx]));
  update(scrollY);
});
if (debug) window.__goto = (i) => go(i, 0.01);

const pitchLine = $('.js-statement-text');
function raf() {
  // the sentence appears once the swarm has written the words (or right away without WebGL)
  const on = statementOn && (stage ? stage.formed : true);
  if (pitchLine.classList.contains('is-active') !== on) pitchLine.classList.toggle('is-active', on);
  requestAnimationFrame(raf);
}
requestAnimationFrame(raf);

/* anchors: straight to the step of that section */
const stepOf = (name) => {
  const s = sections.find((x) => x.name === name);
  return Math.max(0, steps.findIndex((v) => v >= s.top - 1));
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  closeMenu();
  const h = a.getAttribute('href');
  const el = h === '#top' ? null : $(h);
  const s = el && sections.find((x) => x.el === el);
  go(s ? stepOf(s.name) : 0);
});
$('.js-back').addEventListener('click', () => go(0));

/* ---------------------------------------------------------------------------
   Work card + list
   --------------------------------------------------------------------------- */
function setActive(i) {
  activeProject = i;
  const p = projects[i];
  $$('.js-work-list li').forEach((li) => li.classList.toggle('is-active', +li.dataset.index === i));
  $('.js-card-num').textContent = pad(i + 1);
  $('.js-card-title').textContent = p.title;
  $('.js-card-kind').textContent = `${p.kind?.[lang] ?? ''} — ${p.year}`;
  $('.js-card-info').textContent = p.info[lang] ?? p.info.de;
  const card = $('.js-work-card');
  card.classList.remove('is-switching');
  void card.offsetWidth;
  card.classList.add('is-switching');
}
setActive(0);

document.addEventListener('click', (e) => {
  const b = e.target.closest('.js-work-list button');
  if (b) go(1 + SLOTS.indexOf(+b.dataset.index));
});
$('.js-card-open').addEventListener('click', () => openProject(activeProject));

/* ---------------------------------------------------------------------------
   Overlays: menu, project, form
   --------------------------------------------------------------------------- */
let lastFocus = null;
const overlays = [];
function makeOverlay(el, focus) {
  const o = {
    el,
    open() {
      if (el.classList.contains('is-open')) return;
      overlays.forEach((x) => x !== o && x.close(true));
      lastFocus = document.activeElement;
      el.classList.add('is-open');
      el.setAttribute('aria-hidden', 'false');
      html.classList.add('is-locked');
      stage?.glitch(0.7);
      setTimeout(() => $(focus, el)?.focus?.(), 60);
    },
    close(silent) {
      if (!el.classList.contains('is-open')) return;
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
      if (!silent) {
        html.classList.remove('is-locked');
        lastFocus?.focus?.();
      }
    },
  };
  overlays.push(o);
  return o;
}

const menuBtn = $('.js-menu-open');
const menu = makeOverlay($('#menu'), '.js-menu-close');
function closeMenu() {
  menu.close();
  menuBtn.setAttribute('aria-expanded', 'false');
}
menuBtn.addEventListener('click', () => {
  menu.open();
  menuBtn.setAttribute('aria-expanded', 'true');
});
$('.js-menu-close').addEventListener('click', closeMenu);
const clock = $('.js-clock');
const tick = () => {
  try {
    clock.textContent = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', timeZone: site.timezone }).format(new Date()) + ' · ' + site.timezone.split('/').pop().replace('_', ' ');
  } catch {
    clock.textContent = new Date().toLocaleTimeString();
  }
};
tick();
setInterval(tick, 10000);

const pov = makeOverlay($('.project'), '.js-p-close');
let pIndex = 0,
  pImg = 0,
  pUrls = [];
function openProject(i) {
  pIndex = i;
  const p = projects[i];
  $('.js-p-title').textContent = p.title;
  $('.js-p-kind').textContent = `${p.kind?.[lang] ?? ''} — ${p.year}`;
  $('.js-p-info').textContent = p.info[lang] ?? p.info.de;
  const visit = $('.js-p-visit');
  visit.hidden = !p.url;
  if (p.url) visit.href = p.url;
  pUrls = imageUrls(i);
  $('.js-p-count').textContent = pUrls.length;
  $('.js-p-dots').innerHTML = pUrls.map((_, k) => `<button aria-label="${k + 1}" data-k="${k}"></button>`).join('');
  showImg(0);
  pov.open();
}
function showImg(k) {
  pImg = (k + pUrls.length) % pUrls.length;
  const img = $('.js-p-img');
  img.src = pUrls[pImg];
  img.alt = `${projects[pIndex].title} – ${pImg + 1}`;
  $('.js-p-index').textContent = pImg + 1;
  $$('.js-p-dots button').forEach((b, i) => b.setAttribute('aria-current', i === pImg));
  pov.el.classList.remove('is-switching');
  void pov.el.offsetWidth;
  pov.el.classList.add('is-switching');
}
$('.js-p-close').addEventListener('click', () => pov.close());
$('.js-p-prev').addEventListener('click', () => showImg(pImg - 1));
$('.js-p-next').addEventListener('click', () => showImg(pImg + 1));
$('.js-p-dots').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) showImg(+b.dataset.k);
});
let sx = null;
$('.project__frame').addEventListener('pointerdown', (e) => (sx = e.clientX));
$('.project__frame').addEventListener('pointerup', (e) => {
  if (sx === null) return;
  const d = e.clientX - sx;
  if (Math.abs(d) > 40) showImg(pImg + (d < 0 ? 1 : -1));
  sx = null;
});

// enquiry form — every button on the page leads here
const form = $('.js-form');
const modal = makeOverlay($('.js-form-modal'), '.js-form-close');
document.addEventListener('click', (e) => {
  if (e.target.closest('.js-form-open, .js-p-ask')) {
    menuBtn.setAttribute('aria-expanded', 'false');
    modal.open();
  }
});
$('.js-form-close').addEventListener('click', () => modal.close());
modal.el.addEventListener('click', (e) => e.target === modal.el && modal.close());

/* one thing at a time: need → idea & budget → contact details */
let step = 0;
function showStep(n, focus = true) {
  step = Math.max(0, Math.min(2, n));
  $$('.step', form).forEach((el) => el.classList.toggle('is-active', +el.dataset.step === step));
  $$('.form__bar i', form).forEach((el, i) => el.classList.toggle('is-on', i <= step));
  $('.js-step-num').textContent = step + 1;
  $('.js-step-back').style.visibility = step === 0 ? 'hidden' : '';
  $('.js-step-next').hidden = step === 2;
  $('.js-step-send').hidden = step !== 2;
  $('.js-form-status').textContent = '';
  if (focus && step > 0) setTimeout(() => $('.step.is-active textarea, .step.is-active input:not([type=radio])', form)?.focus(), 80);
}
showStep(0, false);
$('.js-step-next').addEventListener('click', () => showStep(step + 1));
$('.js-step-back').addEventListener('click', () => showStep(step - 1));
$('.js-needs').addEventListener('change', () => setTimeout(() => showStep(1), 180));
form.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && step < 2) {
    e.preventDefault();
    showStep(step + 1);
  }
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = $('.js-form-status');
  if (step < 2) return showStep(step + 1);
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const data = { need: '', budget: '', message: '', ...Object.fromEntries(new FormData(form)) };
  const f = copy[lang].form;
  if (!site.formEndpoint) {
    const body = `${data.message}\n\n${f.steps[0]} ${data.need}\n${f.budget}: ${data.budget}\n\n— ${data.name}${data.company ? ' (' + data.company + ')' : ''}\n${data.email}`;
    location.href = `mailto:${site.email}?subject=${encodeURIComponent(f.title + ' – ' + data.name)}&body=${encodeURIComponent(body)}`;
    return;
  }
  status.textContent = f.sending;
  try {
    const r = await fetch(site.formEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error(r.status);
    status.textContent = f.thanks;
    form.reset();
    setTimeout(() => showStep(0, false), 2500);
  } catch {
    status.textContent = f.error;
  }
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMenu();
    pov.close();
    modal.close();
  }
  if (pov.el.classList.contains('is-open')) {
    if (e.key === 'ArrowRight') showImg(pImg + 1);
    if (e.key === 'ArrowLeft') showImg(pImg - 1);
  }
});

$('.js-lang').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-lang]');
  if (!b || b.dataset.lang === lang) return;
  lang = b.dataset.lang;
  setLangStored(lang);
  applyLang(lang);
  setActive(activeProject);
  Object.keys(groupOn).forEach((k) => (groupOn[k] = null));
  tick();
  showStep(step, false);
  stage?.setStatement(copy[lang].statement.words);
  stage?.glitch(1);
  update(scrollY);
});

/* ---------------------------------------------------------------------------
   Pointer → avatar (head follows, poster can be tapped)
   --------------------------------------------------------------------------- */
const UI = 'a, button, input, textarea, label, .work__card, .menu, .project, .modal';
const ndc = (x, y) => [(x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1];
const mouse = { x: -1, y: -1, on: false };
/* What is under the pointer right now? Re-checked while scrolling too, because the
   poster moves under a resting mouse. */
function refreshHover() {
  if (!stage || !mouse.on) return;
  const el = document.elementFromPoint(mouse.x, mouse.y);
  const hit = !el || el.closest(UI) ? null : stage.pick(...ndc(mouse.x, mouse.y));
  stage.setHovered(hit !== null);
  cursor.setLabel(hit === null ? '' : hit === 'contact' ? t(lang, 'cta') : t(lang, 'view'));
}
addEventListener('pointermove', (e) => {
  if (!stage) return;
  stage.setPointer(...ndc(e.clientX, e.clientY));
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.on = e.pointerType === 'mouse';
  refreshHover();
});
document.addEventListener('pointerleave', () => {
  mouse.on = false;
  stage?.setHovered(false);
  cursor.setLabel('');
});
setInterval(refreshHover, 160);
addEventListener('click', (e) => {
  if (!stage || e.target.closest(UI)) return;
  const hit = stage.pick(...ndc(e.clientX, e.clientY));
  if (hit === 'contact') modal.open();
  else if (hit !== null) openProject(hit);
});

/* ---------------------------------------------------------------------------
   Boot
   --------------------------------------------------------------------------- */
function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

async function boot() {
  preloader.set(0.08);
  await document.fonts.ready;
  await Promise.all(['900 100px "Doto"', '900 100px "Geist Variable"', '640 100px "Geist Variable"', '500 20px "Geist Mono"'].map((f) => document.fonts.load(f))).catch(() => {});
  preloader.set(0.2);

  if (!hasWebGL2()) {
    document.documentElement.classList.add('no-webgl');
  } else {
    try {
      const { createStage } = await import('./gl/stage.js');
      const mobile = isMobile();
      stage = await createStage({
        canvas: $('#gl'),
        projects,
        base: BASE,
        sheets: [],
        contactSheet: document.createElement('canvas'),
        words: site.wallWords,
        statement: copy[lang].statement.words,
        mobile,
        reducedMotion: reduced,
        instant: debug, // ?debug: skip the print-in so screenshots are deterministic
        onProgress: (p) => preloader.set(0.2 + p * 0.78),
      });
      stage.start();
      if (debug) window.__stage = stage;
    } catch (err) {
      console.error(err);
      stage = null;
      document.documentElement.classList.add('no-webgl');
    }
  }
  measure();
  computeStops();
  scrollTo(0, 0);
  update(0);
  await preloader.done(reduced ? 300 : 1400);
  stage?.boot();
  ready = true;
  scramble($('.js-hero-title'), null, 1100);
  $$('.sec--hero .js-reveal').forEach((el, i) => {
    el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], {
      duration: 900,
      delay: 1100 + i * 120,
      easing: 'cubic-bezier(.22,1,.36,1)',
      fill: 'backwards',
    });
  });
}

boot();
