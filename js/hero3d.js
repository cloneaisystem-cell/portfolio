// Real-time 3D for the site. One module, four scenes:
//   "home"     floating screens of real work, pointer parallax, scroll flies the camera through them
//   "browsers" tilted stack of 16:9 screens        (websites, video editing)
//   "phones"   fanned trio of 9:16 phones          (ads, UGC)
//   "nodes"    slow node graph with glowing links  (automations)
//   "screens"  a small cluster of mixed screens    (anything else)
// Markup: <div class="page-hero-3d" data-scene="phones" data-items="ad-maya-ugc,ad-course,ad-purple-clouds"></div>
// Items are poster names in assets/posters/sm/ or paths under assets/ that contain a "/" (e.g. "img/clone-heygen.jpg").
// Pauses off-screen and in background tabs; prefers-reduced-motion renders still frames; WebGL failure adds .no-webgl to <html>.
import * as THREE from '../vendor/three.module.min.js';

const ASSETS = new URL('../assets/', import.meta.url);
const BG = new THREE.Color('#0E0E0D');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const resolve = (name) => new URL(name.includes('/') ? name : `posters/sm/${name}.jpg`, ASSETS).href;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);

/* ---------- rounded "screen" material: SDF corners, depth fog, fade-in ---------- */
const VERT = /* glsl */`
  varying vec2 vUv; varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  uniform sampler2D map; uniform vec2 size; uniform float radius; uniform float opacity;
  uniform float ready; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; uniform float lift;
  varying vec2 vUv; varying float vDepth;
  float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 p = (vUv - 0.5) * size;
    float d = sdRound(p, size * 0.5, radius);
    float aa = fwidth(d) * 1.2;
    float a = 1.0 - smoothstep(-aa, aa, d);
    vec3 c = mix(vec3(0.11, 0.11, 0.10), texture2D(map, vUv).rgb, ready);
    float rim = 1.0 - smoothstep(0.0, aa * 2.5, abs(d + aa * 1.5));
    c = mix(c, vec3(1.0), rim * 0.10);
    c *= 0.82 + 0.18 * lift;
    float f = smoothstep(fogNear, fogFar, vDepth);
    c = mix(c, fogColor, f);
    gl_FragColor = vec4(c, a * opacity);
  }`;

function screenMesh(url, height, aspectGuess, fog) {
  const w = height * aspectGuess;
  const uniforms = {
    map: { value: null }, size: { value: new THREE.Vector2(w, height) }, radius: { value: Math.min(w, height) * 0.06 },
    opacity: { value: 1 }, ready: { value: 0 }, lift: { value: 1 },
    fogColor: { value: BG }, fogNear: { value: fog[0] }, fogFar: { value: fog[1] },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.scale.set(w, height, 1);
  mesh.userData = { uniforms, height, readyT: 0 };
  return { mesh, url };
}

/* ---------- stage: renderer, sizing, visibility, loop ---------- */
function createStage(container, { fov = 38, dprMax = 2 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    document.documentElement.classList.add('no-webgl');
    return null;
  }
  renderer.setClearColor(BG, 1);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : dprMax));
  container.appendChild(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 80);
  const stage = { renderer, scene, camera, canvas, container, visible: true, w: 1, h: 1, dirty: true, tick: null };

  const resize = () => {
    const r = container.getBoundingClientRect();
    stage.w = Math.max(1, r.width); stage.h = Math.max(1, r.height);
    renderer.setSize(stage.w, stage.h, false);
    camera.aspect = stage.w / stage.h;
    camera.updateProjectionMatrix();
    stage.dirty = true;
    stage.onResize && stage.onResize();
  };
  new ResizeObserver(resize).observe(container);
  resize();

  new IntersectionObserver(([e]) => { stage.visible = e.isIntersecting; if (stage.visible) start(); }, { rootMargin: '100px' }).observe(container);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });

  let raf = 0, last = performance.now();
  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const keep = stage.tick ? stage.tick(dt, now / 1000) : false;
    if (keep || stage.dirty) { renderer.render(scene, camera); stage.dirty = false; }
    if (stage.visible && !document.hidden && (keep || !REDUCED)) raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  stage.start = start;
  stage.invalidate = () => { stage.dirty = true; start(); };
  return stage;
}

function loadInto(stage, item) {
  new THREE.TextureLoader().load(item.url, (tex) => {
    tex.colorSpace = THREE.NoColorSpace;   // shader outputs raw sRGB values
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const u = item.mesh.userData.uniforms;
    const aspect = tex.image.width / tex.image.height;
    const h = item.mesh.userData.height;
    const sc = item.mesh.userData.sc || 1;
    item.mesh.scale.set(h * aspect * sc, h * sc, 1);
    u.size.value.set(h * aspect, h);
    u.radius.value = Math.min(h * aspect, h) * 0.055;
    u.map.value = tex;
    item.mesh.userData.loaded = performance.now() / 1000;
    if (REDUCED) u.ready.value = 1;
    stage.invalidate();
  });
}

/* pointer, shared by all scenes (normalised -1..1) */
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
if (!REDUCED) {
  addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
}
const stepPointer = (dt) => {
  const k = 1 - Math.exp(-dt * 3.2);
  pointer.x += (pointer.tx - pointer.x) * k; pointer.y += (pointer.ty - pointer.y) * k;
};

/* ---------- HOME: wall of screens + fly-through ---------- */
const HOME_LAYOUT = [ // name, x, y, z, height  (camera starts at z=6 looking down -z; text lives bottom-left, so only DARK screens sit left/near it; light ones go right/back)
  ['ad-mcd-spec',       0.05,  1.25,  0.0, 1.75],
  ['img/clone-heygen.jpg', 1.55, -0.05, -0.5, 2.5],
  ['site-top-barbers',  3.75,  1.30, -1.6, 1.55],
  ['ad-maya-ugc',       3.45, -0.35, -1.0, 2.1],
  ['ad-purple-clouds',  3.30,  1.50, -4.6, 2.2],
  ['film-lil-red',      4.10, -1.05, -3.4, 1.55],
  ['site-sancasa',      2.15, -0.25, -6.0, 1.7],
  ['game-night-shift', -3.25, -0.65, -7.0, 1.9],
  ['studio-alexis',     3.30,  0.95, -9.6, 1.5],
  ['game-kiln-keeper', -2.35,  0.75,-11.0, 2.3], // was ad-course: its poster shows a social handle
  ['site-ovidiu',       1.10, -1.35,-12.4, 1.45],
  ['game-kiln-keeper',  3.70, -0.25,-13.8, 2.2],
  ['site-cv3d',        -3.20, -1.10,-15.2, 1.5],
  ['ad-ecom-pack',      3.00,  1.40,-16.6, 2.1],
  ['studio-sites',     -1.80, -0.70,-18.2, 1.4],
  ['img/real.jpg',      2.40,  0.60,-19.8, 1.7],
];

function mountHome(container) {
  const stage = createStage(container, { fov: 40 });
  if (!stage) return;
  const { scene, camera } = stage;
  const mobile = () => stage.w < 700;
  const layout = mobile() ? HOME_LAYOUT.filter((_, i) => i % 3 !== 2) : HOME_LAYOUT;
  const items = layout.map(([name, x, y, z, h], i) => {
    const it = screenMesh(resolve(name), h, name.startsWith('ad-') || name.startsWith('game-kiln') ? 9 / 16 : 16 / 9, [9, 26]);
    it.base = new THREE.Vector3(x, y, z);
    it.seed = i * 1.7 + 0.3;
    it.delay = 0.12 + i * 0.07;
    scene.add(it.mesh);
    loadInto(stage, it);
    return it;
  });

  const hero = container.closest('.hero') || container;
  let scrollP = 0;
  const readScroll = () => {
    const r = hero.getBoundingClientRect();
    const span = Math.max(1, r.height - innerHeight);
    scrollP = clamp(-r.top / span, 0, 1);
  };
  addEventListener('scroll', () => { readScroll(); stage.invalidate(); }, { passive: true });
  readScroll();

  const t0 = performance.now() / 1000;
  let camZ = REDUCED ? 6 : 10.5;
  stage.tick = (dt, t) => {
    stepPointer(dt);
    const life = t - t0;
    const m = mobile();
    // camera: intro dolly, then scroll fly-through
    const targetZ = 6 - scrollP * 17.5;
    camZ += (targetZ - camZ) * (1 - Math.exp(-dt * (REDUCED ? 60 : 3.4)));
    const offX = m ? 0 : 1.25; // shift the wall right of the headline on wide screens
    camera.position.set(pointer.x * 0.45, -0.15 - pointer.y * 0.28, camZ);
    camera.lookAt(pointer.x * 0.15, -pointer.y * 0.08, camZ - 10);
    for (const it of items) {
      const u = it.mesh.userData.uniforms;
      const k = REDUCED ? 1 : easeOut((life - it.delay) / 1.6);
      if (it.mesh.userData.loaded && !REDUCED) u.ready.value = clamp((t - it.mesh.userData.loaded) / 0.6, 0, 1);
      const drift = REDUCED ? 0 : 1;
      const bx = it.base.x * (m ? 0.42 : 1) + offX;
      const by = m ? it.base.y * 0.35 + 1.15 : it.base.y;
      it.mesh.position.set(
        bx + Math.sin(t * 0.31 + it.seed) * 0.06 * drift,
        by + Math.sin(t * 0.47 + it.seed * 2.1) * 0.08 * drift - (1 - k) * 1.2,
        it.base.z - (1 - k) * 6,
      );
      const sc = m ? 0.52 : 1;
      if (it.mesh.userData.sc !== sc) { it.mesh.scale.multiplyScalar(sc / (it.mesh.userData.sc || 1)); it.mesh.userData.sc = sc; }
      it.mesh.rotation.set(
        Math.sin(t * 0.29 + it.seed) * 0.035 * drift,
        -bx * 0.07 + Math.sin(t * 0.23 + it.seed) * 0.05 * drift,
        Math.sin(t * 0.17 + it.seed * 3.0) * 0.02 * drift,
      );
      // fade in on intro, fade out as the camera passes through
      const dz = camZ - it.mesh.position.z;
      u.opacity.value = k * clamp((dz - 0.5) / 2.2, 0, 1);
      it.mesh.visible = u.opacity.value > 0.002;
    }
    return !REDUCED;
  };
  stage.start();
}

/* ---------- inner page headers ---------- */
function mountHeader(container, kind, names) {
  const stage = createStage(container, { fov: 34 });
  if (!stage) return;
  const { scene, camera } = stage;
  const group = new THREE.Group();
  scene.add(group);
  camera.position.set(0, 0, 9);
  const fog = [8, 18];
  const items = [];
  const add = (name, h, aspect, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const it = screenMesh(resolve(name), h, aspect, fog);
    it.mesh.position.set(x, y, z); it.mesh.rotation.set(rx, ry, rz);
    it.home = { x, y, z, rx, ry, rz }; it.seed = items.length * 1.3;
    group.add(it.mesh); loadInto(stage, it); items.push(it);
    return it;
  };

  if (kind === 'browsers') {
    names.slice(0, 4).forEach((n, i) => add(n, 2.0, 16 / 9, 0.55 * i - 0.6, 0.45 * i - 0.5, -1.2 * i, -0.12, -0.42, 0.02));
  } else if (kind === 'phones') {
    const spots = [[-1.55, -0.15, -0.8, 0.16], [0, 0.15, 0, 0], [1.55, -0.15, -0.8, -0.16]];
    names.slice(0, 3).forEach((n, i) => { const [x, y, z, r] = spots[i]; add(n, 3.1, 9 / 16, x, y, z, 0, -r * 1.4, r * 0.5); });
  } else if (kind === 'nodes') {
    const n = 14, pts = [];
    const rnd = (s) => { const v = Math.sin(s * 127.1) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector3((rnd(i + 1) - 0.5) * 5.2, (rnd(i + 7) - 0.5) * 3.2, (rnd(i + 13) - 0.5) * 3));
    const nodeGeo = new THREE.SphereGeometry(1, 24, 16);
    const hub = new THREE.MeshBasicMaterial({ color: '#1FA855' });
    const node = new THREE.MeshBasicMaterial({ color: '#E9E8E2' });
    pts.forEach((p, i) => { const m = new THREE.Mesh(nodeGeo, i % 4 === 0 ? hub : node); m.position.copy(p); m.scale.setScalar(i % 4 === 0 ? 0.11 : 0.06); group.add(m); });
    const seg = [];
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => [q.distanceTo(p), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
      near.forEach(([, j]) => { if (j > i) seg.push(p.x, p.y, p.z, pts[j].x, pts[j].y, pts[j].z); });
    });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#4c4b46', transparent: true, opacity: 0.9 })));
    // pulses travelling along links
    const pulseGeo = new THREE.SphereGeometry(0.035, 12, 8);
    const pulses = [];
    for (let k = 0; k < seg.length / 6; k++) {
      const m = new THREE.Mesh(pulseGeo, hub); group.add(m);
      pulses.push({ m, a: new THREE.Vector3(seg[k * 6], seg[k * 6 + 1], seg[k * 6 + 2]), b: new THREE.Vector3(seg[k * 6 + 3], seg[k * 6 + 4], seg[k * 6 + 5]), o: rnd(k + 3) });
    }
    group.userData.pulses = pulses;
    if (names[0]) add(names[0], 1.7, 16 / 9, 1.2, 0.2, 0.9, 0, -0.25, 0);
  } else { // screens
    const spots = [[-1.4, 0.7, -1.2, 1.6], [1.1, 0.2, 0, 2.0], [-0.4, -0.9, 0.6, 1.4], [2.4, 1.1, -2.2, 1.5]];
    names.slice(0, 4).forEach((n, i) => { const [x, y, z, h] = spots[i]; add(n, h, 16 / 9, x, y, z, 0, -x * 0.08, 0); });
  }

  const place = () => { // sit right of the headline on wide screens, centred and higher on phones
    const wide = stage.w >= 900;
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect;
    group.position.set(wide ? halfW * 0.6 : 0, wide ? 0.1 : 1.1, 0);
    group.scale.setScalar(wide ? clamp(halfW / 5, 0.6, 0.9) : 0.62);
  };
  stage.onResize = place; place();

  const t0 = performance.now() / 1000;
  stage.tick = (dt, t) => {
    stepPointer(dt);
    const life = t - t0;
    group.rotation.y = pointer.x * 0.12 + (kind === 'nodes' && !REDUCED ? Math.sin(t * 0.15) * 0.25 : 0);
    group.rotation.x = pointer.y * 0.06;
    items.forEach((it, i) => {
      const u = it.mesh.userData.uniforms;
      const k = REDUCED ? 1 : easeOut((life - 0.1 - i * 0.12) / 1.4);
      if (it.mesh.userData.loaded && !REDUCED) u.ready.value = clamp((t - it.mesh.userData.loaded) / 0.6, 0, 1);
      u.opacity.value = k;
      const d = REDUCED ? 0 : 1;
      it.mesh.position.y = it.home.y + Math.sin(t * 0.5 + it.seed) * 0.06 * d - (1 - k) * 0.8;
      it.mesh.position.z = it.home.z - (1 - k) * 2;
      it.mesh.rotation.z = it.home.rz + Math.sin(t * 0.3 + it.seed) * 0.015 * d;
    });
    const pulses = group.userData.pulses;
    if (pulses && !REDUCED) pulses.forEach((p) => p.m.position.lerpVectors(p.a, p.b, (t * 0.35 + p.o) % 1));
    return !REDUCED;
  };
  stage.start();
}

export function autoMount(root = document) {
  root.querySelectorAll('[data-scene]').forEach((el) => {
    if (el.dataset.mounted) return;
    el.dataset.mounted = '1';
    const kind = el.dataset.scene;
    const names = (el.dataset.items || '').split(',').map((s) => s.trim()).filter(Boolean);
    try {
      if (kind === 'home') mountHome(el); else mountHeader(el, kind, names);
    } catch (e) {
      console.warn('3D disabled:', e);
      document.documentElement.classList.add('no-webgl');
    }
  });
}
