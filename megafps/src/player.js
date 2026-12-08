// Контроллер движения: капсула против BVH карты, движение в духе Quake (инерция сохраняется), тройной прыжок, рывок, спринт, крюк-кошка.
// Mover — общая физика для игрока и ботов: управляется «виртуальными клавишами» (input.wish, input.sprint, press*). Player — тот же Mover, но ввод с клавиатуры.
import * as THREE from 'three';
import { sfx } from './audio.js';

// Мир огромный (колонны 30×30, залы по 400), поэтому игрок крупный и быстрый. Единица ≈ «метр» сайта.
export const P = {
  R: 2.4, H: 6.5,                     // радиус капсулы и расстояние между центрами сфер; рост ≈ 11.3
  EYE: 7.6,                           // глаз над центром нижней сферы
  WALK: 52, SPRINT: 92,               // скорость на земле
  ACCEL: 11, FRICTION: 7.5, STOP: 20, // разгон и трение на земле
  AIR_ACCEL: 2.6, AIR_WISH: 60,       // управление в воздухе (стрейф)
  GRAV: 125, TERMINAL: 420,
  JUMPS: [58, 54, 50],                // три прыжка: вертикальный импульс каждого
  COYOTE: 0.12, BUFFER: 0.12,
  DASH_V: 210, DASH_T: 0.16, DASH_CD: 0.85, DASH_KEEP: 1.0,
  HOOK_RANGE: 720, HOOK_PULL: 420, HOOK_MAX: 270, HOOK_GRAV: 0.4, HOOK_SIDE: 1.6, HOOK_YANK: 55,
};

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Mover {
  constructor(bvh, opts = {}) {
    this.bvh = bvh; this.sfx = opts.sfx || sfx;
    this.input = { wish: V(), sprint: false };   // для ботов: желаемое направление (мировое, горизонтальное) и спринт
    this.pos = V(); this.vel = V(); this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.groundT = 0; this.airT = 0; this.jumpsUsed = 0; this.jumpBuf = 0;
    this.dashT = 0; this.dashCd = 0; this.dashDir = V();
    this.hook = null;     // { p: Vector3, len, t } — точка зацепа
    this.hookShot = null; // анимация выстрела: { from, to, t, hit }
    this.keys = {}; this.events = [];
    this._seg = new THREE.Line3(V(), V()); this._box = new THREE.Box3(); this._tp = V(); this._cp = V(); this._d = V(); this._n = V();
    this._ray = new THREE.Ray(); this.lastFallV = 0; this.stepAcc = 0; this.fallT = 0;
  }
  spawn(p, yaw = 0) { this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = -0.05; this.hook = null; this.dashT = 0; this.jumpsUsed = 0; this.fallT = 0; }
  eye(out = V()) { return out.set(this.pos.x, this.pos.y + P.EYE, this.pos.z); }
  lookDir(out = V()) { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  wishDir(out = V()) { return out.copy(this.input.wish); }
  get sprinting() { return this.input.sprint && this.input.wish.lengthSq() > 0; }
  get hSpeed() { return Math.hypot(this.vel.x, this.vel.z); }
  keyWish(out) {
    const k = this.keys, f = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    out.set(0, 0, 0); if (!f && !s) return out;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    return out.set(-sy * f + cy * s, 0, -cy * f - sy * s).normalize();
  }

  // ---- ввод ----
  pressJump() { this.jumpBuf = P.BUFFER; }
  pressDash() {
    if (this.dashCd > 0) { this.events.push('dashDenied'); return; }
    const w = this.wishDir(this._d);
    if (w.lengthSq() > 0) { this.dashDir.copy(w); if (!this.grounded) this.dashDir.y = Math.max(-0.2, Math.sin(this.pitch) * 0.6); this.dashDir.normalize(); }
    else this.lookDir(this.dashDir);
    if (this.grounded && this.dashDir.y < 0) { this.dashDir.y = 0; this.dashDir.normalize(); }
    this.dashT = P.DASH_T; this.dashCd = P.DASH_CD; this.hook = null;
    this.sfx.dash(); this.events.push('dash');
  }
  pressHook(aim) {   // aim — направление выстрела троса (боты), по умолчанию — взгляд
    const eye = this.eye(V()), dir = aim ? V().copy(aim).normalize() : this.lookDir(V());
    this._ray.set(eye, dir);
    const hit = this.bvh.raycastFirst(this._ray, THREE.DoubleSide);
    if (hit && hit.distance <= P.HOOK_RANGE) {
      this.hookShot = { to: hit.point.clone(), t: 0, hit: true };
      this.hook = { p: hit.point.clone(), len: hit.distance, t: 0, attached: false };
      this.sfx.hookFire();
    } else {
      this.hookShot = { to: eye.addScaledVector(dir, P.HOOK_RANGE * 0.45), t: 0, hit: false };
      this.sfx.hookMiss(); this.events.push('hookMiss');
    }
  }
  releaseHook() { if (this.hook) { if (this.hook.attached) { this.sfx.hookOff(); this.jumpsUsed = Math.min(this.jumpsUsed, 1); } this.hook = null; } }
  hookTarget() {   // для прицела: в пределах ли дальности
    this._ray.set(this.eye(V()), this.lookDir(V()));
    const hit = this.bvh.raycastFirst(this._ray, THREE.DoubleSide);
    return hit && hit.distance <= P.HOOK_RANGE ? hit : null;
  }

  // ---- шаг ----
  update(dt) {
    const v = this.vel, wasGrounded = this.grounded;
    this.dashCd = Math.max(0, this.dashCd - dt); this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (this.hookShot) { this.hookShot.t += dt; if (this.hookShot.t > 0.25) this.hookShot = null; }
    const wish = this.wishDir(V());

    if (this.dashT > 0) {   // рывок: фиксированная скорость, без гравитации
      this.dashT -= dt;
      v.copy(this.dashDir).multiplyScalar(P.DASH_V);
      if (this.dashT <= 0) {   // на выходе сохраняем часть скорости — можно цеплять в прыжок
        const keep = Math.max(P.SPRINT * 1.15, 0);
        v.copy(this.dashDir).multiplyScalar(keep * P.DASH_KEEP); if (v.y > 0) v.y *= 0.5;
      }
    } else if (this.hook && this.hook.attached) {
      const eye = this.eye(V()), to = V().subVectors(this.hook.p, eye), dist = to.length(); to.divideScalar(dist || 1);
      v.addScaledVector(to, P.HOOK_PULL * dt);
      // поперечную скорость гасим не до конца: тянет «по прямой», но раскачка и облёт остаются
      const along = v.dot(to); this._n.copy(v).addScaledVector(to, -along).multiplyScalar(1 - Math.exp(-P.HOOK_SIDE * dt)); v.sub(this._n);
      v.y -= P.GRAV * P.HOOK_GRAV * dt;
      if (wish.lengthSq()) v.addScaledVector(wish, P.HOOK_PULL * 0.25 * dt);   // лёгкое руление на тросе
      // трос не растягивается: уходящую от точки скорость гасим (маятник), длина только сокращается
      if (dist >= this.hook.len - 0.5) { const r = v.dot(to); if (r < 0) v.addScaledVector(to, -r); }
      this.hook.len = Math.min(this.hook.len, dist);
      const sp = v.length(); if (sp > P.HOOK_MAX) v.multiplyScalar(P.HOOK_MAX / sp);
      if (dist < 9) { v.y = Math.max(v.y, 40); this.hook = null; this.sfx.hookOff(); this.jumpsUsed = Math.min(this.jumpsUsed, 1); this.events.push('hookArrive'); }
    } else {
      if (this.hook && !this.hook.attached) {   // трос летит к точке (короткая задержка, чтобы видеть выстрел)
        this.hook.t += dt; const eyeD = this.eye(V()).distanceTo(this.hook.p);
        if (this.hook.t * 2600 >= eyeD) {
          this.hook.attached = true; this.hook.len = eyeD; this.sfx.hookHit(); this.events.push('hookHit');
          const d = this._n.subVectors(this.hook.p, this.eye(V())).normalize(); v.addScaledVector(d, P.HOOK_YANK);   // рывок троса в момент зацепа
          if (this.grounded) v.y = Math.max(v.y, 30);
        }
      }
      if (this.grounded) {
        // трение
        const sp = this.hSpeed;
        if (sp > 0.01 && this.groundT > 0.05) { const drop = Math.max(sp, P.STOP) * P.FRICTION * dt, ns = Math.max(0, sp - drop) / sp; v.x *= ns; v.z *= ns; }
        this.accel(wish, this.sprinting ? P.SPRINT : P.WALK, P.ACCEL, dt);
      } else {
        this.accel(wish, P.AIR_WISH, P.AIR_ACCEL, dt);
      }
      v.y -= P.GRAV * dt; if (v.y < -P.TERMINAL) v.y = -P.TERMINAL;
    }

    // прыжок (буфер + койот-время). Первый — с земли, ещё два — в воздухе.
    if (this.jumpBuf > 0 && this.dashT <= 0) {
      const canGround = this.grounded || this.airT < P.COYOTE;
      if (canGround && this.jumpsUsed === 0) this.doJump(0, wish);
      else if (this.jumpsUsed < 3) this.doJump(Math.max(1, this.jumpsUsed), wish);
    }

    // интеграция с подшагами: при быстрых рывках/крюке капсула не пролетает сквозь стены
    const travel = v.length() * dt, n = Math.min(16, Math.max(1, Math.ceil(travel / (P.R * 0.6)))), h = dt / n;
    let groundedNow = false;
    for (let i = 0; i < n; i++) { this.pos.addScaledVector(v, h); if (this.collide()) groundedNow = true; }
    // прилипание к полу на спусках и ступеньках
    if (!groundedNow && wasGrounded && v.y <= 0 && this.dashT <= 0 && !this.hook) {
      const probe = this.probeDown(P.R + 3.5);
      if (probe !== null && probe > P.R - 0.05) { this.pos.y -= probe - P.R; groundedNow = true; }
    }
    this.grounded = groundedNow;
    if (this.grounded) {
      if (!wasGrounded) { const k = Math.min(1, Math.max(0, (-this.lastFallV - 40) / 200)); this.events.push({ land: k }); if (this.lastFallV < -25) this.sfx.land(k); }
      this.groundT += dt; this.airT = 0; this.jumpsUsed = 0; this.fallT = 0;
      this.stepAcc += this.hSpeed * dt; if (this.stepAcc > 16) { this.stepAcc = 0; this.sfx.step(); }
    } else { this.groundT = 0; this.airT += dt; this.fallT = v.y < -60 ? this.fallT + dt : 0; }
    this.lastFallV = v.y;
  }
  accel(wish, wishSpeed, accel, dt) {
    if (!wish.lengthSq()) return;
    const cur = this.vel.x * wish.x + this.vel.z * wish.z, add = wishSpeed - cur; if (add <= 0) return;
    const a = Math.min(accel * dt * wishSpeed, add); this.vel.x += wish.x * a; this.vel.z += wish.z * a;
  }
  doJump(i, wish) {
    const v = this.vel; this.jumpBuf = 0; this.jumpsUsed = i + 1; this.grounded = false; this.airT = P.COYOTE;
    v.y = Math.max(v.y * (i ? 0.2 : 1), 0) + P.JUMPS[i];
    if (i > 0 && wish.lengthSq()) {   // прыжок в воздухе переворачивает инерцию туда, куда жмёшь
      const hs = Math.max(this.hSpeed, P.WALK * 0.9), cx = wish.x * hs, cz = wish.z * hs;
      v.x += (cx - v.x) * 0.75; v.z += (cz - v.z) * 0.75;
    }
    if (this.hook && this.hook.attached) this.hook = null;
    this.sfx.jump(i); this.events.push({ jump: i });
  }
  collide() {
    const R = P.R, seg = this._seg, box = this._box, tp = this._tp, cp = this._cp, d = this._d;
    seg.start.copy(this.pos); seg.end.copy(this.pos); seg.end.y += P.H;
    let grounded = false;
    for (let it = 0; it < 2; it++) {
      box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.min.addScalar(-R); box.max.addScalar(R);
      let any = false;
      this.bvh.shapecast({
        intersectsBounds: b => b.intersectsBox(box),
        intersectsTriangle: tri => {
          const dist = tri.closestPointToSegment(seg, tp, cp);
          if (dist < R) {
            if (dist < 1e-4) { tri.getNormal(d); if (d.dot(this.vel) > 0) d.negate(); } else d.subVectors(cp, tp).divideScalar(dist);
            const depth = R - dist; seg.start.addScaledVector(d, depth); seg.end.addScaledVector(d, depth); any = true;
            if (d.y > 0.55) grounded = true;
            const vn = this.vel.dot(d); if (vn < 0) this.vel.addScaledVector(d, -vn);   // гасим только скорость «в стену»
          }
        },
      });
      if (!any) break;
    }
    this.pos.copy(seg.start);
    return grounded;
  }
  probeDown(max) {
    this._ray.set(this._tp.copy(this.pos), this._d.set(0, -1, 0));
    const hit = this.bvh.raycastFirst(this._ray, THREE.DoubleSide);
    return hit && hit.distance <= max ? hit.distance : null;
  }
}

// игрок: тот же Mover, ввод — клавиатура (WASD + Shift)
export class Player extends Mover {
  constructor(bvh, camera) { super(bvh); this.cam = camera; }
  wishDir(out = V()) { return this.keyWish(out); }
  get sprinting() { return !!(this.keys.ShiftLeft || this.keys.ShiftRight) && (this.keys.KeyW || this.keys.KeyA || this.keys.KeyD || this.keys.KeyS); }
}
