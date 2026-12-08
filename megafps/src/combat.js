// Бой игрока: хитскан-винтовка (ЛКМ), HP и регенерация, урон и смерть, трассеры, вспышки, хитмаркеры, хит-стоп на килл.
import * as THREE from 'three';
import { P } from './player.js';
import { sfx } from './audio.js';

export const W = {
  RATE: 0.105, DMG: 20, HEAD: 2.25, MAG: 24, RELOAD: 1.15,   // ~9.5 выстр/с; боту 100 HP: 5 в тело или 2 в голову + 1
  SPREAD: 0.0025, BLOOM: 0.0022, BLOOM_MAX: 0.016, BLOOM_REC: 0.05, RANGE: 2400,
  HP: 100, REGEN_DELAY: 3.5, REGEN: 30, PROTECT: 2.5, DEATH_T: 1.4,
  HITSTOP: 0.075,
};
const V = () => new THREE.Vector3();
const CREAM = new THREE.Color(0xe1d9cf);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);

export class Combat {
  // ctx: { scene, camera, player, bvh, bots, burst, cam, shake, WU, onDeath, onRespawn, $, pulse }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.hp = W.HP; this.dead = false; this.deadT = 0; this.protect = 0; this.lastHurt = -99; this.t = 0;
    this.ammo = W.MAG; this.reloadT = 0; this.cd = 0; this.bloom = 0; this.trigger = false;
    this.kills = 0; this.deaths = 0; this.hitStop = 0;
    this._ray = new THREE.Ray(); this._a = V(); this._b = V(); this._c = V(); this._c2 = V(); this._q = new THREE.Quaternion(); this._eu = new THREE.Euler();
    this.dmgFlash = 0; this.dirs = [];
    // трассеры: пул тонких отрезков
    this.tracers = [];
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.frustumCulled = false; m.visible = false; this.scene.add(m); this.tracers.push({ m, t: 1, life: 0.08, r: 0.2 });
    }
    this.buildViewmodel();
    this.plBase = this.WU.uPlC.value.clone(); this.lightT = 0;
  }

  buildViewmodel() {
    // простая винтовка из брусков в палитре игры; рисуется поверх мира, чтобы не утыкаться в стены
    const g = this.vm = new THREE.Group();
    const mk = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.25), depthTest: false, depthWrite: false, fog: false })); m.position.set(x, y, z); m.renderOrder = 10; g.add(m); return m; };
    mk(new THREE.BoxGeometry(0.42, 0.5, 2.6), 0x1b1b1e, 0, 0, -0.9);          // корпус
    mk(new THREE.BoxGeometry(0.44, 0.12, 1.9), 0xe1d9cf, 0, 0.3, -0.85);       // кремовая планка
    mk(new THREE.BoxGeometry(0.2, 0.2, 1.1), 0x2a2a2e, 0, 0.05, -2.6);         // ствол
    mk(new THREE.BoxGeometry(0.26, 0.26, 0.25), 0xf40709, 0, 0.05, -3.15);     // дульный тормоз
    mk(new THREE.BoxGeometry(0.3, 0.7, 0.35), 0x141416, 0, -0.5, -0.3);        // рукоять
    this.vmMag = mk(new THREE.BoxGeometry(0.28, 0.75, 0.45), 0xf40709, 0, -0.55, -1.15);   // магазин (красный)
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex(), color: 0xffe0c0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    this.flash.position.set(0, 0.05, -3.6); this.flash.renderOrder = 11; this.flash.visible = false; g.add(this.flash);
    g.scale.setScalar(0.5); g.position.set(0.8, -0.78, -1.95); this.vmBase = g.position.clone();
    this.camera.add(g); this.kick = 0; this.flashT = 0;
  }
  flashTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,170,90,.9)'); gr.addColorStop(1, 'rgba(244,7,9,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,230,200,.9)';
    for (let i = 0; i < 6; i++) { x.save(); x.translate(32, 32); x.rotate(i * Math.PI / 3); x.fillRect(-1.5, 0, 3, 30); x.restore(); }
    return new THREE.CanvasTexture(c);
  }
  muzzleWorld(out) {   // дуло считаем от текущего взгляда игрока, а не от матрицы камеры прошлого кадра
    this._eu.set(this.player.pitch, this.player.yaw, 0, 'YXZ'); this._q.setFromEuler(this._eu);
    return out.set(this.vmBase.x, this.vmBase.y + 0.03, this.vmBase.z - 1.8).applyQuaternion(this._q).add(this.player.eye(this._c2));
  }

  // ---------- шаг (120 Гц) ----------
  step(h) {
    this.t += h;
    if (this.dead) { this.deadT += h; if (this.deadT >= W.DEATH_T) this.respawn(); return; }
    this.protect = Math.max(0, this.protect - h);
    if (this.t - this.lastHurt > W.REGEN_DELAY) this.hp = Math.min(W.HP, this.hp + W.REGEN * h);
    this.cd -= h; this.bloom = Math.max(0, this.bloom - W.BLOOM_REC * h * 10 * (this.trigger ? 0.3 : 1));
    if (this.reloadT > 0) { this.reloadT -= h; if (this.reloadT <= 0) { this.ammo = W.MAG; } return; }
    if (this.trigger && this.cd <= 0) {
      if (this.ammo <= 0) this.reload(); else this.shoot();
    }
  }
  reload() { if (this.reloadT > 0 || this.ammo === W.MAG) return; this.reloadT = W.RELOAD; sfx.reload(); }

  shoot() {
    const pl = this.player, o = pl.eye(this._a), dir = pl.lookDir(this._b);
    const sp = W.SPREAD + this.bloom;
    if (sp > 0) { const u = this._c.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(dir).normalize(); dir.applyAxisAngle(u, sp * Math.sqrt(Math.random())).normalize(); }
    this.cd = W.RATE; this.ammo--; this.bloom = Math.min(W.BLOOM_MAX, this.bloom + W.BLOOM);
    this._ray.set(o, dir); const wh = this.bvh.raycastFirst(this._ray, THREE.DoubleSide);
    const wd = wh ? Math.min(wh.distance, W.RANGE) : W.RANGE;
    const bh = this.bots?.enabled ? this.bots.raycast(o, dir, wd) : null;
    const end = o.clone().addScaledVector(dir, bh ? bh.dist : wd);
    this.tracer(this.muzzleWorld(V()), end, false);
    // отдача: ствол назад, камера чуть вверх, вспышка и подсветка стен
    this.kick = 1; this.cam.recoil = Math.min(0.05, this.cam.recoil + 0.011); this.flashT = 0.045; this.lightT = 0.05;
    this.shake.t = Math.min(1, this.shake.t + 0.05);
    sfx.shot();
    if (bh) {
      const b = bh.bot, dmg = W.DMG * (bh.head ? W.HEAD : 1), killed = b.hurt(dmg, dir, bh.head);
      this.burst(end, 0xff3020, bh.head ? 18 : 10, 45);
      if (killed) this.onKill(b, bh.head, end);
      else { sfx.hit(bh.head); this.hitmark(bh.head ? 'head' : 'hit'); }
    } else if (wh && wh.distance < W.RANGE) {
      const n = wh.face ? wh.face.normal : null;
      this.burst(end.clone().addScaledVector(n || dir, n ? 0.6 : -0.6), 0xe1d9cf, 7, 30);
    }
    this.bots?.noise(pl.pos);
    if (this.ammo <= 0) this.reload();
  }
  onKill(b, head, p) {
    this.kills++; if (this.bots) this.bots.kills++;
    this.hitStop = W.HITSTOP; sfx.kill(); this.hitmark('kill');
    this.cam.kick = Math.max(this.cam.kick, 5); this.shake.t = Math.min(1, this.shake.t + 0.25);
    this.burst(b.chest(V()), 0xff4020, 60, 90, 3.2); this.burst(b.chest(V()), 0xe1d9cf, 24, 60, 2.2);   // крупные искры: килл читается и издалека
    this.pulse('kills'); this.onKillCb?.(b, head);
  }

  // ---------- урон по игроку ----------
  vulnerable() { return !this.dead && this.protect <= 0; }
  hurt(dmg, from) {
    if (!this.vulnerable()) return;
    this.hp -= dmg; this.lastHurt = this.t; this.dmgFlash = Math.min(1, this.dmgFlash + 0.45);
    sfx.hurt(dmg / 20); this.shake.t = Math.min(1, this.shake.t + 0.12);
    this.addDir(from, 'dmg', 1.1);
    if (this.hp <= 0) this.die();
  }
  die() {
    this.hp = 0; this.dead = true; this.deadT = 0; this.deaths++; this.trigger = false;
    this.player.releaseHook(); sfx.die(); this.onDeath?.();
  }
  respawn() {
    this.dead = false; this.hp = W.HP; this.protect = W.PROTECT; this.ammo = W.MAG; this.reloadT = 0; this.dmgFlash = 0;
    this.onRespawn?.();
  }

  // ---------- эффекты ----------
  tracer(a, b, isBot) {
    const tr = this.tracers.find(x => x.t >= x.life) || this.tracers[0];
    const L = a.distanceTo(b); tr.m.position.copy(a); tr.m.lookAt(b);
    tr.r = isBot ? 0.32 : 0.16; tr.m.scale.set(tr.r, tr.r, Math.max(0.01, L));
    tr.m.material.color.set(isBot ? 0xff2614 : 0xffe6c8); tr.life = isBot ? 0.12 : 0.07; tr.t = 0; tr.m.visible = true;
  }
  hitmark(kind) { const el = this.$('hitm'); el.className = ''; void el.offsetWidth; el.className = kind; }
  addDir(from, kind, life) {
    let d = this.dirs.find(x => x.kind === kind && x.from.distanceTo(from) < 40);
    if (!d) { d = { from: from.clone(), kind, t: 0, life }; this.dirs.push(d); } else { d.from.copy(from); d.t = 0; }
  }

  // ---------- картинка ----------
  present(dt, threats) {
    for (const tr of this.tracers) if (tr.m.visible) {
      tr.t += dt; const k = 1 - tr.t / tr.life; if (k <= 0) { tr.m.visible = false; continue; }
      tr.m.material.opacity = k; tr.m.scale.x = tr.m.scale.y = tr.r * (0.5 + 0.5 * k);
    }
    // ствол
    this.kick = Math.max(0, this.kick - dt * 9); const k = this.kick * this.kick;
    const rl = this.reloadT > 0 ? Math.sin(Math.PI * (1 - this.reloadT / W.RELOAD)) : 0;
    this.vm.position.set(this.vmBase.x, this.vmBase.y - rl * 0.3, this.vmBase.z + k * 0.28);
    this.vm.rotation.set(k * 0.14 - rl * 0.5, 0, rl * 0.35);
    this.vmMag.position.y = -0.55 - rl * 0.9;
    this.flashT -= dt; this.flash.visible = this.flashT > 0; if (this.flash.visible) { this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(1.6 + Math.random() * 0.8); }
    this.vm.visible = !this.dead && !!this.bots;   // в ?nobots оружия нет
    // подсветка стен вспышкой выстрела (через фонарь игрока)
    this.lightT -= dt; this.WU.uPlC.value.copy(this.plBase); if (this.lightT > 0) this.WU.uPlC.value.set(1.6, 0.9, 0.55);
    // HUD
    const $ = this.$;
    $('hpBar').style.setProperty('--k', (this.hp / W.HP).toFixed(3)); $('hpN').textContent = Math.ceil(this.hp);
    $('hpBox').classList.toggle('low', this.hp < 35);
    $('ammo').textContent = this.reloadT > 0 ? '··' : this.ammo; $('ammoBox').classList.toggle('rl', this.reloadT > 0); $('ammoBox').classList.toggle('low', this.reloadT <= 0 && this.ammo <= 6);
    $('kills').textContent = this.kills;
    this.dmgFlash = Math.max(0, this.dmgFlash - dt * 1.6);
    $('dmg').style.opacity = Math.min(1, this.dmgFlash + (this.hp < 35 && !this.dead ? 0.35 + 0.15 * Math.sin(this.t * 6) : 0)).toFixed(3);
    $('dead').classList.toggle('on', this.dead);
    // стрелки: откуда прилетел урон и кто заряжает выстрел за кадром
    for (const th of threats) this.addDir(th, 'threat', 0.12);
    const box = $('dirs'), pl = this.player, sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw);
    while (box.children.length < this.dirs.length) box.appendChild(document.createElement('i'));
    let n = 0;
    for (let i = this.dirs.length - 1; i >= 0; i--) {
      const d = this.dirs[i]; d.t += dt; if (d.t > d.life) { this.dirs.splice(i, 1); continue; }
      const dx = d.from.x - pl.pos.x, dz = d.from.z - pl.pos.z, fx = -sy * dx - cy * dz, rx = cy * dx - sy * dz, ang = Math.atan2(rx, fx);
      if (d.kind === 'threat' && Math.abs(ang) < 0.55) continue;   // заряд в поле зрения и так виден
      const el = box.children[n++]; el.className = d.kind; el.style.transform = `rotate(${ang}rad)`; el.style.opacity = (1 - d.t / d.life).toFixed(3);
    }
    for (let i = n; i < box.children.length; i++) box.children[i].className = 'off';
  }
}
