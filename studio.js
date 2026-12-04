// Film studio: films app screenshots lying on a stage with a virtual camera, after almonk's Rex
// trailer. Keyframe the camera on the timeline, tune lens / film / scene in the inspector, and
// render a frame-exact MP4 (WebCodecs + mp4-muxer). Projects autosave to this browser.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STORE = 'film-studio-project-v1';
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const arr = v => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

/* ------------------------------------------------------------------ */
/* project                                                             */
/* ------------------------------------------------------------------ */

const DEFAULT_SCREENS = [
  ['discover', 'Discover'], ['details', 'Plan details'], ['form', 'Create a plan'], ['requests', 'Requests'], ['chat', 'Chat'],
].map(([f, title]) => ({ src: `../weif-assets/${f}.jpg`, title }));

const DEFAULT_SETTINGS = {
  // lens
  blurMax: .02, samples: 48, path: 'curved',
  // film
  exposure: 1.75, bloom: .25, threshold: .8, vignette: .6, grain: .05, aberration: .6, fadeIn: .5, fadeOut: .5,
  // scene
  bg: '#0b0b0d', floor: '#0a0a0b', light: .5, lightSize: 2.6, lightX: -.4, lightZ: -.6, grid: .45, shadow: .7, shadowSoft: .22,
  // phones
  spacing: 1.45, stagger: .2, twist: .06, bezel: .07, bezelColor: '#0b0b0d', corner: .14, bright: .93, subpixel: 1,
};
const DEFAULT_OUTPUT = { size: '1920x1080', fps: 30, quality: 'high', preview: .75 };

let P; // the project: { settings, screens, keys, duration, output }

/* ------------------------------------------------------------------ */
/* three.js                                                            */
/* ------------------------------------------------------------------ */

const canvas = $('#cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(34, 16 / 9, .004, 80);
const controls = new OrbitControls(cam, canvas);
controls.enableDamping = false;
controls.minDistance = .005;
controls.maxDistance = 30;
controls.zoomSpeed = .8;

const S = () => P.settings;
const U = { // uniforms shared by every phone / shadow / the floor
  uBezelCol: { value: new THREE.Color() }, uCorner: { value: .14 }, uBright: { value: .93 }, uSub: { value: 1 },
  uShadow: { value: .7 }, uSoft: { value: .22 },
  uKey: { value: new THREE.Vector3() }, uFloor: { value: new THREE.Color() }, uLight: { value: .5 }, uLSize: { value: 2.6 }, uGrid: { value: .45 },
};
const rrect = 'float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }';
const vert = 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShaderMaterial({
  uniforms: U, vertexShader: vert,
  fragmentShader: `uniform vec3 uKey, uFloor; uniform float uLight, uLSize, uGrid; varying vec3 vW;
    void main(){
      float d = length(vW.xz - uKey.xz);
      vec3 c = uFloor + vec3(.26, .25, .24) * uLight * exp(-d * d / (uLSize * uLSize));
      vec2 g = abs(fract(vW.xz * 2. - .5) - .5) / fwidth(vW.xz * 2.);
      c += .04 * uGrid * (1. - min(min(g.x, g.y), 1.)) * exp(-d * d / 30.);
      gl_FragColor = vec4(c, 1.);
    }`,
}));
floor.rotation.x = -Math.PI / 2;
floor.name = 'floor';
scene.add(floor);

const LIFT = .045;
const phoneFrag = `uniform sampler2D map; uniform vec2 uSize, uInner, uTex; uniform vec3 uBezelCol; uniform float uCorner, uBright, uSub; varying vec2 vUv; ${rrect}
  void main(){
    vec2 p = (vUv - .5) * uSize;
    float ro = uCorner + (uSize.x - uInner.x) * .5;
    float dO = sdRR(p, uSize * .5, ro);
    if (dO > 0.) discard;
    float dI = sdRR(p, uInner * .5, uCorner);
    vec2 suv = p / uInner + .5;
    vec3 scr = texture2D(map, suv).rgb;
    // close enough to see single pixels: draw them as red, green and blue stripes, like a macro lens on a display
    vec2 px = suv * uTex;
    float m = (1. - smoothstep(.08, .4, max(fwidth(px.x), fwidth(px.y)))) * uSub;
    if (m > 0.) {
      vec2 cell = fract(px);
      vec3 c = texture2D(map, (floor(px) + .5) / uTex).rgb;
      float sx = cell.x * 3.;
      vec3 stripe = vec3(step(sx, 1.), step(1., sx) * step(sx, 2.), step(2., sx));
      float gap = smoothstep(0., .1, cell.y) * smoothstep(1., .9, cell.y) * smoothstep(0., .12, fract(sx)) * smoothstep(1., .88, fract(sx));
      scr = mix(scr, c * stripe * gap * 2.4, m);
    }
    vec3 bezel = uBezelCol + .05 * smoothstep(-.02, 0., dO);
    gl_FragColor = vec4(mix(scr * uBright, bezel, smoothstep(-.002, .002, dI)), 1.);
  }`;
const shadowFrag = `uniform vec2 uSize; uniform float uShadow, uSoft, uCorner; varying vec2 vUv; ${rrect}
  void main(){ vec2 p = (vUv - .5) * (uSize + 1.2) - vec2(.06, -.1); float d = sdRR(p, uSize * .5, uCorner + .03);
    gl_FragColor = vec4(0., 0., 0., uShadow * (1. - smoothstep(-uSoft * .5, uSoft, d))); }`;

const loader = new THREE.TextureLoader();
let phones = []; // { group, screen, shadow, tex, aspect }
let pending = 0;

/** A stand-in screen (a simple list app) for when a screenshot can't be found, e.g. a fresh clone. */
function placeholder(title, i) {
  const w = 585, h = 1266, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const hue = (i * 47 + 200) % 360;
  g.fillStyle = '#f4f4f6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#111'; g.font = '600 46px Inter, system-ui, sans-serif'; g.fillText(title || `Screen ${i + 1}`, 40, 150);
  for (let r = 0; r < 6; r++) {
    const y = 210 + r * 150;
    g.fillStyle = `hsl(${(hue + r * 25) % 360} 70% 72%)`; g.beginPath(); g.roundRect(40, y, 110, 110, 22); g.fill();
    g.fillStyle = '#cfcfd4'; g.beginPath(); g.roundRect(175, y + 18, 300 - (r % 3) * 50, 22, 11); g.fill();
    g.fillStyle = '#e1e1e5'; g.beginPath(); g.roundRect(175, y + 58, 220 - (r % 2) * 60, 18, 9); g.fill();
  }
  g.fillStyle = '#111'; g.beginPath(); g.roundRect(40, h - 150, w - 80, 86, 43); g.fill();
  g.fillStyle = '#fff'; g.font = '500 30px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Drop a screenshot', w / 2, h - 96);
  return new THREE.CanvasTexture(c);
}
let missingShown = false;

function buildPhones() {
  phones.forEach(p => { scene.remove(p.group); p.tex.dispose(); p.screen.geometry.dispose(); p.screen.material.dispose(); p.shadow.geometry.dispose(); p.shadow.material.dispose(); });
  phones = P.screens.map(s => {
    const ph = { aspect: 1266 / 585 };
    pending++;
    ph.tex = loader.load(s.src, t => {
      pending--;
      ph.aspect = t.image.height / t.image.width;
      ph.screen.material.uniforms.uTex.value.set(t.image.width, t.image.height);
      layout(); requestDraw(); renderInspector();
    }, undefined, () => {
      pending--;
      const i = phones.indexOf(ph), tex = placeholder(s.title, i < 0 ? 0 : i);
      ph.tex.dispose(); ph.tex = tex;
      ph.screen.material.uniforms.map.value = tex;
      ph.screen.material.uniforms.uTex.value.set(585, 1266);
      requestDraw();
      if (!missingShown) { missingShown = true; toast('Showing placeholder screens. Drop your screenshots on the window'); }
    });
    ph.tex.anisotropy = 8;
    const uni = { ...U, map: { value: ph.tex }, uSize: { value: new THREE.Vector2(1, 1) }, uInner: { value: new THREE.Vector2(1, 1) }, uTex: { value: new THREE.Vector2(585, 1266) } };
    ph.screen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: phoneFrag }));
    ph.screen.rotation.x = -Math.PI / 2; ph.screen.position.y = LIFT;
    ph.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uSize: uni.uSize }, vertexShader: vert, fragmentShader: shadowFrag }));
    ph.shadow.rotation.x = -Math.PI / 2; ph.shadow.position.y = .002;
    ph.group = new THREE.Group();
    ph.group.add(ph.shadow, ph.screen);
    scene.add(ph.group);
    return ph;
  });
  layout();
}

/** Positions the phones in a gently staggered row. */
function layout() {
  const s = S(), n = phones.length;
  phones.forEach((p, i) => {
    const w = 1, h = p.aspect, b = s.bezel;
    p.screen.material.uniforms.uInner.value.set(w, h);
    p.screen.material.uniforms.uSize.value.set(w + b, h + b);
    p.screen.scale.set(w + b, h + b, 1);
    p.shadow.scale.set(w + b + 1.2, h + b + 1.2, 1);
    p.group.position.set((i - (n - 1) / 2) * s.spacing, 0, s.stagger * Math.sin(i * 2.3 + 1));
    p.group.rotation.y = s.twist * Math.sin(i * 1.7 + .5);
    p.group.updateMatrixWorld(true);
  });
}

/** A point on screen i from its 0..1 coordinates (top-left origin). */
function at(i, u, v) {
  const p = phones[clamp(i, 0, phones.length - 1)];
  return p.group.localToWorld(new THREE.Vector3((u - .5), LIFT, (v - .5) * p.aspect));
}

function defaultKeys() {
  const add = (v, d) => v.clone().add(new THREE.Vector3(...d));
  const mid = i => at(i, .5, .5);
  const k =(t, label, pos, look, ap, fov = 34, focus = look, ease = 'smooth') => ({ t, label, pos: arr(pos), look: arr(look), focus: arr(focus), ap, fov, ease });
  return [
    k(0, 'In macro', add(at(0, .07, .083), [.01, .03, .045]), at(0, .07, .083), 1.4),
    k(3.4, 'In macro', add(at(0, .27, .083), [.012, .03, .045]), at(0, .27, .083), 1.4),
    k(6.6, 'Pull back', add(mid(0), [.55, 1.5, 1.9]), mid(0), .4),
    k(9.8, 'Rack focus', new THREE.Vector3(-1.2, 1.15, 2.6), mid(1), .5),
    k(13, 'Rack focus', new THREE.Vector3(1.4, 1.1, 2.5), mid(Math.min(3, phones.length - 1)), .5),
    k(16.2, 'The whole app', new THREE.Vector3(0, 4.4, 3.4), new THREE.Vector3(0, 0, 0), .1, 34, new THREE.Vector3(0, 0, .1)),
    k(19.6, 'The whole app', new THREE.Vector3(.3, 4.7, 2.7), new THREE.Vector3(.1, 0, 0), .1, 34, new THREE.Vector3(.1, 0, .1)),
  ];
}

function freshProject() {
  return { settings: { ...DEFAULT_SETTINGS }, screens: DEFAULT_SCREENS.map(s => ({ ...s })), keys: null, duration: 20, output: { ...DEFAULT_OUTPUT } };
}

/* ------------------------------------------------------------------ */
/* camera path                                                         */
/* ------------------------------------------------------------------ */

const EASE = {
  smooth: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  linear: x => x,
  'ease in': x => x * x * x,
  'ease out': x => 1 - Math.pow(1 - x, 3),
  cut: () => 0,
};

/** Centripetal Catmull-Rom between p1 and p2 (no loops or overshoot when keys are far apart). */
function cr(p0, p1, p2, p3, t) {
  const kn = (a, b) => Math.max(1e-4, Math.sqrt(a.distanceTo(b)));
  const t1 = kn(p0, p1), t2 = t1 + kn(p1, p2), t3 = t2 + kn(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => a.clone().multiplyScalar((tb - u) / (tb - ta)).add(b.clone().multiplyScalar((u - ta) / (tb - ta)));
  const A1 = L(p0, p1, 0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}

const sorted = () => P.keys.slice().sort((a, b) => a.t - b.t);

function shotAt(t) {
  const K = sorted();
  if (!K.length) return null;
  if (K.length === 1 || t <= K[0].t) return pose(K[0]);
  let k = 0;
  while (k < K.length - 2 && t >= K[k + 1].t) k++;
  const a = K[k], b = K[k + 1];
  if (t >= b.t) return pose(b);
  const u = clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
  const e = (EASE[a.ease] || EASE.smooth)(u);
  const pick = f => {
    const p1 = V3(a[f]), p2 = V3(b[f]);
    if (S().path !== 'curved') return p1.lerp(p2, e);
    const p0 = k > 0 && K[k - 1].ease !== 'cut' ? V3(K[k - 1][f]) : p1.clone().multiplyScalar(2).sub(p2);
    const p3 = k + 2 < K.length && b.ease !== 'cut' ? V3(K[k + 2][f]) : p2.clone().multiplyScalar(2).sub(p1);
    return cr(p0, p1, p2, p3, e);
  };
  return { pos: pick('pos'), look: pick('look'), focus: pick('focus'), ap: a.ap + (b.ap - a.ap) * e, fov: a.fov + (b.fov - a.fov) * e, label: e < .5 ? a.label : b.label, key: e < .5 ? a : b };
}
const pose = k => ({ pos: V3(k.pos), look: V3(k.look), focus: V3(k.focus), ap: k.ap, fov: k.fov, label: k.label, key: k });

/* ------------------------------------------------------------------ */
/* post: depth of field, then the film look                            */
/* ------------------------------------------------------------------ */

const rt1 = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2) });
const rt2 = new THREE.WebGLRenderTarget(2, 2);
const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const dof = new THREE.ShaderMaterial({
  defines: { SAMPLES: 48 },
  uniforms: { tCol: { value: rt1.texture }, tDep: { value: rt1.depthTexture }, near: { value: cam.near }, far: { value: cam.far }, focus: { value: 1 }, ap: { value: .5 }, blurMax: { value: .02 }, res: { value: new THREE.Vector2(2, 2) } },
  vertexShader: quadVert,
  fragmentShader: `uniform sampler2D tCol, tDep; uniform float near, far, focus, ap, blurMax; uniform vec2 res; varying vec2 vUv;
    float lin(float d){ float z = d * 2. - 1.; return 2. * near * far / (far + near - z * (far - near)); }
    float coc(float z){ return clamp(ap * abs(z - focus) / z, 0., 1.); }
    void main(){
      float c = coc(lin(texture2D(tDep, vUv).r));
      float R = res.y * blurMax * c;
      vec3 acc = texture2D(tCol, vUv).rgb; float ws = 1.;
      for (int i = 0; i < SAMPLES; i++) {
        float r = sqrt(float(i) + .5) / sqrt(float(SAMPLES)), a = float(i) * 2.39996;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * R / res;
        float sc = coc(lin(texture2D(tDep, uv).r));
        float w = smoothstep(r * c - .08, r * c + .02, sc + .02);
        acc += texture2D(tCol, uv).rgb * w; ws += w;
      }
      gl_FragColor = vec4(acc / ws, 1.);
    }`,
});
const film = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: rt2.texture }, res: { value: new THREE.Vector2(2, 2) }, time: { value: 0 }, exposure: { value: 1.75 }, bloom: { value: .25 }, threshold: { value: .8 },
    vignette: { value: .6 }, grain: { value: .05 }, ab: { value: .6 }, fade: { value: 1 } },
  vertexShader: quadVert,
  fragmentShader: `uniform sampler2D tSrc; uniform vec2 res; uniform float time, exposure, bloom, threshold, vignette, grain, ab, fade; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 off = (vUv - .5) * 2. * ab / res;
      vec3 col = vec3(texture2D(tSrc, vUv + off).r, texture2D(tSrc, vUv).g, texture2D(tSrc, vUv - off).b);
      vec3 b = vec3(0.);
      for (int i = 0; i < 16; i++) {
        float r = sqrt(float(i) + .5) / 4., a = float(i) * 2.39996;
        b += max(texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * r * res.y * .035 / res).rgb - threshold, 0.);
      }
      col += b / 16. * bloom * 4.;
      col = 1. - exp(-col * exposure);
      col *= mix(1., smoothstep(1.25, .25, length((vUv - .5) * vec2(res.x / res.y, 1.))), vignette);
      col += (hash(vUv * res + fract(time * 7.13) * 91.) - .5) * grain;
      gl_FragColor = vec4(col * fade, 1.);
    }`,
});
const quadScene = mat => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); return s; };
const dofScene = quadScene(dof), filmScene = quadScene(film), quadCam = new THREE.Camera();

function applySettings() {
  const s = S();
  scene.background = new THREE.Color(s.bg);
  U.uBezelCol.value.set(s.bezelColor); U.uCorner.value = s.corner; U.uBright.value = s.bright; U.uSub.value = s.subpixel;
  U.uShadow.value = s.shadow; U.uSoft.value = s.shadowSoft;
  U.uKey.value.set(s.lightX, 3, s.lightZ); U.uFloor.value.set(s.floor); U.uLight.value = s.light; U.uLSize.value = s.lightSize; U.uGrid.value = s.grid;
  if (dof.defines.SAMPLES !== s.samples) { dof.defines.SAMPLES = s.samples; dof.needsUpdate = true; }
  dof.uniforms.blurMax.value = s.blurMax;
  Object.assign(film.uniforms.exposure, { value: s.exposure }); film.uniforms.bloom.value = s.bloom; film.uniforms.threshold.value = s.threshold;
  film.uniforms.vignette.value = s.vignette; film.uniforms.grain.value = s.grain; film.uniforms.ab.value = s.aberration;
}

function setSize(w, h) {
  renderer.setSize(w, h, false);
  rt1.setSize(w, h); rt2.setSize(w, h);
  dof.uniforms.res.value.set(w, h); film.uniforms.res.value.set(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix();
}

/** Draws time t into the canvas (camera from the timeline unless you're steering it by hand). */
function renderAt(t, { free = false } = {}) {
  const s = free ? null : shotAt(t);
  if (s) {
    cam.position.copy(s.pos); cam.fov = s.fov; cam.lookAt(s.look);
    controls.target.copy(s.look);
    current.focus.copy(s.focus); current.ap = s.ap; current.label = s.label;
  }
  cam.updateProjectionMatrix();
  const dir = cam.getWorldDirection(new THREE.Vector3());
  dof.uniforms.focus.value = Math.max(.002, current.focus.clone().sub(cam.position).dot(dir));
  dof.uniforms.ap.value = current.ap;
  film.uniforms.time.value = t;
  const fi = S().fadeIn, fo = S().fadeOut;
  film.uniforms.fade.value = Math.min(1, fi > 0 ? t / fi : 1, fo > 0 ? (P.duration - t) / fo : 1);
  renderer.setRenderTarget(rt1); renderer.render(scene, cam);
  renderer.setRenderTarget(rt2); renderer.render(dofScene, quadCam);
  renderer.setRenderTarget(null); renderer.render(filmScene, quadCam);
}
const current = { focus: new THREE.Vector3(), ap: .5, label: '' };

/* ------------------------------------------------------------------ */
/* viewport, playback                                                  */
/* ------------------------------------------------------------------ */

const vp = $('#vp'), frame = $('#frame');
let T = 0, playing = false, free = false, selected = null, last = 0, drawQueued = false;
const outSize = () => P.output.size.split('x').map(Number);

function fitFrame() {
  const [ow, oh] = outSize();
  const r = vp.getBoundingClientRect();
  const k = Math.min((r.width - 48) / ow, (r.height - 48) / oh);
  const w = Math.max(80, Math.floor(ow * k)), h = Math.max(45, Math.floor(oh * k));
  frame.style.width = w + 'px'; frame.style.height = h + 'px';
  const q = Math.min(devicePixelRatio || 1, 2) * P.output.preview;
  setSize(Math.round(w * q), Math.round(h * q));
  requestDraw();
}
new ResizeObserver(fitFrame).observe(vp);

function requestDraw() {
  if (drawQueued || playing) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}
function draw() {
  renderAt(T, { free });
  updateHud();
}
function tick(now) {
  if (!playing) return;
  T += (now - last) / 1000; last = now;
  if (T >= P.duration) { if ($('#loopChk').checked) T %= P.duration; else { T = P.duration; setPlaying(false); } }
  draw();
  requestAnimationFrame(tick);
}
function setPlaying(on) {
  playing = on;
  if (on) { free = false; if (T >= P.duration - .01) T = 0; last = performance.now(); requestAnimationFrame(tick); }
  controls.enabled = !on;
  $('#play').innerHTML = on
    ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>';
  if (!on) requestDraw();
}
function seek(t) { T = clamp(t, 0, P.duration); free = false; const k = keyAt(T); if (k) select(k, false); requestDraw(); }
const keyAt = t => P.keys.find(k => Math.abs(k.t - t) < 1 / 120);

/* steering the camera: orbit / pan / dolly. On a key, edits that key; elsewhere, a free view you can keep with K */
controls.addEventListener('start', () => { if (playing) setPlaying(false); });
controls.addEventListener('change', () => {
  if (playing) return;
  const k = keyAt(T);
  if (k) { k.pos = arr(cam.position); k.look = arr(controls.target); select(k, false); save(); renderTimeline(); }
  else free = true;
  requestDraw();
});
canvas.addEventListener('pointerdown', e => {
  if (!e.shiftKey) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const r = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
  const hit = ray.intersectObjects([floor, ...phones.map(p => p.screen)])[0];
  if (!hit) return;
  current.focus.copy(hit.point);
  const k = keyAt(T);
  if (k) { k.focus = arr(hit.point); save(); renderInspector(); toast(`Focus set for “${k.label}”`); }
  else { free = true; toast('Focus set. Press K to keep it as a key'); }
  requestDraw();
}, true);

function updateHud() {
  const fps = P.output.fps, f = Math.floor(T * fps);
  const mm = String(Math.floor(T / 60)).padStart(2, '0'), ss = (T % 60).toFixed(2).padStart(5, '0');
  $('#time').innerHTML = `<b>${mm}:${ss}</b> · frame ${String(f).padStart(4, '0')} / ${Math.round(P.duration * fps)}`;
  $('#ph').style.left = (T / P.duration * 100) + '%';
  const k = keyAt(T);
  const b = $('#badge');
  b.className = 'badge' + (free ? ' warn' : '');
  b.innerHTML = free ? '<b>Free camera</b> · press K to keep this view'
    : k ? `<b>Editing “${k.label}”</b> · drag to move the camera`
    : `${current.label || ''} · ƒ ${(1.4 / Math.max(current.ap, .05)).toFixed(1)} · ${cam.fov.toFixed(0)}°`;
  // focus point, on screen
  const p = current.focus.clone().project(cam), dot = $('#focusDot');
  dot.style.display = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 ? '' : 'none';
  dot.style.left = ((p.x + 1) / 2 * 100) + '%'; dot.style.top = ((1 - p.y) / 2 * 100) + '%';
}

/* ------------------------------------------------------------------ */
/* keys                                                                */
/* ------------------------------------------------------------------ */

function addKey() {
  const existing = keyAt(T);
  const k = existing || { t: +T.toFixed(3), label: `Shot ${P.keys.length + 1}`, ease: 'smooth' };
  Object.assign(k, { pos: arr(cam.position), look: arr(controls.target), focus: arr(current.focus), ap: current.ap, fov: cam.fov });
  if (!existing) P.keys.push(k);
  free = false; select(k); save(); renderTimeline(); requestDraw();
  toast(existing ? `Updated “${k.label}”` : `Added “${k.label}”`);
}
function select(k, jump = true) {
  selected = k;
  if (jump && k) { T = k.t; free = false; requestDraw(); }
  renderTimeline(); renderInspector();
}
function stepKey(d) {
  const K = sorted();
  const n = d > 0 ? K.find(k => k.t > T + 1e-3) : K.slice().reverse().find(k => k.t < T - 1e-3);
  if (n) select(n);
}

/* timeline */
const tl = $('#tl'), lane = $('#lane'), ruler = $('#ruler');
const tFromX = x => { const r = tl.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1) * P.duration; };
function renderTimeline() {
  const D = P.duration, step = D > 40 ? 5 : D > 15 ? 2 : 1;
  let h = '';
  for (let s = 0; s <= D + 1e-6; s += .5) {
    const big = Math.abs(s / step - Math.round(s / step)) < 1e-6;
    h += `<i class="${big ? 'big' : ''}" style="left:${s / D * 100}%"></i>`;
    if (big) h += `<span style="left:${s / D * 100}%">${s}s</span>`;
  }
  ruler.innerHTML = h;
  const K = sorted();
  lane.innerHTML = K.map((k, i) => {
    const nx = K[i + 1];
    const seg = nx ? `<div class="seg${k.ease === 'cut' ? ' cut' : ''}" style="left:${k.t / D * 100}%;width:${(nx.t - k.t) / D * 100}%"></div>` : '';
    return `${seg}<div class="key${k === selected ? ' sel' : ''}" data-i="${P.keys.indexOf(k)}" style="left:${k.t / D * 100}%"><span class="dia"></span><span class="nm">${esc(k.label)}</span></div>`;
  }).join('') + `<div class="fadeband" style="left:0">fade in ${S().fadeIn}s</div><div class="fadeband" style="right:0">fade out ${S().fadeOut}s</div>`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let drag = null;
tl.addEventListener('pointerdown', e => {
  const kEl = e.target.closest('.key');
  if (playing) setPlaying(false);
  if (kEl) {
    const k = P.keys[+kEl.dataset.i];
    drag = { k, moved: false };
    select(k);
  } else {
    drag = { scrub: true };
    seek(tFromX(e.clientX));
  }
  tl.setPointerCapture(e.pointerId);
});
tl.addEventListener('pointermove', e => {
  if (!drag) return;
  if (drag.scrub) return seek(tFromX(e.clientX));
  const fps = P.output.fps;
  let t = tFromX(e.clientX);
  if (!e.altKey) t = Math.round(t * fps) / fps;  // snap to frames (hold Alt for free)
  drag.k.t = +t.toFixed(3); drag.moved = true;
  T = drag.k.t; renderTimeline(); renderInspector(); requestDraw();
});
tl.addEventListener('pointerup', () => { if (drag && drag.moved) save(); drag = null; });
lane.addEventListener('dblclick', e => { if (!e.target.closest('.key')) { seek(tFromX(e.clientX)); addKey(); } });

/* ------------------------------------------------------------------ */
/* inspector                                                           */
/* ------------------------------------------------------------------ */

const insp = $('#inspector');
const openState = JSON.parse(localStorage.getItem('film-studio-open') || '{"shot":true,"lens":true,"film":true,"scene":false,"phones":false,"screens":true,"output":true}');

function slider(obj, key, label, min, max, step, after = () => {}, fmt = v => v) {
  const row = document.createElement('div'); row.className = 'row';
  const v = obj[key];
  row.innerHTML = `<label title="${label}">${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" min="${min}" max="${max}" step="${step}" value="${fmt(v)}">`;
  const [r, n] = row.querySelectorAll('input');
  const paint = () => r.style.setProperty('--p', ((r.value - min) / (max - min) * 100) + '%');
  const set = (val, from) => {
    val = clamp(+val, min, max); if (Number.isNaN(val)) return;
    obj[key] = val;
    if (from !== r) r.value = val;
    if (from !== n) n.value = fmt(val);
    paint(); after(val); save(); requestDraw();
  };
  r.addEventListener('input', () => set(r.value, r));
  n.addEventListener('change', () => set(n.value, n));
  paint();
  return row;
}
function color(obj, key, label, after = () => {}) {
  const row = document.createElement('div'); row.className = 'row wide';
  row.innerHTML = `<label>${label}</label><input type="color" value="${obj[key]}">`;
  row.querySelector('input').addEventListener('input', e => { obj[key] = e.target.value; after(); save(); requestDraw(); });
  return row;
}
function select_(obj, key, label, options, after = () => {}) {
  const row = document.createElement('div'); row.className = 'row wide';
  row.innerHTML = `<label>${label}</label><select>${options.map(([v, t]) => `<option value="${v}"${String(obj[key]) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  row.querySelector('select').addEventListener('change', e => { const v = e.target.value; obj[key] = typeof obj[key] === 'number' ? +v : v; after(v); save(); requestDraw(); });
  return row;
}
function section(id, title, tag, build) {
  const d = document.createElement('details'); d.open = !!openState[id];
  d.innerHTML = `<summary>${title}${tag ? `<span class="tag">${tag}</span>` : ''}</summary>`;
  d.addEventListener('toggle', () => { openState[id] = d.open; localStorage.setItem('film-studio-open', JSON.stringify(openState)); });
  const g = document.createElement('div'); g.className = 'grp'; d.append(g);
  build(g);
  insp.append(d);
}
const btn = (label, fn, cls = '') => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.addEventListener('click', fn); return b; };
const div = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };

function renderInspector() {
  const scroll = insp.scrollTop;
  insp.innerHTML = '';
  const s = S();
  const k = selected && P.keys.includes(selected) ? selected : null;

  section('shot', 'Shot', k ? `${k.t.toFixed(2)}s` : 'no key selected', g => {
    if (!k) { g.append(div('note', 'Pick a diamond on the timeline, or press <b>K</b> to add a key with the current camera. Double-click the timeline to add one there.')); return; }
    const name = div('row wide', `<label>Name</label><input type="text" value="${esc(k.label)}">`);
    name.querySelector('input').addEventListener('input', e => { k.label = e.target.value; save(); renderTimeline(); });
    g.append(name);
    g.append(slider(k, 't', 'Time (s)', 0, P.duration, .01, () => { T = k.t; renderTimeline(); }, v => (+v).toFixed(2)));
    g.append(slider(k, 'fov', 'Lens (fov °)', 8, 90, .5));
    g.append(slider(k, 'ap', 'Blur amount', 0, 2.5, .01));
    g.append(div('note', `≈ ƒ ${(1.4 / Math.max(k.ap, .05)).toFixed(1)}. Higher = shallower focus.`));
    g.append(select_(k, 'ease', 'Into next', [['smooth', 'Smooth'], ['linear', 'Linear'], ['ease in', 'Ease in'], ['ease out', 'Ease out'], ['cut', 'Hold, then cut']], () => renderTimeline()));
    const b = div('btns');
    b.append(
      btn('Focus on target', () => { k.focus = k.look.slice(); save(); requestDraw(); toast('Focus follows where the camera looks'); }),
      btn('Use current view', () => { T = k.t; addKey(); }),
      btn('Duplicate', () => { const c = JSON.parse(JSON.stringify(k)); c.t = +Math.min(P.duration, k.t + 1).toFixed(3); c.label += ' copy'; P.keys.push(c); select(c); save(); }),
      btn('Delete', () => { P.keys = P.keys.filter(x => x !== k); selected = null; save(); renderTimeline(); renderInspector(); requestDraw(); }),
    );
    g.append(b);
    g.append(div('note', 'Drag in the viewport to move this key’s camera. Shift-click anything to focus on it.'));
  });

  section('lens', 'Lens', '', g => {
    g.append(slider(s, 'blurMax', 'Max blur', .002, .06, .001));
    g.append(slider(s, 'samples', 'Blur quality', 16, 128, 4, () => applySettings()));
    g.append(select_(s, 'path', 'Camera path', [['curved', 'Curved (spline)'], ['straight', 'Straight lines']]));
  });

  section('film', 'Film', '', g => {
    const a = () => applySettings();
    g.append(slider(s, 'exposure', 'Exposure', .4, 4, .01, a));
    g.append(slider(s, 'bloom', 'Bloom', 0, 1.5, .01, a));
    g.append(slider(s, 'threshold', 'Bloom from', .3, 1, .01, a));
    g.append(slider(s, 'vignette', 'Vignette', 0, 1, .01, a));
    g.append(slider(s, 'grain', 'Grain', 0, .2, .002, a));
    g.append(slider(s, 'aberration', 'Colour fringe', 0, 4, .05, a));
    g.append(slider(s, 'fadeIn', 'Fade in (s)', 0, 3, .05, () => renderTimeline()));
    g.append(slider(s, 'fadeOut', 'Fade out (s)', 0, 3, .05, () => renderTimeline()));
  });

  section('scene', 'Stage & light', '', g => {
    const a = () => applySettings();
    g.append(color(s, 'bg', 'Background', a));
    g.append(color(s, 'floor', 'Floor', a));
    g.append(slider(s, 'light', 'Key light', 0, 2, .01, a));
    g.append(slider(s, 'lightSize', 'Light size', .5, 8, .05, a));
    g.append(slider(s, 'lightX', 'Light ← →', -8, 8, .05, a));
    g.append(slider(s, 'lightZ', 'Light ↑ ↓', -8, 8, .05, a));
    g.append(slider(s, 'grid', 'Grid', 0, 1, .01, a));
    g.append(slider(s, 'shadow', 'Shadow', 0, 1, .01, a));
    g.append(slider(s, 'shadowSoft', 'Shadow softness', .03, .8, .01, a));
  });

  section('phones', 'Phones', '', g => {
    const a = () => { applySettings(); layout(); };
    g.append(slider(s, 'spacing', 'Spacing', 1.05, 3.5, .01, a));
    g.append(slider(s, 'stagger', 'Stagger', 0, 1, .01, a));
    g.append(slider(s, 'twist', 'Twist', 0, .4, .005, a));
    g.append(slider(s, 'bezel', 'Bezel', 0, .2, .002, a));
    g.append(color(s, 'bezelColor', 'Bezel colour', a));
    g.append(slider(s, 'corner', 'Corner radius', 0, .3, .002, a));
    g.append(slider(s, 'bright', 'Screen brightness', .4, 1.3, .01, a));
    g.append(slider(s, 'subpixel', 'Macro sub-pixels', 0, 1, .01, a));
    g.append(div('note', 'Keys keep their camera positions, so after a big layout change re-aim the shots (or Reset).'));
  });

  section('screens', 'Screens', `${P.screens.length}`, g => {
    const list = div('screens');
    P.screens.forEach((sc, i) => {
      const r = div('scr', `<img src="${sc.src}" alt="" onerror="this.style.visibility='hidden'"><input type="text" value="${esc(sc.title)}"><div class="acts"><button title="Move left">↑</button><button title="Move right">↓</button><button title="Replace image">⇄</button><button title="Remove">✕</button></div>`);
      r.querySelector('input').addEventListener('input', e => { sc.title = e.target.value; save(); });
      const [up, dn, rep, rm] = r.querySelectorAll('.acts button');
      const move = d => { const j = i + d; if (j < 0 || j >= P.screens.length) return; [P.screens[i], P.screens[j]] = [P.screens[j], P.screens[i]]; rebuild(); };
      up.addEventListener('click', () => move(-1));
      dn.addEventListener('click', () => move(1));
      rep.addEventListener('click', () => pickImages(false, src => { sc.src = src; rebuild(); }));
      rm.addEventListener('click', () => { if (P.screens.length <= 1) return toast('Keep at least one screen'); P.screens.splice(i, 1); rebuild(); });
      list.append(r);
    });
    g.append(list);
    const b = div('btns');
    b.append(btn('Add screenshots…', () => pickImages(true, src => { P.screens.push({ src, title: `Screen ${P.screens.length + 1}` }); rebuild(); })));
    g.append(b);
    g.append(div('note', 'Or drop images anywhere on the window. Any phone size works.'));
  });

  section('output', 'Output', '', g => {
    const o = P.output;
    g.append(select_(o, 'size', 'Size', [['1280x720', '720p · 16:9'], ['1920x1080', '1080p · 16:9'], ['2560x1440', '1440p · 16:9'], ['3840x2160', '4K · 16:9'],
      ['1080x1080', 'Square 1:1'], ['1080x1350', 'Portrait 4:5'], ['1080x1920', 'Vertical 9:16'], ['2560x1080', 'Cinema 21:9']], () => fitFrame()));
    g.append(select_(o, 'fps', 'Frame rate', [[24, '24 fps (film)'], [25, '25 fps'], [30, '30 fps'], [60, '60 fps']], () => renderTimeline()));
    g.append(select_(o, 'quality', 'Quality', [['medium', 'Medium (small file)'], ['high', 'High'], ['max', 'Maximum']]));
    g.append(slider(P, 'duration', 'Length (s)', 1, 120, .1, () => { T = Math.min(T, P.duration); renderTimeline(); }, v => (+v).toFixed(1)));
    g.append(select_(o, 'preview', 'Preview quality', [[.5, 'Draft (fast)'], [.75, 'Good'], [1, 'Full']], () => fitFrame()));
  });

  insp.scrollTop = scroll;
}

function rebuild() { buildPhones(); save(); renderInspector(); requestDraw(); }

/* images in: file picker or drop */
function readImage(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}
function pickImages(multiple, each) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = multiple;
  inp.onchange = async () => { for (const f of inp.files) each(await readImage(f)); };
  inp.click();
}
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', async e => {
  e.preventDefault(); document.body.classList.remove('dragging');
  const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
  for (const f of files) P.screens.push({ src: await readImage(f), title: f.name.replace(/\.[^.]+$/, '') });
  if (files.length) { rebuild(); toast(`Added ${files.length} screen${files.length > 1 ? 's' : ''}`); }
});

/* ------------------------------------------------------------------ */
/* save / open / reset                                                 */
/* ------------------------------------------------------------------ */

let saveT = 0;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(P)); }
    catch {
      try { localStorage.setItem(STORE, JSON.stringify({ ...P, screens: P.screens.map(s => s.src.startsWith('data:') ? { ...s, src: DEFAULT_SCREENS[0].src } : s) })); toast('Images too big to autosave here. Use Save to keep them'); }
      catch {}
    }
  }, 300);
}
function load(p) {
  P = { ...freshProject(), ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings || {}) }, output: { ...DEFAULT_OUTPUT, ...(p.output || {}) } };
  applySettings(); buildPhones();
  if (!P.keys || !P.keys.length) P.keys = defaultKeys();
  selected = null; T = 0; free = false;
  selected = keyAt(0) || null;
  renderTimeline(); renderInspector(); fitFrame();
}
$('#saveBtn').addEventListener('click', () => download(new Blob([JSON.stringify(P, null, 1)], { type: 'application/json' }), 'film-studio-project.json'));
$('#openBtn').addEventListener('click', () => $('#openFile').click());
$('#openFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try { load(JSON.parse(await f.text())); save(); toast('Project opened'); } catch { toast('That file isn’t a Film studio project'); }
  e.target.value = '';
});
$('#resetBtn').addEventListener('click', () => { if (confirmReset()) { load(freshProject()); save(); toast('Back to the default film'); } });
let resetArmed = 0;
function confirmReset() {
  if (Date.now() - resetArmed < 2500) return true;
  resetArmed = Date.now(); toast('Click Reset again to throw away your changes'); return false;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ------------------------------------------------------------------ */
/* snapshot + render to MP4                                            */
/* ------------------------------------------------------------------ */

async function waitForImages() { while (pending > 0) await new Promise(r => setTimeout(r, 50)); }

function atOutputSize(fn) {
  const prevPR = renderer.getPixelRatio();
  const [w, h] = outSize();
  renderer.setPixelRatio(1); setSize(w, h);
  return Promise.resolve(fn(w, h)).finally(() => { renderer.setPixelRatio(prevPR); fitFrame(); });
}

$('#snapBtn').addEventListener('click', async () => {
  if (playing) setPlaying(false);
  await waitForImages();
  await atOutputSize((w, h) => new Promise(res => { renderAt(T, { free }); canvas.toBlob(b => { download(b, `frame-${String(Math.floor(T * P.output.fps)).padStart(4, '0')}-${w}x${h}.png`); res(); }, 'image/png'); }));
});

let cancel = false;
$('#mCancel').addEventListener('click', () => { cancel = true; });
$('#renderBtn').addEventListener('click', renderVideo);

async function renderVideo() {
  if (playing) setPlaying(false);
  if (!('VideoEncoder' in window)) return toast('Rendering needs Chrome, Edge or Safari 17+ (WebCodecs)');
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  await waitForImages();
  const [w, h] = outSize(), fps = P.output.fps, n = Math.round(P.duration * fps);
  const px = w * h * fps;
  const bitrate = Math.round(px * { medium: .08, high: .16, max: .3 }[P.output.quality]);
  // H.264 first (plays everywhere); VP9 or AV1 in the MP4 if this browser has no H.264 encoder
  const codecs = [['avc', 'avc1.640033'], ['avc', 'avc1.640034'], ['avc', 'avc1.4d0033'], ['avc', 'avc1.42003e'], ['vp9', 'vp09.00.40.08'], ['av1', 'av01.0.08M.08']];
  let config = null, kind = 'avc';
  for (const [k, codec] of codecs) {
    const c = { codec, width: w, height: h, bitrate, framerate: fps };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; kind = k; break; } } catch {}
  }
  if (!config) return toast(`This browser can’t encode ${w}×${h} video. Try a smaller size`);

  const modal = $('#modal'), bar = $('#mBar'), meta = $('#mMeta');
  $('#mTitle').textContent = `Rendering ${w}×${h} · ${fps} fps`;
  modal.classList.add('on'); cancel = false;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: kind, width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
  let failed = null;
  const enc = new VideoEncoder({ output: (chunk, m) => muxer.addVideoChunk(chunk, m), error: e => { failed = e; } });
  enc.configure(config);
  const wasT = T, wasFree = free;
  const t0 = performance.now();
  try {
    await atOutputSize(async () => {
      for (let i = 0; i < n; i++) {
        if (cancel || failed) break;
        const t = i / fps;
        renderAt(t);
        const vf = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        enc.encode(vf, { keyFrame: i % (fps * 2) === 0 });
        vf.close();
        while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 1));
        if (i % 3 === 0) {
          const el = (performance.now() - t0) / 1000, eta = el / (i + 1) * (n - i - 1);
          bar.style.width = ((i + 1) / n * 100) + '%';
          meta.textContent = `frame ${i + 1} / ${n} · ${el.toFixed(0)}s elapsed · ~${eta.toFixed(0)}s left`;
          await new Promise(r => setTimeout(r, 0));
        }
      }
    });
    if (failed) throw failed;
    if (cancel) { enc.close(); toast('Render cancelled'); return; }
    await enc.flush(); muxer.finalize();
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    download(blob, `film-${w}x${h}-${fps}fps.mp4`);
    toast(`Saved MP4 (${kind === 'avc' ? 'H.264' : kind.toUpperCase()}) · ${(blob.size / 1e6).toFixed(1)} MB`);
  } catch (e) {
    console.error(e); toast('Render failed: ' + (e.message || e));
  } finally {
    modal.classList.remove('on');
    T = wasT; free = wasFree; requestDraw();
  }
}

/* ------------------------------------------------------------------ */
/* keys + buttons                                                      */
/* ------------------------------------------------------------------ */

$('#play').addEventListener('click', () => setPlaying(!playing));
$('#toStart').addEventListener('click', () => { setPlaying(false); seek(0); });
$('#addKey').addEventListener('click', addKey);
$('#prevKey').addEventListener('click', () => stepKey(-1));
$('#nextKey').addEventListener('click', () => stepKey(1));
$('#guidesBtn').addEventListener('click', () => document.body.classList.toggle('show-guides'));

addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  const fps = P.output.fps;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
  else if (e.key === 'k' || e.key === 'K') addKey();
  else if (e.key === 'g' || e.key === 'G') document.body.classList.toggle('show-guides');
  else if (e.key === 'Home') { setPlaying(false); seek(0); }
  else if (e.key === 'End') { setPlaying(false); seek(P.duration); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault(); setPlaying(false);
    const d = e.key === 'ArrowLeft' ? -1 : 1;
    if (e.shiftKey) stepKey(d); else seek(Math.round(T * fps + d) / fps);
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
    P.keys = P.keys.filter(x => x !== selected); selected = null; save(); renderTimeline(); renderInspector(); requestDraw();
  }
});

/* ------------------------------------------------------------------ */
/* go                                                                  */
/* ------------------------------------------------------------------ */

let saved = null;
try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch {}
load(saved || freshProject());
setPlaying(false);
renderer.setPixelRatio(1);
fitFrame();
