// Мир: 7 запечённых кусков мегаструктуры (Blender/Cycles, из форка 3 сайта OXYGEN) + коллайдер BVH по их же треугольникам.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';

export const LOW = -160;   // уровень общего пола
const NAMES = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
const BAKE_K = { c0: 0.28, c1: 0.6, c2: 0.7, c3: 0.6, c4: 0.11, c5: 0.13, c6: 0.12 };   // экспозиция локаций (как на сайте)
const GAME_K = { c0: 1, c1: 1, c2: 0.4, c3: 1, c4: 0.75, c5: 0.75, c6: 1 };              // поправка для игры: сайт темнее, Азия и так светлая

// дымка и общий свет по локациям (по z игрока) — из сайта
const ZONES = [
  { z: 200, haze: [0.004, 0.005, 0.008], k: 0.0004, amb: [0.026, 0.028, 0.036] },
  { z: -700, haze: [0.0060, 0.0080, 0.0120], k: 0.0009, amb: [0.0105, 0.0114, 0.0144] },
  { z: -1400, haze: [0.0060, 0.0080, 0.0120], k: 0.0009, amb: [0.0105, 0.0114, 0.0144] },
  { z: -1530, haze: [0.0060, 0.0075, 0.0110], k: 0.0006, amb: [0.0036, 0.0039, 0.0051] },
  { z: -1860, haze: [0.0150, 0.0170, 0.0225], k: 0.0008, amb: [0.0090, 0.0099, 0.0120] },
  { z: -2440, haze: [0.0150, 0.0170, 0.0170], k: 0.0008, amb: [0.0075, 0.0081, 0.0078] },
  { z: -3440, haze: [0.0060, 0.0100, 0.0180], k: 0.0007, amb: [0.0060, 0.0078, 0.0120] },
  { z: -4460, haze: [0.0110, 0.0120, 0.0150], k: 0.0006, amb: [0.0120, 0.0126, 0.0144] },
  { z: -5120, haze: [0.0110, 0.0120, 0.0150], k: 0.0006, amb: [0.0120, 0.0126, 0.0144] },
  { z: -5240, haze: [0.05, 0.022, 0.008], k: 0.0011, amb: [0.0018, 0.0015, 0.0012] },
];
const smooth = t => t * t * (3 - 2 * t), clamp01 = t => Math.min(1, Math.max(0, t));
export function zoneAt(z) {
  let i = 0; while (i < ZONES.length - 2 && z < ZONES[i + 1].z) i++;
  const a = ZONES[i], b = ZONES[i + 1], t = smooth(clamp01((a.z - z) / (a.z - b.z)));
  const mix = (u, v) => u.map((x, k) => x + (v[k] - x) * t);
  return { haze: mix(a.haze, b.haze), k: a.k + (b.k - a.k) * t, amb: mix(a.amb, b.amb) };
}

// локации для HUD, чекпоинтов и раскладки искр (z — по сайту; потолок — где он есть)
export const AREAS = [
  { id: 'hyp', name: 'Гипостиль', z0: 160, z1: -1480, ceil: LOW + 400 },
  { id: 'shaft', name: 'Колодец', z0: -1480, z1: -1850, ceil: 600 },
  { id: 'asia', name: 'Азия', z0: -1850, z1: -2420, ceil: 650 },
  { id: 'ret', name: 'Ритейл', z0: -2420, z1: -3420, ceil: 700 },
  { id: 'ai', name: 'AI-квартал', z0: -3420, z1: -4440, ceil: LOW + 1050 },
  { id: 'sport', name: 'Спорт', z0: -4440, z1: -5160, ceil: LOW + 950 },
  { id: 'fan', name: 'Вентшахта', z0: -5160, z1: -6540, ceil: 900 },
];
export const areaAt = z => AREAS.find(a => z <= a.z0 && z > a.z1) || (z > 0 ? AREAS[0] : AREAS[AREAS.length - 1]);

export const U = {
  tStain: { value: null }, uHaze: { value: new THREE.Vector3() }, uHazeK: { value: 0 }, uAmb: { value: new THREE.Vector3() },
  uBoost: { value: 3.0 },                         // общая экспозиция лайтмапов для игры (сайт темнее)
  uPl: { value: new THREE.Vector4(0, -1e4, 0, 60) }, uPlC: { value: new THREE.Vector3(0.2, 0.19, 0.18) },   // фонарь игрока
  uHook: { value: new THREE.Vector4(0, -1e4, 0, 0) },   // точка крюка: подсветка
};

// бетонный шейдер сайта (ветка BAKED), без проекторов: лайтмап × процедурный бетон + дымка + фонарь игрока
function bakedMat(lm, ck) {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, { tLM: { value: lm }, uCK: { value: ck } }), side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec2 aLM; attribute vec4 aCol; varying vec2 vLM; varying float vA; varying vec3 vW; varying vec3 vN; varying vec3 vC;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = aCol.rgb; vA = aCol.a; vLM = aLM;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tStain, tLM; uniform float uCK, uBoost, uHazeK; uniform vec3 uHaze, uAmb, uPlC; uniform vec4 uPl, uHook;
      varying vec2 vLM; varying float vA; varying vec3 vW; varying vec3 vN; varying vec3 vC;
      float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vnoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.875; }
      void main() {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        vec3 N = n, alb; float dist = length(vW - cameraPosition);
        if (vA < 0.5) alb = vC; else {
          vec3 a = abs(n); vec2 uv = a.y > a.x && a.y > a.z ? vW.xz : a.x > a.z ? vW.zy : vW.xy;
          vec3 q = vW + n * 13.7;
          float big = fbm(q / 64.0), mid = vnoise(q / 8.0 + 4.1), grain = vnoise(q * 1.7);
          alb = vec3(0.27, 0.262, 0.252) * (0.6 + 0.8 * big * big) * (0.86 + 0.28 * mid) * (0.95 + 0.1 * grain) * (vC.r / 0.45);
          if (dist < 220.0) {   // рельеф бетона только вблизи
            float hgt = vnoise(q * 1.3) * 0.4 + vnoise(q * 4.1) * 0.6;
            vec3 dpx = dFdx(vW), dpy = dFdy(vW); float dhx = dFdx(hgt), dhy = dFdy(hgt);
            vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
            N = normalize(abs(det) * n - sign(det) * (dhx * r1 + dhy * r2) * 0.28 * exp(-dist / 160.0));
          }
          float wall = 1.0 - smoothstep(0.6, 0.9, a.y);
          alb *= mix(1.0, 1.0 - 0.32 * texture2D(tStain, vec2(uv.x / 97.0, uv.y / 900.0)).r, wall);
          float up = min(abs(vW.y + 160.0), abs(vW.y));
          alb *= mix(1.0, mix(0.42, 1.0, smoothstep(0.0, 11.0, up)), wall);
          alb *= mix(1.0, 1.0 - 0.6 * smoothstep(0.35, 0.7, texture2D(tStain, vW.xz / 300.0).g), step(0.9, n.y));
        }
        vec3 lm = texture2D(tLM, vLM).rgb;
        vec3 L = pow(lm * lm, vec3(1.35)) * uCK * uBoost * (0.82 + 0.18 * max(dot(N, n), 0.0) * 1.2) + uAmb * 0.6;
        vec3 dl = uPl.xyz - vW; float d2 = dot(dl, dl), r2 = uPl.w * uPl.w;
        L += uPlC * (0.35 + 0.65 * max(dot(N, dl * inversesqrt(d2 + 1e-4)), 0.0)) * r2 / (r2 + d2);
        vec3 dh = uHook.xyz - vW; L += vec3(1.0, 0.12, 0.08) * uHook.w * 140.0 / (140.0 + dot(dh, dh));
        vec3 c = alb * L;
        float f = 1.0 - exp(-dist * uHazeK); c = mix(c, uHaze, f);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export async function loadWorld(scene, onProgress = () => {}) {
  const texL = new THREE.TextureLoader(), gl = new GLTFLoader();
  const stain = await texL.loadAsync('../assets/concrete/stain.jpg'); stain.wrapS = stain.wrapT = THREE.RepeatWrapping; U.tStain.value = stain;
  const scales = await (await fetch('../assets/baked/scales.json')).json();
  const meshes = [], colGeos = [];
  let done = 0;
  await Promise.all(NAMES.map(async n => {
    const [g, t] = await Promise.all([gl.loadAsync(`../assets/baked/${n}.glb`), texL.loadAsync(`../assets/baked/${n}.jpg`)]);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true;
    const mt = bakedMat(t, BAKE_K[n] * GAME_K[n] * Math.min(scales[n], 40));
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const ge = o.geometry; ge.applyMatrix4(o.matrixWorld);
      ge.setAttribute('aLM', ge.attributes.uv); ge.setAttribute('aCol', ge.attributes.color);
      ge.computeBoundingSphere(); ge.computeBoundingBox();
      const m = new THREE.Mesh(ge, mt); m.name = n; meshes.push(m);
      const c = new THREE.BufferGeometry(); c.setAttribute('position', ge.attributes.position);
      c.setIndex(ge.index ? ge.index : [...Array(ge.attributes.position.count).keys()]);
      colGeos.push(c);
    });
    onProgress(++done / NAMES.length);
  }));
  meshes.forEach(m => scene.add(m));
  const merged = mergeGeometries(colGeos, false);
  const bvh = new MeshBVH(merged, { maxLeafTris: 8 });
  return { meshes, bvh, geometry: merged };
}

const _c = new THREE.Color();
export function updateAtmosphere(z, playerPos, hook) {
  const zn = zoneAt(z);
  U.uHaze.value.fromArray(zn.haze); U.uHazeK.value = zn.k; U.uAmb.value.fromArray(zn.amb);
  U.uPl.value.set(playerPos.x, playerPos.y + 4, playerPos.z, 70);
  if (hook) U.uHook.value.set(hook.x, hook.y, hook.z, 1); else U.uHook.value.w = 0;
  return _c.setRGB(zn.haze[0], zn.haze[1], zn.haze[2]);
}
