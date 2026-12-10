// общий шейдер светящейся ленты (лендинг, «О нас», «Контакты»).
// Тонкая раскалённая нить, от которой в стороны стекают «занавеси» света (референс — r&d.023, AMIANGELIKA):
// длина занавесей плавает по шумовому полю вдоль ленты и медленно течёт во времени (аморфно), внутри — волокна, поперёк ленты,
// и зерно; цвет — градиент от горячего красного у нити к глубокому малиновому на краю. Кометы-импульсы бегут к голове.
// uW — полуширина ядра, uH — максимальная длина занавеси, uK — масштаб вдоль ленты (1 — «О нас», ~9 — лендинг)
export const RIBBON_FRAG = `uniform float uDraw, uHead, uS0, uT, uW, uH, uK; varying float vS; varying float vU;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + 1.0), f.x), f.y); }
void main(){
  if (uDraw < 0.0) discard;
  float y = vU * uH, lat = abs(y), side = y >= 0.0 ? 1.0 : -1.0;
  float lon = max(vS - uDraw, 0.0) + max(uS0 - vS, 0.0);              // за концами — круглые торцы
  float d = length(vec2(lat, lon));
  if (d > uH) discard;
  float s = vS / uK, head = exp(-max(uHead - vS, 0.0) / uK / 1.6);
  float ph = fract((s - uT * 2.2) / 5.0), comet = pow(ph, 8.0) * 0.9 + pow(ph, 50.0) * 1.8;
  // аморфная длина занавеси: два слоя шума, текут в разные стороны, у каждой стороны свой
  float n = vn(vec2(s * 0.32 - uT * 0.12, side * 7.3)) * 0.65 + vn(vec2(s * 1.05 + uT * 0.21, side * 3.1 + 11.0)) * 0.35;
  float reach = uH * (0.08 + 0.92 * pow(n, 1.8)) * (0.75 + 0.5 * head);
  float t = lat / reach;
  float curtain = exp(-t * 3.2) * (1.0 - smoothstep(0.75, 1.0, t)) * exp(-lon / (uW * 2.0));
  // волокна поперёк ленты, слегка изгибаются по мере удаления от нити; зерно
  float fs = s * 55.0 + sin(lat / uH * 5.0 + s * 2.0) * 0.8;
  float fib = vn(vec2(fs, lat / uH * 1.2 + side * 9.0)), fib2 = vn(vec2(fs * 2.7, lat / uH * 2.0 + 3.0));
  float fibers = 0.06 + 1.7 * fib * fib * fib + 0.25 * fib2 * fib2;      // контрастные волокна с тёмными промежутками
  float grain = 0.82 + 0.36 * h12(gl_FragCoord.xy + floor(uT * 24.0) * 17.0);
  float core = smoothstep(uW, uW * 0.3, d);
  float e = 0.85 + comet + 1.5 * head;
  vec3 hot = vec3(1.0, 0.13, 0.09), red = vec3(1.0, 0.03, 0.035), crim = vec3(0.62, 0.0, 0.07), deep = vec3(0.28, 0.0, 0.05);
  vec3 grad = mix(mix(hot, red, smoothstep(0.0, 0.25, t)), mix(crim, deep, smoothstep(0.5, 1.0, t)), smoothstep(0.15, 0.6, t));
  vec3 c = mix(red, hot, core * core * core) * core * 2.2 * e
         + grad * curtain * fibers * grain * (0.55 + 0.75 * n) * 1.5 * (0.8 + 0.6 * comet + 0.9 * head)
         + red * exp(-d / (uW * 2.5)) * 0.5 * e;                       // тонкое свечение вокруг самой нити
  gl_FragColor = vec4(c * smoothstep(uH, uH * 0.7, d), 1.0);
}`;
