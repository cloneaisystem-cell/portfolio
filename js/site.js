// Shared behaviour for every page: nav, reveals, scroll progress, lazy video cards, 3D mount.
const doc = document.documentElement;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- nav: current page, mobile menu, dark-section theme ---------- */
const nav = document.querySelector('.nav');
if (nav) {
  const here = location.pathname.replace(/index\.html$/, '');
  nav.querySelectorAll('.nav-links a').forEach((a) => {
    const target = new URL(a.getAttribute('href'), location.href).pathname.replace(/index\.html$/, '');
    if (target === here) a.setAttribute('aria-current', 'page');
  });
  const toggle = nav.querySelector('.nav-toggle');
  const setOpen = (open) => { nav.classList.toggle('is-open', open); toggle?.setAttribute('aria-expanded', String(open)); };
  toggle?.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setOpen(false); });

  const darks = [...document.querySelectorAll('[data-theme="dark"]')];
  const updateTheme = () => {
    const y = 44; // the nav's vertical centre
    nav.classList.toggle('on-dark', darks.some((el) => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }));
  };
  addEventListener('scroll', updateTheme, { passive: true });
  addEventListener('resize', updateTheme);
  updateTheme();
}

/* ---------- reveals: opacity + small y + blur, once ---------- */
const revealIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
document.querySelectorAll('[data-reveal]').forEach((el) => revealIO.observe(el));
document.querySelectorAll('[data-stagger]').forEach((group) => {
  [...group.children].forEach((c, i) => c.style.setProperty('--i', i));
});

/* ---------- scroll progress → CSS vars ----------
   .hero gets --hp (0..1 through its sticky stage); [data-progress] gets --p (0 entering, 1 leaving). */
const hero = document.querySelector('.hero');
const progressEls = [...document.querySelectorAll('[data-progress]')];
let ticking = false;
const onScroll = () => {
  ticking = false;
  const vh = innerHeight;
  if (hero) {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty('--hp', Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh))).toFixed(4));
  }
  for (const el of progressEls) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 200) continue;
    el.style.setProperty('--p', Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))).toFixed(4));
  }
};
if (!REDUCED) {
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
}

/* ---------- video cards ----------
   <figure class="vcard" data-preview> … <video preload="none" muted loop playsinline poster data-src> + .vcard-play
   data-preview: plays muted while in view (desktop + phones). Click = restart with sound and native controls.
   data-pending: file not delivered yet; poster + "coming soon" only, nothing is requested. */
const PLAY_ICON = '<svg class="i i--fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const ensureSrc = (v) => { if (!v.src && v.dataset.src) { v.src = v.dataset.src; } };
const previewIO = new IntersectionObserver((entries) => {
  entries.forEach(({ target: card, isIntersecting }) => {
    const v = card.querySelector('video');
    if (!v || card.classList.contains('is-playing')) return;
    if (isIntersecting) { ensureSrc(v); v.muted = true; v.play().catch(() => {}); }
    else if (!v.paused) v.pause();
  });
}, { threshold: 0.35 });

document.querySelectorAll('.vcard').forEach((card) => {
  if (card.hasAttribute('data-pending')) return;
  const v = card.querySelector('video');
  if (!v) return;
  let btn = card.querySelector('.vcard-play');
  if (!btn) {
    btn = document.createElement('button');
    btn.className = 'vcard-play';
    btn.type = 'button';
    btn.setAttribute('aria-label', `Play ${card.dataset.title || 'video'}${card.hasAttribute('data-silent') ? '' : ' with sound'}`);
    btn.innerHTML = `<span class="disc">${PLAY_ICON}</span>`;
    v.after(btn);
  }
  btn.addEventListener('click', () => {
    document.querySelectorAll('.vcard.is-playing video').forEach((o) => { if (o !== v) { o.pause(); } });
    ensureSrc(v);
    card.classList.add('is-playing');
    v.muted = false; v.loop = false; v.controls = true; v.currentTime = 0;
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  });
  if (card.hasAttribute('data-preview') && !REDUCED) previewIO.observe(card);
});

/* ---------- click-to-load embeds (YouTube etc.) ----------
   <button class="embed" data-embed="https://www.youtube-nocookie.com/embed/ID?autoplay=1"> poster … </button> */
document.querySelectorAll('[data-embed]').forEach((b) => {
  b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = b.dataset.embed;
    f.title = b.dataset.title || 'Video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
    b.replaceWith(f);
  }, { once: true });
});

/* ---------- 3D (loaded only when a page has a [data-scene]) ---------- */
if (document.querySelector('[data-scene]')) {
  import('./hero3d.js').then((m) => m.autoMount()).catch(() => doc.classList.add('no-webgl'));
}
