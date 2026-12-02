/* Aura — objeto 3D en tiempo real (Three.js) dirigido por scroll y cursor */
(() => {
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  const root = document.documentElement;
  const canvas = $('#gl');
  const nav = $('.nav');
  const scenes = $$('[data-scene]');
  const pinned = scenes.filter((s) => $('.pin', s));
  const caps = pinned.map((s) => $('.cap', s));
  const numerals = pinned.map((s) => $('.numeral', s));
  const runs = $$('.run');
  const runScene = $('.scene--run');
  const meter = $('.meter i');
  const count = $('#count');
  const cursor = $('.cursor');

  /* ---------- Estados del objeto, uno por escena ----------
     x / y: fracción del ancho / alto visible · s: escala · amp/freq/speed: deformación */
  const STATES = {
    d: [
      { x: 0.24, y: 0.03, s: 0.95, color: '#dcae6c', accent: '#e8c496', rough: 0.17, irid: 0.3, amp: 0.13, freq: 0.95, speed: 0.55, ring: 1 },
      { x: -0.22, y: 0.0, s: 0.9, color: '#f0a02c', accent: '#f4b45a', rough: 0.14, irid: 0.2, amp: 0.16, freq: 1.15, speed: 0.95, ring: 1 },
      { x: 0.22, y: 0.0, s: 0.94, color: '#e58a9c', accent: '#f0a3b2', rough: 0.22, irid: 1.0, amp: 0.16, freq: 0.85, speed: 0.6, ring: 0.7 },
      { x: -0.22, y: 0.0, s: 0.94, color: '#57494c', accent: '#c9b3a6', rough: 0.32, irid: 0.5, amp: 0.1, freq: 0.7, speed: 0.32, ring: 0.35 },
      { x: 0.0, y: 0.0, s: 0.7, color: '#e3bd84', accent: '#ecca9a', rough: 0.15, irid: 0.6, amp: 0.2, freq: 1.25, speed: 1.2, ring: 1 },
      { x: 0.0, y: 0.22, s: 0.6, color: '#e6b869', accent: '#ecc27e', rough: 0.12, irid: 0.4, amp: 0.14, freq: 1.1, speed: 0.5, ring: 1 },
    ],
    m: [
      { x: 0.0, y: 0.2, s: 0.52 }, { x: 0.0, y: 0.2, s: 0.5 }, { x: 0.0, y: 0.2, s: 0.5 },
      { x: 0.0, y: 0.2, s: 0.52 }, { x: 0.0, y: 0.0, s: 0.42 }, { x: 0.0, y: 0.22, s: 0.42 },
    ],
  };
  STATES.m = STATES.m.map((o, i) => ({ ...STATES.d[i], ...o }));

  let vw = 0, vh = 0, mobile = false, centers = [];
  const cur = { x: 0.24, y: 0.03, s: 0.2, rough: 0.14, irid: 0.35, amp: 0.15, freq: 1.05, speed: 0.55, ring: 1 };
  const tgt = { ...cur };
  let tgtColor = STATES.d[0].color, tgtAccent = STATES.d[0].accent;
  let sceneIndex = -1;

  function measure() {
    vw = innerWidth; vh = innerHeight;
    mobile = vw < 860 || vw / vh < 0.9;
    const y = window.scrollY;
    centers = scenes.map((el) => { const r = el.getBoundingClientRect(); return r.top + y + r.height / 2; });
  }

  /* ---------- Scroll suave ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const t = $(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    const top = t.id === 'top' ? 0 : t.getBoundingClientRect().top + scrollY + (t.classList.contains('scene--note') ? vh * 0.45 : 0);
    if (lenis) lenis.scrollTo(top, { duration: 1.8 });
    else scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- Cursor ---------- */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -100, py: -100, cx: -100, cy: -100 };
  let energy = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const nx = (e.clientX / vw) * 2 - 1, ny = (e.clientY / vh) * 2 - 1;
    energy += Math.hypot(nx - mouse.x, ny - mouse.y) * 0.12;
    mouse.x = nx; mouse.y = ny; mouse.px = e.clientX; mouse.py = e.clientY;
    cursor.classList.add('is-on');
  }, { passive: true });
  $$('a').forEach((a) => {
    a.addEventListener('pointerenter', () => cursor.classList.add('is-link'));
    a.addEventListener('pointerleave', () => cursor.classList.remove('is-link'));
  });

  /* ---------- Lógica de scroll (independiente de WebGL) ---------- */
  let lastY = 0;
  function updateScroll() {
    const y = window.scrollY;
    const S = mobile ? STATES.m : STATES.d;
    const c = y + vh / 2;
    let i = 0;
    while (i < centers.length - 2 && c > centers[i + 1]) i++;
    const t = smooth(0.3, 0.7, clamp((c - centers[i]) / (centers[i + 1] - centers[i])));
    const a = S[i], b = S[i + 1];
    for (const k in tgt) tgt[k] = lerp(a[k], b[k], t);
    const near = t < 0.5 ? i : i + 1;
    tgtColor = S[near].color; tgtAccent = S[near].accent;
    if (near !== sceneIndex) { sceneIndex = near; count.textContent = String(near + 1).padStart(2, '0'); count.parentNode.classList.toggle('is-off', near === S.length - 1); }

    pinned.forEach((el, n) => {
      const r = el.getBoundingClientRect();
      const p = clamp(-r.top / (r.height - vh));
      const on = n === 0 ? p < 0.5 && r.top > -vh : (p > 0.1 && p < 0.86 && r.top <= 0 && r.bottom >= vh);
      if (caps[n]) caps[n].classList.toggle('is-in', on && !document.body.classList.contains('is-loading'));
      const num = numerals[n];
      if (num) num.style.transform = `translate3d(${((p - 0.5) * 14 * parseFloat(num.dataset.drift)).toFixed(2)}vw, -50%, 0)`;
    });

    const rr = runScene.getBoundingClientRect();
    const q = clamp((vh - rr.top) / (rr.height + vh));
    runs.forEach((el) => {
      const dir = parseFloat(el.dataset.run);
      const span = Math.max(0, el.scrollWidth - vw);
      const x = dir < 0 ? lerp(vw * 0.35, -span - vw * 0.1, q) : lerp(-span - vw * 0.1, vw * 0.25, q);
      el.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    });

    energy += Math.min(0.01, Math.abs(y - lastY) / vh * 0.12);
    const max = document.documentElement.scrollHeight - vh;
    meter.style.transform = `scaleX(${clamp(y / max).toFixed(4)})`;
    nav.classList.toggle('is-hidden', y > lastY && y > 300);
    lastY = y;
  }

  /* ---------- Three.js ---------- */
  const NOISE = /* glsl */`
    vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
    vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
    float snoise(vec3 v){
      const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
      vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
      vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
      vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
      i=mod289(i);
      vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
      float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
      vec4 j=p-49.0*floor(p*ns.z*ns.z);
      vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
      vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
      vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
      vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
      vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
      vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
      vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
      p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
      vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
      return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
    }
    uniform float uTime; uniform float uAmp; uniform float uFreq;
    vec3 auraShape(vec3 n){
      float d = snoise(n*uFreq + vec3(0.0, uTime*0.22, uTime*0.17));
      d += 0.22*snoise(n*uFreq*1.9 + vec3(uTime*0.28, 0.0, -uTime*0.12));
      return n*(1.0 + d*uAmp);
    }
  `;

  let gl = null; // { THREE, renderer, scene, camera, ... }

  async function initGL() {
    const THREE = await import(THREE_URL);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
    camera.position.set(0, 0, 6);

    // Entorno de estudio propio: cajas de luz para reflejos largos y limpios
    const env = new THREE.Scene();
    // cúpula con degradado cálido: da cuerpo al metal en vez de reflejar negro
    const dome = new THREE.SphereGeometry(30, 48, 24);
    const dc = new Float32Array(dome.attributes.position.count * 3);
    const cTop = new THREE.Color('#8a6248'), cMid = new THREE.Color('#3a2419'), cBot = new THREE.Color('#0d0707'), cc = new THREE.Color();
    for (let i = 0; i < dome.attributes.position.count; i++) {
      const h = dome.attributes.position.getY(i) / 30;
      if (h > 0) cc.copy(cMid).lerp(cTop, Math.pow(h, 0.8)); else cc.copy(cMid).lerp(cBot, Math.pow(-h, 0.6));
      dc[i * 3] = cc.r; dc[i * 3 + 1] = cc.g; dc[i * 3 + 2] = cc.b;
    }
    dome.setAttribute('color', new THREE.BufferAttribute(dc, 3));
    env.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const box = (w, h, color, k, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
    };
    box(16, 9, '#fff1dc', 6, [0, 11, 4]);        // gran caja cenital
    box(3, 16, '#ffe0bd', 5, [-11, 1, 3]);       // lateral izquierda
    box(2, 14, '#fff6ee', 5, [11, 3, -1]);       // lateral derecha
    box(12, 4, '#b06f4c', 1.6, [0, -10, 2]);     // rebote cálido inferior
    box(18, 3, '#ff9f70', 1.8, [0, 2, -12]);     // horizonte trasero
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.04).texture;
    pmrem.dispose();

    // La gota
    const group = new THREE.Group();
    scene.add(group);
    const uniforms = { uTime: { value: 0 }, uAmp: { value: cur.amp }, uFreq: { value: cur.freq } };
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(STATES.d[0].color), metalness: 1, roughness: cur.rough,
      clearcoat: 1, clearcoatRoughness: 0.08, iridescence: cur.irid, iridescenceIOR: 1.7,
      iridescenceThicknessRange: [120, 520], envMapIntensity: 1.25,
    });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${NOISE}`)
        .replace('#include <beginnormal_vertex>', `
          vec3 aN = normalize(position);
          vec3 aUp = abs(aN.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 aT = normalize(cross(aN, aUp));
          vec3 aB = normalize(cross(aN, aT));
          vec3 aP = auraShape(aN);
          vec3 aPt = auraShape(normalize(aN + aT*0.012));
          vec3 aPb = auraShape(normalize(aN + aB*0.012));
          vec3 objectNormal = normalize(cross(aPt - aP, aPb - aP));
        `)
        .replace('#include <begin_vertex>', 'vec3 transformed = aP;');
    };
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1, mobile ? 40 : 72), mat);
    group.add(blob);

    // Halos
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xf2d6a8, metalness: 1, roughness: 0.22, transparent: true, envMapIntensity: 1.6 });
    const rings = [1.42, 1.62].map((r, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0055, 10, 320), ringMat);
      m.rotation.set(1.25 + i * 0.5, 0.4 - i * 0.9, 0);
      group.add(m); return m;
    });

    const lightA = new THREE.PointLight(0xffffff, 26, 30); lightA.position.set(3.5, 2.5, 4); scene.add(lightA);
    const lightB = new THREE.PointLight(0xffffff, 14, 30); lightB.position.set(-4, -2, 3); scene.add(lightB);

    // Partículas
    const N = mobile ? 320 : 900;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 12;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 8;
      pos[i * 3 + 2] = -5 + Math.random() * 8;
      seed[i] = Math.random();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(STATES.d[0].accent) }, uPR: { value: renderer.getPixelRatio() }, uH: { value: 1 } },
      vertexShader: `
        attribute float aSeed; uniform float uTime; uniform float uPR; uniform float uH; varying float vA;
        void main(){
          vec3 p = position;
          p.y = mod(p.y + 4.0 + uTime*(0.05 + aSeed*0.12), 8.0) - 4.0;
          p.x += sin(uTime*0.25 + aSeed*40.0)*0.25;
          vec4 mv = modelViewMatrix*vec4(p, 1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = (1.5 + aSeed*4.0)*uPR*uH*(3.2/-mv.z);
          vA = (0.25 + 0.75*abs(sin(uTime*(0.4 + aSeed) + aSeed*30.0)))*smoothstep(4.0, 2.6, abs(p.y));
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor, a*a*vA*0.75); }`,
    });
    const points = new THREE.Points(pg, pMat);
    scene.add(points);

    gl = { THREE, renderer, scene, camera, group, blob, mat, uniforms, rings, ringMat, lightA, lightB, points, pMat,
      color: new THREE.Color(STATES.d[0].color), accent: new THREE.Color(STATES.d[0].accent), tmp: new THREE.Color(), v: new THREE.Vector3(), time: 0 };
    resizeGL();
  }

  function resizeGL() {
    if (!gl) return;
    gl.renderer.setSize(vw, vh, false);
    gl.camera.aspect = vw / vh;
    gl.camera.updateProjectionMatrix();
    gl.pMat.uniforms.uH.value = vh / 800;
  }

  /* ---------- Bucle ---------- */
  let prev = performance.now(), running = true, cssAccent = '';
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (lenis) lenis.raf(now);
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    updateScroll();

    const k = reduce ? 1 : 1 - Math.pow(0.0016, dt);          // suavizado independiente de los fps
    for (const key in cur) cur[key] = lerp(cur[key], tgt[key], k);
    mouse.sx = lerp(mouse.sx, reduce ? 0 : mouse.x, k * 0.8);
    mouse.sy = lerp(mouse.sy, reduce ? 0 : mouse.y, k * 0.8);
    energy *= Math.pow(0.04, dt);
    mouse.cx = lerp(mouse.cx, mouse.px, 0.2); mouse.cy = lerp(mouse.cy, mouse.py, 0.2);
    cursor.style.transform = `translate3d(${mouse.cx.toFixed(1)}px, ${mouse.cy.toFixed(1)}px, 0)`;

    // posición en pantalla del objeto → halo de fondo (también sirve al modo sin WebGL)
    const gx = (0.5 + cur.x + mouse.sx * 0.012) * 100, gy = (0.5 - cur.y) * 100;
    root.style.setProperty('--gx', gx.toFixed(2) + '%');
    root.style.setProperty('--gy', gy.toFixed(2) + '%');

    if (!gl) {
      if (cssAccent !== tgtAccent) { cssAccent = tgtAccent; root.style.setProperty('--accent', tgtAccent); }
      return;
    }
    const { THREE, renderer, scene, camera, group, blob, mat, uniforms, rings, ringMat, lightA, lightB, points, pMat, tmp } = gl;
    gl.time += dt * (reduce ? 0.25 : 1);
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visW = visH * camera.aspect;
    const fit = mobile ? 1 : clamp(camera.aspect / 1.78, 0.72, 1.08);

    gl.color.lerp(tmp.set(tgtColor), k);
    gl.accent.lerp(tmp.set(tgtAccent), k);
    const css = '#' + gl.accent.getHexString();
    if (css !== cssAccent) { cssAccent = css; root.style.setProperty('--accent', css); }

    mat.color.copy(gl.color);
    mat.roughness = cur.rough;
    mat.iridescence = cur.irid;
    uniforms.uTime.value += dt * cur.speed * (reduce ? 0.25 : 1);
    uniforms.uAmp.value = cur.amp + Math.min(0.07, energy);
    uniforms.uFreq.value = cur.freq;

    const bob = Math.sin(gl.time * 0.6) * 0.035;
    group.position.set(cur.x * visW + mouse.sx * 0.14, cur.y * visH + bob - mouse.sy * 0.08, 0);
    group.scale.setScalar(cur.s * fit);
    group.rotation.set(mouse.sy * 0.32, mouse.sx * 0.5, 0);
    blob.rotation.y = gl.time * 0.09;
    rings[0].rotation.z = gl.time * 0.16; rings[0].rotation.x = 1.25 + Math.sin(gl.time * 0.21) * 0.18;
    rings[1].rotation.z = -gl.time * 0.11; rings[1].rotation.y = -0.5 + Math.cos(gl.time * 0.17) * 0.22;
    ringMat.opacity = cur.ring; ringMat.color.copy(gl.accent);

    lightA.color.copy(gl.accent); lightB.color.copy(gl.accent);
    lightA.position.x = 3.5 + mouse.sx * 3; lightA.position.y = 2.5 - mouse.sy * 2;

    pMat.uniforms.uTime.value = gl.time;
    pMat.uniforms.uColor.value.copy(gl.accent);
    points.rotation.y = -mouse.sx * 0.06; points.rotation.x = -mouse.sy * 0.04;

    renderer.render(scene, camera);
  }

  document.addEventListener('visibilitychange', () => {
    const vis = !document.hidden;
    if (vis && !running) { running = true; prev = performance.now(); requestAnimationFrame(frame); }
    else if (!vis) running = false;
  });

  let rz = 0;
  addEventListener('resize', () => { measure(); resizeGL(); clearTimeout(rz); rz = setTimeout(measure, 250); });
  addEventListener('load', measure);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /* ---------- Arranque ---------- */
  measure();
  const t0 = performance.now();
  const reveal = () => setTimeout(() => {
    measure();
    document.body.classList.remove('is-loading');
    tgt.s = (mobile ? STATES.m : STATES.d)[0].s;
  }, Math.max(0, 1500 - (performance.now() - t0)));

  let ok = false;
  try { const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { ok = false; }
  const fallback = () => { gl = null; document.body.classList.add('no-webgl'); canvas.style.display = 'none'; };
  (ok ? initGL() : Promise.reject(new Error('sin WebGL')))
    .catch((err) => { console.warn('Aura: modo sin 3D —', err && err.message); fallback(); })
    .finally(reveal);

  requestAnimationFrame(frame);
})();
