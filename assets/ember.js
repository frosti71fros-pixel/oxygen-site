// огонёк: живая сфера из частиц со складками (реф — TouchDesigner «particles are fun»): оболочка из точек дышит,
// по ней текут вмятины-занавеси, часть частиц отрывается и улетает искрами, яркость пульсирует.
// Вешается ребёнком на спрайт свечения; update() возвращает пульс 0…1 — им же качается свечение. R — радиус в долях спрайта
import * as THREE from 'three';
export function emberSphere(R = 0.17, N = 900) {
  const dir = new Float32Array(N * 3), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    dir.set([s * Math.cos(a), u, s * Math.sin(a)], i * 3); rnd[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uT: { value: 0 }, uR: { value: R }, uPx: { value: 1.6 * Math.min(2, devicePixelRatio || 1) }, uO: { value: 1 }, uP: { value: 0 } },
    vertexShader: `uniform float uT, uR, uPx, uP; attribute float aR; varying float vR; varying float vF; varying float vA;
      void main(){
        vec3 d = position; float c = cos(uT * 0.35), s = sin(uT * 0.35); d = vec3(c * d.x + s * d.z, d.y, -s * d.x + c * d.z);
        float f1 = sin(dot(d, vec3(3.1, 1.7, 2.3)) * 2.2 + uT * 1.3), f2 = sin(dot(d, vec3(-1.3, 2.9, 0.7)) * 2.8 - uT * 1.7);
        float fold = pow(max(f1 * f2, 0.0), 2.0);
        float r = uR * (1.0 - 0.34 * fold + (aR - 0.5) * 0.06) * (0.93 + 0.12 * uP);       // дыхание
        float life = fract(uT * (0.25 + aR * 0.35) + aR * 17.0);                            // каждая 8-я частица отрывается искрой
        float fly = aR > 0.875 ? life : 0.0;
        r *= 1.0 + fly * fly * 1.4;
        vR = aR; vF = fold; vA = aR > 0.875 ? (1.0 - life) : 1.0;
        vec4 mv = modelViewMatrix * vec4(d * r, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (0.55 + aR * 0.9) * (0.9 + 0.3 * uP);
      }`,
    fragmentShader: `uniform float uO, uP; varying float vR; varying float vF; varying float vA;
      void main(){ vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(p));
        vec3 c = mix(vec3(1.0, 0.3, 0.24), vec3(1.0, 0.04, 0.05), vR) * (1.1 + 1.3 * vF) * (0.75 + 0.9 * uP);
        gl_FragColor = vec4(c * a * vA * uO, 1.0); }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6;
  return { pts, update(t, opacity) {
    const p = Math.min(1, Math.max(0, 0.5 + 0.38 * Math.sin(t * 2.3) + 0.12 * Math.sin(t * 5.7 + 1.3)));   // неровный живой пульс
    mat.uniforms.uT.value = t; mat.uniforms.uO.value = opacity; mat.uniforms.uP.value = p; return p; } };
}
// свечение без белого ядра: тёплый центр приглушён, чтобы сквозь него читалась сфера
export function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,150,120,0.75)'); g.addColorStop(0.16, 'rgba(255,80,50,0.55)'); g.addColorStop(0.3, 'rgba(250,40,22,0.3)'); g.addColorStop(0.5, 'rgba(244,20,14,0.16)'); g.addColorStop(0.75, 'rgba(244,7,9,0.05)'); g.addColorStop(1, 'rgba(244,7,9,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
