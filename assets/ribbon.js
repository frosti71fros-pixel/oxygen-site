// общий шейдер светящейся ленты (лендинг, «О нас», «Контакты»). Идеи — из пресетов shader-lab (chromatic / smear / dithering):
// раскалённое ядро; две нити плазмы, закрученные вокруг оси; широкий ореол; кометы-импульсы, бегущие к голове (ореол на них раздувается);
// искры-зёрна. uW — полуширина ядра, uH — полуширина полосы с ореолом, uK — масштаб вдоль ленты (1 — «О нас», ~9 — лендинг)
export const RIBBON_FRAG = `uniform float uDraw, uHead, uS0, uT, uW, uH, uK; varying float vS; varying float vU;
float hash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main(){
  if (uDraw < 0.0) discard;
  float y = vU * uH, lat = abs(y);
  float lon = max(vS - uDraw, 0.0) + max(uS0 - vS, 0.0);           // за концами — круглые торцы
  float d = length(vec2(lat, lon));
  if (d > uH) discard;
  float s = vS / uK, head = exp(-max(uHead - vS, 0.0) / uK / 1.4);
  float ph = fract((s - uT * 2.6) / 4.2);
  float comet = pow(ph, 6.0) * 1.2 + pow(ph, 40.0) * 3.0;
  float tw = s * 3.2 - uT * 5.0, amp = uW * 2.6 * (0.6 + 0.4 * sin(s * 0.7 + uT)), sw = uW * 0.45, o = sin(tw) * amp;
  float ends = smoothstep(uW * 3.0, 0.0, lon);
  float strands = (exp(-pow((y - o) / sw, 2.0)) * (0.55 + 0.45 * cos(tw)) + exp(-pow((y + o) / sw, 2.0)) * (0.55 - 0.45 * cos(tw))) * ends;
  float core = smoothstep(uW, uW * 0.3, d);
  float e = 0.85 + 0.15 * sin(s * 0.6 - uT * 2.2) + comet + 1.6 * head;
  float halo = (exp(-d / (uW * 3.0)) * 0.7 + exp(-d / (uW * 9.0)) * 0.28) * (1.0 + 1.5 * comet);
  float spark = step(0.985, hash(vec3(floor(s * 30.0), floor(vU * 8.0), floor(uT * 12.0)))) * smoothstep(uH, uW * 2.0, lat) * (0.5 + head + comet);
  vec3 hot = vec3(1.0, 0.11, 0.08), red = vec3(1.0, 0.03, 0.035), deep = vec3(0.55, 0.0, 0.04);
  vec3 c = mix(red, hot, core * core * core) * core * 2.2 * e
         + vec3(1.0, 0.16, 0.06) * strands * 1.6 * e
         + mix(deep, red, exp(-d / (uW * 4.0))) * halo * e
         + vec3(1.0, 0.3, 0.15) * spark * 1.6;
  gl_FragColor = vec4(c * smoothstep(uH, uH * 0.55, d), 1.0);
}`;
