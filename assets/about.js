// О нас: коридор. Тот же запечённый бетонный зал, что у наград (assets/awards/hall.glb), но камера смотрит ВДОЛЬ зала
// и по скроллу едет вперёд, как по коридору: слева бетонная стена с неоновыми полосами, сверху проходят кремовые неоновые рамы-арки.
// По пути: искра (вход) → рой из 46 искр (команда) → тихий участок с арками (2007) → большая искра (офис).
// Тексты — в HTML (разделы .stop), 3D только иллюстрирует.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
if (window.__pl) { window.__pl.t = 15; THREE.DefaultLoadingManager.onProgress = (u, a, b) => { window.__pl.t = Math.max(window.__pl.t, 15 + 80 * a / b); }; }

const MOBILE = matchMedia('(max-width: 760px)').matches;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isM = () => matchMedia('(max-width: 760px)').matches;
const TEAM = 46;

// ---------- HTML ----------
const main = document.getElementById('main'), secs = [...main.querySelectorAll('.stop')];
const PAGE = document.body.dataset.page || 'about';   // 'contacts' — та же сцена, но сразу финальный кадр на Дворцовой
const go = document.querySelector('.go'); const goTick = () => go && go.classList.toggle('off', scrollY > 40); addEventListener('scroll', goTick, { passive: true }); goTick();

// ---------- сцена ----------
const canvas = document.getElementById('hall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020202); scene.fog = new THREE.FogExp2(0x020202, MOBILE ? 0.028 : 0.03);
const camera = new THREE.PerspectiveCamera(MOBILE ? 62 : 46, innerWidth / innerHeight, 0.1, 300);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.62, 0.55, 0.82));
composer.addPass(new OutputPass());

const tl = new THREE.TextureLoader();
const conc = tl.load('assets/concrete/albedo.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; });
const RED = new THREE.Color(0xf40709);
const neonMat = new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(4), toneMapped: false });
const creamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe9da).multiplyScalar(2.2), toneMapped: false });

// брусчатка: тёмные камни со швами, рисуется на канвасе (цвет, рельеф, шероховатость — камни чуть влажные, швы матовые)
// камни неровные: каждый — свой многоугольник со скруглёнными углами, разной ширины и высоты, ряды плавают; 16×16 камней на текстуру — повтор не бросается в глаза
const COBBLE = (() => { const S = 2048, N = 16, cs = S / N, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [cc, x] = mk(), [bc, b] = mk(), [rc, r] = mk(); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#020202'; x.fillRect(0, 0, S, S); b.fillStyle = '#000'; b.fillRect(0, 0, S, S); r.fillStyle = '#fff'; r.fillRect(0, 0, S, S);
  const stone = (g, cx, cy, w, h) => { const n = 7 + (rnd() * 3 | 0), pts = [];   // неровный камень: точки по эллипсу с разбросом, сглаженные кривыми
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + (rnd() - 0.5) * 0.4, f = 0.82 + rnd() * 0.2; pts.push([cx + Math.cos(a) * w / 2 * f * Math.min(1.25, 1 / Math.max(Math.abs(Math.cos(a)), 0.7)), cy + Math.sin(a) * h / 2 * f * Math.min(1.25, 1 / Math.max(Math.abs(Math.sin(a)), 0.7))]); }
    g.beginPath(); const m0 = pts.map((p, i) => { const q = pts[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
    g.moveTo(...m0[n - 1]); for (let i = 0; i < n; i++) g.quadraticCurveTo(...pts[i], ...m0[i]); g.fill(); };
  for (let j = 0; j < N; j++) { let X = -cs * rnd(); const rowH = cs * (0.85 + rnd() * 0.3);
    while (X < S + cs) { const w = cs * (0.75 + rnd() * 0.7), h = rowH * (0.82 + rnd() * 0.14), cx = X + w / 2, cy = (j + 0.5) * cs + (rnd() - 0.5) * cs * 0.12;
      for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {   // по краям — с переносом, чтобы шов текстуры не был виден
        if (cx + ox < -cs || cx + ox > S + cs || cy + oy < -cs || cy + oy > S + cs) continue;
        const v = 9 + rnd() * 12; x.fillStyle = `rgb(${v + 1 | 0},${v | 0},${v - 1 | 0})`; stone(x, cx + ox, cy + oy, w - 9, h - 9);
        const gr = b.createRadialGradient(cx + ox, cy + oy, 3, cx + ox, cy + oy, Math.max(w, h) * 0.6); gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#aaa'); gr.addColorStop(1, '#222'); b.fillStyle = gr; stone(b, cx + ox, cy + oy, w - 9, h - 9);
        const q = 95 + rnd() * 70 | 0; r.fillStyle = `rgb(${q},${q},${q})`; stone(r, cx + ox, cy + oy, w - 9, h - 9); }
      X += w; } }
  const tex = (c, srgb) => { const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8; if (srgb) tx.colorSpace = THREE.SRGBColorSpace; return tx; };
  return { map: tex(cc, true), bump: tex(bc), rough: tex(rc) }; })();
const cobbleMat = (w, h, cell = 9) => { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.42, 0.4, 0.39), map: COBBLE.map.clone(), bumpMap: COBBLE.bump.clone(), bumpScale: 2.2, roughnessMap: COBBLE.rough.clone(), roughness: 1, metalness: 0, envMapIntensity: 0.05 });
  for (const k of ['map', 'bumpMap', 'roughnessMap']) { m[k].repeat.set(w / cell, h / cell); m[k].needsUpdate = true; } return m; };
// пол коридора — своя плоскость с брусчаткой (пол из hall.glb скрыт)
{ const fl = new THREE.Mesh(new THREE.PlaneGeometry(190, 40), cobbleMat(190, 40)); fl.rotation.x = -Math.PI / 2; fl.position.set(48, 0.002, 10); scene.add(fl); }

const hallReady = new Promise(res => new GLTFLoader().load('assets/awards/hall.glb', g => {
  const lm = n => { const t = tl.load(`assets/awards/${n}.jpg`); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; return t; };
  const tile = conc.clone(); tile.flipY = false;
  const base = (c, n) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...c), map: tile, lightMap: lm(n), lightMapIntensity: 2 * Math.PI });
  // без запечённых лайтмапов зала наград (на полу оставались тени постаментов и пятна прожекторов) — живой бетон, который освещают огни сцены
  const live = (c, rough) => new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...c), map: tile, roughness: rough, metalness: 0, envMapIntensity: 0.08 });   // окружение почти не засвечивает бетон — свет дают арки и огни
  const MAT = { floor: live([0.1, 0.095, 0.09], 0.62), wall: live([0.14, 0.13, 0.13], 0.9), props: live([0.5, 0.5, 0.5], 0.8) };
  g.scene.traverse(o => { if (!o.isMesh) return; const n = o.name;
    if (/^(panel|emi_red_|emi_cream|props|floor)/.test(n)) { o.visible = false; return; }   // без вертикальных неоновых прорезей на стене   // постаменты наград здесь не нужны
    o.material = MAT[n] || (n.startsWith('emi_cream') ? creamMat : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));
scene.add(new THREE.HemisphereLight(0x8a8580, 0x080606, 0.06));   // общий рассеянный — едва-едва: у нас всё тёмное

// путь камеры: вдоль зала по +x, на z = LZ (перед постаментами, у стены — слева); остановки — по разделам
const LZ = 5, CAM_Y = 3.4;
const STOP_X = [-30, -6, 14, 34, 54, 74, 106];   // вход, команда, 2007, три текста «чем занимаемся», офис
const LAST = STOP_X.length - 1;
const AHEAD = 15;                  // на каком расстоянии впереди камеры стоит предмет остановки

// кремовые неоновые арки поперёк коридора — как петербургские подворотни: две опоры и полукруглый свод; каждые 12 единиц
const ARCH = { z0: -5.6, z1: 19, h: 5.2, t: 0.075 };
const archGeo = (() => {
  const r = (ARCH.z1 - ARCH.z0) / 2, zc = (ARCH.z0 + ARCH.z1) / 2, rise = r * 0.62, path = new THREE.CurvePath();
  const P = (z, y) => new THREE.Vector3(0, y, z);
  path.add(new THREE.LineCurve3(P(ARCH.z0, 0), P(ARCH.z0, ARCH.h)));
  let prev = P(ARCH.z0, ARCH.h);
  for (let i = 1; i <= 48; i++) { const a = Math.PI - Math.PI * i / 48, p = P(zc + r * Math.cos(a), ARCH.h + rise * Math.sin(a)); path.add(new THREE.LineCurve3(prev, p)); prev = p; }   // свод — полуэллипс
  path.add(new THREE.LineCurve3(prev, P(ARCH.z1, 0)));
  return new THREE.TubeGeometry(path, 160, ARCH.t, 8, false); })();
// свод подворотни: тёмный бетонный потолок по профилю арок — между неоновыми рамами, от первой до последней; справа — стена до пяты свода
{ const r = (ARCH.z1 - ARCH.z0) / 2, zc = (ARCH.z0 + ARCH.z1) / 2, rise = r * 0.62, X0 = -26, X1 = 106, segA = 48, pos = [], idx = [];
  const prof = []; for (let i = 0; i <= segA; i++) { const a = Math.PI - Math.PI * i / segA; prof.push([zc + r * Math.cos(a), ARCH.h + rise * Math.sin(a) + 0.12]); }
  prof.push([ARCH.z1 + 0.12, 0]);   // правая стена вниз до пола
  prof.forEach(([z, y]) => pos.push(X0, y, z, X1, y, z));
  for (let i = 0; i < prof.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const vault = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.05 })); scene.add(vault); }
for (let x = -14, k = 0; x <= 106; x += 12, k++) {   // последняя арка — выход из коридора на площадь
  const a = new THREE.Mesh(archGeo, creamMat); a.position.x = x; scene.add(a);
  // свет коридора: из замка каждой арки — тёплый конус на пол; через арку — красный отсвет на стене
  const zc = (ARCH.z0 + ARCH.z1) / 2, sp = new THREE.SpotLight(0xffe3cf, 70, 22, 0.5, 0.9, 1.8);
  sp.position.set(x, ARCH.h + 6.5, zc - 3); sp.target.position.set(x + 2, 0, zc - 2); scene.add(sp, sp.target);
  if (k % 2) { const r = new THREE.PointLight(0xf40709, 90, 16, 1.6); r.position.set(x + 6, 3.2, ARCH.z0 + 0.8); scene.add(r); } }

// отражения для чёрного глянца статуй и дворца
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const black = new THREE.MeshPhysicalMaterial({ color: 0x0b0a0a, metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 1.1 });
const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9b8).multiplyScalar(1.1), toneMapped: false });   // тёплый свет в окнах дворца

// статуя: силуэт фигуры в драпировке — тело и голова токарным профилем, руки — капсулы; варианты позы
const STATUE = (() => {
  const prof = [[0, 0], [0.62, 0], [0.62, 0.22], [0.5, 0.26], [0.56, 0.9], [0.5, 1.7], [0.42, 2.4], [0.47, 2.75], [0.5, 3.0], [0.3, 3.16], [0.16, 3.24], [0, 3.26]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 28);
  const head = new THREE.SphereGeometry(0.24, 20, 16);
  const arm = new THREE.CapsuleGeometry(0.1, 0.95, 4, 10);
  return (pose = 0) => { const s = new THREE.Group();
    const b = new THREE.Mesh(body, black); b.scale.set(1, 1, 0.78); s.add(b);
    const h = new THREE.Mesh(head, black); h.position.set(0, 3.5, 0.03); s.add(h);
    const a1 = new THREE.Mesh(arm, black), a2 = new THREE.Mesh(arm, black);
    a1.position.set(0.5, 2.6, 0.05); a2.position.set(-0.5, 2.6, 0.05);
    if (pose === 0) { a1.position.y = 3.5; a1.rotation.z = -0.25; a2.rotation.z = 0.15; }              // рука вверх
    else if (pose === 1) { a1.rotation.set(-1.1, 0, -0.3); a1.position.set(0.48, 2.75, 0.45); a2.rotation.z = 0.12; }   // рука вперёд
    else { a1.rotation.z = -0.12; a2.rotation.set(-0.6, 0, 0.5); a2.position.set(-0.3, 2.55, 0.35); }  // рука у груди
    s.add(a1, a2); return s; }; })();
const VASE = (() => { const g = new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.32, 0.12], [0.18, 0.2], [0.42, 0.55], [0.4, 0.85], [0.22, 1.0], [0.3, 1.08], [0, 1.1]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  return () => new THREE.Mesh(g, black); })();



// ---------- финал: коридор выводит на Дворцовую площадь ----------
// Александровская колонна (вместо ангела наверху — наша искра) и фасад Зимнего дворца: два яруса колонн, тёплые окна, статуи и вазы по кромке крыши
const COL = new THREE.Vector3(140, 0, MOBILE ? 7.5 : 26);   // на десктопе — справа от текста
const square = new THREE.Group(); scene.add(square);
const COL_S = 0.9;   // масштаб колонны из Blender (вершина ~26)
// модели собраны в Blender: tools/palace.py → assets/models/palace.glb (узлы column, columnTop, palace), меши сжаты Draco
const squareReady = new Promise(res => { const ld = new GLTFLoader(); const dr = new DRACOLoader(); dr.setDecoderPath('vendor/three/jsm/libs/draco/gltf/'); ld.setDRACOLoader(dr);
  ld.load('assets/models/palace.glb', g => {
    g.scene.traverse(o => { if (o.isMesh && o.material) o.material.envMapIntensity = 1.3; });
    const col = g.scene.getObjectByName('column'), pal = g.scene.getObjectByName('palace');
    col.position.copy(COL); col.scale.setScalar(COL_S); square.add(col);
    pal.position.set(172, 0, 8); pal.rotation.y = -Math.PI / 2; square.add(pal);   // фасад вдоль Z, смотрит на −X — навстречу камере
    // искра — не на вершине, а перед колонной, правее и ниже: крутится в пустом поле справа (по скрину Антона)
    starF.position.set(COL.x - 6, MOBILE ? 13 : 10.5, MOBILE ? COL.z + 1 : COL.z + 2.2); starF.scale.setScalar(0.75);
    finLight.position.copy(starF.position).add(new THREE.Vector3(-5, -1, -2));
    res(); }, undefined, () => res()); });
{ const pave = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), cobbleMat(160, 120));
  pave.rotation.x = -Math.PI / 2; pave.position.set(215, -0.01, 10); square.add(pave);   // мостовая за пределами зала
  // свет площади: тёплая заливка фасада, контровой красный у колонны, холодная подсветка ствола слева
  const wash = new THREE.SpotLight(0xffd8c0, 14000, 160, 0.8, 0.6, 1.2); wash.position.set(128, 34, 2); wash.target.position.set(172, 10, 8); square.add(wash, wash.target);
  const colRim = new THREE.PointLight(0xf40709, 260, 45, 1.4); colRim.position.set(COL.x + 7, 16, COL.z - 7); square.add(colRim);
  const colKey = new THREE.SpotLight(0xffe6d6, 2500, 70, 0.35, 0.7, 1.3); colKey.position.set(COL.x - 26, 22, COL.z - 14); colKey.target.position.set(COL.x, 14, COL.z); square.add(colKey, colKey.target); }

// искры
const sparkMat = new THREE.MeshStandardMaterial({ color: 0xf40709, emissive: 0x7a0002, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
const at = (i, dz, y) => new THREE.Vector3(STOP_X[i] + AHEAD, y + (MOBILE ? 2.4 : 0), LZ + dz);   // на телефоне текст внизу — предметы выше
// предметы — правее линии взгляда (z больше), чтобы не заходить под текст слева
const DZ = MOBILE ? 2.4 : 7.5;
const star = new THREE.Group(); star.position.copy(at(0, DZ, 4)); scene.add(star);
const starF = new THREE.Group(); starF.position.set(COL.x, 26.6, COL.z); scene.add(starF);   // искра на вершине колонны — вместо ангела
const starLight = new THREE.PointLight(0xf40709, 30, 16, 1.6); starLight.position.copy(at(0, DZ, 2.4)).add(new THREE.Vector3(-3, 0, 0)); scene.add(starLight);
const finLight = new THREE.PointLight(0xf40709, 50, 24, 1.4); finLight.position.copy(starF.position).add(new THREE.Vector3(-5, -1, -2)); scene.add(finLight);
const TC = at(1, MOBILE ? 2.4 : 6.8, 4.6);   // центр роя команды
const teamLight = new THREE.PointLight(0xf40709, 60, 26, 1.5); teamLight.position.copy(TC).add(new THREE.Vector3(-5, 0, 0)); scene.add(teamLight);
const team = [];
const sparksReady = new Promise(res => new SVGLoader().load('assets/iskra.svg', d => {
  const g = new THREE.ExtrudeGeometry(d.paths.flatMap(p => SVGLoader.createShapes(p)), { depth: 30, bevelEnabled: true, bevelThickness: 6, bevelSize: 4, bevelSegments: 3, curveSegments: 10 }); g.center();
  // искры смотрят навстречу камере (камера смотрит вдоль +x)
  const face = m => { m.rotation.set(Math.PI, -Math.PI / 2, 0); return m; };
  const a = face(new THREE.Mesh(g, sparkMat)); a.scale.setScalar(0.016); star.add(a);
  const f = face(new THREE.Mesh(g, sparkMat)); f.scale.setScalar(0.032); starF.add(f);
  // медальон на кулоне Окси: серебряный ободок, чёрный глянцевый диск, внутри — наша искра. Координаты — в системе модели (рост 1, грудь смотрит на +X)
  // знак — точная форма «О» из логотипа (assets/logo.svg): неровный круг с искрой-прорезью. Серебро, искра — чёрная (подложка за прорезью)
  { const medal = new THREE.Group(); medal.position.set(0.0575, 0.722, 0); medal.rotation.y = Math.PI / 2;   // ниже по цепочке; лицом вперёд (+X)
    const O_PATH = 'M228.68,64.92c-1.69-16.09-6.19-29.07-13.68-39.05-7.45-9.98-17.94-16.45-31.37-20.57C170.2,1.17,153.64-.02,134.36,0c-19.3.05-36.38,1.24-51.24,5.39-14.88,4.1-27.53,10.57-38.19,20.55-10.68,10-19.47,22.94-26.47,39.01-7.03,15.95-12.13,34.23-15.3,53.86-2.55,15.72-3.56,30.55-3.02,44.09.61,13.59,2.93,25.42,7.1,35.38,4.19,9.98,10.19,17.78,18.13,23.78,7.920,6.07,17.810,9.91,29.610,12.35,11.78,2.44,25.54,3.23,40.97,3.23,13.12.02,25.16-.49,36.08-2.13,10.94-1.62,20.73-4.08,29.59-7.92,8.86-3.79,16.73-8.9,23.75-15.58,7.08-6.68,13.26-14.67,18.6-24.04,5.41-9.42,9.98-20.08,13.7-31.86,3.75-11.78,6.65-24.34,8.74-37.3,3.19-19.61,4.03-37.88,2.25-53.88ZM198.01,144.81l-9.18,28.49c-.87,2.13-2.83,2.83-4.62,1.41l-51.89-33.45,21.51,54.09c.54,2.16.19,3.56-1.94,3.56h-35.59c-2.13,0-3.21-1.41-3.75-3.56l-5.83-54.09-34.98,33.45c-1.08,1.43-3.4.73-5.34-1.41l-23.57-28.49c-1.97-2.13-1.8-4.26.16-4.99l44.44-21.34-55.06-20.64c-2.32-.73-3.56-2.86-2.7-4.99l9.21-28.46c.87-2.16,2.83-2.86,4.62-1.43l51.87,33.46-20.78-54.09c-.54-2.16-.19-3.56,1.94-3.56h34.18c2.13,0,3.21,1.41,3.75,3.56l6.54,54.09,34.98-33.46c1.05-1.43,3.37-.73,5.34,1.43l23.57,28.46c1.97,2.13,1.78,4.26-.16,4.99l-44.61,20.64,55.2,21.34c2.32.73,2.88,2.86,2.69,4.99Z';
    const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${O_PATH}"/></svg>`);
    const shapes = svg.paths.flatMap(p => SVGLoader.createShapes(p));
    const silver = new THREE.MeshStandardMaterial({ color: 0xd9d4ce, metalness: 1, roughness: 0.2 });
    const blackM = new THREE.MeshPhysicalMaterial({ color: 0x050404, metalness: 0.3, roughness: 0.2, clearcoat: 1 });
    const sg = new THREE.ExtrudeGeometry(shapes, { depth: 14, bevelEnabled: true, bevelThickness: 3, bevelSize: 2, bevelSegments: 2, curveSegments: 12 });
    const bg = new THREE.ExtrudeGeometry(shapes.map(s => new THREE.Shape(s.getPoints(24))), { depth: 6, bevelEnabled: false, curveSegments: 12 });   // подложка без прорези — видна чёрной искрой
    for (const geo of [sg, bg]) { geo.translate(-115.5, -118.8, 0); }
    const S = 0.000118, fr = new THREE.Mesh(sg, silver), bk = new THREE.Mesh(bg, blackM);
    fr.scale.set(S, -S, S); bk.scale.set(S, -S, S); bk.position.z = -0.0008; fr.position.z = 0; medal.add(bk, fr);   // y — вниз в SVG, поэтому −S
    OXY.man.add(medal); }
  res(); }));



// ---------- камера по скроллу: только вперёд по коридору ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// десктоп: взгляд чуть вправо — текст слева, предметы справа; мобилка: взгляд прямо и чуть вверх — предметы над текстом
const stopCam = i => { if (PAGE === 'contacts') i = LAST; const x = STOP_X[i], m = isM();
  if (i === LAST) return m ? [V(x - 4, 3, COL.z), V(x + 20, 14.5, COL.z)] : [V(x, 4.5, LZ), V(x + 20, 10.5, LZ + 7)];   // площадь: взгляд вверх на колонну с искрой
  return m ? [V(x, CAM_Y - 0.4, LZ + 2), V(x + 20, CAM_Y + 2.6, LZ + 2.4)] : [V(x, CAM_Y, LZ), V(x + 20, CAM_Y + 0.4, LZ + 5.2)]; };
let cams = [];
const layout = () => { cams = secs.map((s, k) => ({ y: s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, c: stopCam(k) })); };
const camP = V(0, 0, 0), camL = V(0, 0, 0), tP = V(0, 0, 0), tL = V(0, 0, 0);
const target = () => { const y = scrollY; let k = 0; while (k < cams.length - 2 && y > cams[k + 1].y) k++;
  const a = cams[k], b = cams[k + 1] || a, f = b === a ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))), e = f * f * (3 - 2 * f);
  tP.lerpVectors(a.c[0], b.c[0], e); tL.lerpVectors(a.c[1], b.c[1], e);
  const cur = Math.round(k + e); secs.forEach((s, j) => s.classList.toggle('in', j === cur)); };
const mouse = { x: 0, y: 0 }; addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = isM() ? 62 : 46; camera.updateProjectionMatrix(); layout(); });

const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');   // мягкое красное свечение (спрайты)
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,90,60,1)'); g.addColorStop(0.25, 'rgba(244,7,9,.55)'); g.addColorStop(1, 'rgba(244,7,9,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
// ---------- Окси на первом экране: шлем с красным светом за визором, наплечник, костюм, чёрные глянцевые руки ----------
// при первом скролле он поднимает руку и щёлкает пальцами — из пальцев вспыхивает искра, взлетает и дальше вращается вокруг своей оси
// модель собрана в Blender (tools/oxy-man.py → assets/models/oxy.glb); узлы правой руки: armR → elbowR → wristR → fingerR / thumbR, шлем — helmet
const OXY = { man: new THREE.Group(), R: null, helmet: null, eye: null };
const oxyReady = new Promise(res => { const ld = new GLTFLoader(); const dr = new DRACOLoader(); dr.setDecoderPath('vendor/three/jsm/libs/draco/gltf/'); ld.setDRACOLoader(dr);
  // модель — Tripo по фото (identity_26/2026_12_09_Окси_мен_Tripo…glb), риг и веса — tools/oxy-rig.py: кости body → spine → helmet / armR → elbowR → wristR
  ld.load('assets/models/oxy.glb', g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.9; } });
    g.scene.position.y = 0.5; OXY.man.add(g.scene);   // в модели рост 1, центр в нуле — ставим на пол
    const n = k => g.scene.getObjectByName(k);
    OXY.R = { sh: n('armR'), el: n('elbowR'), wr: n('wristR'), fi: n('wristR') }; OXY.R0 = { sh: OXY.R.sh.rotation.clone(), el: OXY.R.el.rotation.clone(), wr: OXY.R.wr.rotation.clone() };
    OXY.helmet = n('helmet'); OXY.H0 = OXY.helmet.rotation.clone();
    OXY.eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: 0xff2a1a }));
    OXY.eye.visible = false; g.scene.traverse(o => { if (o.isMesh && o.material) { o.material.emissiveIntensity = 0; } });   // свой красный визор есть в текстуре модели — лишнее свечение не нужно (мерцало)
    res(); }, undefined, () => res()); });
const oxyPos = MOBILE ? new THREE.Vector3(STOP_X[0] + 6.5, 0, LZ + 2.2) : new THREE.Vector3(STOP_X[0] + 5.2, 0, LZ + 2.2);   // крупно, на переднем плане справа
OXY.man.scale.setScalar(4.4); OXY.man.position.copy(oxyPos); OXY.man.rotation.y = Math.PI - 0.35; scene.add(OXY.man);   // модель смотрит на +X — разворачиваем к камере, чуть вполоборота   // лицом к камере, чуть вполоборота
const oxyKey = new THREE.SpotLight(0xffe6d6, 110, 30, 0.45, 0.6, 1.3); oxyKey.position.set(oxyPos.x - 9, 9, oxyPos.z - 5); oxyKey.target.position.set(oxyPos.x, 2.4, oxyPos.z); scene.add(oxyKey, oxyKey.target);
// красный контровой у Окси убран: давал красный блик-строб на глянцевом шлеме
const flash = new THREE.PointLight(0xff3a1a, 0, 12, 1.5); scene.add(flash);
const flashSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); flashSpr.scale.setScalar(0); scene.add(flashSpr);
let snapT = -1;   // время начала щелчка (−1 — ещё не щёлкнул)
const STAR_HOME = () => at(2, MOBILE ? 2.4 : 10.5, 4.6);   // после щелчка искра улетает вглубь коридора и крутится на экране «2007» — справа от цифры
const tipW = new THREE.Vector3();
const oxyAnim = t => {
  if (!OXY.R) return;
  if (snapT < 0 && scrollY > 4) snapT = t;
  const u = snapT < 0 ? 0 : t - snapT, R = OXY.R, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  // 0–0.55 c: поднять руку; 0.62 c — щелчок (палец резко вниз); после 1.6 c рука плавно опускается наполовину
  const up = ease(u / 0.55) * (1 - 0.45 * ease((u - 1.6) / 0.8));
  // поза щелчка (проверена в Blender: плечо −12°, локоть −55° вокруг оси Z кости — кисть поднимается перед грудью)
  const R0 = OXY.R0, sn = u > 0.6 && u < 0.72 ? 1 : 0;
  // рука неподвижна (сросшийся с пиджаком рукав при движении тянет ткань) — искра рождается у кисти со вспышкой
  OXY.helmet.rotation.y = OXY.H0.y + Math.sin(t * 0.5) * 0.1 + up * 0.18; OXY.helmet.rotation.x = OXY.H0.x + Math.sin(t * 0.7) * 0.03;

  // искра: рождается у кончиков пальцев в момент щелчка, растёт и взлетает к своему месту
  R.fi.getWorldPosition(tipW);
  const b = ease((u - 0.62) / 0.9);
  star.scale.setScalar(1); star.position.copy(STAR_HOME()); star.position.y += Math.sin(t * 0.8) * 0.15;   // искра сразу висит на экране «2007», без вылета с первого экрана
  const f = 0;   // вспышки на первом экране нет
  flash.position.copy(tipW); flash.intensity = 120 * f; flashSpr.position.copy(tipW); flashSpr.scale.setScalar(2.6 * f);
  starLight.position.copy(star.position).add(V(1.5, 0.5, 2.5)); starLight.intensity = 12; };   // ровный свет, без пульсации;   // свет искры — сзади-сбоку, фигуру не заливает

// огонёк — тот же, что на лендингах ATL/BTL (main.js: buildOgonek + лента neonMat): раскалённое белое ядро с красным ореолом,
// за ним по полу тянется неоновая лента со скруглёнными концами и яркой «головой»; появляется после щелчка Окси и ведёт по коридору до площади
const OG_TEX = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.1, 'rgba(255,246,236,1)'); g.addColorStop(0.22, 'rgba(255,150,110,0.9)'); g.addColorStop(0.45, 'rgba(244,30,16,0.38)'); g.addColorStop(0.72, 'rgba(244,7,9,0.1)'); g.addColorStop(1, 'rgba(244,7,9,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const ogSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: OG_TEX, color: new THREE.Color(2.6, 2.6, 2.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
ogSpr.renderOrder = 5; scene.add(ogSpr);
// лента идёт по полу небольшим зигзагом (как на лендинге — прямые отрезки с изломами); aS — длина вдоль ломаной, aU — поперёк
const RIB_W = 0.022, RIB_X0 = STOP_X[0] + 6, RIB_X1 = COL.x - 3;
const RIB = (() => { const z0 = MOBILE ? 3 : LZ + 2.2, pts = [];
  for (let x = RIB_X0; x < RIB_X1; x += 0.4) pts.push(new THREE.Vector3(x, 0.03, z0 + Math.sin((x - RIB_X0) * 0.24) * 1.2));   // плавная волна
  pts.push(new THREE.Vector3(RIB_X1, 0.03, z0));
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, len }; })();
const ribAt = (s, out) => { const { pts, len } = RIB; let i = 1; while (i < len.length - 1 && len[i] < s) i++;
  const k = Math.min(1, Math.max(0, (s - len[i - 1]) / (len[i] - len[i - 1]))); return out.lerpVectors(pts[i - 1], pts[i], k); };
const sOfX = x => { const { pts, len } = RIB; let i = 1; while (i < pts.length - 1 && pts[i].x < x) i++;
  const k = Math.min(1, Math.max(0, (x - pts[i - 1].x) / (pts[i].x - pts[i - 1].x))); return len[i - 1] + k * (len[i] - len[i - 1]); };
const ribbon = (() => { const pos = [], ss = [], uu = [], idx = [], w = RIB_W, up = new THREE.Vector3(0, 1, 0);
  for (let i = 1; i < RIB.pts.length; i++) { const a = RIB.pts[i - 1], b = RIB.pts[i], dir = b.clone().sub(a).normalize(), side = dir.clone().cross(up).normalize().multiplyScalar(w);
    const A = a.clone().addScaledVector(dir, -w), B = b.clone().addScaledVector(dir, w), k = pos.length / 3;
    [A.clone().add(side), A.clone().sub(side), B.clone().add(side), B.clone().sub(side)].forEach(p => pos.push(p.x, p.y, p.z));
    ss.push(RIB.len[i - 1] - w, RIB.len[i - 1] - w, RIB.len[i] + w, RIB.len[i] + w); uu.push(1, -1, 1, -1); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uDraw: { value: -1 }, uHead: { value: -1 }, uT: { value: 0 }, uW: { value: w } },
    vertexShader: 'attribute float aS; attribute float aU; varying float vS; varying float vU; void main(){ vS = aS; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uDraw, uHead, uT, uW; varying float vS; varying float vU; void main(){ float r = uW * sqrt(max(0.0, 1.0 - vU * vU)); if (vS > uDraw - uW + r || vS < -r) discard; float head = exp(-max(uHead - vS, 0.0) / 1.2); float pulse = 0.85 + 0.15 * sin(vS * 0.6 - uT * 3.0); vec3 c = vec3(1.0, 0.03, 0.035) * (4.2 * pulse + 9.0 * head); gl_FragColor = vec4(c, 1.0); }' }));
  m.frustumCulled = false; scene.add(m); return m; })();
let ribS = 0; const ogP = new THREE.Vector3();
const ogLight = new THREE.PointLight(0xff3a20, 0, 14, 1.6); scene.add(ogLight);
const ember = (dt, t) => {
  const on = snapT < 0 ? 0 : Math.min(1, Math.max(0, (t - snapT - 1.1) / 0.6));   // после щелчка, когда искра уже взлетела
  const target = sOfX(Math.min(camP.x + (isM() ? 12 : 15), RIB_X1));
  ribS += (target - ribS) * (1 - Math.exp(-dt * 4.5));   // голова ленты догоняет камеру плавно, как на лендинге
  const U = ribbon.material.uniforms; U.uDraw.value = on > 0 ? Math.max(0.001, ribS) * on : -1; U.uHead.value = U.uDraw.value; U.uT.value = t;
  ribAt(Math.max(0, U.uDraw.value), ogP); ogSpr.position.set(ogP.x, 0.3, ogP.z);
  ogLight.position.set(ogP.x, 0.9, ogP.z); ogLight.intensity = 60 * on; ogSpr.material.opacity = on; ogSpr.visible = on > 0.001;   // огонёк подсвечивает пол вокруг себя
  ogSpr.scale.setScalar(1.1 * (0.975 + 0.025 * Math.sin(t * 2.1))); };

// по бокам подворотни — проекции превью кейсов, как проекторы на главной: свет картинки на стене, мягкие края, без мерцания. Набор случайный при каждой загрузке
const PROJ = [];
{ const IMGS = ['cases/baltika-plant-1', 'cases/megafon-1', 'cases/megafon-travel-1', 'cases/robozone-1', 'cases/mice-1', 'cases/avangard-1', 'cases/derbent-1', 'cases/tevredens-1',
    'cases/izhora-48-1', 'cases/ozon-fandom-kv-1', 'cases/treschnutye-1', 'cases/tbank-zone-1', 'cases/ozon-select-1', 'cases/zaklinateli-kv-1', 'cases/dino-1', 'cases/gdrive-capsule-1',
    'cases/ai-alfa', 'cases/ai-fonbet', 'cases/ai-mango', 'cases/ai-lavka', 'cases/baltika7-1', 'cases/gdrive-silk-1', 'cases/oxygen-set-1', 'cases/gdrive-ironstar-1']
    .map(s => [s, Math.random()]).sort((a, b) => a[1] - b[1]).map(([s]) => s);
  const geo = new THREE.PlaneGeometry(1, 1); let n = 0;
  const projMat = src => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { map: { value: tl.load(`assets/${src}.jpg`, t => { t.colorSpace = THREE.SRGBColorSpace; }) }, uK: { value: 1.35 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float uK; varying vec2 vUv; void main(){ vec3 c = texture2D(map, vUv).rgb; vec2 e = smoothstep(vec2(0.0), vec2(0.06, 0.1), vUv) * smoothstep(vec2(0.0), vec2(0.06, 0.1), 1.0 - vUv); gl_FragColor = vec4(pow(c, vec3(1.15)) * uK * e.x * e.y, 1.0); }' });
  for (let x = -8; x <= 100; x += 12) for (const side of [-1, 1]) {   // −1 — левая стена, 1 — правая
    const m = new THREE.Mesh(geo, projMat(IMGS[n++ % IMGS.length])); m.scale.set(5.6, 3.15, 1); m.frustumCulled = false;
    if (side < 0) m.position.set(x, 2.6, -6.93); else { m.position.set(x, 2.6, ARCH.z1 - 0.15); m.rotation.y = Math.PI; }   // перед наклонной правой стенкой свода (раньше пряталась за ней — торчала полоска)
    m.userData.px = x; PROJ.push(m); scene.add(m); } }
// арки разгораются красным: с экрана «скучное берём на себя» по одной, по мере движения вперёд; к офису — все красные
const ARCHES = scene.children.filter(o => o.geometry === archGeo); ARCHES.forEach(a => { a.material = creamMat.clone(); });
const A_CREAM = new THREE.Color(0xffe9da).multiplyScalar(2.2), A_RED = new THREE.Color(0xf40709).multiplyScalar(9);   // красный — ярче кремового
const archGlow = () => { const gate = Math.min(1, Math.max(0, (camP.x - (STOP_X[3] - 16)) / 8));
  for (const a of ARCHES) { const k = gate * Math.min(1, Math.max(0, (camP.x + 48 - a.position.x) / 14)); a.material.color.copy(A_CREAM).lerp(A_RED, k * k * (3 - 2 * k)); } };

const clock = new THREE.Clock(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1), P = V(0, 0, 0);
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  target();
  if (first) { camP.copy(tP); camL.copy(tL); first = false; }
  const k = 1 - Math.pow(0.0015, dt); camP.lerp(tP, k); camL.lerp(tL, k);
  camera.position.copy(camP).add(V(0, -mouse.y * 0.4, mouse.x * 0.8)); camera.lookAt(camL);
  // искры вращаются вокруг своей вертикальной оси (как волчок), а не колесом
  star.rotation.y = RM ? 0 : t * 0.9; if (!RM) starF.rotation.y = t * 0.5;
  oxyAnim(t); ember(dt, t); archGlow();
  for (const m of PROJ) { const d = m.userData.px - camP.x, k = Math.min(1, Math.max(0, (34 - d) / 16)); m.material.uniforms.uK.value = 1.35 * k * k * (3 - 2 * k); m.visible = k > 0.001; }   // экраны проявляются по мере приближения
  finLight.intensity = 50;
  composer.render(); requestAnimationFrame(frame);
}
await Promise.all([hallReady, sparksReady, oxyReady, squareReady]);
layout(); frame();
new ResizeObserver(layout).observe(main);
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
