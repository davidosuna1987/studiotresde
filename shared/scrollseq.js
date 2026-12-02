/* Studio Tresde — secuencia de fotogramas guiada por scroll */
(() => {
  const CFG = window.DEMO || {};
  const SCENES = CFG.scenes;             // [{ dir, count, shift, mfit }]
  const BG = CFG.bg || '#0a0908';
  const BG0 = CFG.bg0 || BG0;   // mismo color, transparente
  const ZOOM = CFG.zoom == null ? 0.08 : CFG.zoom;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  const canvas = $('#stage');
  const ctx = canvas.getContext('2d', { alpha: false });
  const sceneEls = $$('.scene');
  const content = $('.content');
  const nav = $('.nav');
  const rail = $('.rail');
  const railItems = $$('.rail li');

  let vw = 0, vh = 0, cw = 0, ch = 0;
  let mode = null;            // 'd' escritorio · 'm' vertical
  let frames = [];            // frames[escena][i] = Image lista para pintar
  let loadToken = 0;

  /* ---------- Carga de fotogramas ---------- */
  const pad = (n) => String(n).padStart(4, '0');
  const pickMode = () => (innerWidth / innerHeight < 0.9 ? 'm' : 'd');

  function loadScene(si, token, onProgress) {
    const { dir, count } = SCENES[si];
    let done = 0;
    const jobs = [];
    for (let i = 0; i < count; i++) {
      jobs.push(new Promise((res) => {
        const img = new Image();
        img.decoding = 'async';
        const finish = (ok) => {
          if (token === loadToken && ok) frames[si][i] = img;
          done++;
          onProgress && onProgress(done / count);
          res();
        };
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = `frames/${dir}/${mode}/${pad(i + 1)}.webp`;
      }));
    }
    return Promise.all(jobs);
  }

  async function loadAll(first) {
    const token = ++loadToken;
    frames = SCENES.map((s) => new Array(s.count));
    const bar = $('#loaderBar'), num = $('#loaderNum');
    const t0 = performance.now();
    // La página se abre cuando ha cargado una parte de la primera escena (loadGate);
    // el resto sigue cargando por detrás.
    const gate = CFG.loadGate || 0.6;
    let opened = !first;
    const open = () => {
      if (opened) return;
      opened = true;
      const wait = Math.max(0, 1100 - (performance.now() - t0));
      setTimeout(() => document.body.classList.remove('is-loading'), wait);
    };
    await loadScene(0, token, (p) => {
      if (opened) return;
      const q = Math.min(1, p / gate);
      bar.style.transform = `scaleX(${q})`;
      num.textContent = Math.round(q * 100);
      if (p >= gate) open();
    });
    open();
    for (let si = 1; si < SCENES.length; si++) {
      if (token !== loadToken) return;
      await loadScene(si, token);
    }
  }

  /* ---------- Lienzo ---------- */
  function resize() {
    vw = innerWidth; vh = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cw = canvas.width = Math.round(vw * dpr);
    ch = canvas.height = Math.round(vh * dpr);
    last.key = '';
    const m = pickMode();
    if (m !== mode) { const first = mode === null; mode = m; loadAll(first); }
  }

  function nearest(si, i) {
    const arr = frames[si];
    if (!arr) return null;
    if (arr[i]) return arr[i];
    for (let d = 1; d < arr.length; d++) {
      if (arr[i - d]) return arr[i - d];
      if (arr[i + d]) return arr[i + d];
    }
    return null;
  }

  const last = { key: '' };
  function draw(si, f, alpha, p) {
    const idx = clamp(Math.round(f), 0, SCENES[si].count - 1);
    const img = nearest(si, idx);
    const a = Math.round(alpha * 100) / 100;
    const z = Math.round((1 + ZOOM * p) * 1000) / 1000;
    const key = `${si}|${img ? img.src : '-'}|${a}|${z}`;
    if (key === last.key) return;
    last.key = key;
    paint(si, f, a, z, true);
  }

  // Pinta una escena como capa. clear=false la superpone a lo ya pintado.
  function paint(si, f, a, z, clear) {
    const idx = clamp(Math.round(f), 0, SCENES[si].count - 1);
    const img = nearest(si, idx);
    if (clear) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, cw, ch);
    }
    if (!img || a <= 0) return;

    const iw = img.naturalWidth, ih = img.naturalHeight;
    let s, cy = 0.5;
    if (mode === 'm' && SCENES[si].mfit !== 'cover') { s = Math.max((cw * 1.3) / iw, (ch * 0.6) / ih); cy = 0.42; }
    else s = Math.max(cw / iw, ch / ih);
    s *= z;
    const w = iw * s, h = ih * s;
    const x = (cw - w) / 2 + (mode === 'd' ? (SCENES[si].shift || 0) * cw : 0);
    const y = h >= ch ? (ch - h) / 2 : ch * cy - h / 2;

    ctx.globalAlpha = a;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, w, h);
    ctx.globalAlpha = clear ? 1 : a;

    const fw = cw * 0.2;     // si el desplazamiento deja hueco lateral, se funde con el fondo
    if (x > 0) {
      const g = ctx.createLinearGradient(x, 0, x + fw, 0);
      g.addColorStop(0, BG); g.addColorStop(1, BG0);
      ctx.fillStyle = g; ctx.fillRect(x - 1, 0, fw + 1, ch);
    }
    if (x + w < cw) {
      const g = ctx.createLinearGradient(x + w - fw, 0, x + w, 0);
      g.addColorStop(0, BG0); g.addColorStop(1, BG);
      ctx.fillStyle = g; ctx.fillRect(x + w - fw, 0, fw + 1, ch);
    }
    if (h < ch) {            // funde los bordes de la imagen con el fondo
      const fh = h * 0.2;
      let g = ctx.createLinearGradient(0, y, 0, y + fh);
      g.addColorStop(0, BG); g.addColorStop(1, BG0);
      ctx.fillStyle = g; ctx.fillRect(0, y - 1, cw, fh + 1);
      g = ctx.createLinearGradient(0, y + h - fh, 0, y + h);
      g.addColorStop(0, BG0); g.addColorStop(1, BG);
      ctx.fillStyle = g; ctx.fillRect(0, y + h - fh, cw, fh + 1);
    }
  }

  /* ---------- Capas de texto ---------- */
  const caps = sceneEls.map((el) => $$('.cap', el).map((c) => ({
    el: c, from: parseFloat(c.dataset.from), to: parseFloat(c.dataset.to), o: -1,
  })));
  const ghosts = sceneEls.map((el) => $$('.ghost', el).map((g) => ({ el: g, dir: parseFloat(g.dataset.ghost) || 1 })));

  const manifesto = $('#manifesto') || document.createElement('p');
  manifesto.innerHTML = manifesto.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(' ');
  const words = $$('span', manifesto);
  let wordsOn = -1;

  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.15 });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---------- Scroll suave ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const t = $(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t, { duration: 1.6 });
    else t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- Bucle ---------- */
  const rects = [];
  const sp = SCENES.map(() => 0);     // progreso suavizado por escena
  let lastY = 0, activeRail = -1;

  function tick(time) {
    if (lenis) lenis.raf(time);
    const k = reduce ? 1 : 0.14;
    let active = 0, alpha = 1;

    sceneEls.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      rects[i] = r;
      const p = clamp(-r.top / (r.height - vh));
      sp[i] += (p - sp[i]) * k;
      if (Math.abs(p - sp[i]) < 0.0004) sp[i] = p;

      if (r.top <= vh / 2 && r.bottom > vh / 2) {
        active = i;
        const fin = i === 0 ? 1 : clamp((vh / 2 - r.top) / (vh * 0.5));
        const fout = clamp((r.bottom - vh / 2) / (vh * 0.5));
        alpha = Math.min(fin, fout);
      } else if (r.bottom <= vh / 2 && i === sceneEls.length - 1) { active = i; alpha = 0; }

      const q = sp[i];
      caps[i].forEach((c) => {
        const a = c.from < 0 ? 1 : smooth(c.from, c.from + 0.07, q);
        const b = c.to > 1 ? 0 : smooth(c.to - 0.07, c.to, q);
        const o = Math.round(a * (1 - b) * 1000) / 1000;
        if (o === c.o) return;
        c.o = o;
        const y = (1 - a) * 46 - b * 46;
        c.el.style.opacity = o;
        c.el.style.transform = `translate3d(var(--cx, 0), ${y.toFixed(1)}px, 0)`;
        c.el.classList.toggle('is-live', o > 0.6);
      });
      ghosts[i].forEach((g) => { g.el.style.transform = `translate3d(calc(-50% + ${(g.dir * (q - 0.5) * (CFG.ghostTravel || 46)).toFixed(2)}vw), -50%, 0)`; });
    });

    // Fundido encadenado: la escena que sale se acerca y la que entra aparece encima,
    // sin pasar por el color de fondo.
    let crossed = false;
    if (CFG.blend === 'cross') {
      for (let i = 0; i < sceneEls.length - 1; i++) {
        const top = rects[i + 1].top;
        if (top < vh && top > 0) {
          const e = smooth(0, 1, 1 - top / vh);
          paint(i, sp[i] * (SCENES[i].count - 1), 1, (1 + ZOOM * sp[i]) * (1 + 0.3 * e), true);
          paint(i + 1, sp[i + 1] * (SCENES[i + 1].count - 1), e, (1 + ZOOM * sp[i + 1]) * (1.2 - 0.2 * e), false);
          ctx.globalAlpha = 1;
          last.key = '';
          active = e > 0.5 ? i + 1 : i;
          alpha = 1;
          crossed = true;
          break;
        }
      }
    }
    const s = SCENES[active];
    if (!crossed) draw(active, sp[active] * (s.count - 1), alpha, sp[active]);
    if (CFG.onFrame) CFG.onFrame({ active, p: sp[active], alpha, canvas, vw, vh });

    // interfaz
    const y = window.scrollY;
    const inContent = content.getBoundingClientRect().top < vh * 0.5;
    nav.classList.toggle('is-hidden', y > lastY && y > 240 && !document.body.classList.contains('is-loading'));
    nav.classList.toggle('is-solid', inContent);
    lastY = y;
    if (rail) rail.classList.toggle('is-off', inContent);
    if (active !== activeRail) {
      railItems.forEach((li, i) => li.classList.toggle('is-on', i === active));
      document.body.dataset.scene = active;
      activeRail = active;
    }
    if (railItems[active]) railItems[active].style.setProperty('--p', sp[active].toFixed(3));
    document.documentElement.style.setProperty('--sp', sp[active].toFixed(4));

    const mr = manifesto.getBoundingClientRect();
    const on = Math.round(words.length * clamp((vh * 0.82 - mr.top) / (mr.height + vh * 0.3)));
    if (on !== wordsOn) { words.forEach((w, i) => w.classList.toggle('on', i < on)); wordsOn = on; }

    requestAnimationFrame(tick);
  }

  addEventListener('resize', resize);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  resize();
  requestAnimationFrame(tick);
})();
