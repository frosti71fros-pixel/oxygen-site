// О нас: тот же запечённый бетонный зал, что у наград (assets/awards/hall.glb), без медалей.
// Камера едет по скроллу: вход с искрой → рой из 46 искр (команда) → «2007» светится на стене → большая искра в неоновом кольце (офис).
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
const dots = [...document.querySelectorAll('.prog a')];
const go = document.querySelector('.go'); const goTick = () => go.classList.toggle('off', scrollY > 40); addEventListener('scroll', goTick, { passive: true }); goTick();

// ---------- сцена ----------
const canvas = document.getElementById('hall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020202); scene.fog = new THREE.FogExp2(0x020202, MOBILE ? 0.03 : 0.034);
const camera = new THREE.PerspectiveCamera(MOBILE ? 52 : 38, innerWidth / innerHeight, 0.1, 300);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.62, 0.55, 0.82));
composer.addPass(new OutputPass());

const tl = new THREE.TextureLoader();
const conc = tl.load('assets/concrete/albedo.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; });
const RED = new THREE.Color(0xf40709);
const neonMat = new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(4), toneMapped: false });
const SP = 12, px = i => i * SP, SX = px(-1) - 5, RX = 85, FX = 122;   // координаты зала — как в awards.js / bake-awards.py

const hallReady = new Promise(res => new GLTFLoader().load('assets/awards/hall.glb', g => {
  const lm = n => { const t = tl.load(`assets/awards/${n}.jpg`); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; return t; };
  const tile = conc.clone(); tile.flipY = false;
  const base = (c, n) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...c), map: tile, lightMap: lm(n), lightMapIntensity: 2 * Math.PI });
  const MAT = { floor: base([0.24, 0.23, 0.22], 'lm-floor'), wall: base([0.18, 0.17, 0.165], 'lm-wall'), props: base([0.72, 0.68, 0.64], 'lm-props') };
  const cream = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe9da).multiplyScalar(2.2), toneMapped: false });
  g.scene.traverse(o => { if (!o.isMesh) return; const n = o.name;
    if (/^(panel|emi_red_)/.test(n)) { o.visible = false; return; }
    o.material = MAT[n] || (n.startsWith('emi_red') ? neonMat : n.startsWith('emi_cream') ? cream : new THREE.MeshBasicMaterial({ color: 0x111111 })); });
  scene.add(g.scene); res(); }));
scene.add(new THREE.HemisphereLight(0x8a8580, 0x080606, 0.35));

// искры: у входа, рой команды (46 штук) и большая в кольце финала
const sparkMat = new THREE.MeshStandardMaterial({ color: 0xf40709, emissive: 0x7a0002, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
const star = new THREE.Group(); star.position.set(SX, 4.4, -2.5); scene.add(star);
const starF = new THREE.Group(); starF.position.set(FX, 7.2, -4.6); scene.add(starF);
const starLight = new THREE.PointLight(0xf40709, 30, 16, 1.6); starLight.position.set(SX, 3, 1.5); scene.add(starLight);
const finLight = new THREE.PointLight(0xf40709, 40, 22, 1.4); finLight.position.set(FX + 3, 2.5, -1.5); scene.add(finLight);
const TX = px(2.5);   // центр роя — над постаментами
const teamLight = new THREE.PointLight(0xf40709, 60, 26, 1.5); teamLight.position.set(TX, 5, 3); scene.add(teamLight);
let swarm = null; const sw = [];
const sparksReady = new Promise(res => new SVGLoader().load('assets/iskra.svg', d => {
  const g = new THREE.ExtrudeGeometry(d.paths.flatMap(p => SVGLoader.createShapes(p)), { depth: 30, bevelEnabled: true, bevelThickness: 6, bevelSize: 4, bevelSegments: 3, curveSegments: 10 }); g.center();
  const a = new THREE.Mesh(g, sparkMat); a.scale.setScalar(0.016); a.rotation.x = Math.PI; star.add(a);
  const f = new THREE.Mesh(g, sparkMat); f.scale.setScalar(0.03); f.rotation.x = Math.PI; starF.add(f);
  // 46 искр — облаком над постаментами; у каждой своя фаза вращения и покачивания
  const sg = g.clone(); sg.rotateX(Math.PI); sg.scale(0.0062, 0.0062, 0.0062);
  swarm = new THREE.InstancedMesh(sg, sparkMat, TEAM); scene.add(swarm);
  const rnd = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(7);
  for (let i = 0; i < TEAM; i++) { const u = i / TEAM, ang = i * 2.39996, r = 2.2 + 6.2 * Math.sqrt(u);   // спираль Ферма: ровное облако без кучек
    sw.push({ p: new THREE.Vector3(TX + Math.cos(ang) * r * 1.5, 4.6 + Math.sin(ang) * r * 0.42 + (rnd() - 0.5) * 0.8, -1.2 + (rnd() - 0.5) * 3.2), ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6, s: 0.8 + rnd() * 0.5 }); }
  res(); }));

// таймлайн «2007 — 2026» светится кремовым на стене рейтингов; между годами — красная неоновая черта
await document.fonts.load('540 300px TT').catch(() => {});
const yearTex = (() => { const c = document.createElement('canvas'); c.width = 2048; c.height = 768; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = '540 300px TT, sans-serif'; x.textBaseline = 'middle';
  x.textAlign = 'left'; x.fillText('2007', 40, 400); x.textAlign = 'right'; x.fillText('2026', 2008, 400);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const year = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshBasicMaterial({ map: yearTex, color: new THREE.Color(0xffe9da).multiplyScalar(1.6), transparent: true, toneMapped: false, depthWrite: false }));
year.position.set(RX + 2, 4.8, -5.9); scene.add(year);
const yearRed = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.05), neonMat); yearRed.position.set(RX + 2, 4.8, -5.88); scene.add(yearRed);

// ---------- камера по скроллу ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const stopCam = i => { const m = isM();   // 0 — вход, 1 — команда, 2 — 2007, 3 — офис
  if (i === 0) return m ? [V(SX, 2.4, 24), V(SX, -0.6, 0)] : [V(SX - 5, 5.2, 20), V(SX - 5.5, 4.8, 0)];   // искра — справа, текст — слева
  if (i === 1) return m ? [V(TX, 9.5, 30), V(TX, 2.6, 0)] : [V(TX - 7, 5.4, 19), V(TX - 8, 4.6, 0)];
  if (i === 2) return m ? [V(RX + 2, 8, 30), V(RX + 2, 2.4, -6)] : [V(RX - 3.5, 4.6, 20), V(RX - 4, 4.6, -6)];   // таймлайн — в правой части кадра, не под текстом
  return m ? [V(FX, 9, 30), V(FX, 4.4, -6)] : [V(FX - 5, 6.6, 30), V(FX - 5.5, 6.4, -6)]; };   // искра в кольце — справа целиком
let cams = [];
const layout = () => { cams = secs.map((s, k) => ({ y: s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, c: stopCam(k) })); };
const camP = V(0, 0, 0), camL = V(0, 0, 0), tP = V(0, 0, 0), tL = V(0, 0, 0);
const target = () => { const y = scrollY; let k = 0; while (k < cams.length - 2 && y > cams[k + 1].y) k++;
  const a = cams[k], b = cams[k + 1] || a, f = b === a ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))), e = f * f * (3 - 2 * f);
  tP.lerpVectors(a.c[0], b.c[0], e); tL.lerpVectors(a.c[1], b.c[1], e);
  const cur = Math.round(k + e); secs.forEach((s, j) => s.classList.toggle('in', j === cur)); dots.forEach((d, j) => d.classList.toggle('on', j === cur)); };
const mouse = { x: 0, y: 0 }; addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = isM() ? 52 : 38; camera.updateProjectionMatrix(); layout(); });

const clock = new THREE.Clock(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1), P = V(0, 0, 0);
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  target();
  if (first) { camP.copy(tP); camL.copy(tL); first = false; }
  const k = 1 - Math.pow(0.0015, dt); camP.lerp(tP, k); camL.lerp(tL, k);
  camera.position.copy(camP).add(V(mouse.x * 0.8, -mouse.y * 0.4, 0)); camera.lookAt(camL);
  if (!RM) { star.rotation.y = t * 0.35; star.position.y = 4.4 + Math.sin(t * 0.8) * 0.15; starF.rotation.y = Math.sin(t * 0.4) * 0.6; }
  if (swarm) { for (let i = 0; i < TEAM; i++) { const s = sw[i], w = RM ? 0 : t;
      P.copy(s.p); P.y += Math.sin(w * s.sp + s.ph) * 0.22; E.set(0, w * s.sp + s.ph, Math.sin(w * 0.5 + s.ph) * 0.2); Q.setFromEuler(E); S.setScalar(s.s);
      swarm.setMatrixAt(i, M4.compose(P, Q, S)); }
    swarm.instanceMatrix.needsUpdate = true; }
  starLight.intensity = 26 + Math.sin(t * 2) * 6; finLight.intensity = 55 + Math.sin(t * 1.6) * 12; teamLight.intensity = 55 + Math.sin(t * 1.3) * 10;
  composer.render(); requestAnimationFrame(frame);
}
await Promise.all([hallReady, sparksReady]);
layout(); frame();
new ResizeObserver(layout).observe(main);
if (window.__pl) window.__pl.done(); else document.getElementById('loader')?.classList.add('done');
