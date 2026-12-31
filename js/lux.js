// Atmosphere and motion. The shop itself lives in app.js; the site still works in full if this file never loads.
import { droplets, mist } from './glass.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover) and (pointer: fine)').matches, small = matchMedia('(max-width: 760px)').matches;
const root = document.documentElement, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const quiet = p => p?.catch(e => console.warn('Atmosphere skipped:', e.message));

/* scroll-linked scenes: one listener, only elements near the screen are updated */
const scenes = [];
const scene = (el, fn) => { if (el) scenes.push({ el, fn }); };
let queued = 0;
const run = () => { queued = 0; const H = innerHeight; for (const s of scenes) { const r = s.el.getBoundingClientRect(); if (r.bottom > -H * .3 && r.top < H * 1.3) s.fn(r, H); } };
const queue = () => queued ||= requestAnimationFrame(run);

/* hero: room, headline, hat and headline again, each on its own plane */
const hero = $('.hero');
if (hero) {
  const state = { x: 0, y: 0, fx: 0, fy: 0 }; let x = 0, y = 0, on = true, raf = 0;
  const bg = $('.bg', hero), fg = $('.fg', hero);
  if (fine && !reduce) {
    hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); state.x = (e.clientX - r.left) / r.width * 2 - 1; state.y = (e.clientY - r.top) / r.height * 2 - 1; hero.style.setProperty('--lx', `${e.clientX - r.left}px`); hero.style.setProperty('--ly', `${e.clientY - r.top}px`); raf ||= requestAnimationFrame(ease); }, { passive: true });
    const ease = () => { x += (state.x - x) * .055; y += (state.y - y) * .055; state.fx = x * 2; hero.style.setProperty('--px', x.toFixed(4)); hero.style.setProperty('--py', y.toFixed(4)); raf = Math.abs(state.x - x) + Math.abs(state.y - y) > .003 ? requestAnimationFrame(ease) : 0; };
  }
  if (!reduce) scene(hero, r => hero.style.setProperty('--s', clamp(-r.top / r.height).toFixed(4)));
  // x, y, radius, depth, blur, opacity. Lanes keep clear of the copy.
  const balls = small
    ? [[.10, .62, .030, -.5, .10, .8], [.90, .50, .046, .5, .05, .95], [.84, .78, .020, -.6, .12, .8], [.99, .84, .062, .9, .12, .9], [.93, .20, .016, -.8, .2, .7], [.30, .55, .012, -.7, .2, .7], [.70, .44, .014, -.7, .16, .7], [.06, .36, .018, -.5, .12, .7]]
    : [[.335, .30, .017, -.6, .10, .85], [.375, .72, .034, .35, .035, .95], [.655, .30, .042, .4, .03, .97], [.690, .62, .015, -.5, .08, .85], [.625, .12, .012, -.8, .16, .75], [1.0, .52, .060, .9, .10, .95], [.585, .88, .010, -.6, .10, .8], [.455, .10, .013, -.8, .14, .8], [.525, .55, .020, -.9, .16, .7], [.310, .90, .009, -.7, .16, .7], [.725, .86, .024, .5, .05, .92], [.045, .80, .105, 1.5, .34, .72], [.800, .40, .010, -.8, .2, .7], [.905, .95, .019, -.4, .08, .85], [.420, .46, .009, -.9, .2, .7], [.985, .05, .085, 1.4, .36, .66]];
  const n = small ? 'cine_m' : 'cine', w = small ? 810 : 1920;
  quiet(droplets(hero, { bg: `img/${n}_bg-${w}.webp`, fg: `img/${n}_fg-${w}.webp`, balls, steam: small ? .20 : .26, focus: small ? [.5, 1] : [.5, .62], state }));
}

/* the hot ceiling: droplets drift up and crowd the warm air at the top */
const heat = $('[data-heat]');
if (heat) {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), g = c.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, '#a4693a'); v.addColorStop(.22, '#6a4226'); v.addColorStop(.6, '#2c1c12'); v.addColorStop(1, '#17100b'); g.fillStyle = v; g.fillRect(0, 0, 512, 512);
  g.filter = 'blur(6px)'; g.fillStyle = 'rgba(255,214,165,.55)'; [30, 78, 140].forEach((y, i) => g.fillRect(40 + i * 90, y, 250, 5)); g.filter = 'none';
  const state = {}; if (fine && !reduce) heat.addEventListener('pointermove', e => { const r = heat.getBoundingClientRect(); state.x = (e.clientX - r.left) / r.width * 2 - 1; state.y = (e.clientY - r.top) / r.height * 2 - 1; }, { passive: true });
  const balls = small ? [[.86, .05, .04, .4, .05, .9], [.62, .10, .016, -.5, .1, .8], [.93, .55, .02, .3, .08, .8], [.12, .04, .024, .3, .06, .85]]
    : [[.60, .10, .030, .4, .04, .95], [.665, .22, .013, -.5, .1, .8], [.93, .13, .055, .8, .07, .95], [.80, .07, .018, -.4, .08, .85], [.545, .66, .012, -.6, .12, .7], [.72, .05, .010, -.7, .14, .7], [.03, .55, .070, 1.2, .3, .6], [.575, .88, .020, .3, .06, .85], [.965, .74, .016, -.4, .1, .75]];
  quiet(droplets(heat, { bg: c, balls, rise: .8, state }));
}

/* the misted pane */
const pane = $('[data-mist]');
if (pane) quiet(mist(pane, { img: small ? 'img/calm-1920.webp' : `img/calm-${innerWidth * devicePixelRatio > 2400 ? 3840 : 1920}.webp`, focus: () => small ? [.76, .5] : [.5, .6], tall: small ? .76 : 1, clear: () => [.722, .53, .135] }));

/* words light up as you read down the page */
$$('[data-words]').forEach(h => {
  if (reduce) return; const t = h.textContent; h.setAttribute('aria-label', t); h.innerHTML = t.split(' ').map(w => `<span aria-hidden="true">${w}</span>`).join(' ');
  const w = $$('span', h); scene(h, (r, H) => { const p = clamp((H * .88 - r.top) / (H * .42 + r.height * .5)); w.forEach((e, i) => e.style.opacity = (.14 + .86 * clamp(p * (w.length + 2) - i)).toFixed(3)); });
});
/* a picture that opens from a window to the full width */
if (!reduce) $$('[data-open]').forEach(f => scene(f, (r, H) => { const p = clamp((H - r.top) / (H * .82)), e = 1 - (1 - p) ** 2; f.style.setProperty('--o', (1 - e).toFixed(4)); }));

/* navigation: one line that slides to where you are */
const nav = $('header nav');
if (nav) {
  const bar = Object.assign(document.createElement('i'), { className: 'ind' }); nav.append(bar); const links = $$('a', nav); let cur = null;
  const to = a => { bar.style.opacity = a ? 1 : 0; if (a) { bar.style.width = a.offsetWidth + 'px'; bar.style.transform = `translateX(${a.offsetLeft}px)`; } };
  const set = a => { if (a === cur) return; cur?.removeAttribute('aria-current'); cur = a; a?.setAttribute('aria-current', 'true'); to(a); };
  links.forEach(a => { a.addEventListener('pointerenter', () => to(a)); a.addEventListener('pointerleave', () => to(cur)); });
  if (document.body.classList.contains('plain')) document.fonts.ready.then(() => set(links.at(-1)));
  else { const secs = links.map(a => [a, a.hash && $(a.hash)]).filter(s => s[1]); const spy = () => { let f = null; for (const [a, s] of secs) { const r = s.getBoundingClientRect(); if (r.top < innerHeight * .45 && r.bottom > innerHeight * .3) f = a; } set(f); }; addEventListener('scroll', spy, { passive: true }); spy(); }
  addEventListener('resize', () => to(cur));
}

if (fine && !reduce) {
  /* buttons lean towards the cursor and catch the light */
  $$('.btn').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; b.style.setProperty('--bx', x + 'px'); b.style.setProperty('--by', y + 'px'); if (!b.closest('dialog, .buy')) b.style.translate = `${((x / r.width - .5) * 9).toFixed(1)}px ${((y / r.height - .5) * 7).toFixed(1)}px`; });
    b.addEventListener('pointerleave', () => b.style.translate = '');
  });
  /* benefits: the picture follows you down the list */
  const rows = $('.rows');
  if (rows) {
    const box = Object.assign(document.createElement('div'), { className: 'peek' }); box.setAttribute('aria-hidden', 'true'); document.body.append(box);
    const items = $$('li', rows); items.forEach(li => { const i = new Image(); i.loading = 'lazy'; i.src = li.dataset.img; i.alt = ''; box.append(i); li.addEventListener('pointerenter', () => { $$('img', box).forEach(o => o.classList.toggle('on', o === i)); }); });
    const lane = e => innerWidth * (.385 + .02 * e.clientX / innerWidth); let tx = 0, ty = 0, x = 0, y = 0, raf = 0; const go = () => { const dx = tx - x; x += dx * .11; y += (ty - y) * .11; box.style.transform = `translate3d(${x}px,${y}px,0) rotate(${clamp(dx * .018, -4, 4)}deg)`; raf = box.classList.contains('on') || Math.abs(dx) > .5 ? requestAnimationFrame(go) : 0; };
    rows.addEventListener('pointerenter', e => { x = tx = lane(e); y = ty = e.clientY; box.classList.add('on'); raf ||= requestAnimationFrame(go); });
    rows.addEventListener('pointermove', e => { tx = lane(e); ty = e.clientY; }, { passive: true }); rows.addEventListener('pointerleave', () => box.classList.remove('on'));
  }
}
/* the bag counter answers when something lands in it */
const count = $('.bagb [data-count]');
if (count) new MutationObserver(() => { count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); }).observe(count, { childList: true });

addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); run();
