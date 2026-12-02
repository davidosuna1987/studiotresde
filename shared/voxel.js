// Motor de bloques 3D: figuras hechas de cubos que se transforman con el scroll.
// Cada sección [data-shape] de la página elige una figura; el motor reparte los
// mismos cubos entre todas y los hace volar de una a otra.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ───────────── utilidades ───────────── */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = t => t * t * (3 - 2 * t);
const backOut = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function vb() {
  const m = new Map();
  const put = (part, color, x, y, z) => m.set(x + ',' + y + ',' + z, { x, y, z, part, color: typeof color === 'function' ? color(x, y, z) : color });
  const api = {
    box(part, color, x0, y0, z0, x1, y1, z1, test) {
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (!test || test(x, y, z)) put(part, color, x, y, z);
      return api;
    },
    out() { // quita los cubos interiores (no se ven)
      const res = [];
      for (const v of m.values()) {
        let n = 0;
        for (const d of DIRS) { const o = m.get((v.x + d[0]) + ',' + (v.y + d[1]) + ',' + (v.z + d[2])); if (o && o.part === v.part) n++; }
        if (n < 6) res.push(v);
      }
      return res;
    },
  };
  return api;
}

/* ───────────── figuras ───────────── */
const C = { red: 0xe8412f, yellow: 0xffc531, blue: 0x2f7fe8, green: 0x3dbb6c, dgreen: 0x23894a, white: 0xf7f2e8, dark: 0x2a2d3a, orange: 0xff8a2a, pink: 0xff6fa5, purple: 0x7a5cf0, grey: 0xaab2c0, stone: 0xd9d4c7, stone2: 0xc3bcab, brown: 0x8a5a36 };
const N = { cyan: 0x35e0ff, mag: 0xff3d9a, lime: 0xb6ff3c, vio: 0x8a5cff, white: 0xeaf6ff, amber: 0xffb02e, navy: 0x27345e, blue: 0x2b6bff };

export const SHAPES = {
  heap() { // montón de piezas sueltas
    const r = rng(7), pal = [C.red, C.yellow, C.blue, C.green, C.white, C.orange, C.pink, C.purple];
    const vox = [];
    for (let i = 0; i < 460; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.75) * 9;
      const h = Math.max(0, 1 - d / 9);
      vox.push({ x: Math.cos(a) * d, y: 0.5 + r() * h * h * 9, z: Math.sin(a) * d * 0.8, part: 'h', color: pal[i % pal.length], rot: [r() * 6.28, r() * 6.28, r() * 6.28] });
    }
    return { vox, fit: 15.5, raw: true };
  },

  robot() {
    const b = vb();
    for (const s of [-1, 1]) {
      const L = s < 0 ? 'legL' : 'legR', A = s < 0 ? 'armL' : 'armR';
      b.box(L, C.blue, s < 0 ? -3 : 1, 1, -1, s < 0 ? -1 : 3, 4, 1).box(L, C.dark, s < 0 ? -3 : 1, 0, -1, s < 0 ? -1 : 3, 0, 2);
      b.box(A, C.grey, s < 0 ? -6 : 5, 6, -1, s < 0 ? -5 : 6, 10, 0).box(A, C.dark, s < 0 ? -6 : 5, 5, -1, s < 0 ? -5 : 6, 5, 0);
    }
    b.box('body', C.red, -4, 5, -2, 4, 10, 1).box('body', C.yellow, -2, 7, 2, 2, 9, 2).box('body', C.dark, -1, 8, 2, -1, 8, 2).box('body', C.white, 1, 8, 2, 1, 8, 2);
    b.box('body', C.dark, -1, 11, -1, 1, 11, 0);
    b.box('head', C.white, -3, 12, -3, 3, 16, 2).box('head', C.dark, -2, 14, 2, -1, 15, 2).box('head', C.dark, 1, 14, 2, 2, 15, 2).box('head', C.red, -1, 12, 2, 1, 12, 2);
    b.box('head', C.yellow, -4, 13, -1, -4, 15, 0).box('head', C.yellow, 4, 13, -1, 4, 15, 0).box('head', C.grey, 0, 17, 0, 0, 18, 0).box('head', C.red, 0, 19, 0, 0, 19, 0);
    return {
      vox: b.out(),
      anim(t) {
        const w = t * 5.2, s = Math.sin(w), bob = Math.abs(Math.cos(w)) * 0.35;
        return {
          legL: { p: [-2, 5, 0], r: [s * 0.6, 0, 0] }, legR: { p: [2, 5, 0], r: [-s * 0.6, 0, 0] },
          armL: { p: [-5.5, 10, -0.5], r: [-s * 0.7, 0, 0], t: [0, bob, 0] }, armR: { p: [5.5, 10, -0.5], r: [s * 0.7, 0, 0], t: [0, bob, 0] },
          body: { t: [0, bob, 0] }, head: { p: [0, 12, 0], r: [0, Math.sin(t * 1.4) * 0.3, s * 0.04], t: [0, bob * 1.3, 0] },
        };
      },
    };
  },

  dino() {
    const b = vb();
    b.box('body', C.green, -3, 5, -2, 4, 9, 2).box('body', 0xcdf0a8, -2, 5, 3, 3, 6, 3, () => false);
    b.box('body', C.orange, -2, 10, 0, -2, 10, 0).box('body', C.orange, 0, 10, 0, 0, 11, 0).box('body', C.orange, 2, 10, 0, 2, 10, 0);
    b.box('tail', C.green, -6, 6, -1, -4, 8, 1).box('tail', C.green, -8, 6, 0, -7, 7, 0).box('tail', C.green, -9, 6, 0, -9, 6, 0).box('tail', C.orange, -5, 9, 0, -5, 9, 0);
    b.box('head', C.green, 4, 9, -1, 6, 12, 1).box('head', C.green, 5, 12, -2, 10, 15, 2).box('head', C.dgreen, 6, 11, -1, 10, 11, 1);
    for (const z of [-2, 2]) b.box('head', C.dark, 8, 14, z, 8, 14, z).box('head', C.white, 7, 14, z, 7, 14, z).box('head', C.white, 8, 12, z, 8, 12, z).box('head', C.white, 10, 12, z, 10, 12, z);
    b.box('armL', C.dgreen, 5, 6, 3, 6, 7, 3).box('armR', C.dgreen, 5, 6, -3, 6, 7, -3);
    b.box('legL', C.dgreen, -2, 1, 1, 0, 5, 3).box('legL', C.dgreen, -2, 0, 1, 1, 0, 3);
    b.box('legR', C.dgreen, -2, 1, -3, 0, 5, -1).box('legR', C.dgreen, -2, 0, -3, 1, 0, -1);
    return {
      vox: b.out(),
      anim(t) {
        const w = t * 4, s = Math.sin(w), bob = Math.abs(Math.cos(w)) * 0.3;
        return {
          legL: { p: [-1, 5, 2], r: [0, 0, s * 0.5] }, legR: { p: [-1, 5, -2], r: [0, 0, -s * 0.5] },
          body: { t: [0, bob, 0] }, tail: { p: [-3, 7, 0], r: [0, Math.sin(t * 3) * 0.4, 0], t: [0, bob, 0] },
          head: { p: [4, 9, 0], r: [0, Math.sin(t * 1.1) * 0.25, Math.sin(t * 2.2) * 0.12], t: [0, bob, 0] },
          armL: { p: [5, 7, 3], r: [0, 0, s * 0.5], t: [0, bob, 0] }, armR: { p: [5, 7, -3], r: [0, 0, -s * 0.5], t: [0, bob, 0] },
        };
      },
    };
  },

  castle() {
    const b = vb(), edge = (x, y, z) => Math.abs(x) === 7 || Math.abs(z) === 7;
    b.box('w', C.stone, -7, 0, -7, 7, 5, 7, edge).box('w', C.stone, -7, 6, -7, 7, 6, 7, (x, y, z) => edge(x, y, z) && (x + z) % 2 === 0);
    b.box('w', C.brown, -1, 0, 7, 1, 3, 7).box('w', C.dark, -1, 4, 7, 1, 4, 7);
    for (const cx of [-7, 7]) for (const cz of [-7, 7]) {
      b.box('w', C.stone2, cx - 1, 0, cz - 1, cx + 1, 9, cz + 1).box('w', C.red, cx - 1, 10, cz - 1, cx + 1, 10, cz + 1).box('w', C.red, cx, 11, cz, cx, 12, cz);
      b.box('w', C.dark, cx, 6, cz + (cz > 0 ? 1 : -1), cx, 7, cz + (cz > 0 ? 1 : -1));
    }
    b.box('w', C.stone2, -3, 0, -3, 3, 9, 3).box('w', C.yellow, -1, 6, 3, -1, 7, 3).box('w', C.yellow, 1, 6, 3, 1, 7, 3);
    b.box('w', C.blue, -3, 10, -3, 3, 10, 3).box('w', C.blue, -2, 11, -2, 2, 11, 2).box('w', C.blue, -1, 12, -1, 1, 12, 1).box('w', C.blue, 0, 13, 0, 0, 13, 0);
    b.box('w', C.dark, 0, 14, 0, 0, 17, 0).box('flag', C.yellow, 1, 16, 0, 3, 17, 0);
    return { vox: b.out(), anim: t => ({ flag: { p: [0.5, 16, 0], r: [0, Math.sin(t * 4) * 0.6, 0] } }) };
  },

  gift() {
    const b = vb(), rib = (x, y, z) => x === 0 || z === 0;
    b.box('box', C.pink, -4, 0, -4, 4, 6, 4).box('box', C.yellow, -4, 0, -4, 4, 6, 4, rib);
    b.box('lid', C.purple, -5, 7, -5, 5, 8, 5).box('lid', C.yellow, -5, 7, -5, 5, 8, 5, rib);
    b.box('lid', C.yellow, -3, 9, -1, -1, 10, 1).box('lid', C.yellow, 1, 9, -1, 3, 10, 1).box('lid', C.orange, 0, 9, 0, 0, 9, 0);
    return {
      vox: b.out(), fit: 8.4,
      anim(t) { const j = Math.pow(Math.max(0, Math.sin(t * 2.6)), 2); return { lid: { p: [0, 7, 0], r: [0, j * 0.5, Math.sin(t * 2.6) * 0.07], t: [0, j * 2.4, 0] }, box: { t: [0, 0, 0] } }; },
    };
  },

  cube() {
    const b = vb(), ca = new THREE.Color(N.cyan), cb = new THREE.Color(N.vio), cc = new THREE.Color(N.mag), o = new THREE.Color();
    b.box('c', (x, y, z) => { const k = (x + y + z + 12) / 24; return (k < 0.5 ? o.copy(ca).lerp(cb, k * 2) : o.copy(cb).lerp(cc, k * 2 - 1)).getHex(); }, -4, -4, -4, 4, 4, 4);
    return { vox: b.out(), fit: 8.5 };
  },

  rover() {
    const b = vb();
    b.box('b', N.white, -6, 3, -3, 6, 4, 3).box('b', N.cyan, -2, 5, -2, 3, 7, 2).box('b', N.navy, 0, 6, -2, 3, 6, 2, (x, y, z) => Math.abs(z) === 2 || x === 3);
    b.box('b', N.vio, -6, 5, -3, -3, 5, 3).box('b', N.white, 5, 5, 0, 5, 9, 0).box('b', N.mag, -6, 3, -1, -6, 4, 1);
    b.box('head', N.amber, 4, 10, -1, 6, 11, 1).box('head', N.navy, 6, 10, -1, 6, 11, 1, (x, y, z) => z !== 0 || y === 11).box('head', N.cyan, 6, 10, 0, 6, 10, 0);
    b.box('b', N.lime, -4, 8, 0, -4, 10, 0).box('b', N.lime, -5, 11, -1, -3, 11, 1);
    let i = 0;
    for (const cx of [-4, 4]) for (const z of [4, -4]) { const p = 'w' + (i++); b.box(p, N.navy, cx - 1, 0, z, cx + 1, 2, z).box(p, N.lime, cx, 1, z, cx, 1, z).box(p, N.mag, cx - 1, 0, z, cx - 1, 0, z); }
    return {
      vox: b.out(),
      anim(t) {
        const r = -t * 3.5, bob = Math.sin(t * 9) * 0.07, o = { b: { t: [0, bob, 0] }, head: { p: [5, 10, 0], r: [0, Math.sin(t * 1.2) * 0.7, 0], t: [0, bob, 0] } };
        let k = 0; for (const cx of [-4, 4]) for (const z of [4, -4]) o['w' + (k++)] = { p: [cx, 1, z], r: [0, 0, r] };
        return o;
      },
    };
  },

  rocket() {
    const b = vb(), disc = r2 => (x, y, z) => x * x + z * z <= r2;
    b.box('r', N.white, -3, 3, -3, 3, 14, 3, disc(10)).box('r', N.mag, -3, 6, -3, 3, 6, 3, disc(10)).box('r', N.mag, -3, 12, -3, 3, 12, 3, disc(10));
    b.box('r', N.cyan, -1, 9, 3, 1, 10, 3).box('r', N.cyan, -1, 9, -3, 1, 10, -3);
    b.box('r', N.mag, -2, 15, -2, 2, 16, 2, disc(5)).box('r', N.mag, -1, 17, -1, 1, 17, 1, disc(2)).box('r', N.amber, 0, 18, 0, 0, 19, 0);
    b.box('r', N.vio, 4, 1, 0, 5, 5, 0).box('r', N.vio, -5, 1, 0, -4, 5, 0).box('r', N.vio, 0, 1, 4, 0, 5, 5).box('r', N.vio, 0, 1, -5, 0, 5, -4);
    b.box('r', N.vio, 5, 0, 0, 5, 0, 0).box('r', N.vio, -5, 0, 0, -5, 0, 0).box('r', N.vio, 0, 0, 5, 0, 0, 5).box('r', N.vio, 0, 0, -5, 0, 0, -5);
    b.box('r', N.navy, -1, 1, -1, 1, 2, 1, disc(2));
    b.box('f1', N.amber, -1, -1, -1, 1, 0, 1, disc(2)).box('f2', 0xffe36e, -1, -3, -1, 1, -2, 1, disc(1)).box('f3', N.white, 0, -6, 0, 0, -4, 0);
    return {
      vox: b.out(), fit: 11,
      anim(t) {
        const sh = [Math.sin(t * 41) * 0.07, Math.sin(t * 2) * 0.5, Math.cos(t * 37) * 0.07];
        return { r: { t: sh }, f1: { t: [sh[0], sh[1] + Math.sin(t * 30) * 0.2, sh[2]] }, f2: { t: [sh[0], sh[1] + Math.sin(t * 23) * 0.5, sh[2]] }, f3: { t: [sh[0], sh[1] + Math.sin(t * 17) * 0.9, sh[2]] } };
      },
    };
  },

  planet() {
    const b = vb();
    b.box('p', (x, y, z) => { if (Math.abs(y) >= 5) return N.white; const v = Math.sin(x * 0.9 + 1) * Math.cos(y * 0.8) + Math.sin(z * 0.7 + x * 0.3); return v > 0.35 ? N.lime : v > -0.5 ? N.blue : N.cyan; }, -6, -6, -6, 6, 6, 6, (x, y, z) => x * x + y * y + z * z <= 39);
    b.box('ring', (x, y, z) => (Math.round(Math.atan2(z, x) * 3) % 2 ? N.amber : N.mag), -11, 0, -11, 11, 0, 11, (x, y, z) => { const d = x * x + z * z; return d >= 81 && d <= 118; });
    b.box('moon', N.white, 13, 3, -1, 14, 4, 0);
    return { vox: b.out(), fit: 11.5, anim: t => ({ p: { p: [0, 0, 0], r: [0, t * 0.25, 0] }, ring: { p: [0, 0, 0], r: [0.42, t * 0.5, 0.12] }, moon: { p: [0, 0, 0], r: [0.2, -t * 0.9, 0] } }) };
  },

  trophy() {
    const b = vb(), disc = r2 => (x, y, z) => x * x + z * z <= r2;
    b.box('t', N.navy, -3, 0, -3, 3, 1, 3).box('t', N.mag, -3, 1, 3, 3, 1, 3).box('t', N.amber, -2, 2, -2, 2, 2, 2).box('t', N.amber, -1, 3, -1, 1, 6, 1, disc(1));
    b.box('t', N.amber, -2, 7, -2, 2, 7, 2, disc(5)).box('t', N.amber, -3, 8, -3, 3, 8, 3, disc(10)).box('t', N.amber, -4, 9, -4, 4, 13, 4, disc(13)).box('t', 0xffe36e, -4, 14, -4, 4, 14, 4, (x, y, z) => { const d = x * x + z * z; return d <= 18 && d > 8; });
    for (const s of [-1, 1]) b.box('t', N.amber, 4 * s, 12, 0, 5 * s, 12, 0).box('t', N.amber, 5 * s, 10, 0, 5 * s, 11, 0).box('t', N.amber, 4 * s, 9, 0, 5 * s, 9, 0);
    b.box('t', N.white, -1, 11, 3, 1, 11, 3).box('t', N.white, 0, 10, 3, 0, 12, 3);
    return { vox: b.out(), fit: 7.6, anim: t => ({ t: { t: [0, Math.sin(t * 2) * 0.5, 0] } }) };
  },
};

/* ───────────── motor ───────────── */
export async function start(cfg) {
  const canvas = document.getElementById('stage');
  const sections = [...document.querySelectorAll('[data-shape]')];
  const done = () => document.body.classList.remove('is-loading');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !cfg.background }); }
  catch (e) { document.body.classList.add('no-webgl'); done(); return; }

  const floor = cfg.floor !== false;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = cfg.bloom ? THREE.ACESFilmicToneMapping : THREE.LinearToneMapping;
  renderer.toneMappingExposure = cfg.exposure || 1;
  renderer.shadowMap.enabled = floor;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  if (cfg.background) scene.background = new THREE.Color(cfg.background);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  const lookY = floor ? 4.6 : 0;
  camera.position.set(0, floor ? 8.5 : 0, 36);
  camera.lookAt(0, lookY, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f99, cfg.bloom ? 0.25 : 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, cfg.bloom ? 1.2 : 2.3);
  sun.position.set(9, 22, 14);
  if (floor) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -14; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix();
  }
  scene.add(sun);

  const group = new THREE.Group(); scene.add(group);
  if (floor) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.ShadowMaterial({ opacity: cfg.shadow || 0.2 }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g); cfg._ground = g;
  }

  /* figuras → tablas por cubo */
  const r = rng(cfg.seed || 3);
  const defs = sections.map(s => SHAPES[s.dataset.shape]());
  const loose = cfg.loose == null ? 60 : cfg.loose;
  const COUNT = Math.max(...defs.map(d => d.vox.length)) + loose;
  const tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
  const pal = cfg.palette || [C.red, C.yellow, C.blue, C.green, C.pink];

  const shapes = defs.map(d => {
    const v = d.vox.slice();
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const q of v) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const s = (d.fit || 10) / Math.max(x1 - x0 + 1, y1 - y0 + 1, z1 - z0 + 1);
    const oy = d.raw ? 0 : floor ? 0.5 - y0 : -(y0 + y1) / 2;
    const names = [...new Set(v.map(q => q.part))];
    const S = { s, oy, anim: d.anim, names, pm: names.map(() => ({ on: false, m: new THREE.Matrix4(), q: new THREE.Quaternion() })), base: new Float32Array(COUNT * 3), quat: new Float32Array(COUNT * 4), size: new Float32Array(COUNT), col: new Float32Array(COUNT * 3), part: new Int16Array(COUNT) };
    for (let i = 0; i < COUNT; i++) {
      const q = v[i]; let px, py, pz, size, color, part;
      tmpQ.identity();
      if (q) {
        px = q.x; py = q.y; pz = q.z; size = s; color = q.color; part = names.indexOf(q.part);
        if (q.rot) tmpQ.setFromEuler(tmpE.set(q.rot[0], q.rot[1], q.rot[2]));
      } else {
        part = -1; color = pal[Math.floor(r() * pal.length)];
        const k = i - v.length, a = r() * Math.PI * 2;
        tmpQ.setFromEuler(tmpE.set(floor ? 0 : r() * 6, r() * 6, floor ? 0 : r() * 6));
        if (k < loose) {
          if (floor) { const rad = 7 + r() * 4.5; size = 0.55 + r() * 0.35; px = Math.cos(a) * rad; py = size / 2; pz = Math.sin(a) * rad * 0.8 - 2; }
          else { const rad = 15 + r() * 16, e = (r() - 0.5) * 2.4; size = 0.1 + r() * 0.22; px = Math.cos(a) * Math.cos(e) * rad; py = Math.sin(e) * rad; pz = Math.sin(a) * Math.cos(e) * rad - 6; }
        } else { px = 0; py = floor ? 4 : 0; pz = 0; size = 0; }
      }
      S.base.set([px, py, pz], i * 3); S.quat.set([tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w], i * 4); S.size[i] = size; S.part[i] = part;
      tmpC.setHex(color); S.col.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
    }
    return S;
  });

  /* mallas */
  const gap = cfg.gap || 0.97;
  const geo = new RoundedBoxGeometry(1, 1, 1, 3, cfg.bevel || 0.085);
  const mat = new THREE.MeshStandardMaterial({ roughness: cfg.roughness ?? 0.32, metalness: cfg.metalness ?? 0, envMapIntensity: cfg.env ?? 0.55 });
  if (cfg.glow) {
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance += vColor * ' + cfg.glow.toFixed(3) + ';\n#endif'); };
  }
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false; mesh.castShadow = floor; mesh.receiveShadow = floor;
  group.add(mesh);
  let studs = null; const studM = new THREE.Matrix4().makeTranslation(0, 0.5 + 0.08, 0);
  if (cfg.studs) {
    studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.29, 0.29, 0.2, 20), mat, COUNT);
    studs.frustumCulled = false; studs.castShadow = false; group.add(studs);
  }
  const rnd = new Float32Array(COUNT * 6);
  for (let i = 0; i < COUNT * 6; i++) rnd[i] = r();

  /* post-proceso opcional (neón) */
  let composer = null;
  if (cfg.bloom) {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), cfg.bloom.strength, cfg.bloom.radius, cfg.bloom.threshold));
      composer.addPass(new OutputPass());
    } catch (e) { composer = null; }
  }

  /* tamaño */
  let mobile = false;
  function resize() {
    const w = innerWidth, h = innerHeight;
    mobile = w / h < 0.9;
    renderer.setSize(w, h, false); if (composer) composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1; });

  /* estado */
  const snap = cfg.mode !== 'scrub';
  const P = sections.map(s => ({ side: parseFloat(s.dataset.side || 0), ry: parseFloat(s.dataset.ry || 0), spin: parseFloat(s.dataset.spin || 0), y: parseFloat(s.dataset.y || 0), bg: s.dataset.bg }));
  const cur = { pos: new Float32Array(COUNT * 3), quat: new Float32Array(COUNT * 4), size: new Float32Array(COUNT), col: new Float32Array(COUNT * 3) };
  const from = { pos: new Float32Array(COUNT * 3), quat: new Float32Array(COUNT * 4), size: new Float32Array(COUNT), col: new Float32Array(COUNT * 3) };
  let active = -1, t0 = -10, fS = 0, started = false, dirKick = 1;
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qs = new THREE.Quaternion(), ax = new THREE.Vector3(), sc = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), col = new THREE.Color();
  const clock = new THREE.Clock();

  function partMatrices(S, t) {
    const tr = S.anim ? S.anim(t) : null;
    for (let k = 0; k < S.names.length; k++) {
      const o = tr && tr[S.names[k]], pmk = S.pm[k];
      pmk.on = !!o; if (!o) continue;
      const p = o.p || [0, 0, 0], rr = o.r || [0, 0, 0], tt = o.t || [0, 0, 0];
      pmk.q.setFromEuler(tmpE.set(rr[0], rr[1], rr[2]));
      pmk.m.makeRotationFromQuaternion(pmk.q);
      T1.makeTranslation(p[0] + tt[0], p[1] + tt[1], p[2] + tt[2]); T2.makeTranslation(-p[0], -p[1], -p[2]);
      pmk.m.premultiply(T1).multiply(T2);
    }
  }
  function evalShape(S, i, Pv, Q) {
    const j = i * 3, k = i * 4, b = S.base, q = S.quat;
    Pv.set(b[j], b[j + 1], b[j + 2]); Q.set(q[k], q[k + 1], q[k + 2], q[k + 3]);
    const pi = S.part[i];
    if (pi >= 0) { const m = S.pm[pi]; if (m.on) { Pv.applyMatrix4(m.m); Q.premultiply(m.q); } Pv.y += S.oy; Pv.multiplyScalar(S.s); }
  }
  function scrollF() {
    const mid = innerHeight / 2; let prev = null, f = 0;
    for (let i = 0; i < sections.length; i++) {
      const rc = sections[i].getBoundingClientRect(), c = rc.top + rc.height / 2;
      if (c >= mid) { f = prev === null ? 0 : i - 1 + (mid - prev) / (c - prev); return f; }
      prev = c; f = i;
    }
    return f;
  }

  function frame() {
    requestAnimationFrame(frame);
    const t = clock.getElapsedTime(), n = sections.length;
    const fT = clamp(scrollF(), 0, n - 1);
    fS += (fT - fS) * (started ? 0.12 : 1);
    ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;

    let A, B, u = 1, tau = 99;
    if (snap) {
      const tgt = Math.round(fT);
      if (tgt !== active) {
        dirKick = tgt > active ? 1 : -1;
        if (active >= 0) { from.pos.set(cur.pos); from.quat.set(cur.quat); from.size.set(cur.size); from.col.set(cur.col); t0 = t; }
        active = tgt; document.body.dataset.scene = tgt;
        if (P[tgt].bg) document.documentElement.style.setProperty('--scene-bg', P[tgt].bg);
        sections.forEach((s, i) => s.classList.toggle('is-active', i === tgt));
      }
      B = shapes[active]; tau = t - t0; partMatrices(B, t);
    } else {
      const a = Math.min(n - 2, Math.floor(fS)); u = sm(clamp((fS - a - 0.2) / 0.6, 0, 1));
      A = shapes[a]; B = shapes[a + 1]; partMatrices(A, t); partMatrices(B, t);
      const tgt = Math.round(fS);
      if (tgt !== active) { active = tgt; document.body.dataset.scene = tgt; sections.forEach((s, i) => s.classList.toggle('is-active', i === tgt)); }
    }
    const moving = snap ? tau < 1.25 : (u > 0 && u < 1);

    for (let i = 0; i < COUNT; i++) {
      const j = i * 3, k = i * 4, r6 = i * 6;
      let size, cr, cg, cb;
      if (!moving && (snap || u >= 1)) {
        evalShape(B, i, pa, qa); size = B.size[i]; cr = B.col[j]; cg = B.col[j + 1]; cb = B.col[j + 2];
      } else if (!moving) {
        evalShape(A, i, pa, qa); size = A.size[i]; cr = A.col[j]; cg = A.col[j + 1]; cb = A.col[j + 2];
      } else {
        let l, e, sa, ar, ag, ab;
        if (snap) {
          l = clamp((tau - rnd[r6] * 0.5) / 0.62, 0, 1); e = backOut(l);
          pa.set(from.pos[j], from.pos[j + 1], from.pos[j + 2]); qa.set(from.quat[k], from.quat[k + 1], from.quat[k + 2], from.quat[k + 3]);
          sa = from.size[i]; ar = from.col[j]; ag = from.col[j + 1]; ab = from.col[j + 2];
        } else {
          l = clamp(u * 1.6 - rnd[r6] * 0.6, 0, 1); e = sm(l);
          evalShape(A, i, pa, qa); sa = A.size[i]; ar = A.col[j]; ag = A.col[j + 1]; ab = A.col[j + 2];
        }
        evalShape(B, i, pb, qb);
        const w = Math.sin(Math.PI * l), s2 = sm(l);
        pa.lerp(pb, e);
        pa.x += (rnd[r6 + 1] - 0.5) * w * (cfg.burst || 5); pa.y += rnd[r6 + 2] * w * (cfg.arc || 4); pa.z += (rnd[r6 + 3] - 0.5) * w * (cfg.burst || 5);
        qa.slerp(qb, s2);
        ax.set(rnd[r6 + 4] - 0.5, rnd[r6 + 5] - 0.5, rnd[r6 + 1] - 0.5).normalize();
        qa.multiply(qs.setFromAxisAngle(ax, s2 * Math.PI * 2));
        size = lerp(sa, B.size[i], s2); if (sa === 0 || B.size[i] === 0) size = lerp(sa, B.size[i], s2) ; else size *= 1 + w * 0.25;
        cr = lerp(ar, B.col[j], s2); cg = lerp(ag, B.col[j + 1], s2); cb = lerp(ab, B.col[j + 2], s2);
      }
      cur.pos[j] = pa.x; cur.pos[j + 1] = pa.y; cur.pos[j + 2] = pa.z; cur.quat[k] = qa.x; cur.quat[k + 1] = qa.y; cur.quat[k + 2] = qa.z; cur.quat[k + 3] = qa.w; cur.size[i] = size; cur.col[j] = cr; cur.col[j + 1] = cg; cur.col[j + 2] = cb;
      const sz = size * gap; M.compose(pa, qa, sc.set(sz, sz, sz)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, col.setRGB(cr, cg, cb));
      if (studs) { M2.multiplyMatrices(M, studM); studs.setMatrixAt(i, M2); studs.setColorAt(i, col); }
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    if (studs) { studs.instanceMatrix.needsUpdate = true; studs.instanceColor.needsUpdate = true; }

    // posición del conjunto según la sección
    const a = Math.min(n - 1, Math.floor(fS)), b = Math.min(n - 1, a + 1), k = sm(fS - a);
    const side = lerp(P[a].side, P[b].side, k), ry = lerp(P[a].ry, P[b].ry, k), spin = lerp(P[a].spin, P[b].spin, k), yy = lerp(P[a].y, P[b].y, k);
    const kick = snap ? Math.exp(-4.5 * Math.max(0, tau)) : 0;
    const base = mobile ? (cfg.mobileScale || 0.6) : 1;
    group.scale.setScalar(base * (1 + kick * 0.12 * Math.cos(tau * 16)));
    group.position.x = mobile ? 0 : side * (cfg.offset || 7.5);
    group.position.y = yy + (mobile ? (cfg.mobileY ?? 5) : 0) + (floor ? 0 : Math.sin(t * 0.8) * 0.25);
    if (cfg._ground) cfg._ground.position.y = group.position.y;
    group.rotation.y = ry + t * spin + Math.sin(t * 0.45) * 0.14 + ptr.x * 0.35 + kick * dirKick * 1.6;
    group.rotation.x = (floor ? 0 : Math.sin(t * 0.3) * 0.08 + spin * 0.4) + ptr.y * 0.1;
    camera.position.x = Math.sin(tau * 40) * kick * 0.25; camera.position.y = (floor ? 8.5 : 0) + Math.cos(tau * 33) * kick * 0.2;
    camera.lookAt(0, lookY, 0);

    if (cfg.onFrame) cfg.onFrame({ f: fS, n, active, t });
    if (composer) composer.render(); else renderer.render(scene, camera);
    if (!started) { started = true; done(); }
  }
  frame();
}
