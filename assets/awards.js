// Награды: 3D-зал в стиле сайта — бетонные постаменты, металлические медали с логотипами премий, красный неон по полу, искра у входа.
// Камера едет по скроллу от постамента к постаменту; тексты — в HTML (разделы .stop), 3D только иллюстрирует.
// Данные о наградах — со старого сайта oxygen-agency.ru (блок «Награды» и «Входим в рейтинги»), кейсы-победители — из cases.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CASES } from '../cases.js?v=1210g';
// прелоадер (assets/preload.js): модули загружены — 15%, дальше по реальной загрузке зала, лайтмапов и логотипов
if (window.__pl) { window.__pl.t = 15; THREE.DefaultLoadingManager.onProgress = (u, a, b) => { window.__pl.t = Math.max(window.__pl.t, 15 + 80 * a / b); }; }

const AW = [
  { id: 'silvermercury', name: 'Silver Mercury', key: 'silver mercury', medals: [['gold', 1], ['silver', 5], ['bronze', 2]] },
  { id: 'redapple', name: 'Red Apple', key: 'red apple', medals: [['gold', 1], ['bronze', 4]] },
  { id: 'perspectum', name: 'Perspectum Awards', key: 'perspectum', medals: [['silver', 1]] },
  { id: 'eplus', name: 'E+ Awards', key: 'e+', medals: [['bronze', 1]] },
  { id: 'adcr', name: 'ADCR', key: 'adcr', medals: [['bronze', 1]] },
  { id: 'shortlist', name: 'White Square', key: 'white square', medals: [['short-list', 2]] },
];
const RATINGS = [
  { img: 'rating-10', b: 'входим в рейтинги', s: 'АКАР' },
  { img: 'rating-11', b: 'входим в топ', s: 'National Event Services Rating' },
  { big: '3 место', b: 'ADINDEX', s: 'рейтинг по качеству оказываемых услуг' },
  { big: '4 место', b: 'АКАР · «Брендинг»', s: 'в России в рейтинге АКАР за 2022 год' },
];
const MCOL = { gold: '#e2b24c', silver: '#d3d7de', bronze: '#c27a44', 'short-list': '#f40709' };
const MNAME = { gold: 'gold', silver: 'silver', bronze: 'bronze', 'short-list': 'short-list' };
const MOBILE = matchMedia('(max-width: 760px)').matches;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------- HTML: разделы ----------
const tot = { gold: 0, silver: 0, bronze: 0, 'short-list': 0 }; AW.forEach(a => a.medals.forEach(([k, n]) => { tot[k] += n; }));
const winners = key => Object.entries(CASES).filter(([id, c]) => id !== 'ai' && (c.awards || []).some(x => x.toLowerCase().includes(key)))
  .map(([id, c]) => ({ id, title: c.title, m: c.awards.filter(x => x.toLowerCase().includes(key)).map(x => x.split('·')[0].trim()) }));
const main = document.getElementById('main');
const all = Object.values(tot).reduce((a, b) => a + b, 0);
// вход: огромная красная цифра — всего наград — поверх 3D-искры, под ней «наград» и разбивка по медалям; подводка и подсказка листать — справа внизу
const MRU = { gold: 'золото', silver: 'серебро', bronze: 'бронза', 'short-list': 'шорт-лист' };
main.innerHTML = `<section class="stop" id="s-intro">
  <h1 class="big"><b>${all}</b><span>наград</span></h1>
  <div class="plate"><p class="lead">оценили не только клиенты: золото, серебро и бронза главных рекламных премий страны</p>
  <ul class="br">${Object.entries(tot).map(([k, n], j) => `<li style="--c:${MCOL[k]};--d:${0.45 + j * 0.07}s"><i></i>${MRU[k]} <b>${n}</b></li>`).join('')}</ul></div>
  <a class="sh go" href="#s-${AW[0].id}" aria-label="листайте — пройдём по залу"><span class="ms" aria-hidden="true"></span><span class="ch" aria-hidden="true"><i></i><i></i></span></a></section>`
  + AW.map((a, i) => { const w = winners(a.key);
    return `<section class="stop" id="s-${a.id}"><span class="t">{${String(i + 1).padStart(2, '0')}} премия</span><h2>${esc(a.name.toLowerCase())}</h2>
    <div class="md">${(t => `<span>${t} ${t % 10 === 1 && t % 100 !== 11 ? 'награда' : [2, 3, 4].includes(t % 10) && ![12, 13, 14].includes(t % 100) ? 'награды' : 'наград'}</span>`)(a.medals.reduce((s, [, n]) => s + n, 0))}</div>
    ${w.length ? `<div class="cs"><span class="t">кейсы с этой премией</span><ul>${w.map(c => `<li><a class="pill" href="cases/${c.id}.html">${esc(c.title)} · ${esc(c.m.join(', '))}</a></li>`).join('')}</ul></div>` : ''}</section>`; }).join('')
  + `<section class="stop" id="s-ratings"><span class="t">{рейтинги}</span><h2>входим в рейтинги</h2>
    <ul class="rc">${RATINGS.map((r, k) => `<li style="--d:${k * 0.09}s"><span class="n">{${String(k + 1).padStart(2, '0')}}<i>рейтинг</i></span>
      <div class="v">${r.img ? `<img src="assets/awards/${r.img}.svg" alt="${esc(r.s)}">` : `<em>${esc(r.big)}</em>`}</div>
      <b>${esc(r.b)}</b><span class="s">${esc(r.s)}</span></li>`).join('')}</ul></section>`
  + `<section class="stop fin" id="s-fin"><span class="t">{дальше}</span><h2><span class="nw">следующая</span> <span class="nw">—&nbsp;ваша?</span></h2><p>расскажите о задаче — разожжём вместе</p>
    <div class="acts"><a class="btn red" href="./#contact">связаться с нами</a><a class="btn" href="./#cases">все кейсы</a></div></section>`;
const secs = [...main.querySelectorAll('.stop')];
// иконка «листайте» гаснет, как только начали скроллить, и возвращается наверху
const go = main.querySelector('.go'); const goTick = () => go.classList.toggle('off', scrollY > 40); addEventListener('scroll', goTick, { passive: true }); goTick();
// на тач-экранах подсветка плашек рейтингов включается сама, когда плашка в середине экрана (вместо наведения)
if (matchMedia('(hover: none)').matches) { const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('vis', e.isIntersecting)), { rootMargin: '-35% 0px -35% 0px' });
  main.querySelectorAll('.rc li').forEach(li => io.observe(li)); }

// ---------- сцена ----------
const canvas = document.getElementById('hall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020202); scene.fog = new THREE.FogExp2(0x020202, MOBILE ? 0.03 : 0.034);
const camera = new THREE.PerspectiveCamera(MOBILE ? 52 : 38, innerWidth / innerHeight, 0.1, 300);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.62, 0.55, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());

const tl = new THREE.TextureLoader();
const conc = tl.load('assets/concrete/albedo.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; });
const RED = new THREE.Color(0xf40709);
const neonMat = new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(4), toneMapped: false });
const SP = 12, X0 = 0;   // шаг постаментов — как в bake-awards.py
const px = i => X0 + i * SP;

// зал запечён в Blender (tools/bake-awards.py): пол, стена, постаменты — бетон × запечённый свет (лайтмап во втором UV), без живого освещения;
// светящиеся прорези, неон и кольцо финала — из того же файла, здесь им дают светящиеся материалы
const RX = 85, FX = 122;                                   // стена рейтингов и финальное кольцо (как в bake-awards.py)
const hallReady = new Promise(res => new GLTFLoader().load('assets/awards/hall.glb', g => {
  const lm = n => { const t = tl.load(`assets/awards/${n}.jpg`); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; return t; };
  const tile = conc.clone(); tile.flipY = false; tile.repeat.set(1, 1);
  const base = (c, n) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...c), map: tile, lightMap: lm(n), lightMapIntensity: 2 * Math.PI });
  const MAT = { floor: base([0.24, 0.23, 0.22], 'lm-floor'), wall: base([0.18, 0.17, 0.165], 'lm-wall'), props: base([0.72, 0.68, 0.64], 'lm-props') };
  const cream = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe9da).multiplyScalar(2.2), toneMapped: false });
  g.scene.traverse(o => { if (!o.isMesh) return; const n = o.name;
    if (/^(panel|emi_red_)/.test(n)) { o.visible = false; return; }   // короба, рама, кольцо и красные полосы больше не нужны (если в файле старая сборка)
    o.material = MAT[n] || (n.startsWith('emi_red') ? neonMat : n.startsWith('emi_cream') ? cream : n.startsWith('panel') ? new THREE.MeshBasicMaterial({ color: 0x1a1414 }) : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));
scene.add(new THREE.HemisphereLight(0x8a8580, 0x080606, 0.35));   // только для медалей (металл), стены и пол — на лайтмапах


// искра у входа — объёмная, из логотипа сайта
const star = new THREE.Group(); scene.add(star);
new SVGLoader().load('assets/iskra.svg', d => {
  const shapes = d.paths.flatMap(p => SVGLoader.createShapes(p));
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 30, bevelEnabled: true, bevelThickness: 6, bevelSize: 4, bevelSegments: 3, curveSegments: 10 }); g.center();
  const sm = new THREE.MeshStandardMaterial({ color: 0xf40709, emissive: 0x7a0002, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
  const m = new THREE.Mesh(g, sm); m.scale.setScalar(0.016); m.rotation.x = Math.PI; star.add(m);
  const f = new THREE.Mesh(g, sm); f.scale.setScalar(0.03); f.rotation.x = Math.PI; starF.add(f); });
// финал: большая искра внутри неонового кольца на стене
const starF = new THREE.Group(); starF.position.set(FX, 7.2, -4.6); scene.add(starF);
const finLight = new THREE.PointLight(0xf40709, 40, 22, 1.4); finLight.position.set(FX + 3, 2.5, -1.5); scene.add(finLight);   // сбоку-снизу: без белого блика в центре искры
const SX = px(-1) - 5; star.position.set(SX, 4.4, -2.5);
const starLight = new THREE.PointLight(0xf40709, 30, 16, 1.6); starLight.position.set(SX, 3, 1.5); scene.add(starLight);

// логотип премии на медали — гравировка: SVG перекрашивается в тёмный (на металле) или кремовый (на чёрном шорт-листе)
const logoTex = (id, color) => new Promise(res => { const img = new Image(); img.onload = () => {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const r = Math.min(S * 0.8 / img.width, S * 0.7 / img.height), w = img.width * r, h = img.height * r;
  x.drawImage(img, (S - w) / 2, (S - h) / 2, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }; img.src = `assets/awards/${id}.svg`; });

// табличка на постаменте: название и счёт
const plate = (a) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#e1d9cf'; x.font = '540 92px TT, sans-serif'; x.textBaseline = 'alphabetic'; x.fillText(a.name.toLowerCase(), 40, 120);
  x.font = '400 40px AP, monospace'; let cx = 44; for (const [k, n] of a.medals) { x.fillStyle = MCOL[k]; x.beginPath(); x.arc(cx + 12, 186, 12, 0, 7); x.fill(); x.fillStyle = '#8d867e'; const s = `${MNAME[k]} ×${n}`; x.fillText(s, cx + 36, 200); cx += 60 + x.measureText(s).width; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

const medals = [];
const metal = k => k === 'short-list' ? new THREE.MeshStandardMaterial({ color: 0x120e0e, metalness: 0.7, roughness: 0.18 })
  : new THREE.MeshStandardMaterial({ color: new THREE.Color(MCOL[k]), metalness: 1, roughness: k === 'bronze' ? 0.34 : 0.24, envMapIntensity: 1.25 });
async function buildPedestals() {
  await document.fonts.load('540 92px TT'); await document.fonts.load('40px AP');
  for (const [i, a] of AW.entries()) {
    const x = px(i), g = new THREE.Group(); g.position.x = x; scene.add(g);
    // сам постамент и неоновая кромка — из запечённого hall.glb; здесь табличка, прожектор (для металла медалей) и медали
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: plate(a), transparent: true, toneMapped: false })); pl.position.set(0, 0.86, 1.405); g.add(pl);
    const sp = new THREE.SpotLight(0xfff0e4, 140, 22, 0.42, 0.65, 1.6); sp.position.set(x, 11, 4.5); sp.target.position.set(x, 2.6, 0); scene.add(sp, sp.target);
    // медали: рядами по 4, в лёгкой дуге
    const list = a.medals.flatMap(([k, n]) => Array(n).fill(k)), rows = Math.ceil(list.length / 4);
    const texDark = await logoTex(a.id, '#1b0d07'), texLight = await logoTex(a.id, '#e1d9cf');
    // ряды поровну, лишние — в нижние ряды (5 → 2 сверху, 3 снизу)
    const sizes = Array.from({ length: rows }, (_, i) => Math.floor(list.length / rows) + (i >= rows - list.length % rows ? 1 : 0));
    const slot = []; sizes.forEach((n, r) => { for (let c = 0; c < n; c++) slot.push([r, c, n]); });
    list.forEach((k, j) => {
      const [r, c, inRow] = slot[j], R = 0.56;
      const m = new THREE.Group(); m.position.set((c - (inRow - 1) / 2) * 1.22, 2.55 + (rows - 1 - r) * 1.3, -Math.abs(c - (inRow - 1) / 2) * 0.35);
      const mat = metal(k), disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.1, 64), mat); disc.rotation.x = Math.PI / 2; m.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 12, 64), k === 'short-list' ? neonMat : mat); m.add(rim);
      const lt = k === 'short-list' ? texLight : texDark;
      for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(R * 0.82, 48), new THREE.MeshStandardMaterial({ map: lt, transparent: true, metalness: k === 'short-list' ? 0 : 0.6, roughness: 0.5, depthWrite: false }));
        f.position.z = 0.052 * s; if (s < 0) f.rotation.y = Math.PI; m.add(f); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, 0.012, 6, 64), mat); ring.position.z = 0.055; m.add(ring);
      m.userData = { ph: j * 0.9 + i, y0: m.position.y }; g.add(m); medals.push(m);
    });
  }
}

// ---------- камера по скроллу ----------
const isM = () => matchMedia('(max-width: 760px)').matches;
const stopCam = i => { // i: -1 — вход, 0..5 — премии, 6 — рейтинги, 7 — финал
  const m = isM(), mid = px((AW.length - 1) / 2);
  if (i < 0) return m ? [new THREE.Vector3(SX, 2.4, 24), new THREE.Vector3(SX, -0.6, 0)] : [new THREE.Vector3(SX + 6, 7.4, 24), new THREE.Vector3(SX + 6, 7.2, 0)];   // десктоп: искра в левом нижнем поле под заголовком; мобилка — по центру сверху
  if (i === AW.length) return m ? [new THREE.Vector3(RX, 5.5, 40), new THREE.Vector3(RX, 0.5, -6)] : [new THREE.Vector3(RX - 4, 3.2, 17), new THREE.Vector3(RX + 2, 4.6, -6)];   // рейтинги: пустой участок зала с прорезями, плашки — HTML поверх
  if (i > AW.length) return m ? [new THREE.Vector3(FX, 9, 30), new THREE.Vector3(FX, 4.4, -6)] : [new THREE.Vector3(FX - 6.5, 6.6, 21), new THREE.Vector3(FX - 7, 6.6, -6)];  // финал: искра в кольце
  const x = px(i); return m ? [new THREE.Vector3(x, 7.2, 17.5), new THREE.Vector3(x, 0.6, 0)] : [new THREE.Vector3(x - 1.2, 3.8, 13), new THREE.Vector3(x - 2.1, 2.8, 0)];
};
let cams = [];
const layout = () => { cams = secs.map((s, k) => ({ y: s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, c: stopCam(k - 1) })); };
const camP = new THREE.Vector3(), camL = new THREE.Vector3(), tP = new THREE.Vector3(), tL = new THREE.Vector3();
const target = () => { const y = scrollY; let k = 0; while (k < cams.length - 2 && y > cams[k + 1].y) k++;
  const a = cams[k], b = cams[k + 1] || a, f = b === a ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))), e = f * f * (3 - 2 * f);
  tP.lerpVectors(a.c[0], b.c[0], e); tL.lerpVectors(a.c[1], b.c[1], e);
  const cur = Math.round(k + e); secs.forEach((s, j) => s.classList.toggle('in', j === cur)); };
const mouse = { x: 0, y: 0 }; addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = isM() ? 52 : 38; camera.updateProjectionMatrix(); layout(); });

const clock = new THREE.Clock(); let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  target();
  if (first) { camP.copy(tP); camL.copy(tL); first = false; }
  const k = 1 - Math.pow(0.0015, dt); camP.lerp(tP, k); camL.lerp(tL, k);
  camera.position.copy(camP).add(new THREE.Vector3(mouse.x * 0.8, -mouse.y * 0.4, 0)); camera.lookAt(camL);
  if (!RM) { star.rotation.y = t * 0.35; star.position.y = 4.4 + Math.sin(t * 0.8) * 0.15;
    for (const m of medals) { const u = m.userData; m.rotation.y = Math.sin(t * 0.6 + u.ph) * 0.55; m.position.y = u.y0 + Math.sin(t * 1.1 + u.ph) * 0.05; } }
  starLight.intensity = 26 + Math.sin(t * 2) * 6; finLight.intensity = 55 + Math.sin(t * 1.6) * 12; if (!RM) starF.rotation.y = Math.sin(t * 0.4) * 0.6;
  composer.render(); requestAnimationFrame(frame);
}
await Promise.all([buildPedestals(), hallReady]);
layout(); frame();
new ResizeObserver(layout).observe(main);   // высота разделов меняется после загрузки шрифтов и картинок — пересчитать точки камеры
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
