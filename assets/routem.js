// Маршрут ATL / BTL для телефона (route.html?r=atl|btl) — облегчённая версия сцен главной, по образцу страницы наград:
// зал из Blender (assets/awards/hall.glb, свет запечён) едет вбок по скроллу, картинка каждого кейса — проекция на стене
// с лучом проектора, тексты кейсов — HTML-разделы, листаются вниз. На главной на телефоне выбор ATL/BTL ведёт сюда.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CASES, yearOf } from '../cases.js';
if (window.__pl) { window.__pl.t = 15; THREE.DefaultLoadingManager.onProgress = (u, a, b) => { window.__pl.t = Math.max(window.__pl.t, 15 + 80 * a / b); }; }

// кейсы со сценами на главной — тот же порядок и те же картинки, что в main.js (ALL)
const SHOTS = [['baltikaPlant', 'cases/baltika-plant-1'], ['megafon', 'cases/megafon-1'], ['megafonTravel', 'cases/megafon-travel-1'], ['robozone', 'cases/robozone-1'],
  ['mice', 'cases/mice-1'], ['avangard', 'cases/avangard-1'], ['derbent', 'cases/derbent-1'], ['tevredens', 'cases/tevredens-1'], ['izhora', 'cases/izhora-48-1'],
  ['fandom', 'cases/ozon-fandom-kv-1'], ['treschnutye', 'cases/treschnutye-1'], ['tbank', 'cases/tbank-zone-1'], ['selekt', 'cases/ozon-select-1'],
  ['zaklinateli', 'cases/zaklinateli-kv-1'], ['dino', 'cases/dino-1'], ['gdriveMerch', 'cases/gdrive-capsule-1'], ['lionMerch', 'dp/lion-cover'],
  ['aiFonbet', 'cases/ai-fonbet'], ['aiMango', 'cases/ai-mango'], ['aiLavka', 'cases/ai-lavka'], ['dracondaz', 'cases/ai-dracondaz'], ['beep', 'cases/ai-beep'],
  ['aiAlfa', 'cases/ai-alfa'], ['lion', 'dp/lion-1'], ['ironstar', 'cases/gdrive-ironstar-1'], ['oxygenSet', 'cases/oxygen-set-1'], ['gdrive', 'cases/gdrive-silk-1'], ['baltika7', 'cases/baltika7-1']];
const R = new URLSearchParams(location.search).get('r') === 'btl' ? 'btl' : 'atl', OTHER = R === 'atl' ? 'btl' : 'atl';
const LIST = SHOTS.filter(([id]) => CASES[id] && CASES[id].dir === R).map(([id, img]) => ({ id, img: `assets/${img}.jpg`, c: CASES[id] }))
  .map((x, i) => [x, i]).sort((a, b) => yearOf(b[0].id) - yearOf(a[0].id) || a[1] - b[1]).map(([x]) => x);   // по свежести, сверху новые
const SUB = { atl: 'кампании, которые продолжаются без нас', btl: 'гости приходят зрителями — и становятся участниками' };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.title = `${R.toUpperCase()} · кейсы · Oxygen`;

// ---------- HTML ----------
const main = document.getElementById('main');
main.innerHTML = `<section class="stop"><span class="t">{направление}</span><h1>${R.toUpperCase()}</h1><p>${SUB[R]}</p><p class="cl">${LIST.length} кейсов · листайте</p></section>`
  + LIST.map(({ id, c }, k) => { const p = c.pass || {}, cl = [p['клиент'], p['год'] && p['год'] !== '—' ? p['год'] : ''].filter(Boolean).join(' · '), r = (c.result || []).find(x => x && x[0] && !/^[—–-]$/.test(String(x[0]).trim()));
    return `<section class="stop"><span class="t">{${String(k + 1).padStart(2, '0')} / ${String(LIST.length).padStart(2, '0')}} ${R}</span><h2>${esc(c.title)}</h2>${cl ? `<p class="cl">${esc(cl)}</p>` : ''}
      <p>${esc(c.idea || c.task || c.about || '')}</p>${r ? `<div class="res"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>` : ''}
      <div class="acts"><a class="btn red" href="cases/${id}.html">смотреть кейс</a></div></section>`; }).join('')
  + `<section class="stop fin"><span class="t">{дальше}</span><h2>это все кейсы ${R.toUpperCase()}</h2><p>посмотрите другое направление или расскажите о своей задаче</p>
    <div class="acts"><a class="btn red" href="route.html?r=${OTHER}">смотреть ${OTHER.toUpperCase()}</a><a class="btn" href="./#contact">связаться с нами</a></div></section>`;
const secs = [...main.querySelectorAll('.stop')];
const go = document.querySelector('.go'); const goTick = () => go.classList.toggle('off', scrollY > 40); addEventListener('scroll', goTick, { passive: true }); goTick();

// ---------- сцена ----------
const canvas = document.getElementById('hall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020202); scene.fog = new THREE.FogExp2(0x020202, 0.03);
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 200);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.5, 0.85); composer.addPass(bloom); composer.addPass(new OutputPass());

const tl = new THREE.TextureLoader();
const conc = tl.load('assets/concrete/albedo.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; });
const SP = 9, X0 = -18;   // шаг проекций по стене; зал в hall.glb — от x≈-47 до 143
const px = k => X0 + k * SP;
const hallReady = new Promise(res => new GLTFLoader().load('assets/awards/hall.glb', g => {
  const lm = n => { const t = tl.load(`assets/awards/${n}.jpg`); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; return t; };
  const tile = conc.clone(); tile.flipY = false;
  const base = (c, n) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...c), map: tile, lightMap: lm(n), lightMapIntensity: 2 * Math.PI });
  const MAT = { floor: base([0.24, 0.23, 0.22], 'lm-floor'), wall: base([0.16, 0.15, 0.145], 'lm-wall') };
  const cream = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe9da).multiplyScalar(1.6), toneMapped: false });
  g.scene.traverse(o => { if (!o.isMesh) return; const n = o.name;
    if (n === 'props' || /^(panel|emi_red_)/.test(n)) { o.visible = false; return; }   // постаменты наград здесь не нужны
    if (n.startsWith('emi_cream')) { const sx = +n.replace(/\D+/g, '') * (n.includes('-') ? -1 : 1); if (LIST.some((_, k) => Math.abs(px(k) - sx) < 4.4)) { o.visible = false; return; } }   // прорези за кадрами не светят сквозь проекцию
    o.material = MAT[n] || (n.startsWith('emi_cream') ? cream : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));

// проекции — как на главной (main.js: PROJ, проекторы, лучи, пыль), в масштабе этого зала:
// картинка ложится светом на бетон (чёрное остаётся бетоном, светлое горит), с ореолом, оптикой по краям и проявлением строкой сверху вниз;
// проектор на подвесе со светящейся линзой, луч — пирамида цвета кадра, гуще у линзы, в луче плывёт пыль; на полу — отсвет среднего цвета кадра
const U = { uT: { value: 0 } };
const softDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const W = 7.2, H = W * 9 / 16, CY = 6.8, CZ = -6.84, N = new THREE.Vector3(0, 0, 1);
const PJY = 10.6, PJZ = 5.2;   // проектор: над проходом, перед стеной
const dark = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.045, 0.045, 0.05) });
const shots = LIST.map(({ img }, k) => {
  const C = new THREE.Vector3(px(k), CY, CZ), P = new THREE.Vector3(px(k), PJY, PJZ), sc = new THREE.Vector2(1, 1), on = { value: 0 };
  const tex = tl.load(img, t => { const a = t.image.width / t.image.height, fa = W / H; sc.set(a > fa ? fa / a : 1, a > fa ? 1 : a / fa); });
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  // 1) свет кадра на стене: плоскость чуть больше кадра (под ореол), складывается со светом бетона
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.6, H * 1.9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { tI: { value: tex }, tC: { value: conc }, uSc: { value: sc }, uOn: on, uT: U.uT },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tI, tC; uniform vec2 uSc; uniform float uOn, uT; varying vec2 vUv; varying vec3 vW;
      void main(){
        vec2 uv = (vUv - 0.5) * vec2(1.6, 1.9) + 0.5;
        vec2 o = max(max(-uv, uv - 1.0), 0.0) * vec2(${(W / H).toFixed(4)}, 1.0); float halo = exp(-length(o) * 16.0) * 0.06;
        vec2 e = smoothstep(0.0, 0.004, uv) * smoothstep(0.0, 0.004, 1.0 - uv); float m = e.x * e.y;
        float wipe = 1.0 - uOn * 1.15, band = exp(-abs(uv.y - wipe) * 90.0) * step(0.02, uOn) * step(uOn, 0.98);
        m *= smoothstep(wipe - 0.01, wipe + 0.01, uv.y);
        vec3 avg = texture2D(tI, vec2(0.5), 9.0).rgb;
        vec2 tu = (clamp(uv, 0.0, 1.0) - 0.5) * uSc + 0.5, ca = (uv - 0.5) * 0.006;
        vec3 img = m > 0.0 ? vec3(texture2D(tI, tu + ca).r, texture2D(tI, tu).g, texture2D(tI, tu - ca).b) : vec3(0.0);
        img = pow(img, vec3(1.3)) * 1.18 + 0.004;
        float vig = 1.0 - 0.7 * dot(uv - 0.5, uv - 0.5) * 2.0, lum = dot(avg, vec3(0.3, 0.55, 0.15));
        vec3 c = img * m * vig * mix(1.0, 0.55, smoothstep(0.35, 0.8, lum)) + avg * halo * uOn + vec3(1.0, 0.95, 0.9) * band * 1.6 * m;
        float grain = texture2D(tC, vW.xy * 0.09).r;   // фактура бетона проступает сквозь свет
        c *= (0.78 + 0.4 * grain) * 1.25;
        gl_FragColor = vec4(c / (1.0 + c * 0.18), 1.0);
      }` }));
  wall.position.copy(C).add(new THREE.Vector3(0, 0, 0.06)); scene.add(wall);
  // 2) отсвет на полу перед кадром — средним цветом картинки
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { tI: { value: tex }, uOn: on },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D tI; uniform float uOn; varying vec2 vUv; void main(){ vec3 avg = texture2D(tI, vec2(0.5), 9.0).rgb; float d = length((vUv - vec2(0.5, 1.0)) * vec2(1.0, 1.4)); gl_FragColor = vec4((avg + 0.05) * exp(-d * 3.2) * 0.18 * uOn, 1.0); }' }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(C.x, 0.03, CZ + 3.5); scene.add(floor);
  // 3) проектор: корпус, подвес, линза
  const dir = C.clone().sub(P).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 0.58), dark); body.position.copy(P).addScaledVector(dir, -0.28); body.quaternion.copy(q); scene.add(body);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6, 6), dark); rod.position.set(P.x, P.y + 3.1, P.z - 0.28 * dir.z); scene.add(rod);
  const lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: new THREE.Color(1, 0.95, 0.88).multiplyScalar(4), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  lens.scale.setScalar(0.62); lens.position.copy(P).addScaledVector(dir, 0.04); scene.add(lens);
  // 4) луч: стороны пирамиды и два сечения внутри; цвет — из размытой картинки, гуще у линзы, тает у камеры
  const T0 = N.clone().negate().cross(new THREE.Vector3(0, 1, 0)).normalize(), cr = (a, b) => C.clone().addScaledVector(T0, a * W / 2).add(new THREE.Vector3(0, b * H / 2, 0));
  const pos = []; [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, 0, 1, 0], [0, -1, 0, 1], [-1, -1, 1, 1], [1, -1, -1, 1]]
    .forEach(([a, b, e, d]) => { const A = cr(a, b), B = cr(e, d); pos.push(P.x, P.y, P.z, A.x, A.y, A.z, B.x, B.y, B.z); });
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { tI: { value: tex }, uP: { value: P }, uC: { value: C }, uN: { value: N }, uW: { value: new THREE.Vector2(W, H) }, uSc: { value: sc }, uK: on, uT: U.uT },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tI; uniform vec3 uP, uC, uN; uniform vec2 uW, uSc; uniform float uK, uT; varying vec3 vW;
      void main(){
        vec3 d = vW - uP; float t = dot(uC - uP, uN) / min(dot(d, uN), -1e-3);
        vec3 h = uP + d * t - uC, T = normalize(cross(-uN, vec3(0., 1., 0.))), B = cross(T, -uN);
        vec2 uv = clamp(vec2(dot(h, T) / uW.x, dot(h, B) / uW.y) + 0.5, 0.0, 1.0);
        vec3 img = texture2D(tI, (uv - 0.5) * uSc + 0.5, 5.0).rgb;
        float f = clamp(1.0 / t, 0.0, 1.0), dust = 0.7 + 0.3 * sin(dot(vW, vec3(1.1, 2.3, 1.6)) + uT * 0.5);
        float a = uK * pow(1.0 - f, 1.4) * (1.0 - smoothstep(0.7, 1.0, f)) * smoothstep(3.0, 9.0, length(vW - cameraPosition)) * dust;
        gl_FragColor = vec4((img + 0.06) * a * 0.32, 1.0);
      }` }));
  beam.frustumCulled = false; scene.add(beam);
  // 5) пыль в луче — видна только в свете проектора
  const ND = 260, dp = new Float32Array(ND * 3), c0 = cr(-1, -1), c1 = cr(1, -1), c2 = cr(-1, 1);
  for (let i = 0; i < ND; i++) { const tt = Math.pow(Math.random(), 0.7) * 0.92 + 0.04, a = Math.random(), b = Math.random();
    const qd = c0.clone().lerp(c1, a).add(c2.clone().sub(c0).multiplyScalar(b)), pp = P.clone().lerp(qd, tt); dp.set([pp.x, pp.y, pp.z], i * 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uK: on, uT: U.uT },
    vertexShader: 'uniform float uT; varying float vA; void main(){ vec3 p = position + vec3(sin(uT * 0.21 + position.z * 1.3), sin(uT * 0.17 + position.x * 1.3) * 0.6 - mod(uT * 0.05 + position.x * 0.4, 0.3), cos(uT * 0.19 + position.y * 1.8)) * 0.11; vec4 mv = modelViewMatrix * vec4(p, 1.); vA = clamp(1.0 - (-mv.z) / 30.0, 0.0, 1.0); gl_PointSize = clamp(18.0 / -mv.z, 1.0, 3.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uK; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25) discard; gl_FragColor = vec4(vec3(1.0, 0.96, 0.9) * uK * vA * (1.0 - r * 4.0), 1.0); }' }));
  dust.frustumCulled = false; scene.add(dust);
  return { on, lens };
});

// камера — как в кадрах главной: смотрит на стену под углом вперёд по ходу, кадр — в верхней части экрана, текст под ним
const camAt = i => { const x = i < 0 ? px(-1) : i >= LIST.length ? px(LIST.length) : px(i);
  return [new THREE.Vector3(x - 6.2, 3.6, 10.5), new THREE.Vector3(x + 0.3, 3.1, CZ)]; };let cams = [];
const layout = () => { cams = secs.map((s, k) => ({ y: s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, c: camAt(k - 1) })); };
const tP = new THREE.Vector3(), tL = new THREE.Vector3(), cP = new THREE.Vector3(), cL = new THREE.Vector3();
const target = () => { const y = scrollY; let k = 0; while (k < cams.length - 2 && y > cams[k + 1].y) k++;
  const a = cams[k], b = cams[k + 1] || a, f = b === a ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))), e = f * f * (3 - 2 * f);
  tP.lerpVectors(a.c[0], b.c[0], e); tL.lerpVectors(a.c[1], b.c[1], e);
  const cur = Math.round(k + e); secs.forEach((s, j) => s.classList.toggle('in', j === cur)); };
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); layout(); });
const clock = new THREE.Clock(); let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime; target();
  if (first) { cP.copy(tP); cL.copy(tL); first = false; }
  const k = RM ? 1 : 1 - Math.pow(0.002, dt); cP.lerp(tP, k); cL.lerp(tL, k);
  camera.position.copy(cP); camera.lookAt(cL);
  U.uT.value = t;
  // проектор включается, когда до него доехали (кадр проявляется строкой сверху вниз), и гаснет, когда уехали далеко
  shots.forEach((s, i) => { const near = Math.abs(cP.x + 6.2 - px(i)) < SP * 0.6 ? 1 : 0; s.on.value += (near - s.on.value) * Math.min(1, dt * (near ? 1.4 : 3)); s.lens.material.opacity = 0.35 + 0.65 * s.on.value; });
  composer.render(); requestAnimationFrame(frame);
}
await hallReady;
layout(); frame();
new ResizeObserver(layout).observe(main);
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
