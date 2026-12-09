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
    if (/^(panel|emi_red_)/.test(n)) { o.visible = false; return; }
    o.material = MAT[n] || (n.startsWith('emi_cream') ? creamMat : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));
scene.add(new THREE.HemisphereLight(0x8a8580, 0x080606, 0.35));

// путь камеры: вдоль зала по +x, на z = LZ (перед постаментами, у стены — слева); остановки — по разделам
const LZ = 5, CAM_Y = 3.4;
const STOP_X = [-30, -6, 14, 34, 54, 74, 96];   // вход, команда, 2007, три текста «чем занимаемся», офис
const LAST = STOP_X.length - 1;
const AHEAD = 15;                  // на каком расстоянии впереди камеры стоит предмет остановки

// кремовые неоновые рамы-арки поперёк коридора — каждые 12 единиц: дают ощущение движения вперёд
const ARCH = { z0: -5.6, z1: 19, h: 9.2, t: 0.09 };
for (let x = -14; x <= 118; x += 12) {
  const g = new THREE.Group(); g.position.x = x;
  const w = ARCH.z1 - ARCH.z0, zc = (ARCH.z0 + ARCH.z1) / 2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(ARCH.t, ARCH.t, w), creamMat); top.position.set(0, ARCH.h, zc); g.add(top);
  const right = new THREE.Mesh(new THREE.BoxGeometry(ARCH.t, ARCH.h, ARCH.t), creamMat); right.position.set(0, ARCH.h / 2, ARCH.z1); g.add(right);
  const floorLine = new THREE.Mesh(new THREE.BoxGeometry(ARCH.t, 0.02, w), neonMat); floorLine.position.set(0, 0.02, zc); g.add(floorLine);   // красная черта на полу под аркой
  scene.add(g); }

// искры
const sparkMat = new THREE.MeshStandardMaterial({ color: 0xf40709, emissive: 0x7a0002, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
const at = (i, dz, y) => new THREE.Vector3(STOP_X[i] + AHEAD, y + (MOBILE ? 2.4 : 0), LZ + dz);   // на телефоне текст внизу — предметы выше
// предметы — правее линии взгляда (z больше), чтобы не заходить под текст слева
const DZ = MOBILE ? 2.4 : 7.5;
const star = new THREE.Group(); star.position.copy(at(0, DZ, 4)); scene.add(star);
const starF = new THREE.Group(); starF.position.copy(at(LAST, DZ + 2, 4.6)).add(new THREE.Vector3(7, MOBILE ? 3 : 0, 0)); scene.add(starF);   // подальше: целиком в кадре
const starLight = new THREE.PointLight(0xf40709, 30, 16, 1.6); starLight.position.copy(at(0, DZ, 2.4)).add(new THREE.Vector3(-3, 0, 0)); scene.add(starLight);
const finLight = new THREE.PointLight(0xf40709, 50, 24, 1.4); finLight.position.copy(starF.position).add(new THREE.Vector3(-6, -3, -3)); scene.add(finLight);
const TC = at(1, MOBILE ? 2.4 : 6.8, 4.6);   // центр роя команды
const teamLight = new THREE.PointLight(0xf40709, 60, 26, 1.5); teamLight.position.copy(TC).add(new THREE.Vector3(-5, 0, 0)); scene.add(teamLight);
let swarm = null; const sw = [], midStars = [];
const sparksReady = new Promise(res => new SVGLoader().load('assets/iskra.svg', d => {
  const g = new THREE.ExtrudeGeometry(d.paths.flatMap(p => SVGLoader.createShapes(p)), { depth: 30, bevelEnabled: true, bevelThickness: 6, bevelSize: 4, bevelSegments: 3, curveSegments: 10 }); g.center();
  // искры смотрят навстречу камере (камера смотрит вдоль +x)
  const face = m => { m.rotation.set(Math.PI, -Math.PI / 2, 0); return m; };
  const a = face(new THREE.Mesh(g, sparkMat)); a.scale.setScalar(0.016); star.add(a);
  const f = face(new THREE.Mesh(g, sparkMat)); f.scale.setScalar(0.024); starF.add(f);
  // на остановках с текстом (2007 и три абзаца) — по одной искре справа, чтобы кадр не был пустым
  for (let i = 2; i < LAST; i++) { const s = new THREE.Group(); s.position.copy(at(i, DZ, 4.4)); s.userData.ph = i * 1.7;
    const m = face(new THREE.Mesh(g, sparkMat)); m.scale.setScalar(0.011); s.add(m); scene.add(s); midStars.push(s);
    const l = new THREE.PointLight(0xf40709, 18, 12, 1.6); l.position.copy(s.position).add(new THREE.Vector3(-3, -1, 0)); scene.add(l); }
  // 46 искр — объёмным облаком поперёк коридора; у каждой своя фаза вращения и покачивания
  const sg = g.clone(); sg.rotateX(Math.PI); sg.rotateY(-Math.PI / 2); sg.scale(0.0062, 0.0062, 0.0062);
  swarm = new THREE.InstancedMesh(sg, sparkMat, TEAM); scene.add(swarm);
  const rnd = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(7);
  for (let i = 0; i < TEAM; i++) { const u = (i + 0.5) / TEAM, ang = i * 2.39996, r = Math.sqrt(u);   // спираль Ферма: ровное облако без кучек
    sw.push({ p: new THREE.Vector3(TC.x + (rnd() - 0.5) * 9, TC.y + Math.sin(ang) * r * 3.2, TC.z + Math.cos(ang) * r * 4.2), ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6, s: 0.8 + rnd() * 0.5 }); }
  res(); }));

// ---------- камера по скроллу: только вперёд по коридору ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// десктоп: взгляд чуть вправо — текст слева, предметы справа; мобилка: взгляд прямо и чуть вверх — предметы над текстом
const stopCam = i => { const x = STOP_X[i], m = isM();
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

const clock = new THREE.Clock(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1), P = V(0, 0, 0);
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  target();
  if (first) { camP.copy(tP); camL.copy(tL); first = false; }
  const k = 1 - Math.pow(0.0015, dt); camP.lerp(tP, k); camL.lerp(tL, k);
  camera.position.copy(camP).add(V(0, -mouse.y * 0.4, mouse.x * 0.8)); camera.lookAt(camL);
  if (!RM) { star.rotation.x = t * 0.35; star.position.y = 4 + (MOBILE ? 2.4 : 0) + Math.sin(t * 0.8) * 0.15; starF.rotation.x = Math.sin(t * 0.4) * 0.6;
    for (const s of midStars) { s.rotation.x = t * 0.3 + s.userData.ph; s.position.y = 4.4 + (MOBILE ? 2.4 : 0) + Math.sin(t * 0.7 + s.userData.ph) * 0.2; } }
  if (swarm) { for (let i = 0; i < TEAM; i++) { const s = sw[i], w = RM ? 0 : t;
      P.copy(s.p); P.y += Math.sin(w * s.sp + s.ph) * 0.22; E.set(w * s.sp + s.ph, 0, Math.sin(w * 0.5 + s.ph) * 0.2); Q.setFromEuler(E); S.setScalar(s.s);
      swarm.setMatrixAt(i, M4.compose(P, Q, S)); }
    swarm.instanceMatrix.needsUpdate = true; }
  starLight.intensity = 26 + Math.sin(t * 2) * 6; finLight.intensity = 50 + Math.sin(t * 1.6) * 12; teamLight.intensity = 55 + Math.sin(t * 1.3) * 10;
  composer.render(); requestAnimationFrame(frame);
}
await Promise.all([hallReady, sparksReady]);
layout(); frame();
new ResizeObserver(layout).observe(main);
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
