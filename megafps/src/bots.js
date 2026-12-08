// Боты: тот же Mover, что у игрока (спринт, тройной прыжок, рывок, крюк), + ИИ без навмеша (лучи по BVH) + стрельба с телеграфом.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { Mover, P } from './player.js';
import { sfx, at, botSfx } from './audio.js';
import { LOW } from './world.js';

// Все цифры боя ботов — здесь. Честность: телеграф перед каждой очередью, реакция с задержкой, упреждение неполное,
// поэтому движущегося игрока бот достаёт хуже, а рывок и крюк — лучшая защита.
export const BOT = {
  HP: 100, POOL: 8, START: 4, MAX: 8, PER_KILLS: 3,   // активных: 4, +1 за каждые 3 убийства, максимум 8
  WAKE: 1100, FAR: 1700,                              // дальше WAKE бот спит, дальше FAR — переезжает ближе к игроку
  VIEW: 900,                                          // дальность зрения
  BAND: [55, 110, 180],                               // дистанция боя: ближе первой — отходит, тянется ко второй, дальше третьей — сближается бегом
  TELEGRAPH: 0.55, BURST: 3, BURST_DT: 0.1, CD: [1.1, 2.1],
  DMG: 6, SPREAD: 0.014, SPREAD_SPEED: 0.00013, REACT: 0.22, LEAD: 0.85,
  TOKENS: 2,                                          // одновременно стрелять могут не больше двух ботов
  RETREAT_HP: 35, REGEN: 16, RESPAWN: 5,
  THINK: 1 / 15,                                      // частота «мозга» (лучи навигации)
};

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const RED = new THREE.Color(0xf40709), CREAM = new THREE.Color(0xe1d9cf);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function mulberry(a) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- модель ----------
let MODEL = null;
export async function loadBotModel() {
  const g = await new GLTFLoader().loadAsync('/megafps/assets/enemies/RobotExpressive.glb');
  g.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g.scene, true);
  const h = box.max.y - box.min.y, k = (P.H + 2 * P.R) / h;   // рост бота = рост капсулы игрока (≈11.3)
  // палитра игры: корпус красный (читается на бетоне), суставы кремовые, чёрное — тёмно-графитовое
  const mats = {
    Main: () => new THREE.MeshLambertMaterial({ color: RED, emissive: RED.clone().multiplyScalar(0.32) }),
    Grey: () => new THREE.MeshLambertMaterial({ color: CREAM, emissive: CREAM.clone().multiplyScalar(0.1) }),
    Black: () => new THREE.MeshLambertMaterial({ color: 0x141416, emissive: 0x050506 }),
  };
  MODEL = { scene: g.scene, clips: g.animations, k, footY: box.min.y * k, mats };
  return MODEL;
}

const CYL = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);   // единичный отрезок вдоль +Z
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,230,1)'); gr.addColorStop(0.2, 'rgba(255,60,40,.9)'); gr.addColorStop(1, 'rgba(244,7,9,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
let GLOW = null;
function stretch(m, a, b, r) { const L = a.distanceTo(b); m.position.copy(a); m.lookAt(b); m.scale.set(r, r, Math.max(0.01, L)); }

// ---------- бот ----------
class Bot {
  constructor(mg, i) {
    this.mg = mg; this.i = i; this.rng = mulberry(1000 + i * 7919);
    const m = this.m = new Mover(mg.bvh); m.sfx = botSfx(m);
    // модель: клон со своим скелетом и своими материалами (для вспышки попадания)
    const root = this.root = skClone(MODEL.scene); root.scale.setScalar(MODEL.k);
    this.mats = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const conv = mt => { const nm = MODEL.mats[mt.name] ? mt.name : 'Grey'; const nmat = MODEL.mats[nm](); nmat.userData.base = nmat.emissive.clone(); this.mats.push(nmat); return nmat; };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    root.visible = false; mg.scene.add(root);
    this.mixer = new THREE.AnimationMixer(root); this.act = {};
    for (const c of MODEL.clips) this.act[c.name] = this.mixer.clipAction(c);
    for (const n of ['Jump', 'Death']) { this.act[n].setLoop(THREE.LoopOnce, 1); this.act[n].clampWhenFinished = true; }
    this.anim = null;
    // оружие: брусок с красной полосой и дулом; висит у правого плеча, смотрит туда же, куда бот целится
    const gun = this.gun = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x18181b, emissive: 0x060607 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 4.2), dark); b1.position.z = -1.6; gun.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.25, 3.0), new THREE.MeshBasicMaterial({ color: CREAM })); b2.position.set(0, 0.62, -1.4); gun.add(b2);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), new THREE.MeshBasicMaterial({ color: RED })); tip.position.z = -3.9; gun.add(tip);
    gun.scale.setScalar(1.6); gun.visible = false; mg.scene.add(gun);
    // телеграф: лазер-прицел + разгорающееся свечение у дула
    this.laser = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.laser.frustumCulled = false; this.laser.visible = false; mg.scene.add(this.laser);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    this.glow.visible = false; mg.scene.add(this.glow);
    // трос
    this.rope = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.03).multiplyScalar(1.3), toneMapped: false }));
    this.rope.frustumCulled = false; this.rope.visible = false; mg.scene.add(this.rope);
    // шлейф рывка: красная полоса от точки старта, гаснет за 0.35 с
    this.trail = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.1, 0.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.trail.frustumCulled = false; this.trail.visible = false; mg.scene.add(this.trail); this.trailFrom = V(); this.trailT = 9;
    this.hookDot = new THREE.Sprite(this.glow.material); this.hookDot.scale.setScalar(7); this.hookDot.visible = false; mg.scene.add(this.hookDot);

    this.active = false; this.dead = false; this.asleep = false; this.hp = BOT.HP;
    this.state = 'search'; this.sees = false; this.seeT = 0; this.lastSeen = V(); this.lastSeenT = -99; this.searchPt = V(); this.searchT = 0;
    this.thinkAcc = this.rng() * BOT.THINK; this.strafe = 1; this.strafeT = 0; this.blockedT = 0; this.hookCd = 1; this.hookHold = null; this.dashNext = false;
    this.stuckP = V(); this.stuckT = 0; this.unseenT = 0; this.retreated = false;
    this.fire = { st: 'idle', t: 0, n: 0, cd: 1 + this.rng(), token: false, aim: V() };
    this.faceYaw = 0; this.flashT = 0; this.deadT = 0; this.respawnT = 0;
    this._a = V(); this._b = V(); this._c = V(); this._goal = V();
  }

  spawnAt(p, yaw) {
    this.m.spawn(p, yaw); this.m.input.wish.set(0, 0, 0); this.m.events.length = 0;
    Object.assign(this, { active: true, dead: false, asleep: false, hp: BOT.HP, state: 'search', sees: false, lastSeenT: -99, hookHold: null, blockedT: 0, retreated: false, unseenT: 0, deadT: 0, faceYaw: yaw });
    this.searchT = 0; this.stuckT = 0; this.stuckP.copy(p);
    this.fire.st = 'idle'; this.fire.cd = 0.8 + this.rng(); this.dropToken();
    this.root.visible = true; this.gun.visible = true; this.setAnim('Idle', 0);
    this.mats.forEach(mt => mt.emissive.copy(mt.userData.base));
  }
  dropToken() { if (this.fire.token) { this.fire.token = false; this.mg.tokens++; } }
  chest(out) { return out.set(this.m.pos.x, this.m.pos.y + P.H * 0.5, this.m.pos.z); }
  muzzle(out, dir) {   // дуло: у правого плеча, чуть вперёд по прицелу
    const m = this.m, y = this.faceYaw;
    return out.set(m.pos.x + Math.cos(y) * 2.9, m.pos.y + P.EYE - 4.0, m.pos.z - Math.sin(y) * 2.9).addScaledVector(dir, 5.5);
  }

  // ---------- мозг ----------
  think(dt) {
    const m = this.m, mg = this.mg, pl = mg.player, rng = this.rng, t = mg.t;
    const toP = this._a.subVectors(pl.pos, m.pos), d = toP.length();
    // зрение: луч до груди игрока
    this.seeT -= dt;
    if (this.seeT <= 0) {
      this.seeT = 0.1 + rng() * 0.05;
      this.sees = mg.playerAlive() && d < BOT.VIEW && mg.los(m.eye(this._b), mg.playerChest(this._c));
      if (this.sees) { this.lastSeen.copy(pl.pos); this.lastSeenT = t; }
    }
    if (this.sees) this.unseenT = 0; else this.unseenT += dt;
    // переходы состояний
    if (this.hp < BOT.RETREAT_HP && !this.retreated && this.state !== 'retreat') { this.state = 'retreat'; this.retreated = true; this.dropToken(); this.fire.st = 'idle'; }
    if (this.state === 'retreat') { if (this.hp >= 85) this.state = 'chase'; }
    else if (this.sees) this.state = 'combat';
    else if (this.state === 'combat' && t - this.lastSeenT > 0.8) this.state = 'chase';
    else if (this.state === 'chase' && t - this.lastSeenT > 12) this.state = 'search';
    // восстановление в укрытии во время отступления
    if (this.state === 'retreat' && this.unseenT > 1.5) this.hp = Math.min(BOT.HP, this.hp + BOT.REGEN * dt);

    // хотим: цель, спринт, куда смотреть
    let goal = null, sprint = true, look = null;
    const hd = Math.hypot(toP.x, toP.z), dy = pl.pos.y - m.pos.y;
    if (this.state === 'search') {
      // поиск: бот «слышит» игрока и бродит вокруг его примерного положения
      this.searchT -= dt;
      if (this.searchT <= 0 || m.pos.distanceTo(this.searchPt) < 30) {
        const a = rng() * Math.PI * 2, r = hd > 300 ? 40 + rng() * 120 : rng() * 50;   // сходимся к игроку
        this.searchPt.set(pl.pos.x + Math.cos(a) * r, pl.pos.y, pl.pos.z + Math.sin(a) * r); this.searchT = 2 + rng() * 2.5;
      }
      goal = this.searchPt; sprint = hd > 260;
      // игрок выше или далеко — забираемся крюком; иначе иногда показательный крюк к высоким точкам
      if (this.hookCd <= 0 && !m.hook && (dy > 40 || hd > 420)) this.tryHook(pl.pos, d);
      else if (this.hookCd <= 0 && !m.hook && rng() < 0.25 * dt * 3) this.tryHookUp(goal);
    } else if (this.state === 'chase') {
      goal = this.lastSeen;
      if (m.pos.distanceTo(this.lastSeen) < 35) { this.lastSeen.copy(pl.pos).add(this._b.set((rng() - 0.5) * 120, 0, (rng() - 0.5) * 120)); }
      if (this.hookCd <= 0 && !m.hook && (dy > 40 || hd > 320)) this.tryHook(this.lastSeen, d);
    } else if (this.state === 'combat') {
      look = this.fire.aim;
      // стрейф по кругу + удержание дистанции
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe = rng() < 0.5 ? -1 : 1; this.strafeT = 0.8 + rng() * 1.8; }
      const fx = toP.x / (hd || 1), fz = toP.z / (hd || 1);
      const band = hd < BOT.BAND[0] ? -1 : hd > BOT.BAND[2] ? 1 : clamp((hd - BOT.BAND[1]) / 90, -0.6, 0.6) + 0.15 * Math.sin(t * 0.7 + this.i);
      const w = this._b.set(fx * band - fz * this.strafe * 0.9, 0, fz * band + fx * this.strafe * 0.9);
      goal = this._goal.copy(m.pos).addScaledVector(w, 60); sprint = Math.abs(band) > 0.5 || rng() < 0.5;
      // прыжки в бою, чтобы не стоять мишенью
      if (m.grounded && rng() < 0.7 * dt) m.pressJump();
      else if (!m.grounded && m.vel.y < 5 && m.jumpsUsed < 3 && rng() < 0.9 * dt) m.pressJump();
      // уклон рывком, когда игрок держит бота в прицеле
      const aimed = mg.playerAimDot(m) > 0.996;
      if (aimed && m.dashCd <= 0 && this.fire.st !== 'burst' && rng() < 2.5 * dt) { m.input.wish.set(-fz * this.strafe, 0, fx * this.strafe); m.pressDash(); }
      // далеко или сильно выше — крюк к игроку
      if (this.hookCd <= 0 && !m.hook && (hd > 420 || dy > 60)) this.tryHook(pl.pos, d);
    } else if (this.state === 'retreat') {
      const a = this._b.copy(m.pos).sub(pl.pos).setY(0).normalize();
      goal = this._goal.copy(m.pos).addScaledVector(a, 150);
      if (m.dashCd <= 0 && this.sees && rng() < 1.5 * dt) { m.input.wish.copy(a); m.pressDash(); }
      if (this.hookCd <= 0 && !m.hook && this.sees && rng() < 0.6 * dt) this.tryHookUp(goal);
    }

    // крюк: держим, пока не долетели
    if (m.hook) {
      const hh = this.hookHold; if (hh) hh.t += dt;
      const tgt = hh ? hh.target : null;
      const above = tgt && m.hook.attached && m.pos.y > tgt.y + 6 && Math.hypot(m.hook.p.x - m.pos.x, m.hook.p.z - m.pos.z) < 45;   // забрались — отпускаем над краем
      if (!hh || hh.t > hh.max || above || (tgt && m.pos.distanceTo(tgt) < 70) || (m.hook.attached && m.vel.length() < 20 && hh.t > 0.6)) {
        m.releaseHook(); this.hookHold = null; this.hookCd = 1.2 + rng() * 1.5;
        if (m.jumpsUsed < 3 && tgt && tgt.y > m.pos.y) m.pressJump();
      }
    } else if (this.hookHold && this.hookHold.t > 0.3) this.hookHold = null;   // промах
    this.hookCd -= dt;

    if (this.dashNext && m.dashCd <= 0) { m.pressDash(); this.dashNext = false; }
    if (goal && !m.hook) this.steer(goal, sprint, dt);
    else if (!goal) m.input.wish.set(0, 0, 0);
    else m.input.wish.set(0, 0, 0);

    // застрял: прыжки, рывок в сторону, крюк вверх
    this.stuckT += dt;
    if (this.stuckT > 1.4) {
      const moved = this.stuckP.distanceTo(m.pos); this.stuckT = 0; this.stuckP.copy(m.pos);
      if (moved < 12 && goal) {
        if (m.grounded) m.pressJump(); this.dashNext = true;
        m.input.wish.applyAxisAngle(UP, (rng() - 0.5) * 2.4);
        if (this.hookCd <= 0 && !m.hook) this.tryHookUp(goal);
      }
    }

    // куда смотрит тело: в бою — на цель, иначе по ходу
    let fy = this.faceYaw;
    if (look && this.state === 'combat') { const dx = look.x - m.pos.x, dz = look.z - m.pos.z; fy = Math.atan2(-dx, -dz); }
    else if (m.hSpeed > 8) fy = Math.atan2(-m.vel.x, -m.vel.z);
    let dyaw = fy - this.faceYaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); this.faceYaw += dyaw * Math.min(1, dt * 12);
    if (!m.hook) { m.yaw = this.faceYaw; m.pitch = 0; }
  }

  // руление: лучи по ходу движения — перепрыгнуть, обойти, перелететь
  steer(goal, sprint, dt) {
    const m = this.m, mg = this.mg, rng = this.rng, p = m.pos;
    const g = this._b.set(goal.x - p.x, 0, goal.z - p.z), gl = g.length();
    if (gl < 8) { m.input.wish.set(0, 0, 0); return; }
    g.divideScalar(gl);
    const L = clamp(m.hSpeed * 0.4, 16, 46);
    let dir = g;
    const knee = mg.probe(p, 0.5, g, L);
    if (knee < L) {
      const mid = mg.probe(p, 16, g, L), high = mg.probe(p, 34, g, L);
      if (mid >= L && m.grounded) m.pressJump();
      else if (high >= L) { if (m.grounded || (m.vel.y < 15 && m.jumpsUsed < 3)) m.pressJump(); }
      else {
        // стена: ищем свободное направление, похожее на нужное
        let best = -1, bd = null;
        for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
          const d2 = this._c.copy(g).applyAxisAngle(UP, a), f = mg.probe(p, 0.5, d2, L * 1.5) * (0.6 + 0.4 * Math.cos(a));
          if (f > best) { best = f; bd = a; }
        }
        dir = this._c.copy(g).applyAxisAngle(UP, bd);
        this.blockedT += dt;
        if (this.blockedT > 0.7 && this.hookCd <= 0 && !m.hook) { this.tryHookUp(goal); this.blockedT = 0; }
      }
    } else this.blockedT = Math.max(0, this.blockedT - dt);
    // край: внизу пусто — либо перепрыгиваем с рывком, либо отворачиваем
    if (m.grounded) {
      const ahead = this._a.copy(p).addScaledVector(dir, 28);
      const below = mg.down(ahead.x, p.y + 4, ahead.z, 650);
      if (below === null) {
        const far = this._a.copy(p).addScaledVector(dir, 110), land = mg.down(far.x, p.y + 30, far.z, 260);
        if (land !== null && m.dashCd <= 0) { m.pressJump(); this.dashNext = true; }
        else dir = dir === g ? this._c.copy(g).applyAxisAngle(UP, rng() < 0.5 ? 1.6 : -1.6) : dir.negate();
      }
    }
    m.input.wish.copy(dir).setY(0).normalize(); m.input.sprint = sprint;
  }

  // крюк к цели: перебираем направления на цель с разным подъёмом и чуть вбок; берём точку зацепа,
  // которая не ниже цели и заметно ближе к ней по горизонтали, чем бот сейчас
  tryHook(target, d) {
    const m = this.m, mg = this.mg, eye = m.eye(this._a);
    const hd0 = Math.hypot(target.x - m.pos.x, target.z - m.pos.z);
    let best = null, bs = Infinity;
    const base = Math.atan2(-(target.x - eye.x), -(target.z - eye.z));
    for (const side of [0, 0.22, -0.22]) for (const up of [10, 45, 90, 160, 260]) {
      const tx = target.x - eye.x, tz = target.z - eye.z, th = Math.hypot(tx, tz) || 1;
      const yaw = base + side, dir = this._c.set(-Math.sin(yaw) * th, target.y + up - eye.y, -Math.cos(yaw) * th).normalize();
      const hit = mg.ray(eye, dir, P.HOOK_RANGE * 0.95);
      if (!hit || hit.distance < 40) continue;
      const hp = hit.point, hd = Math.hypot(target.x - hp.x, target.z - hp.z);
      if (hp.y < target.y - 15 || hd > hd0 - 40) continue;
      const sc = hd + Math.max(0, hp.y - target.y - 120) * 0.5;
      if (sc < bs) { bs = sc; best = dir.clone(); }
    }
    if (best) { this.fireHook(best, target.clone(), 2.8); return true; }
    this.hookCd = 0.6; return false;
  }
  tryHookUp(goal) {   // к высокой точке по направлению к цели
    const m = this.m, mg = this.mg, eye = m.eye(this._a);
    const g = this._b.set(goal.x - m.pos.x, 0, goal.z - m.pos.z).normalize();
    for (const k of [0.9, 0.6, 1.4]) {
      const dir = this._c.copy(g).setY(k).normalize(), hit = mg.ray(eye, dir, P.HOOK_RANGE * 0.7);
      if (hit && hit.distance > 40) { this.fireHook(dir, hit.point.clone(), 1.4 + this.rng()); return true; }
    }
    this.hookCd = 0.8; return false;
  }
  fireHook(dir, target, max) {
    const m = this.m; m.yaw = Math.atan2(-dir.x, -dir.z); m.pitch = Math.asin(clamp(dir.y, -1, 1));
    m.pressHook(dir); this.hookHold = { target, t: 0, max }; this.hookCd = 0.6; this.mg.stats.hooks++;
  }

  // ---------- стрельба: телеграф → очередь → перезарядка ----------
  fireStep(h) {
    const f = this.fire, mg = this.mg;
    if (f.st !== 'idle' || this.state === 'combat') mg.aimPoint(this, f.aim);
    if (f.st === 'idle') {
      f.cd -= h;
      if (this.state === 'combat' && this.sees && f.cd <= 0 && mg.tokens > 0 && mg.playerVulnerable() && this.m.pos.distanceTo(mg.player.pos) < BOT.VIEW * 0.85) {
        mg.tokens--; f.token = true; f.st = 'charge'; f.t = BOT.TELEGRAPH; mg.stats.telegraphs++;
        at(this.muzzle(this._a, this.aimDir(this._b)), sfx.charge, 1.4, 160);
      }
    } else if (f.st === 'charge') {
      f.t -= h;
      if (this.unseenT > 0.3 || !mg.playerVulnerable()) { f.st = 'idle'; f.cd = 0.5; this.dropToken(); }
      else if (f.t <= 0) { f.st = 'burst'; f.n = BOT.BURST; f.t = 0; }
    } else if (f.st === 'burst') {
      f.t -= h;
      if (f.t <= 0) { this.shoot(); f.n--; f.t = BOT.BURST_DT; if (f.n <= 0) { f.st = 'idle'; f.cd = BOT.CD[0] + this.rng() * (BOT.CD[1] - BOT.CD[0]); this.dropToken(); } }
    }
  }
  aimDir(out) { const mz = this._c; this.muzzle(mz, out.set(-Math.sin(this.faceYaw), 0, -Math.cos(this.faceYaw))); return out.subVectors(this.fire.aim, mz).normalize(); }
  shoot() {
    const mg = this.mg, rng = this.rng, pl = mg.player;
    // луч считаем от глаз (бот видел игрока глазами — значит, может и попасть), трассер рисуем от дула
    const eye = this.m.eye(V()), dir = V().subVectors(this.fire.aim, eye).normalize();
    // разброс: базовый + от скорости игрока + от собственной скорости бота
    const spread = BOT.SPREAD + BOT.SPREAD_SPEED * pl.vel.length() + 0.012 * clamp(this.m.vel.length() / 200, 0, 1);
    const u = V().set(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(dir).normalize();
    dir.applyAxisAngle(u, spread * Math.sqrt(rng()) * 1.6).normalize();
    const wh = mg.ray(eye, dir, 2400), wd = wh ? wh.distance : 2400;
    const pd = mg.playerHitDist(eye, dir), hitP = pd !== null && pd < wd;
    const end = eye.clone().addScaledVector(dir, hitP ? Math.max(4, pd - 12) : wd);   // в игрока — обрываем перед камерой
    const mz = this.muzzle(V(), dir);
    mg.stats.shots++;
    if (hitP) { mg.stats.hits++; mg.hooks.hitPlayer(BOT.DMG, mz.clone()); }
    else if (mg.nearMiss(eye, dir, wd) < 14) mg.hooks.whiz?.();
    mg.hooks.tracer(mz, end, true, wh && !hitP ? wh : null);
    at(mz, sfx.botShot, 1.2, 160);
  }

  hurt(dmg, from, head) {
    if (this.dead) return false;
    this.hp -= dmg; this.flashT = 0.07;
    this.lastSeen.copy(this.mg.player.pos); this.lastSeenT = this.mg.t;
    if (this.state === 'search') this.state = 'chase';
    if (this.fire.st === 'charge') this.fire.t = Math.min(BOT.TELEGRAPH, this.fire.t + 0.12);   // попадание сбивает прицел
    this.m.vel.addScaledVector(from, head ? 16 : 10);
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }
  die() {
    this.dead = true; this.deadT = 0; this.hp = 0; this.dropToken(); this.fire.st = 'idle';
    this.m.releaseHook(); this.hookHold = null; this.m.input.wish.set(0, 0, 0); this.m.dashT = 0;
    this.setAnim('Death', 0.08); this.gun.visible = false;
    at(this.m.pos, sfx.botDie, 1.2);
  }

  setAnim(name, fade = 0.18) {
    if (this.anim === name) return;
    const a = this.act[name], b = this.act[this.anim];
    a.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play();
    if (b) b.fadeOut(fade);
    this.anim = name;
  }

  // ---------- картинка ----------
  sync(dt, camPos) {
    const m = this.m, root = this.root;
    if (!this.active) { root.visible = this.gun.visible = this.laser.visible = this.glow.visible = this.rope.visible = this.hookDot.visible = this.trail.visible = false; return; }
    root.position.set(m.pos.x, m.pos.y - P.R - MODEL.footY, m.pos.z);
    if (this.dead) { this.deadT += dt; if (this.deadT > 2.2) root.position.y -= (this.deadT - 2.2) * 14; }
    root.rotation.y = this.faceYaw + Math.PI;
    // анимация
    if (!this.dead) {
      if (!m.grounded && m.airT > 0.08) this.setAnim('Jump', 0.12);
      else if (m.hSpeed > 10) { this.setAnim('Running', 0.15); this.act.Running.setEffectiveTimeScale(clamp(m.hSpeed / 55, 0.7, 2.2)); }
      else this.setAnim('Idle', 0.2);
    }
    const near = camPos.distanceTo(m.pos) < 1200;
    if (near && !this.asleep) this.mixer.update(dt);
    // вспышка попадания
    if (this.flashT > 0) { this.flashT -= dt; const k = Math.max(0, this.flashT / 0.07); this.mats.forEach(mt => mt.emissive.copy(mt.userData.base).lerp(CREAM, k * 0.9)); if (this.flashT <= 0) this.mats.forEach(mt => mt.emissive.copy(mt.userData.base)); }
    // оружие
    const aimD = this._b; if (this.state === 'combat' || this.fire.st !== 'idle') this.aimDir(aimD); else aimD.set(-Math.sin(this.faceYaw), 0, -Math.cos(this.faceYaw));
    const mz = this.muzzle(this._a, aimD);
    this.gun.visible = !this.dead; this.gun.position.copy(mz).addScaledVector(aimD, -6.4); this.gun.lookAt(this._c.copy(mz).addScaledVector(aimD, -10));
    // телеграф
    const f = this.fire, charging = f.st === 'charge' && !this.dead;
    this.laser.visible = this.glow.visible = charging || (f.st === 'burst' && !this.dead);
    if (this.laser.visible) {
      const k = f.st === 'charge' ? 1 - f.t / BOT.TELEGRAPH : 1;
      const hit = this.mg.ray(mz, aimD, 1600), toAim = mz.distanceTo(this.fire.aim);   // луч обрываем перед игроком, чтобы не лез в камеру
      const end = this._c.copy(mz).addScaledVector(aimD, Math.min(hit ? hit.distance : 1600, Math.max(4, toAim - 28)));
      stretch(this.laser, mz, end, 0.1 + 0.22 * k * k);
      this.laser.material.opacity = 0.25 + 0.6 * k * (0.75 + 0.25 * Math.sin(this.mg.t * 60));
      this.glow.position.copy(mz); this.glow.scale.setScalar(4 + 12 * k * k);
    }
    // трос
    const hk = m.hook;
    if (hk && !this.dead) {
      const hand = this._c.copy(m.pos); hand.y += P.EYE - 2;
      const kk = hk.attached ? 1 : clamp(hk.t * 2600 / Math.max(1, hand.distanceTo(hk.p)), 0, 1);
      stretch(this.rope, hand, this._a.copy(hand).lerp(hk.p, kk), 0.45); this.rope.visible = true;
      this.hookDot.position.copy(hk.p); this.hookDot.visible = hk.attached;
    } else this.rope.visible = this.hookDot.visible = false;
    // шлейф рывка
    this.trailT += dt; this.trail.visible = this.trailT < 0.35 && !this.dead;
    if (this.trail.visible) { const k = 1 - this.trailT / 0.35; stretch(this.trail, this.trailFrom, this.chest(this._a), 2.6 * k + 0.5); this.trail.material.opacity = 0.9 * k; }
  }
}

// ---------- менеджер ----------
export class Bots {
  constructor(scene, bvh, player, hooks) {
    this.scene = scene; this.bvh = bvh; this.player = player; this.hooks = hooks;
    if (!GLOW) GLOW = glowTex();
    this.list = []; for (let i = 0; i < BOT.POOL; i++) this.list.push(new Bot(this, i));
    this.t = 0; this.tokens = BOT.TOKENS; this.kills = 0; this.rng = mulberry(77);
    this.hist = []; this.histI = 0; for (let i = 0; i < 96; i++) this.hist.push({ t: -1, p: V(), v: V() });
    this._ray = new THREE.Ray(); this._sph = new THREE.Sphere(); this._o = V(); this._d = V(); this._p = V(); this._q = V();
    this.stats = { shots: 0, hits: 0, telegraphs: 0, hooks: 0, spawns: 0 };
    this.enabled = true;
  }
  get target() { return Math.min(BOT.MAX, BOT.START + Math.floor(this.kills / BOT.PER_KILLS)); }
  activeCount() { return this.list.filter(b => b.active && !b.dead).length; }

  // ---- лучи ----
  ray(o, d, max) { this._ray.set(o, d); const h = this.bvh.raycastFirst(this._ray, THREE.DoubleSide); return h && h.distance <= max ? h : null; }
  probe(p, dy, dir, L) { const o = this._o.set(p.x, p.y + dy, p.z), h = this.ray(o, dir, L); return h ? h.distance : L; }
  down(x, y, z, max) { const h = this.ray(this._o.set(x, y, z), this._d.set(0, -1, 0), max); return h ? h.distance : null; }
  los(a, b) { const d = this._d.subVectors(b, a), L = d.length(); d.divideScalar(L || 1); const h = this.ray(a, d, L); return !h || h.distance > L - 3; }
  // ---- игрок ----
  playerChest(out) { const p = this.player.pos; return out.set(p.x, p.y + P.H * 0.5, p.z); }
  playerAlive() { return this.hooks.playerAlive(); }
  playerVulnerable() { return this.hooks.playerVulnerable(); }
  playerAimDot(m) { const e = this.player.eye(this._p), d = this._q.subVectors(m.pos, e); d.y += P.H * 0.5; d.normalize(); return this.player.lookDir(this._o).dot(d); }
  playerHitDist(o, dir) { return capsuleHit(o, dir, this.player.pos, P.R, this._ray, this._p, this._q); }
  nearMiss(o, dir, max) { this._ray.set(o, dir); const e = this.player.eye(this._p), t = this._q.subVectors(e, o).dot(dir); if (t < 0 || t > max) return 1e9; return this._ray.distanceToPoint(e); }
  record() {   // история положения игрока — боты целятся по ней с задержкой реакции
    const s = this.hist[this.histI = (this.histI + 1) % this.hist.length]; s.t = this.t; s.p.copy(this.player.pos); s.v.copy(this.player.vel);
  }
  aimPoint(bot, out) {
    const want = this.t - BOT.REACT; let best = this.hist[this.histI];
    for (const s of this.hist) if (s.t >= 0 && Math.abs(s.t - want) < Math.abs(best.t - want)) best = s;
    return out.copy(best.p).addScaledVector(best.v, (this.t - best.t) * BOT.LEAD).add(this._p.set(0, P.H * 0.5, 0));
  }

  // ---- спаун: рядом с игроком, но не на виду, на полу с запасом места ----
  findSpawn() {
    const pl = this.player, rng = this.rng, eye = pl.eye(V());
    for (let i = 0; i < 28; i++) {   // попыток мало: не нашли — попробуем в следующем шаге (без пиков кадра)
      const a = rng() * Math.PI * 2, r = 220 + rng() * 430;
      const x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r;
      if (Math.abs(x) > 680 || z > 140 || z < -6500) continue;
      const y0 = pl.pos.y + 120 + rng() * 220;
      const h = this.ray(this._o.set(x, y0, z), this._d.set(0, -1, 0), 900);
      if (!h || !h.face || h.face.normal.y < 0.75 || h.point.y < LOW - 20) continue;
      const p = h.point.clone(); p.y += P.R + 0.3;
      if (this.ray(p, this._d.set(0, 1, 0), 20)) continue;
      let tight = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.ray(this._q.set(p.x, p.y + 1, p.z), this._d.set(dx, 0, dz), 7)) tight = true;
      if (tight) continue;
      if (this.list.some(b => b.active && !b.dead && b.m.pos.distanceTo(p) < 60)) continue;
      if (i < 20 && this.los(eye, this._p.set(p.x, p.y + P.H * 0.5, p.z))) continue;   // сначала ищем вне поля зрения
      return p;
    }
    return null;
  }
  spawnOne(b) {
    const p = this.findSpawn(); if (!p) return false;
    const dx = this.player.pos.x - p.x, dz = this.player.pos.z - p.z;
    b.spawnAt(p, Math.atan2(-dx, -dz)); this.stats.spawns++; return true;
  }
  clearNear(p, r) { for (const b of this.list) if (b.active && !b.dead && b.m.pos.distanceTo(p) < r && !this.spawnOne(b)) { b.active = false; b.respawnT = 1; b.sync(0, p); } }
  noise(p, r = 500) {   // выстрел игрока слышно: ближние боты узнают, где он
    for (const b of this.list) if (b.active && !b.dead && b.state === 'search' && b.m.pos.distanceTo(p) < r) { b.state = 'chase'; b.lastSeen.copy(p); b.lastSeenT = this.t; }
  }

  // ---- шаг физики (120 Гц) ----
  update(h) {
    if (!this.enabled) return;
    this.t += h; this.record();
    const pp = this.player.pos;
    // поддерживаем нужное число ботов
    let alive = 0; for (const b of this.list) if (b.active && !b.dead) alive++;
    for (const b of this.list) {
      if (!b.active) { b.respawnT -= h; if (alive < this.target && b.respawnT <= 0 && this.hooks.playerAlive()) { if (this.spawnOne(b)) alive++; else b.respawnT = 0.5; } continue; }
      if (b.dead) {
        b.m.update(h); b.m.events.length = 0;
        if (b.deadT > 3.2) { b.active = false; b.respawnT = BOT.RESPAWN; }
        continue;
      }
      const d = b.m.pos.distanceTo(pp);
      b.asleep = d > BOT.WAKE;
      if (b.asleep) { b.respawnT -= h; if (d > BOT.FAR && b.respawnT <= 0 && !this.spawnOne(b)) b.respawnT = 0.3; continue; }
      b.thinkAcc += h;
      if (b.thinkAcc >= BOT.THINK) { b.think(b.thinkAcc); b.thinkAcc = 0; }
      b.fireStep(h);
      b.m.update(h);
      if (b.m.events.includes('dash')) { b.chest(b.trailFrom); b.trailT = 0; this.stats.dashes = (this.stats.dashes || 0) + 1; }
      b.m.events.length = 0;
      // упал в провал или улетел за карту — переезжает
      const p = b.m.pos;
      if (p.y < LOW - 500 || Math.abs(p.x) > 900 || p.z > 500 || p.z < -6800 || b.m.fallT > 8) { if (!this.spawnOne(b)) { b.active = false; b.respawnT = 0.3; } }
    }
  }
  sync(dt, camPos) { for (const b of this.list) b.sync(dt, camPos); }

  // ---- попадание игрока: ближайший бот по лучу (капсула + голова) ----
  raycast(o, dir, max) {
    let best = null;
    for (const b of this.list) {
      if (!b.active || b.dead) continue;
      const p = b.m.pos;
      if (this._p.subVectors(p, o).dot(dir) < -20) continue;
      this._sph.center.set(p.x, p.y + P.H + 0.4, p.z); this._sph.radius = 2.3;
      this._ray.set(o, dir);
      const hp = this._ray.intersectSphere(this._sph, this._o);
      const hd = hp ? hp.distanceTo(o) : null;
      const bd = capsuleHit(o, dir, p, P.R * 1.3, this._ray, this._p, this._d, P.H - 1.5);
      let dist = null, headHit = false;
      if (hd !== null && (bd === null || hd <= bd + 1.5)) { dist = hd; headHit = true; } else if (bd !== null) dist = bd;
      if (dist !== null && dist < max && (!best || dist < best.dist)) best = { bot: b, dist, head: headHit };
    }
    return best;
  }
  reset() { for (const b of this.list) { b.active = false; b.dead = false; b.respawnT = 0.3 + b.i * 0.15; b.dropToken(); b.sync(0, this.player.pos); } this.tokens = BOT.TOKENS; this.kills = 0; }
}

// луч против капсулы (сегмент по Y от p на высоту h, радиус r): дистанция до точки входа или null
const _s0 = new THREE.Vector3(), _s1 = new THREE.Vector3();
function capsuleHit(o, dir, p, r, ray, a, b, h = P.H) {
  ray.set(o, dir); _s0.copy(p); _s1.copy(p); _s1.y += h;
  const d2 = ray.distanceSqToSegment(_s0, _s1, a, b);
  if (d2 > r * r) return null;
  const t = a.sub(o).dot(dir);   // точка наибольшего сближения на луче
  if (t < 0) return null;
  return Math.max(0, t - Math.sqrt(r * r - d2));
}
