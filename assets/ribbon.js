// общий шейдер светящейся ленты (лендинг, «О нас», «Контакты»). Референс — r&d.023 (AMIANGELIKA):
// линию образуют сами нити — пучок тонких живых волокон, которые плывут волной, местами расходятся, местами рвутся;
// кое-где (редко и неравномерно) из пучка срываются и стекают в сторону широкие «занавеси» света — у корня они изгибаются
// вдоль линии, дальше уходят поперёк, внутри волокнистые и зернистые, к краю гаснут градиентом.
// uW — масштаб толщины пучка, uH — максимальная длина занавеси, uK — масштаб вдоль ленты (1 — «О нас», ~9 — лендинг)
// uFade — длина плавного проявления из прозрачности в начале ленты (0 — без него: например, у куска-изгиба, который продолжает ленту)
export const RIBBON_FRAG = `uniform float uDraw, uHead, uS0, uT, uW, uH, uK, uFade; varying float vS; varying float vU;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + 1.0), f.x), f.y); }
void main(){
  if (uDraw < 0.0) discard;
  float lon = max(vS - uDraw, 0.0) + max(uS0 - vS, 0.0);
  if (length(vec2(vU * uH, lon)) > uH) discard;
  float s = vS / uK, endF = exp(-lon / (uW * 2.5)), head = exp(-max(uHead - vS, 0.0) / uK / 2.0);
  // ---- импульсы: волны яркости бегут к голове; где проходит импульс, пучок вздувается и ярче
  float pp = fract((s - uT * 1.5) / 2.2), pulse = exp(-pow((pp - 0.5) / 0.11, 2.0));
  float pp2 = fract((s - uT * 2.3 + 0.9) / 3.7), pulse2 = exp(-pow((pp2 - 0.5) / 0.05, 2.0));
  float pul = pulse + 0.6 * pulse2;
  // ---- ось ленты гуляет бегущей волной (к голове), амплитуда плавает, у концов волна гаснет
  float wamp = uW * (3.5 + 4.0 * vn(vec2(s * 0.15 - uT * 0.1, 4.0))) * (1.0 + 0.8 * pul) * smoothstep(0.0, 1.2, s - uS0 / uK) * smoothstep(0.0, 1.0, (uDraw / uK - s));
  float yc = wamp * (sin(s * 1.15 - uT * 2.0) * 0.7 + sin(s * 2.7 - uT * 3.3 + 1.3) * 0.3);
  float y = vU * uH - yc, lat = abs(y), side = y >= 0.0 ? 1.0 : -1.0, q = lat / uH;
  // ---- пучок аморфных нитей: сама линия. Нити гуляют по шумовому полю, толщина и яркость текут, местами рвутся и сливаются
  float spread = uW * (0.4 + 2.2 * pow(vn(vec2(s * 0.21 - uT * 0.06, 2.0)), 2.0)) * (1.0 + 1.6 * pul);
  float bundle = 0.0;
  for (int i = 0; i < 7; i++) { float fi = float(i);
    float wav = (vn(vec2(s * (0.8 + fi * 0.17) - uT * (0.5 + fi * 0.07), fi * 3.1)) * 2.0 - 1.0) * 1.3
              + sin(s * (1.6 + fi * 0.23) - uT * (1.2 + fi * 0.1) + fi * 2.1) * 0.45;
    float yi = ((fi / 6.0) * 2.0 - 1.0) * 0.45 * spread + wav * spread;
    float th = uW * (0.07 + 0.2 * vn(vec2(s * 1.9 + fi * 7.0, uT * 0.4 + fi)));            // толщина плавает — нить то тоньше, то шире
    float br = smoothstep(0.25, 0.6, vn(vec2(s * (0.55 + fi * 0.09) - uT * (0.35 + fi * 0.05), fi * 5.3)));   // разрывы, текут
    bundle += exp(-pow((y - yi) / th, 2.0)) * br * (0.5 + 0.5 * h12(vec2(fi, 7.0))) * (uW * 0.16 / th);
  }
  float bglow = exp(-lat / (spread * 1.6 + uW)) * (0.2 + 0.15 * pul);
  // ---- занавеси: редкие, неравномерные; у корня изгибаются вдоль линии
  float bend = side * 0.35 * (1.0 - exp(-q / 0.12));
  float sc = s + bend;
  float cl = vn(vec2(s * 0.07 + 3.0, side * 2.0));                                   // крупные сгущения: где занавесей больше
  float pn = vn(vec2(sc * 0.75 + side * 13.0, uT * 0.09 + side));
  float plume = smoothstep(0.58 - 0.12 * cl, 0.9, pn) * (0.35 + 0.65 * cl);
  float len = 0.2 + 0.8 * pow(vn(vec2(sc * 1.7 + 7.0, side * 3.0 + uT * 0.07)), 1.5) * (0.7 + 0.3 * plume);   // длина рваная, не «ёршик»
  float fall = exp(-q / len * 2.0) * smoothstep(len, len * 0.25, q);
  float fs = sc * 120.0, fib = vn(vec2(fs, q * 1.5 + side * 9.0)), fib2 = vn(vec2(fs * 0.31 + 5.0, q * 2.5 - uT * 0.2));
  float fibers = 0.4 + 0.75 * fib * fib + 0.5 * fib2 * fib2;
  float grain = 0.75 + 0.5 * h12(gl_FragCoord.xy + floor(uT * 20.0) * 17.0);
  float breathe = 0.75 + 0.25 * sin(uT * 1.1 + s * 0.8 + side);
  // редкие длинные волоски: каждый в своей ячейке вдоль ленты, со своей длиной, толщиной и лёгким колыханием; есть не в каждой ячейке
  float hm = smoothstep(0.2, 0.7, pn) * (0.5 + 0.5 * cl);
  float cs = sc * 9.0, ci = floor(cs), hr = h12(vec2(ci, side * 7.0));
  // каждый волосок живёт своей жизнью: в случайных местах прорастает, вытягивается, укорачивается и пропадает (медленный шум по времени)
  float grow = smoothstep(0.32, 0.8, vn(vec2(ci * 0.61 + side * 5.0, uT * (0.18 + 0.2 * hr) + hr * 13.0)));
  float hx = 0.2 + 0.6 * h12(vec2(ci, side * 3.0 + 1.0)) + sin(q * 7.0 + uT * 0.9 + ci) * 0.08 * q
           + (vn(vec2(q * 14.0, ci * 1.7 + uT * 0.8)) - 0.5) * 0.16 * q;                       // шум: волосок дрожит и петляет
  float hw = (0.03 + 0.05 * h12(vec2(ci, 5.0))) * (0.7 + 0.6 * vn(vec2(q * 9.0, ci + uT * 0.5)));
  float hl = (0.55 + 0.9 * h12(vec2(ci, side + 9.0))) * (0.65 + 0.35 * hm) * grow;
  float hair = step(0.4, hr) * step(0.02, grow) * smoothstep(hw, 0.0, abs(fract(cs) - hx)) * exp(-q / max(hl, 0.01) * 1.2) * smoothstep(hl, hl * 0.25, q)
             * (0.55 + 0.9 * vn(vec2(q * 22.0 - uT * 2.2, ci * 3.3)))                           // по волоску бегут мерцающие сгустки
             * (0.5 + 0.5 * sin(uT * (0.7 + hr) + ci * 1.3));
  float nearHead = smoothstep(1.0, 3.5, max(uHead - vS, 0.0) / uK);   // у самого огонька волосков и занавесей нет — иначе от него тянется прямая полоса
  float curtain = (plume * fall * fibers * 0.22 + hair * hm * 1.6) * grain * breathe * smoothstep(0.0, 0.04, q) * nearHead;
  // ---- цвет: градиент от горячего у пучка к глубокому малиновому на краю занавеси
  float e = 0.75 + 1.3 * head + 1.4 * pul;
  vec3 hot = vec3(1.0, 0.16, 0.11), red = vec3(1.0, 0.03, 0.035), crim = vec3(0.6, 0.0, 0.07), deep = vec3(0.25, 0.0, 0.05);
  vec3 cgrad = mix(mix(hot, red, smoothstep(0.0, 0.2, q / len)), mix(crim, deep, smoothstep(0.5, 1.0, q / len)), smoothstep(0.15, 0.6, q / len));
  vec3 c = mix(red, hot, clamp(bundle - 0.8, 0.0, 1.0)) * bundle * 2.0 * e
         + red * bglow * e
         + cgrad * curtain * 2.3 * 0.8;
  float fl = min(uFade, (uDraw - uS0) * 0.6), tailF = uFade > 0.0 ? pow(smoothstep(0.0, fl, vS - uS0), 1.6) : 1.0;   // начало проявляется градиентом
  gl_FragColor = vec4(c * endF * tailF * smoothstep(1.0, 0.8, q), 1.0);
}`;
