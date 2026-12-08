// Мега-FPS: паркур по мегаструктуре OXYGEN. Склейка: рендер, мир, игрок, искры, чекпоинты, таймер, HUD, сочность.
import * as THREE from 'three';
import { loadWorld, updateAtmosphere, areaAt, AREAS, LOW } from './world.js';
import { Player, P } from './player.js';
import { initAudio, sfx, updateWind, setMuted, setListener } from './audio.js';
import { Bots, BOT, loadBotModel } from './bots.js';
import { Combat, W } from './combat.js';

const QS = new URLSearchParams(location.search);
const NOBOTS = QS.has('nobots');   // чистый паркур: без ботов и без оружия
const $ = id => document.getElementById(id);
const clamp01 = t => Math.min(1, Math.max(0, t));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function mulberry(a) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- рендер ----------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, QS.has('hq') ? 2 : 1.25);
renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020203);
const BASE_FOV = 86;
const camera = new THREE.PerspectiveCamera(BASE_FOV, innerWidth / innerHeight, 0.4, 4200);
scene.add(camera);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- загрузка ----------
import { U as WU } from './world.js';
const world = await loadWorld(scene, k => { if (window.__pl) window.__pl.t = Math.max(window.__pl.t, k * 95); });
const bvh = world.bvh; window.__WU = WU;
const player = new Player(bvh, camera);
if (!NOBOTS) await loadBotModel();
// свет только для ботов и оружия: мир запечён и на лампы не реагирует
scene.add(new THREE.HemisphereLight(0xe1d9cf, 0x1a0c0a, 1.6));
const sun = new THREE.DirectionalLight(0xfff0e0, 1.4); sun.position.set(0.4, 1, 0.3); scene.add(sun);
const ray = new THREE.Ray();
const castDown = (x, y, z) => { ray.set(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)); return bvh.raycastFirst(ray, THREE.DoubleSide); };
const castDist = (o, d, max) => { ray.set(o, d); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h ? h.distance : max * 2; };

// старт: терраса перед башней, взгляд вглубь мегаструктуры
const SPAWN = (() => { const h = castDown(92, 40, -150); return new THREE.Vector3(92, (h ? h.point.y : 0) + P.R + 0.2, -150); })();

// ---------- искры ----------
const SPARK_TEX = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,220,1)'); gr.addColorStop(0.12, 'rgba(255,120,80,0.95)'); gr.addColorStop(0.4, 'rgba(244,20,10,0.35)'); gr.addColorStop(1, 'rgba(244,7,9,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,220,200,0.9)';
  for (const [w, h] of [[3, 56], [56, 3]]) { g.beginPath(); g.ellipse(64, 64, w, h, 0, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const BEAM_TEX = (() => {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256; const g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 32, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx; g.fillRect(0, 0, 32, 256);
  g.globalCompositeOperation = 'destination-in'; const gy = g.createLinearGradient(0, 0, 0, 256); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gy; g.fillRect(0, 0, 32, 256); return new THREE.CanvasTexture(c);
})();
const DOT_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const sparkMat = new THREE.SpriteMaterial({ map: SPARK_TEX, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
const beamMat = new THREE.SpriteMaterial({ map: BEAM_TEX, color: 0xf40709, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.35, transparent: true });

const SPARK_PLAN = { hyp: 10, shaft: 5, asia: 8, ret: 9, ai: 8, sport: 6, fan: 4 };
function placeSparks(seed) {
  const rnd = mulberry(seed), out = [], dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map(a => new THREE.Vector3(...a));
  for (const A of AREAS) {
    const need = SPARK_PLAN[A.id] || 4; let got = 0;
    for (let tries = 0; tries < 6000 && got < need; tries++) {
      const x = -660 + rnd() * 1320, z = A.z1 + 25 + rnd() * (A.z0 - A.z1 - 50), y = LOW + 8 + rnd() * (A.ceil - LOW - 40);
      const h = castDown(x, y, z); if (!h || h.distance > 380) continue;
      if (!h.face || h.face.normal.y < 0.75) continue;   // пол, к которому подходишь сверху (нормаль наружу)
      const p = h.point.clone(); p.y += 8;
      if (h.point.y < LOW + 25 && rnd() > 0.3) continue;   // на общем полу — реже: искры зовут наверх
      if (p.distanceTo(SPAWN) < 60) continue;
      if (out.some(s => s.distanceTo(p) < (A.id === 'shaft' ? 45 : 90))) continue;
      if (dirs.some((d, i) => castDist(p, d, 30) < (i === 4 ? 20 : 8))) continue;   // не в стене и не под самым потолком
      out.push(p); got++;
    }
  }
  return out;
}
const sparkPos = placeSparks(+(QS.get('seed') || 2026));
const sparks = sparkPos.map((p, i) => {
  const s = new THREE.Sprite(sparkMat); s.position.copy(p); s.scale.setScalar(10); scene.add(s);
  const b = new THREE.Sprite(beamMat.clone()); b.position.copy(p).add(new THREE.Vector3(0, 55, 0)); b.scale.set(3.5, 110, 1); scene.add(b);
  return { p, s, b, got: false, ph: i * 1.7 };
});
const TOTAL = sparks.length;

// всплеск частиц при сборе
const BURST_N = 40, bursts = [];
function burst(p, color = 0xff5a3a, n = BURST_N, sp = 60, size = 1.1) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos.set([p.x, p.y, p.z], i * 3); vel.push(new THREE.Vector3().randomDirection().multiplyScalar(sp * (0.4 + Math.random()))); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: DOT_TEX, color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); bursts.push({ pts, vel, t: 0 });
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt; const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.vel.length; k++) { b.vel[k].y -= 40 * dt; b.vel[k].multiplyScalar(1 - 1.8 * dt); a.setXYZ(k, a.getX(k) + b.vel[k].x * dt, a.getY(k) + b.vel[k].y * dt, a.getZ(k) + b.vel[k].z * dt); }
    a.needsUpdate = true; b.pts.material.opacity = 1 - b.t / 0.9;
    if (b.t > 0.9) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
}

// ---------- трос ----------
const ropeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.025, 0.02).multiplyScalar(1.4), toneMapped: false });
const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.035, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), ropeMat);
rope.frustumCulled = false; rope.visible = false; scene.add(rope);
const ropeGhost = new THREE.Mesh(rope.geometry, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
ropeGhost.frustumCulled = false; ropeGhost.visible = false; scene.add(ropeGhost);
const hookDot = new THREE.Sprite(sparkMat); hookDot.scale.setScalar(6); hookDot.visible = false; scene.add(hookDot);
const ghost = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 };
const hand = new THREE.Vector3();
function placeRope(m, a, b, wob = 0) { const d = b.clone().sub(a), L = d.length(); m.position.copy(a); m.lookAt(b); m.scale.set(1 + wob, 1 + wob, L); }

// ---------- состояние забега ----------
const LS = 'megafps.best.v1';
const S = { started: false, running: false, done: false, t: 0, got: 0, best: +(localStorage.getItem(LS) || 0) || null,
  check: { p: SPAWN.clone(), yaw: 0, area: 0 }, areaMax: 0, paused: true, msgT: 0, fadeT: 0 };
const fmt = t => { if (t == null) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
function msg(text, sub = '') { $('msg').innerHTML = `<b>${text}</b>${sub ? `<span>${sub}</span>` : ''}`; $('msg').classList.add('on'); S.msgT = 2.2; }
function resetRun() {
  sparks.forEach(s => { s.got = false; s.s.visible = s.b.visible = true; });
  if (bots) bots.reset(); Object.assign(combat, { hp: W.HP, dead: false, kills: 0, deaths: 0, ammo: W.MAG, reloadT: 0, protect: W.PROTECT, dmgFlash: 0 });
  Object.assign(S, { running: false, done: false, t: 0, got: 0, areaMax: 0, check: { p: SPAWN.clone(), yaw: 0, area: 0 } });
  player.spawn(SPAWN, 0); $('finish').classList.remove('on'); updateHud(0);
}
function respawn(reason) {
  player.spawn(S.check.p, S.check.yaw); sfx.respawn(); S.fadeT = 0.5; shake.t = 0; if (reason) msg(reason, 'R — вернуться к чекпоинту');
  combat.protect = W.PROTECT; bots?.clearNear(S.check.p, 200);   // пара секунд защиты и никого вплотную у чекпоинта
}

// ---------- ввод ----------
const keys = player.keys;
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyE', 'KeyQ', 'KeyR', 'Backspace', 'KeyM', 'KeyF']);
const MOUSEHOOK = QS.has('mousehook');   // крюк на ЛКМ; тогда стрельба — на F
function setTrigger(on) { if (NOBOTS) return; combat.trigger = on; if (on && !S.running && !S.done) { S.running = true; S.started = true; } }
const locked = () => document.pointerLockElement === canvas;
addEventListener('keydown', e => {
  if (!locked()) return;
  if (GAME_KEYS.has(e.code) || e.ctrlKey) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (!S.running && !S.done && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE'].includes(e.code)) { S.running = true; S.started = true; }
  if (e.code === 'Space') player.pressJump();
  if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyQ') player.pressDash();
  if (e.code === 'KeyE') player.pressHook();
  if (e.code === 'KeyF' && MOUSEHOOK) setTrigger(true);
  if (e.code === 'KeyR' && !combat.dead) respawn();
  if (e.code === 'Backspace' || (e.code === 'Enter' && S.done)) resetRun();
  if (e.code === 'KeyM') { S.muted = !S.muted; setMuted(S.muted); msg(S.muted ? 'Звук выключен' : 'Звук включён'); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyE') player.releaseHook(); if (e.code === 'KeyF' && MOUSEHOOK) setTrigger(false); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; player.releaseHook(); setTrigger(false); });
const SENS = { v: +(localStorage.getItem('megafps.sens') || 1) };
addEventListener('mousemove', e => {
  if (!locked()) return; const k = 0.0021 * SENS.v;
  player.yaw -= e.movementX * k; player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch - e.movementY * k));
});
addEventListener('mousedown', e => { if (!locked()) return; if (e.button === 2) player.pressDash(); if (e.button === 0) { if (MOUSEHOOK) player.pressHook(); else setTrigger(true); } });
addEventListener('mouseup', e => { if (e.button === 0) { if (MOUSEHOOK) player.releaseHook(); else setTrigger(false); } });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!locked()) return; SENS.v = Math.max(0.3, Math.min(3, SENS.v * (e.deltaY > 0 ? 0.95 : 1.05))); localStorage.setItem('megafps.sens', SENS.v.toFixed(3)); msg(`Чувствительность ${SENS.v.toFixed(2)}`); });
// Ctrl+W в браузере закрывает вкладку. В полном экране Chrome отдаёт эти клавиши игре (Keyboard Lock), плюс страховка на выход.
addEventListener('beforeunload', e => { if (S.started && !S.done) { e.preventDefault(); e.returnValue = ''; } });
async function start() {
  initAudio();
  try { if (!document.fullscreenElement && !QS.has('nofs')) await document.documentElement.requestFullscreen(); } catch {}
  try { await navigator.keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight', 'Space', 'KeyE', 'KeyQ', 'KeyR']); } catch {}
  canvas.requestPointerLock();
}
$('play').addEventListener('click', start);
canvas.addEventListener('click', () => { if (!locked()) start(); });
document.addEventListener('pointerlockchange', () => { S.paused = !locked(); $('menu').classList.toggle('on', S.paused); if (S.paused) { for (const k in keys) keys[k] = false; player.releaseHook(); setTrigger(false); } });

// ---------- сочность камеры ----------
const shake = { t: 0 };   // «травма»: тряска = t², гаснет со временем
const cam = { fov: BASE_FOV, kick: 0, dip: 0, dipV: 0, roll: 0, bob: 0, bobPh: 0, recoil: 0 };
const _e = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
function handleEvents() {
  for (const ev of player.events) {
    if (ev === 'dash') { cam.kick = 20; shake.t = Math.min(1, shake.t + 0.35); flash('dash'); }
    else if (ev === 'dashDenied') pulse('dashI');
    else if (ev === 'hookHit') { shake.t = Math.min(1, shake.t + 0.22); cam.kick = Math.max(cam.kick, 6); }
    else if (ev === 'hookArrive') { cam.kick = Math.max(cam.kick, 8); }
    else if (ev === 'hookMiss') pulse('hookI');
    else if (ev.jump !== undefined) { if (ev.jump > 0) { cam.kick = Math.max(cam.kick, 3 + ev.jump * 3); shake.t = Math.min(1, shake.t + 0.08 * ev.jump); } pulse('j' + ev.jump); }
    else if (ev.land !== undefined) { cam.dipV -= 18 + ev.land * 70; shake.t = Math.min(1, shake.t + ev.land * 0.55); }
  }
  player.events.length = 0;
}
function flash(cls) { const v = $('vig'); v.classList.remove(cls); void v.offsetWidth; v.classList.add(cls); }
function pulse(id) { const el = $(id); if (!el) return; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

function updateCamera(dt, time) {
  const eye = player.eye(_e), sp = player.vel.length(), hs = player.hSpeed;
  cam.recoil = damp(cam.recoil, 0, 9, dt); cam.death = damp(cam.death || 0, combat.dead ? 1 : 0, combat.dead ? 3 : 20, dt);
  // FOV: спринт, скорость, кик от рывка/прыжка
  cam.kick = damp(cam.kick, 0, 7, dt);
  const fovT = BASE_FOV + (player.sprinting && player.grounded ? 6 : 0) + clamp01((sp - 70) / 200) * 16 + cam.kick;
  cam.fov = damp(cam.fov, fovT, 9, dt); camera.fov = cam.fov; camera.updateProjectionMatrix();
  // приседание на приземлении (пружина)
  cam.dipV += (-cam.dip * 160 - cam.dipV * 16) * dt; cam.dip += cam.dipV * dt; cam.dip = Math.max(-3.5, Math.min(1.5, cam.dip));
  // покачивание при беге
  if (player.grounded && hs > 5) { cam.bobPh += dt * hs * 0.16; cam.bob = damp(cam.bob, 1, 10, dt); } else cam.bob = damp(cam.bob, 0, 8, dt);
  const bobY = Math.abs(Math.sin(cam.bobPh)) * 0.45 * cam.bob * clamp01(hs / 60), bobX = Math.cos(cam.bobPh) * 0.25 * cam.bob * clamp01(hs / 60);
  // наклон от бокового движения
  _r.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const side = player.vel.dot(_r); cam.roll = damp(cam.roll, Math.max(-0.07, Math.min(0.07, -side / 260 * 0.05)), 8, dt);
  shake.t = Math.max(0, shake.t - dt * 1.6); const sh = shake.t * shake.t;
  const n1 = Math.sin(time * 37.1) + Math.sin(time * 23.7) * 0.5, n2 = Math.sin(time * 41.3 + 1) + Math.sin(time * 19.1) * 0.5, n3 = Math.sin(time * 29.9 + 2);
  camera.position.set(eye.x + _r.x * bobX, eye.y + cam.dip + bobY + n2 * sh * 0.6 - cam.death * 5, eye.z + _r.z * bobX);
  _eu.set(player.pitch + cam.recoil + n1 * sh * 0.025 - cam.death * 0.3, player.yaw + n2 * sh * 0.025, cam.roll + n3 * sh * 0.04 + cam.death * 0.45);
  camera.quaternion.setFromEuler(_eu);
  // рука для троса: справа снизу от взгляда
  hand.set(NOBOTS ? 1.6 : -1.6, -1.5, -2.2).applyQuaternion(camera.quaternion).add(camera.position);
}

// ---------- HUD ----------
const hud = { area: $('area'), timer: $('timer'), best: $('best'), sparks: $('sparks'), speed: $('speed'), dash: $('dashI'), hook: $('hookI'), cross: $('cross'), range: $('range'),
  j: [$('j0'), $('j1'), $('j2')], vig: $('vig'), fade: $('fade'), msg: $('msg') };
let lastArea = null;
function updateHud(dt) {
  const a = areaAt(player.pos.z);
  if (a !== lastArea) { hud.area.textContent = a.name; lastArea = a; }
  hud.timer.textContent = fmt(S.t); hud.best.textContent = 'рекорд ' + fmt(S.best);
  hud.sparks.textContent = `${S.got}/${TOTAL}`;
  hud.speed.textContent = Math.round(player.vel.length());
  hud.dash.style.setProperty('--k', (1 - player.dashCd / P.DASH_CD).toFixed(3)); hud.dash.classList.toggle('ready', player.dashCd <= 0);
  hud.j.forEach((el, i) => el.classList.toggle('used', i < player.jumpsUsed));
  const ht = player.hook?.attached ? null : player.hookTarget();
  hud.cross.classList.toggle('lock', !!ht || !!player.hook); hud.hook.classList.toggle('ready', !!ht); hud.hook.classList.toggle('on', !!player.hook?.attached);
  hud.range.textContent = ht ? Math.round(ht.distance) : player.hook?.attached ? '' : '';
  hud.vig.style.setProperty('--s', clamp01((player.vel.length() - 90) / 180).toFixed(3));
  if (S.msgT > 0) { S.msgT -= dt; if (S.msgT <= 0) hud.msg.classList.remove('on'); }
  if (S.fadeT > 0) S.fadeT -= dt; hud.fade.style.opacity = clamp01(S.fadeT / 0.5).toFixed(3);
}

// ---------- игра: искры, чекпоинты, падения ----------
function updateGame(dt, time) {
  if (S.running && !S.done) S.t += dt;
  const c = _e.copy(player.pos); c.y += P.H / 2;
  for (const s of sparks) {
    if (s.got) continue;
    s.s.position.y = s.p.y + Math.sin(time * 2 + s.ph) * 1.2; s.s.material.rotation = time;
    const d = c.distanceTo(s.p);
    if (d < 15) {
      s.got = true; s.s.visible = s.b.visible = false; S.got++; sfx.spark(S.got); burst(s.p.clone().addScaledVector(player.lookDir(new THREE.Vector3()), 12)); cam.kick = Math.max(cam.kick, 4); pulse('sparks');
      if (S.got === TOTAL) finish();
    }
  }
  // чекпоинт: вход в новую локацию, когда стоишь на полу
  const ai = AREAS.indexOf(areaAt(player.pos.z));
  if (ai > S.areaMax && player.grounded) {
    S.areaMax = ai; S.check = { p: player.pos.clone(), yaw: player.yaw, area: ai }; sfx.checkpoint(); msg('Чекпоинт', AREAS[ai].name); burst(player.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xffd0a0, 30, 40);
  }
  // падение: в провал ниже общего пола, за краем карты или слишком долгое свободное падение
  const p = player.pos;
  if (!combat.dead && (p.y < LOW - 500 || Math.abs(p.x) > 900 || p.z > 500 || p.z < -6800 || player.fallT > 10)) respawn('Упал');
}
function finish() {
  S.done = true; S.running = false; sfx.finish();
  const rec = S.best == null || S.t < S.best; if (rec) { S.best = S.t; localStorage.setItem(LS, String(S.t)); }
  $('finTime').textContent = fmt(S.t); $('finKills').textContent = NOBOTS ? '' : `Убийств: ${combat.kills} · смертей: ${combat.deaths}`; $('finRec').textContent = rec ? 'Новый рекорд' : `Рекорд: ${fmt(S.best)}`; $('finish').classList.add('on');
}

// ---------- кадр ----------
let simT = 0; const clock = new THREE.Clock(); let fpsAcc = 0, fpsN = 0;
const fixed = 1 / 120; let acc = 0;
// общий шаг 120 Гц: игрок, боты, оружие. Хит-стоп на убийстве замораживает всех на ~75 мс.
const perf = { bots: 0, n: 0 };
function step(h) {
  if (combat.hitStop > 0) { combat.hitStop -= h; return; }
  if (!combat.dead) player.update(h);
  if (bots) { const t0 = performance.now(); bots.update(h); perf.bots += performance.now() - t0; perf.n++; }
  combat.step(h);
}
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime;
  if (!S.paused || QS.has('nopause')) {
    acc += dt; while (acc >= fixed) { step(fixed); acc -= fixed; }
    handleEvents(); updateGame(dt, time);
  }
  if (!S.manual) { updateCamera(dt, time); present(dt); }   // в ручном режиме (__fps.sim) кадр рисуется только явным present()
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
  requestAnimationFrame(frame);
}
function present(dt) {
  // трос: летит, натянут, втягивается
  const h = player.hook;
  if (h) {
    const k = h.attached ? 1 : clamp01(h.t * 2600 / Math.max(1, hand.distanceTo(h.p)));
    const end = hand.clone().lerp(h.p, k); placeRope(rope, hand, end, h.attached ? 0 : 0.6 * (1 - k)); rope.visible = true;
    hookDot.position.copy(h.p); hookDot.visible = h.attached; ghost.from.copy(hand); ghost.to.copy(end); ghost.t = 0;
  } else {
    rope.visible = false; hookDot.visible = false;
    if (player.hookShot && !player.hookShot.hit) { const k = player.hookShot.t / 0.25, e = hand.clone().lerp(player.hookShot.to, Math.sin(k * Math.PI)); placeRope(rope, hand, e); rope.visible = true; }
  }
  ghost.t += dt; ropeGhost.visible = !h && ghost.t < 0.18;   // след троса после отцепа: быстро сматывается к руке
  if (ropeGhost.visible) { const k = ghost.t / 0.18; placeRope(ropeGhost, hand, ghost.to.clone().lerp(hand, k * k)); ropeGhost.material.opacity = 0.5 * (1 - k); }
  for (const s of sparks) if (!s.got) s.b.material.opacity = 0.35 * clamp01((camera.position.distanceTo(s.p) - 30) / 120);   // луч гаснет вблизи
  updateBursts(dt);
  if (bots) bots.sync(dt, camera.position);
  const threats = bots ? bots.list.filter(b => b.active && !b.dead && b.fire.st === 'charge').map(b => b.m.pos) : [];
  combat.present(dt, threats);
  setListener(camera.position, player.yaw);
  const hz = updateAtmosphere(player.pos.z, player.pos, h?.attached ? h.p : null); scene.background.copy(hz);
  updateWind(player.vel.length(), !!h?.attached);
  updateHud(dt);
  renderer.render(scene, camera);
}

player.spawn(SPAWN, 0);
// бой: боты и оружие
const combat = new Combat({ scene, camera, player, bvh, bots: null, burst, cam, shake, WU, $, pulse,
  onDeath: () => { msg('Тебя сняли', 'возврат на чекпоинт'); S.fadeT = 0; },
  onRespawn: () => respawn() });
const bots = NOBOTS ? null : new Bots(scene, bvh, player, {
  hitPlayer: (dmg, from) => combat.hurt(dmg, from),
  tracer: (a, b, isBot, hit) => { combat.tracer(a, b, isBot); if (hit) burst(b, 0xff6040, 5, 25); },
  whiz: () => sfx.whiz(),
  playerAlive: () => !combat.dead,
  playerVulnerable: () => combat.vulnerable(),
});
combat.bots = bots;
if (NOBOTS) { for (const id of ['hpBox', 'ammoBox', 'killsBox']) $(id).style.display = 'none'; }
// прогрев шейдеров: скомпилировать и скрытые объекты (боты, лазеры, трассеры, вспышки), чтобы первый бой не дёргал кадр
{ const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); renderer.compile(scene, camera); hidden.forEach(o => { o.visible = false; }); }
if (window.__pl) window.__pl.done(); else $('loader').classList.add('done');   // общий прелоадер сайта (/assets/preload.js) дотягивает до 100% и гаснет
$('menu').classList.add('on');
$('bestMenu').textContent = S.best ? `Рекорд: ${fmt(S.best)}` : '';
$('totalMenu').textContent = TOTAL;
frame();

// отладка и автотесты: управление игроком из консоли
window.__fps = { player, S, P, sparks, camera, renderer, scene, bvh, respawn, resetRun, SPAWN, bots, combat, BOT, W, perf, present: () => { updateCamera(0, simT); present(0); },
  tp: (x, y, z, yaw = player.yaw, pitch = player.pitch) => { player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.yaw = yaw; player.pitch = pitch; },
  key: (code, down = true) => { const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code }); if (down) { keys[code] = true; if (code === 'Space') player.pressJump(); if (code === 'ControlLeft') player.pressDash(); if (code === 'KeyE') player.pressHook(); } else { keys[code] = false; if (code === 'KeyE') player.releaseHook(); } },
  // детерминированная прокрутка времени для раскадровок (окно может быть в фоне и тормозить rAF); fn вернул true — стоп
  sim: (sec, fn) => { S.paused = true; S.manual = true; const n = Math.round(sec * 120); for (let i = 0; i < n; i++) { if (fn?.(i / 120) === true) break; step(fixed); if (i % 2) { handleEvents(); updateGame(fixed * 2, simT); updateCamera(fixed * 2, simT += fixed * 2); present(fixed * 2); } } },
  unpause: () => { S.paused = false; S.manual = false; $('menu').classList.remove('on'); S.running = true; S.started = true; } };
