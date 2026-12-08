// прелоадер — как на главной: цифра и кольцо плавно догоняют реальную загрузку.
// страница ставит window.__pl.t (0…100); window.__pl.done() — дотянуть до 100 и скрыть
(function () { const L = document.getElementById('loader'); if (!L) return;
  const n = document.getElementById('loadPct'), r = L.querySelector('.pr'), P = window.__pl = { t: 0, v: 0 };
  let last = performance.now();
  const tick = () => { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;   // по времени, а не по кадрам: в фоне не отстаёт
    if (P.v < P.t) P.v += Math.max(22 * dt, (P.t - P.v) * (1 - Math.exp(-dt * 5))); if (P.v > P.t) P.v = P.t;
    const v = Math.floor(P.v + 0.0001); n.textContent = v; r.style.strokeDashoffset = 100 - P.v; L.setAttribute('aria-valuenow', v);
    if (!L.classList.contains('done')) requestAnimationFrame(tick); };
  tick();
  P.done = () => new Promise(res => { P.t = 100; const t0 = performance.now();
    const w = () => (P.v >= 100 || performance.now() - t0 > 4000) ? setTimeout(() => { L.classList.add('done'); res(); }, 450) : setTimeout(w, 50); w(); });
})();
