import { store, colours } from './config.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: store.currency, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TBC = 'To be confirmed before we open for orders.';

/* fixed facts from config */
$$('[data-price]').forEach(e => e.textContent = money(store.price));
for (const k of ['shipping', 'returns', 'care']) $$(`[data-${k}]`).forEach(e => e.textContent = store[k] || TBC);
$$('[data-origin]').forEach(e => store.madeIn ? $('dd', e).textContent = store.madeIn : e.remove());
$$('[data-preview]').forEach(e => e.hidden = store.open);

/* colour, shared by every picker on the page */
let colour = new URLSearchParams(location.search).get('colour'); if (!colours[colour]) colour = 'gray';
const listeners = [];
function setColour(c) {
  colour = c;
  $$('[data-colours] input').forEach(i => i.checked = i.value === c);
  $$('[data-colour-name]').forEach(e => e.textContent = colours[c].name);
  $$('[data-cut]').forEach(i => i.src = `img/cut_${c}-600.webp`);
  $$('[data-buy-link]').forEach(a => a.href = 'product.html?colour=' + c);
  listeners.forEach(f => f(c));
}
$$('[data-colours]').forEach((f, n) => {
  f.insertAdjacentHTML('beforeend', Object.entries(colours).map(([k, c]) => `<label class="sw"><input type="radio" name="c${n}" value="${k}"><i style="--c:${c.swatch}"></i><span>${c.name}</span></label>`).join(''));
  f.addEventListener('change', e => setColour(e.target.value));
});

/* bag */
let bag = {}; try { bag = JSON.parse(localStorage.getItem('moya-bag')) || {}; } catch {}
for (const k in bag) if (!colours[k] || !(bag[k] > 0)) delete bag[k];
const dlg = $('#bag'), count = () => Object.values(bag).reduce((a, b) => a + b, 0);
function drawBag() {
  try { localStorage.setItem('moya-bag', JSON.stringify(bag)); } catch {}
  const n = count(); $$('[data-count]').forEach(e => e.textContent = n); $$('[data-bag]').forEach(b => b.setAttribute('aria-label', `Open bag, ${n} item${n === 1 ? '' : 's'}`));
  $('#lines').innerHTML = n ? Object.entries(bag).map(([k, q]) => `<li><img src="img/cut_${k}-600.webp" alt="" width="96" height="96"><div><b>Sauna hat</b><span>${colours[k].name}, one size</span>
    <div class="qty"><button data-q="${k},-1" aria-label="One less ${colours[k].name}">−</button><output>${q}</output><button data-q="${k},1" aria-label="One more ${colours[k].name}">+</button></div></div><strong>${money(q * store.price)}</strong></li>`).join('')
    : '<li class="empty"><p>Your bag is empty.</p><a class="btn line" href="product.html">See the hat</a></li>';
  $('#total').textContent = money(n * store.price); $('#checkout').hidden = $('#sum').hidden = !n; $('#note').hidden = true;
}
const ready = lines => store.open && store.shopifyDomain && Object.keys(lines).every(k => store.variants[k]);
function checkout(lines) {
  if (ready(lines)) { location.href = `https://${store.shopifyDomain}/cart/` + Object.entries(lines).map(([k, q]) => `${store.variants[k]}:${q}`).join(','); return; }
  if (!dlg.open) dlg.showModal(); const n = $('#note'); n.hidden = false; n.focus();
}
dlg?.addEventListener('click', e => {
  const b = e.target.closest('[data-q]'); if (b) { const [k, d] = b.dataset.q.split(','); bag[k] = Math.min(20, bag[k] + +d); if (bag[k] < 1) delete bag[k]; drawBag(); ($(`[data-q="${b.dataset.q}"]`) || $('#close')).focus(); }
  if (e.target === dlg || e.target.closest('#close')) dlg.close();
  if (e.target.closest('#checkout')) checkout(bag);
});
$$('[data-bag]').forEach(b => b.addEventListener('click', () => { drawBag(); dlg.showModal(); }));
let qty = 1; const showQty = () => $$('[data-qty]').forEach(o => o.textContent = qty);
$$('[data-step]').forEach(b => b.addEventListener('click', () => { qty = Math.min(20, Math.max(1, qty + +b.dataset.step)); showQty(); }));
$$('[data-add]').forEach(b => b.addEventListener('click', () => { bag[colour] = Math.min(20, (bag[colour] || 0) + qty); drawBag(); dlg.showModal(); }));
$$('[data-now]').forEach(b => b.addEventListener('click', () => { drawBag(); checkout({ [colour]: qty }); }));
drawBag();

/* header, sticky buy bar */
const head = $('header'), bar = $('.buybar'), past = $('[data-past]');
// Home: the bar appears after the intro and steps aside for the colour picker and footer, which have their own buttons.
// Shop page: on phones it is there from the start, until the real buttons are on screen.
if (bar && past) {
  const shop = past.matches('.buy'), phone = matchMedia('(max-width: 1000px)'), own = shop ? [] : [$('.trio .cap'), $('footer')].filter(Boolean), seen = new Set(); let on = false;
  const set = () => { const show = on && !seen.size; bar.classList.toggle('on', show); bar.inert = !show; }; set();
  let gone = false, here = false; const note = () => { on = gone || (shop && phone.matches && !here); set(); };
  new IntersectionObserver(([e]) => { gone = !e.isIntersecting; note(); }, { rootMargin: '0px 0px 100000px 0px' }).observe(past); // also right after a jump down the page
  new IntersectionObserver(([e]) => { here = e.isIntersecting; note(); }).observe(past);
  const io = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); set(); }); own.forEach(n => io.observe(n));
}
const onScroll = () => head.classList.toggle('solid', scrollY > 40); addEventListener('scroll', onScroll, { passive: true }); onScroll();
const menu = $('#menu'); addEventListener('keydown', e => { if (e.key === 'Escape' && head.classList.contains('open')) { head.classList.remove('open'); menu.setAttribute('aria-expanded', false); menu.focus(); } });
menu?.addEventListener('click', () => { const o = head.classList.toggle('open'); menu.setAttribute('aria-expanded', o); });
$$('header nav a').forEach(a => a.addEventListener('click', () => { head.classList.remove('open'); menu?.setAttribute('aria-expanded', false); }));

/* reveals and parallax */
if (!reduce) {
  document.documentElement.classList.add('anim');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-r]').forEach(e => io.observe(e));
  const par = $$('[data-par]'); let tick = 0;
  const move = () => { tick = 0; for (const e of par) { const r = e.parentElement.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) continue; const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; e.style.transform = `translate3d(0,${(p * -4).toFixed(2)}%,0) scale(1.09)`; } };
  addEventListener('scroll', () => tick ||= requestAnimationFrame(move), { passive: true }); addEventListener('resize', move); move();
}

/* with / without comparison */
$$('.cmp').forEach(c => $('input', c).addEventListener('input', e => c.style.setProperty('--x', e.target.value + '%')));

/* fabric loupe */
$$('.loupe').forEach(l => {
  const lens = $('.lens', l), z = 1.9;
  const at = e => { const r = l.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, R = lens.offsetWidth / 2; lens.style.transform = `translate(${x - R}px,${y - R}px)`;
    const img = $('img', l), s = Math.max(r.width / 3840, r.height / 2160) * z, W = 3840 * s, H = 2160 * s, ox = (W / z - r.width) / 2, oy = (H / z - r.height) / 2;
    lens.style.backgroundImage ||= 'url(img/macro-3840.webp)'; lens.style.backgroundSize = `${W}px ${H}px`; lens.style.backgroundPosition = `${R - (x + ox) * z}px ${R - (y + oy) * z}px`; l.classList.add('on'); };
  l.addEventListener('pointermove', at); l.addEventListener('pointerdown', at); l.addEventListener('pointerleave', () => l.classList.remove('on'));
});

/* 360 viewer */
const stage = $('.stage');
if (stage) {
  const SPOTS = [
    { id: 'material', t: 'Material', b: '100% cotton, as listed by our supplier. No felt and no wool.', pos: [-.055, .115, .098], dir: [-.45, .1, .88], look: [-28, 78, 1.9] },
    { id: 'texture', t: 'Loop texture', b: 'Towelling: thousands of small cotton loops, packed close together. They hold air and soak up sweat.', pos: [.062, .150, .078], dir: [.6, .35, .7], look: [40, 70, 3.8] },
    { id: 'stitching', t: 'Side seams', b: 'Two panels joined by a seam on each side, running from the crown down to the hem.', pos: [.1, .1, 0], dir: [1, .1, 0], look: [82, 80, 2.4] },
    { id: 'fit', t: 'Deep hem', b: 'A turned hem finishes the edge. The hat is cut deep, so you can wear it low over your ears and brow.', pos: [0, .018, .118], dir: [0, 0, 1], look: [0, 88, 2.2] },
    { id: 'heat', t: 'Room for air', b: 'The roomy crown leaves a layer of air and cotton between your head and the hot room.', pos: [0, .206, .02], dir: [0, 1, .15], look: [25, 45, 1.5] },
    { id: 'interior', t: 'Inside', b: 'Shown from below. The inside finish is our best reconstruction until we photograph our own sample.', pos: [0, .02, 0], dir: [0, -1, 0], look: [20, 152, 1.15] },
  ];
  const panel = $('.spot-panel'), fail = m => { $('.load', stage).textContent = m; };
  const layer = $('.spots', stage), list = $('.spot-list');
  SPOTS.forEach(s => {
    s.el = Object.assign(document.createElement('button'), { className: 'spot', type: 'button' }); s.el.setAttribute('aria-label', s.t); layer.append(s.el);
    s.li = Object.assign(document.createElement('button'), { type: 'button', textContent: s.t }); s.li.setAttribute('aria-pressed', 'false'); list?.append(s.li);
  });
  let on = false;
  const boot = async () => {
    if (on) return; on = true;
    try {
      const { createViewer } = await import('./viewer.js');
      const range = $('#spin'); let hold = false;
      const v = await createViewer(stage, { colour, spots: SPOTS, onProgress: p => $('.load b', stage).style.setProperty('--p', Math.min(1, p)), onAngle: a => { if (!hold) range.value = a; } });
      window.__viewer = v; stage.classList.add('ready'); listeners.push(c => v.setColour(c)); v.setColour(colour);
      range.addEventListener('input', () => { hold = true; v.angle(+range.value); clearTimeout(range.t); range.t = setTimeout(() => hold = false, 900); });
      const press = b => { $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b)); };
      const close = () => { panel.classList.remove('on'); SPOTS.forEach(s => { s.li.setAttribute('aria-pressed', false); s.el.classList.remove('cur'); }); };
      $$('[data-view]').forEach(b => b.addEventListener('click', () => { close(); v.view(b.dataset.view); press(b); }));
      $$('[data-nudge]').forEach(b => b.addEventListener('click', () => v.nudge(+b.dataset.nudge)));
      $$('[data-zoom]').forEach(b => b.addEventListener('click', () => v.zoomBy(+b.dataset.zoom)));
      $('[data-reset]').addEventListener('click', () => { v.reset(); close(); press(null); });
      SPOTS.forEach(s => [s.el, s.li].forEach(b => b.addEventListener('click', () => { close(); s.li.setAttribute('aria-pressed', true); s.el.classList.add('cur'); $('h3', panel).textContent = s.t; $('p', panel).textContent = s.b; panel.classList.add('on'); press(null); v.look(...s.look, s.pos[1]); })));
      $('button', panel).addEventListener('click', close);
      stage.addEventListener('pointerdown', () => press(null));
    } catch (e) { console.error(e); fail('The 3D view couldn’t load in this browser. You can still see the hat in the images on this page.'); }
  };
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); boot(); } }, { rootMargin: '900px' }).observe(stage);
  // otherwise fetch it once the page has settled, so it is ready before you scroll there
  if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(boot, 2500));
}
setColour(colour);
