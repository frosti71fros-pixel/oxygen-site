// Звук целиком синтезом на WebAudio: никаких файлов.
let ac = null, master = null, noiseBuf = null, wind = null, out = null;   // out — куда подключаются звуки (master или позиционная шина бота)

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createGain(); master.gain.value = 0.55;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ac.destination); out = master;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // ветер: петля шума через полосовой фильтр, громкость и тон — от скорости
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.7;
  const g = ac.createGain(); g.gain.value = 0;
  src.connect(f).connect(g).connect(master); src.start();
  wind = { f, g };
}
export const audioOn = () => !!ac;
export function setMuted(m) { if (master) master.gain.value = m ? 0 : 0.55; }

const now = () => ac.currentTime;
function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
function tone(type, f0, f1, dur, vol, t = now(), a = 0.005) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, a, vol, dur); o.connect(g).connect(out); o.start(t); o.stop(t + a + dur + 0.05);
}
function noise(fType, f0, f1, q, dur, vol, t = now(), a = 0.005) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1;
  const f = ac.createBiquadFilter(); f.type = fType; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ac.createGain(); env(g, t, a, vol, dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + a + dur + 0.05);
}

export const sfx = {
  jump(i) { if (!ac) return; const p = [1, 1.26, 1.5][i] || 1.5;   // каждый следующий прыжок выше по тону
    tone('triangle', 180 * p, 520 * p, 0.14, 0.28); noise('bandpass', 900 * p, 2400 * p, 1.2, 0.12, 0.12);
    if (i === 2) tone('sine', 880, 1760, 0.18, 0.12, now() + 0.03); },
  land(k) { if (!ac) return; tone('sine', 120, 40, 0.18, 0.25 + 0.4 * k); noise('lowpass', 900, 120, 0.5, 0.16, 0.15 + 0.35 * k); },
  step() { if (!ac) return; noise('bandpass', 1400 + Math.random() * 500, 600, 2, 0.05, 0.05); },
  dash() { if (!ac) return; noise('bandpass', 600, 4200, 0.9, 0.22, 0.5); tone('sawtooth', 90, 45, 0.2, 0.12); },
  hookFire() { if (!ac) return; tone('square', 1800, 900, 0.05, 0.08); noise('highpass', 4000, 2500, 0.7, 0.09, 0.15); },
  hookHit() { if (!ac) return; tone('square', 220, 90, 0.07, 0.2); noise('bandpass', 2600, 800, 3, 0.07, 0.25); tone('sine', 660, 990, 0.25, 0.06, now() + 0.02); },
  hookMiss() { if (!ac) return; tone('triangle', 600, 200, 0.12, 0.1); },
  hookOff() { if (!ac) return; tone('triangle', 500, 900, 0.07, 0.07); },
  spark(n) { if (!ac) return; const base = 660 * Math.pow(2, (n % 8) / 12);
    [1, 1.25, 1.5, 2].forEach((m, i) => tone('sine', base * m, base * m * 1.01, 0.22, 0.13, now() + i * 0.045)); },
  checkpoint() { if (!ac) return; [1, 1.5, 2].forEach((m, i) => tone('triangle', 330 * m, 330 * m, 0.4, 0.16, now() + i * 0.09)); },
  respawn() { if (!ac) return; tone('sine', 900, 120, 0.35, 0.2); noise('lowpass', 3000, 200, 0.7, 0.3, 0.2); },
  finish() { if (!ac) return; [0, 4, 7, 12, 16].forEach((s, i) => tone('triangle', 440 * Math.pow(2, s / 12), 440 * Math.pow(2, s / 12), 0.6, 0.15, now() + i * 0.11)); },
  ready() { if (!ac) return; tone('sine', 1300, 1300, 0.05, 0.04); },
};

export function updateWind(speed, hooked) {
  if (!wind) return; const k = Math.min(1, Math.max(0, (speed - 40) / 220));
  wind.g.gain.setTargetAtTime(k * k * 0.5 + (hooked ? 0.04 : 0), ac.currentTime, 0.08);
  wind.f.frequency.setTargetAtTime(250 + k * 1600, ac.currentTime, 0.1);
}

// ---------- позиционный звук ботов: громкость по дистанции, панорама по углу к слушателю ----------
const L = { x: 0, y: 0, z: 0, yaw: 0 };
export function setListener(p, yaw) { L.x = p.x; L.y = p.y; L.z = p.z; L.yaw = yaw; }
export function at(p, fn, vol = 1, ref = 120) {
  if (!ac) return;
  const dx = p.x - L.x, dy = p.y - L.y, dz = p.z - L.z, d = Math.hypot(dx, dy, dz), k = vol * ref / (ref + d);
  if (k < 0.03) return;   // далеко — не тратим узлы
  const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw), pan = d > 1 ? (dx * rx + dz * rz) / d : 0;
  const g = ac.createGain(); g.gain.value = k; const pn = ac.createStereoPanner(); pn.pan.value = pan * 0.8;
  g.connect(pn).connect(master); const prev = out; out = g;
  try { fn(); } finally { out = prev; }
  setTimeout(() => g.disconnect(), 1500);
}
// sfx для бота: те же звуки движения, но из его точки и тише (шаги — только вблизи)
export function botSfx(mover) {
  const w = (name, vol) => (...a) => at(mover.pos, () => sfx[name](...a), vol);
  return { jump: w('jump', 0.5), land: w('land', 0.5), step: w('step', 0.35), dash: w('dash', 0.7), hookFire: w('hookFire', 0.8), hookHit: w('hookHit', 0.6), hookMiss: () => {}, hookOff: w('hookOff', 0.5) };
}

// ---------- бой ----------
Object.assign(sfx, {
  shot() { if (!ac) return; const t = now();   // выстрел игрока: щелчок + удар + хвост
    noise('highpass', 5200, 1800, 0.8, 0.05, 0.35, t); noise('bandpass', 1400, 260, 0.9, 0.16, 0.55, t);
    tone('square', 160, 48, 0.12, 0.3, t); tone('sine', 85, 38, 0.2, 0.35, t); },
  botShot() { if (!ac) return; const t = now();   // выстрел бота: выше и «пластиковее», легко отличить
    tone('sawtooth', 1300, 380, 0.07, 0.16, t); noise('bandpass', 2600, 700, 1.6, 0.1, 0.32, t); tone('sine', 140, 60, 0.1, 0.14, t); },
  charge() { if (!ac) return; const t = now();   // телеграф: нарастающий писк перед очередью
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square';
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(2100, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.6); },
  hit(head) { if (!ac) return; tone('square', head ? 2400 : 1700, head ? 2300 : 1600, 0.04, 0.12); if (head) tone('sine', 3200, 3200, 0.06, 0.08, now() + 0.03); },
  kill() { if (!ac) return; const t = now(); tone('square', 900, 900, 0.05, 0.12, t); [1, 1.5, 2].forEach((m, i) => tone('triangle', 520 * m, 520 * m, 0.22, 0.14, t + 0.04 + i * 0.05));
    noise('lowpass', 1600, 90, 0.7, 0.4, 0.3, t); },
  botDie() { if (!ac) return; tone('sawtooth', 420, 60, 0.5, 0.18); noise('bandpass', 1800, 200, 1.2, 0.45, 0.25); },
  hurt(k) { if (!ac) return; const t = now(); tone('sine', 110, 50, 0.16, 0.3 + 0.3 * k, t); noise('lowpass', 1200, 200, 0.6, 0.12, 0.3, t); },
  whiz() { if (!ac) return; noise('bandpass', 3800, 1600, 4, 0.12, 0.12); },   // пуля рядом
  reload() { if (!ac) return; const t = now(); tone('square', 900, 700, 0.03, 0.06, t); tone('square', 600, 500, 0.03, 0.06, t + 0.5); tone('triangle', 1200, 1500, 0.06, 0.07, t + 0.95); },
  empty() { if (!ac) return; tone('square', 1500, 1400, 0.02, 0.05); },
  die() { if (!ac) return; const t = now(); tone('sine', 300, 40, 0.9, 0.35, t); noise('lowpass', 2400, 80, 0.5, 0.8, 0.3, t); },
});
