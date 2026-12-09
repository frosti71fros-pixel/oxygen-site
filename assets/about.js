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
if (window.__pl) { window.__pl.t = 15; THREE.DefaultLoadingManager.onProgress = (u, a, b) => { window.__pl.t = Math.max(window.__pl.t, 15 + 80 * a / b); }; }

const MOBILE = matchMedia('(max-width: 760px)').matches;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isM = () => matchMedia('(max-width: 760px)').matches;
const TEAM = 46;

// ---------- HTML ----------
const main = document.getElementById('main'), secs = [...main.querySelectorAll('.stop')];
const go = document.querySelector('.go'); const goTick = () => go.classList.toggle('off', scrollY > 40); addEventListener('scroll', goTick, { passive: true }); goTick();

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

const hallReady = new Promise(res => new GLTFLoader().load('assets/awards/hall.glb', g => {
  const lm = n => { const t = tl.load(`assets/awards/${n}.jpg`); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; return t; };
  const tile = conc.clone(); tile.flipY = false;
  const base = (c, n) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...c), map: tile, lightMap: lm(n), lightMapIntensity: 2 * Math.PI });
  const MAT = { floor: base([0.24, 0.23, 0.22], 'lm-floor'), wall: base([0.18, 0.17, 0.165], 'lm-wall'), props: base([0.72, 0.68, 0.64], 'lm-props') };
  g.scene.traverse(o => { if (!o.isMesh) return; const n = o.name;
    if (/^(panel|emi_red_|props)/.test(n)) { o.visible = false; return; }   // постаменты наград здесь не нужны
    o.material = MAT[n] || (n.startsWith('emi_cream') ? creamMat : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));
scene.add(new THREE.HemisphereLight(0x8a8580, 0x080606, 0.35));

// путь камеры: вдоль зала по +x, на z = LZ (перед постаментами, у стены — слева); остановки — по разделам
const LZ = 5, CAM_Y = 3.4;
const STOP_X = [-30, -6, 14, 34, 54, 74, 106];   // вход, команда, 2007, три текста «чем занимаемся», офис
const LAST = STOP_X.length - 1;
const AHEAD = 15;                  // на каком расстоянии впереди камеры стоит предмет остановки

// кремовые неоновые рамы-арки поперёк коридора — каждые 12 единиц: дают ощущение движения вперёд
const ARCH = { z0: -5.6, z1: 19, h: 9.2, t: 0.09 };
for (let x = -14; x <= 106; x += 12) {   // последняя арка — выход из коридора на площадь
  const g = new THREE.Group(); g.position.x = x;
  const w = ARCH.z1 - ARCH.z0, zc = (ARCH.z0 + ARCH.z1) / 2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(ARCH.t, ARCH.t, w), creamMat); top.position.set(0, ARCH.h, zc); g.add(top);
  const right = new THREE.Mesh(new THREE.BoxGeometry(ARCH.t, ARCH.h, ARCH.t), creamMat); right.position.set(0, ARCH.h / 2, ARCH.z1); g.add(right);
  scene.add(g); }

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

// галерея: чёрные статуи вдоль коридора — справа у края и слева у стены, лицом к проходу
for (let x = -22, k = 0; x <= 112; x += 12, k++) {
  for (const [z, ry] of [[17.5, Math.PI], [-4.6, 0]]) { if (z > 0 && x + 6 > -2 && x + 6 < 22) continue;   // у фигур команды — без статуй, не толпиться
    const s = STATUE((k + (z > 0 ? 1 : 0)) % 3); s.position.set(x + 6, 0, z); s.rotation.y = ry + (z > 0 ? 0.35 : -0.35); s.scale.setScalar(1.15); scene.add(s); } }
const galLight = new THREE.HemisphereLight(0xffe2d0, 0x200404, 0.25); scene.add(galLight);

// ---------- финал: коридор выводит на Дворцовую площадь ----------
// Александровская колонна (вместо ангела наверху — наша искра) и фасад Зимнего дворца: два яруса колонн, тёплые окна, статуи и вазы по кромке крыши
const COL = new THREE.Vector3(140, 0, MOBILE ? 7.5 : 26);   // на десктопе — справа от текста
const square = new THREE.Group(); scene.add(square);
{ const pave = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.MeshPhysicalMaterial({ color: 0x070606, roughness: 0.35, metalness: 0.2, clearcoat: 0.6 }));
  pave.rotation.x = -Math.PI / 2; pave.position.set(215, -0.01, 10); square.add(pave);   // мостовая за пределами зала
  const st = (w, h, d, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), black); m.position.set(COL.x, y, COL.z); square.add(m); return m; };
  st(6.4, 0.5, 6.4, 0.25); st(5.4, 0.5, 5.4, 0.75); st(3.8, 4.6, 3.8, 3.3); st(4.3, 0.45, 4.3, 5.8);   // ступени, пьедестал, карниз
  const shaft = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.05, 0], [1.02, 6], [0.92, 13], [0.82, 16.5], [0, 16.5]].map(([r, y]) => new THREE.Vector2(r, y)), 32), black);
  shaft.position.set(COL.x, 6, COL.z); square.add(shaft);
  st(2.4, 0.5, 2.4, 22.75); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 1.4, 24), black); top.position.set(COL.x, 23.7, COL.z); square.add(top);
  // фасад дворца: смотрит навстречу камере (на −x)
  const FX0 = 170, W = 110, H = 18, zc = 8;
  const body = new THREE.Mesh(new THREE.BoxGeometry(8, H, W), black); body.position.set(FX0 + 4, H / 2, zc); square.add(body);
  const ledge = (y, h = 0.5, d = 1.2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(d, h, W), black); m.position.set(FX0 - d / 2 + 0.2, y, zc); square.add(m); };
  ledge(0.6, 1.2, 1.6); ledge(8.6, 0.6, 1.4); ledge(H, 0.8, 1.6); ledge(H + 0.9, 0.3, 1.2);
  const colG = new THREE.CylinderGeometry(0.32, 0.36, 7.4, 16), winG = new THREE.PlaneGeometry(1.5, 3.2);
  const nCol = 34, step = W / nCol, cols = new THREE.InstancedMesh(colG, black, nCol * 2 * 2), wins = new THREE.InstancedMesh(winG, winMat, nCol * 2);
  const M = new THREE.Matrix4(), R = new THREE.Matrix4().makeRotationY(-Math.PI / 2); let ci = 0, wi = 0;
  for (let i = 0; i < nCol; i++) { const z = zc - W / 2 + step * (i + 0.5);
    for (const y of [4.6, 12.9]) { for (const dz of [-0.55, 0.55]) cols.setMatrixAt(ci++, M.makeTranslation(FX0 - 0.6, y, z + dz)); }   // парные колонны в два яруса
    if (i < nCol - 1) for (const y of [4.4, 12.8]) { M.makeTranslation(FX0 - 0.02, y, z + step / 2).multiply(R); wins.setMatrixAt(wi++, M); } }
  cols.count = ci; wins.count = wi; square.add(cols, wins);
  for (let i = 0; i <= 26; i++) { const z = zc - W / 2 + 2 + i * ((W - 4) / 26);   // кромка крыши: статуи через вазу
    const o = i % 2 ? VASE() : STATUE(i % 3); o.scale.setScalar(i % 2 ? 1.3 : 0.62); o.position.set(FX0 + 0.2, H + 1.05, z); o.rotation.y = -Math.PI / 2; square.add(o); }
  // свет площади: тёплая заливка фасада и красный контровой у колонны
  const wash = new THREE.SpotLight(0xffd8c0, 4000, 120, 0.7, 0.6, 1.3); wash.position.set(132, 30, 6); wash.target.position.set(FX0, 8, zc); square.add(wash, wash.target);
  const colRim = new THREE.PointLight(0xf40709, 160, 40, 1.4); colRim.position.set(COL.x + 6, 14, COL.z - 6); square.add(colRim); }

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
  res(); }));

// команда: 46 чёрных фигур клином на полу коридора, лицом к камере; за ними — красный контровой свет
{ const rnd = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(7), CZ = MOBILE ? 8.5 : 13;
  const rows = [3, 5, 7, 9, 11, 11];   // = 46
  let n = 0; rows.forEach((cnt, r) => { for (let j = 0; j < cnt; j++) {
    const f = STATUE(n % 3); f.scale.setScalar(0.62 + rnd() * 0.06);
    f.position.set(TC.x + r * 1.7, 0, CZ + (j - (cnt - 1) / 2) * (MOBILE ? 0.85 : 1.0) + (r % 2) * 0.3);
    f.rotation.y = -Math.PI / 2 + (rnd() - 0.5) * 0.5; scene.add(f); team.push(f); n++; } });
  const back = new THREE.PointLight(0xf40709, 220, 30, 1.3); back.position.set(TC.x + 14, 4, CZ); scene.add(back);
  const key = new THREE.SpotLight(0xffe2d0, 400, 40, 0.5, 0.7, 1.4); key.position.set(TC.x - 10, 12, CZ - 4); key.target.position.set(TC.x + 4, 1, CZ); scene.add(key, key.target); }

// ---------- камера по скроллу: только вперёд по коридору ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// десктоп: взгляд чуть вправо — текст слева, предметы справа; мобилка: взгляд прямо и чуть вверх — предметы над текстом
const stopCam = i => { const x = STOP_X[i], m = isM();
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
const OXY = (() => {
  const suit = new THREE.MeshStandardMaterial({ color: 0x1c1818, roughness: 0.88, metalness: 0 });
  const knit = new THREE.MeshStandardMaterial({ color: 0x15151d, roughness: 0.95 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xcfcac4, metalness: 1, roughness: 0.25 });
  const M = (g, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
  const man = new THREE.Group();                                  // в метрах; лицом к +z
  // ноги: широкие укороченные брюки и кеды
  for (const s of [-1, 1]) {
    man.add(M(new THREE.CylinderGeometry(0.115, 0.125, 0.86, 16), suit, s * 0.12, 0.55, 0));
    man.add(M(new THREE.CapsuleGeometry(0.07, 0.2, 4, 10), black, s * 0.12, 0.07, 0.05, 1.25, 1, 1).rotateX(Math.PI / 2));
    man.add(M(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10), knit, s * 0.12, 0.12, 0)); }
  // пиджак: корпус, полы, плечи; водолазка в вырезе
  man.add(M(new THREE.CapsuleGeometry(0.25, 0.42, 6, 18), suit, 0, 1.26, 0, 1.08, 1, 0.66));
  man.add(M(new THREE.CylinderGeometry(0.27, 0.29, 0.2, 18), suit, 0, 0.95, 0, 1, 1, 0.68));
  const vee = new THREE.Shape(); vee.moveTo(-0.11, 0.24); vee.lineTo(0.11, 0.24); vee.lineTo(0, -0.12); vee.closePath();
  man.add(M(new THREE.ShapeGeometry(vee), knit, 0, 1.36, 0.168));
  man.add(M(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 16), knit, 0, 1.62, 0));
  const pend = M(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 16), silver, 0, 1.38, 0.172); pend.rotation.x = Math.PI / 2; man.add(pend);
  // шлем: глянцевая сфера, визор чуть темнее, наушники-диски, красное свечение за визором
  const helmet = new THREE.Group(); helmet.position.set(0, 1.83, 0); man.add(helmet);
  helmet.add(M(new THREE.SphereGeometry(0.17, 32, 24), black, 0, 0, 0, 1, 1.12, 1.06));
  for (const s of [-1, 1]) { const d = M(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 24), black, s * 0.165, -0.01, 0); d.rotation.z = Math.PI / 2; helmet.add(d); }
  const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: 0xff2a1a }));
  eye.scale.setScalar(0.2); eye.position.set(0, 0.0, 0.185); helmet.add(eye);
  // наплечник на правом плече
  man.add(M(new THREE.SphereGeometry(0.12, 24, 16), black, -0.29, 1.53, 0, 1.05, 0.62, 1.1));
  // руки: плечо → локоть → кисть; правая (−x) щёлкает
  const arm = s => { const sh = new THREE.Group(); sh.position.set(s * 0.29, 1.5, 0); man.add(sh);
    sh.add(M(new THREE.CapsuleGeometry(0.07, 0.24, 4, 12), suit, 0, -0.17, 0));
    const el = new THREE.Group(); el.position.set(0, -0.33, 0); sh.add(el);
    el.add(M(new THREE.CapsuleGeometry(0.062, 0.22, 4, 12), suit, 0, -0.15, 0));
    const wr = new THREE.Group(); wr.position.set(0, -0.31, 0); el.add(wr);
    wr.add(M(new THREE.CapsuleGeometry(0.045, 0.07, 4, 10), black, 0, -0.06, 0, 1.1, 1, 0.7));   // ладонь
    const th = M(new THREE.CapsuleGeometry(0.016, 0.05, 3, 8), black, s * -0.04, -0.05, 0.03); th.rotation.z = s * 0.6; wr.add(th);   // большой палец
    const fi = M(new THREE.CapsuleGeometry(0.015, 0.06, 3, 8), black, 0, -0.14, 0.01); wr.add(fi);   // средний палец
    return { sh, el, wr, th, fi }; };
  const R = arm(-1), L = arm(1); L.sh.rotation.z = 0.06; R.sh.rotation.z = -0.06;
  return { man, R, helmet, eye }; })();
const oxyPos = MOBILE ? new THREE.Vector3(STOP_X[0] + 11, 0, LZ + 2.6) : new THREE.Vector3(STOP_X[0] + 13, 0, LZ + 6.2);
OXY.man.scale.setScalar(2.35); OXY.man.position.copy(oxyPos); OXY.man.rotation.y = -Math.PI / 2 - 0.35; scene.add(OXY.man);   // лицом к камере, чуть вполоборота
const oxyKey = new THREE.SpotLight(0xffe6d6, 260, 30, 0.45, 0.6, 1.3); oxyKey.position.set(oxyPos.x - 9, 9, oxyPos.z - 5); oxyKey.target.position.set(oxyPos.x, 2.4, oxyPos.z); scene.add(oxyKey, oxyKey.target);
const oxyRim = new THREE.PointLight(0xf40709, 90, 14, 1.4); oxyRim.position.set(oxyPos.x + 3, 4.5, oxyPos.z + 2.5); scene.add(oxyRim);
const flash = new THREE.PointLight(0xff3a1a, 0, 12, 1.5); scene.add(flash);
const flashSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); flashSpr.scale.setScalar(0); scene.add(flashSpr);
let snapT = -1;   // время начала щелчка (−1 — ещё не щёлкнул)
const STAR_HOME = () => V(oxyPos.x + 0.6, (MOBILE ? 6.4 : 5.6), oxyPos.z + (MOBILE ? 0 : 2.6));
const tipW = new THREE.Vector3();
const oxyAnim = t => {
  if (snapT < 0 && scrollY > 4) snapT = t;
  const u = snapT < 0 ? 0 : t - snapT, R = OXY.R, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  // 0–0.55 c: поднять руку; 0.62 c — щелчок (палец резко вниз); после 1.6 c рука плавно опускается наполовину
  const up = ease(u / 0.55) * (1 - 0.45 * ease((u - 1.6) / 0.8));
  R.sh.rotation.x = -1.05 * up; R.sh.rotation.z = -0.06 - 0.25 * up; R.el.rotation.x = -1.25 * up; R.wr.rotation.z = 0.25 * up;
  const sn = u > 0.6 && u < 0.72 ? 1 : 0; R.fi.rotation.x = sn ? 1.1 : 0.2 * up; R.th.position.y = -0.05 - (sn ? 0.03 : 0);
  OXY.helmet.rotation.y = Math.sin(t * 0.5) * 0.12 + (up * 0.25); OXY.helmet.rotation.x = Math.sin(t * 0.7) * 0.03 - up * 0.12;
  OXY.eye.material.opacity = 0.75 + Math.sin(t * 2.2) * 0.2 + (u > 0.6 && u < 1 ? 0.4 : 0);
  // искра: рождается у кончиков пальцев в момент щелчка, растёт и взлетает к своему месту
  R.fi.getWorldPosition(tipW);
  const b = ease((u - 0.62) / 0.9);
  if (u < 0.62) { star.scale.setScalar(0.0001); star.position.copy(tipW); }
  else { star.scale.setScalar(Math.max(0.0001, b)); star.position.lerpVectors(tipW, STAR_HOME(), b); star.position.y += b >= 1 ? Math.sin(t * 0.8) * 0.15 : 0; }
  const f = u > 0.6 ? Math.max(0, 1 - (u - 0.6) / 0.5) : 0;   // вспышка щелчка
  flash.position.copy(tipW); flash.intensity = 120 * f; flashSpr.position.copy(tipW); flashSpr.scale.setScalar(2.6 * f);
  starLight.position.copy(star.position).add(V(1.5, 0.5, 2.5)); starLight.intensity = (12 + Math.sin(t * 2) * 3) * b; };   // свет искры — сзади-сбоку, фигуру не заливает

// красный огонёк: катится по полу впереди камеры и ведёт по коридору до площади; за ним — гаснущий шлейф, под ним — пятно света на полу
const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), neonMat); scene.add(orb);
const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
pool.rotation.x = -Math.PI / 2; scene.add(pool);
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.scale.setScalar(1.6); scene.add(halo);
const trailMat = new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(3), toneMapped: false, fog: false });
const TRAIL = 120, trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), trailMat, TRAIL); trail.frustumCulled = false; scene.add(trail);
const pts = []; const OP = V(0, 0, 0), M5 = new THREE.Matrix4();
const ember = (dt, t) => {
  const lead = isM() ? 12 : 15;   // насколько огонёк впереди камеры
  OP.set(Math.min(camP.x + lead, COL.x - 3), 0.2, (isM() ? 3 : LZ + 2.2) + Math.sin(camP.x * 0.35) * 0.5);
  orb.position.copy(OP); orb.position.y = 0.2 + Math.abs(Math.sin(t * 3)) * 0.05;
  pool.position.set(OP.x, 0.02, OP.z); halo.position.copy(orb.position);
  const s = 1 + Math.sin(t * 6) * 0.08; halo.scale.setScalar(1.5 * s); pool.scale.setScalar(s);
  if (!pts.length || pts[0].distanceTo(OP) > 0.1) { pts.unshift(OP.clone()); if (pts.length > TRAIL) pts.pop(); }
  for (let i = 0; i < TRAIL; i++) { const p = pts[i]; const k = p ? 1 - i / TRAIL : 0;
    trail.setMatrixAt(i, p ? M5.compose(V(p.x, 0.05, p.z), Q.identity(), S.set(k * 1.2 + 0.001, k * 0.5 + 0.001, k * 1.2 + 0.001)) : M5.makeScale(0, 0, 0)); }
  trail.instanceMatrix.needsUpdate = true; };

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
  oxyAnim(t); ember(dt, t);
  finLight.intensity = 50 + Math.sin(t * 1.6) * 12;
  composer.render(); requestAnimationFrame(frame);
}
await Promise.all([hallReady, sparksReady]);
layout(); frame();
new ResizeObserver(layout).observe(main);
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
