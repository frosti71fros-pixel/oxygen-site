// node tools/build-pages.mjs — статические страницы кейсов, sitemap.xml, robots.txt, llms.txt из cases.js.
// Запускать после любой правки cases.js. 3D-главная ссылается на cases/<id>.html («читать кейс»).
// SITE — адрес боевого домена: пока не выбран, стоит предположение по почте агентства; на черновике всё закрыто noindex.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = process.env.SITE || 'https://oxygen-agency.ru';
const NOINDEX = process.env.INDEX !== '1';   // снять на боевом домене: INDEX=1 node tools/build-pages.mjs
const { CASES } = await import(join(ROOT, 'cases.js'));

// порядок и обложки — как на стенах мегаструктуры (main.js, PJ(...)); ролики — VIDS
const main = readFileSync(join(ROOT, 'main.js'), 'utf8');
const WALL = [...main.matchAll(/PJ\('(\w+)', '([^']+)'/g)].map(m => ({ id: m[1], img: m[2] }));
const VIDS = Object.fromEntries([...main.match(/const VIDS = \{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
const SKIP = new Set(['ai']);   // сводный «ai-продакшн» из старой версии — заменён отдельными кейсами
const ids = [...WALL.map(w => w.id), ...Object.keys(CASES).filter(id => !WALL.some(w => w.id === id))].filter(id => CASES[id] && !SKIP.has(id));
const cover = id => { if (CASES[id].cover) return CASES[id].cover; const w = WALL.find(w => w.id === id); if (w) return `assets/${w.img}.jpg`; const h = (CASES[id].how || []).find(h => h[0]); return h ? h[0] : null; };
const byDir = d => ids.filter(id => CASES[id].dir === d);

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const real = v => v && v !== '—';
const DIRNAME = { atl: 'ATL и AI', btl: 'BTL' };
// ролик, который дальше секунды T показывать нельзя (cases.js: blurFrom): с T поверх кадра — сильное размытие, панель управления остаётся видна
// без полноэкранного режима и «картинки в картинке» — там слой размытия не работает
const blurVideo = (vid, cov, title, T) => `<div class="vb" style="position:relative"><video src="../assets/${vid}.mp4" controls controlslist="nofullscreen nodownload noremoteplayback" disablepictureinpicture muted playsinline preload="none"${cov ? ` poster="../${cov}"` : ''} aria-label="${esc(title)}: ролик" style="display:block;width:100%"></video><div class="vb-f" aria-hidden="true" style="position:absolute;left:0;right:0;top:0;bottom:56px;pointer-events:none;opacity:0;backdrop-filter:blur(60px) saturate(.8);-webkit-backdrop-filter:blur(60px) saturate(.8);background:rgba(1,1,1,.4);border-radius:inherit"></div></div>
<script>(()=>{const w=document.currentScript.previousElementSibling,v=w.querySelector('video'),f=w.querySelector('.vb-f'),u=()=>{f.style.opacity=v.currentTime>=${T}-0.05?1:0};
['timeupdate','seeking','seeked','play','pause','loadeddata'].forEach(e=>v.addEventListener(e,u));(function k(){u();requestAnimationFrame(k)})()})()</script>`;

const ORG = { '@type': ['Organization', 'ProfessionalService'], '@id': `${SITE}/#org`, name: 'Oxygen', url: `${SITE}/`, logo: `${SITE}/assets/logo.svg`,
  description: 'AI-first рекламное агентство из Петербурга: федеральные кампании, бренд-зоны и ивенты, продакшн полного цикла',
  foundingDate: '2007', email: 'ask@oxygen-agency.ru', telephone: '+7 812 679-05-59',
  address: { '@type': 'PostalAddress', streetAddress: 'набережная Мойки, 37', addressLocality: 'Санкт-Петербург', addressCountry: 'RU' }, areaServed: 'RU' };

const head = ({ title, desc, path, img, ld }) => `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${NOINDEX ? '<meta name="robots" content="noindex, nofollow"><!-- черновик: снять на боевом домене (INDEX=1 node tools/build-pages.mjs) -->\n' : ''}<link rel="canonical" href="${SITE}/${path}">
<meta property="og:type" content="article"><meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="Oxygen">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}/${path}">
${img ? `<meta property="og:image" content="${SITE}/${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#010101">
<link rel="icon" href="../assets/iskra.svg"><link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
<link rel="stylesheet" href="../assets/page.css"><script src="../assets/typo.js" defer></script>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>`;

const top = `<a class="skip" href="#main">к содержанию</a>
<header><a href="../" aria-label="Oxygen — на главную"><img src="../assets/logo.svg" alt="Oxygen" width="120" height="22"></a><nav><a class="pill" href="../#cases">кейсы</a><a class="pill" href="../about.html">о нас</a><a class="pill" href="../awards.html">награды</a><a class="pill" href="../#jobs">вакансии</a><a class="pill" href="../contacts.html">контакты</a></nav><a class="pill cta" href="../#contact">связаться с нами</a></header>`;
const foot = `<footer><div><b>Горит? Раздуем</b><a href="mailto:ask@oxygen-agency.ru">ask@oxygen-agency.ru</a><a href="tel:+78126790559">+7 (812) 679 05 59</a><a href="https://yandex.ru/maps/?text=%D0%A1%D0%B0%D0%BD%D0%BA%D1%82-%D0%9F%D0%B5%D1%82%D0%B5%D1%80%D0%B1%D1%83%D1%80%D0%B3%2C%20%D0%BD%D0%B0%D0%B1%D0%B5%D1%80%D0%B5%D0%B6%D0%BD%D0%B0%D1%8F%20%D0%9C%D0%BE%D0%B9%D0%BA%D0%B8%2037" rel="noopener">санкт-петербург, набережная Мойки 37</a></div><a class="priv" href="https://oxygen-agency.ru/privacy" target="_blank" rel="noopener">Политика конфиденциальности</a><p class="t">oxygen · 20_26 · обновлено ${new Date().toISOString().slice(0, 10)}</p></footer>`;

mkdirSync(join(ROOT, 'cases'), { recursive: true });
for (const id of ids) {
  const c = CASES[id], ps = c.pass || {}, list = byDir(c.dir), i = list.indexOf(id), prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
  const client = real(ps.клиент) ? ps.клиент : '', year = real(ps.год) ? ps.год : '';
  const og = existsSync(join(ROOT, `assets/og/${id}.jpg`)) ? `assets/og/${id}.jpg` : (c.cover || null);
  const title = clip(`${c.title}${client ? ` — ${client}` : ''} · кейс Oxygen`, 70);
  const desc = clip([c.task && `задача: ${c.task}`, c.idea && `идея: ${c.idea}`].filter(Boolean).join('. ') || `${c.title} — кейс агентства Oxygen, ${DIRNAME[c.dir]}`, 160);
  const path = `cases/${id}.html`;
  const steps = (c.steps || []).map((st, k) => st.length > 2 ? st : [String(k + 1).padStart(2, '0'), st[0], st[1]]);
  // обложка со старого сайта — первым кадром ленты, дальше прежние кадры и материалы oxygen-agency.ru
  // «портянка» со старого сайта: текст и кадры по порядку; узкие кадры (блок < 700 из 1200) встают в ряд, как на старой странице
  const renderFlow = fl => { const html = []; let row = [];
    const media = ([k, src, w, h, fw]) => { const a = `${esc(c.title)}${client ? ` (${client})` : ''}`;
      return k === 'vid' ? `<video src="../${src}" width="${w}" height="${h}" autoplay muted loop playsinline preload="metadata" aria-label="${a}"></video>` : `<img src="../${src}" width="${w}" height="${h}" alt="${a}" loading="lazy">`; };
    const flush = () => { if (!row.length) return; html.push(row.length === 1 ? `<figure class="fi" style="--w:${(row[0][4] / 1200).toFixed(3)}">${media(row[0])}</figure>` : `<div class="fr">${row.map(m => `<figure style="flex:${m[4]} 1 0">${media(m)}</figure>`).join('')}</div>`); row = []; };
    for (const it of fl) {
      // на старом сайте списки (города) шли столбиком — при разборе склеились в одно слово, разделяем
      if (it[0] === 'txt') { flush(); const s = it[1].replace(/([а-яё])([А-ЯЁ])/g, '$1, $2'); html.push(s.length < 60 && !/[.!?…:;,]$/.test(s) ? `<h3>${esc(s)}</h3>` : `<p>${esc(s).replace(/\n/g, '<br>')}</p>`); continue; }
      if (it[0] === 'br') { flush(); continue; }   // разрыв: следующий ряд картинок начинается заново
      if (it[0] === 'embed') { flush(); html.push(`<figure class="fw"><div style="position:relative;aspect-ratio:16/9;border-radius:inherit;overflow:hidden"><iframe src="${esc(it[1])}" title="${esc(c.title)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div></figure>`); continue; }
      if (it[4] > 0 && it[4] < 700) { row.push(it); continue; }
      flush(); html.push(`<figure class="fw">${media(it)}</figure>`); }
    flush(); return `<section class="flow"><h2>о проекте</h2>${html.join('')}</section>`; };
  const gal = c.flow ? [] : [...(c.cover ? [[c.cover, '', '']] : []), ...(c.how || [])].filter(h => h[0]).filter((h, k, a) => a.findIndex(x => x[0] === h[0]) === k);
  // короткая строка без точки («МАНИФЕСТ», «ТВ-РОЛИК») — подзаголовок раздела, остальное — абзацы
  const paras = a => (a || []).map(p => p.length < 42 && !/[.!?…:]$/.test(p) ? `<h3>${esc(p.toLowerCase())}</h3>` : `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const embed = v => { const [t, vid] = v.split(':'); const src = t === 'y' ? `https://www.youtube-nocookie.com/embed/${vid}` : `https://kinescope.io/embed/${vid}`;
    return `<div class="emb"><iframe src="${src}" title="${esc(c.title)}: ролик" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe></div>`; };
  const vid = VIDS[id], cov = cover(id);
  const crumbs = [['главная', `${SITE}/`], ['кейсы', `${SITE}/#cases`], [DIRNAME[c.dir], `${SITE}/#cases`], [c.title, `${SITE}/${path}`]];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CreativeWork', name: c.title, url: `${SITE}/${path}`, inLanguage: 'ru', ...(client ? { about: client, sponsor: { '@type': 'Organization', name: client } } : {}),
      ...(/^\d{4}$/.test(year) ? { dateCreated: year } : {}), ...(c.task ? { abstract: `${c.task}. ${c.idea || ''}`.trim() } : {}), ...(cov ? { image: `${SITE}/${cov}` } : {}),
      creator: { '@id': `${SITE}/#org` }, ...((c.awards || []).length ? { award: c.awards } : {}), genre: DIRNAME[c.dir] },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], k) => ({ '@type': 'ListItem', position: k + 1, name: n, item: u })) }, ORG] };
  const html = `${head({ title, desc, path, img: og, ld })}
<body>
${top}
<main id="main" class="case">
<nav class="crumbs" aria-label="хлебные крошки"><a href="../">главная</a> / <a href="../#cases">кейсы</a> / <a href="../#cases">${DIRNAME[c.dir]}</a> / <span aria-current="page">${esc(c.title)}</span></nav>
<span class="num t">${i + 1} / ${list.length} · ${DIRNAME[c.dir]}</span>
<h1>${esc(c.title)}</h1>
<dl class="ps">${Object.entries(ps).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}${(c.awards || []).length ? `<div><dt>награды</dt><dd>${c.awards.map(esc).join('<br>')}</dd></div>` : ''}</dl>
${c.task || c.idea ? `<section class="ti">${c.task ? `<div><h2>задача</h2><p class="big">${esc(c.task)}</p></div>` : ''}${c.idea ? `<div><h2>идея</h2><p class="big">${esc(c.idea)}</p></div>` : ''}</section>` : ''}
${!c.flow && (c.about || []).length ? `<section class="ab"><h2>о проекте</h2>${paras(c.about)}</section>` : ''}
${vid ? (c.blurFrom ? blurVideo(vid, cov, c.title, c.blurFrom) : `<video src="../assets/${vid}.mp4" controls muted playsinline preload="none"${cov ? ` poster="../${cov}"` : ''} aria-label="${esc(c.title)}: ролик"></video>`) : ''}
${(c.videos || []).length ? `<div class="vids">${c.videos.map(embed).join('')}</div>` : ''}
${!c.flow && (c.more || []).length ? `<section class="ab more">${paras(c.more)}</section>` : ''}
${c.flow ? renderFlow(c.flow) : ''}
${steps.length ? `<section><h2>как сделали</h2><ol class="steps">${steps.map(([n, a, b]) => `<li><span class="n">${esc(n)}</span><div><b>${esc(a)}</b>${b ? `<p>${esc(b)}</p>` : ''}</div></li>`).join('')}</ol></section>` : ''}
${gal.length ? `<div class="gal${gal.length === 1 ? ' one' : ''}">${gal.map(([src, a, b], k) => `<figure><img src="../${src}" alt="${esc(`${c.title}${client ? ` (${client})` : ''}: ${a || b || `кадр ${k + 1}`}`)}" loading="lazy">${a || b ? `<figcaption><b>${esc(a || '')}</b>${b ? ` — ${esc(b)}` : ''}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
${(c.result || []).length ? `<section><h2>результат</h2><div class="res">${c.result.map(([a, b]) => `<div><b>${esc(a)}</b>${esc(b)}</div>`).join('')}</div></section>` : ''}
${(c.quotes || []).map(([q, who]) => `<blockquote class="q"><p>${esc(q)}</p><cite>${esc(who)}</cite></blockquote>`).join('')}
${(c.credits || []).length ? `<section class="cr"><h2>команда проекта</h2><ul>${c.credits.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
<section class="want"><span class="t">{дальше}</span><p>нужен похожий результат?</p><div class="acts"><a class="btn red" href="../?brief=${id}#contact">хочу так же</a><a class="btn" href="../#cases">все кейсы</a></div></section>
<nav class="nb" aria-label="соседние кейсы">${[[prev, 'prev', '← предыдущий', i === 0 ? list.length : i], [next, 'next', 'следующий →', i + 2 > list.length ? 1 : i + 2]].map(([nid, cls, lab, num]) => { const nc = CASES[nid], ncov = cover(nid), ncl = real((nc.pass || {}).клиент) ? nc.pass.клиент : '';
  return `<a class="nc ${cls}" href="${nid}.html" rel="${cls}"><span class="im">${ncov ? `<img src="../${ncov}" alt="" loading="lazy">` : ''}</span><span class="tx"><span class="t">${lab} · ${num} / ${list.length}</span><b>${esc(nc.title)}</b>${ncl ? `<i>${esc(ncl)}</i>` : ''}</span></a>`; }).join('')}</nav>
</main>
${foot}
<a class="xcl" href="../#cases" aria-label="закрыть кейс — к списку кейсов" title="к списку кейсов (Esc)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></a>
<script>addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,textarea'))return;const go=s=>{const a=document.querySelector(s);if(a)location.href=a.href};if(e.key==='Escape')go('.xcl');else if(e.key==='ArrowRight')go('.nc.next');else if(e.key==='ArrowLeft')go('.nc.prev')})</script>
</body>
</html>
`;
  writeFileSync(join(ROOT, path), html);
}

// список кейсов ссылками — в смысловой слой главной (index.html, между метками <!-- cases:d --> … <!-- /cases:d -->)
{ const ip = join(ROOT, 'index.html'); let h = readFileSync(ip, 'utf8');
  for (const d of ['atl', 'btl']) {
    const ul = `<!-- cases:${d} --><ul>${byDir(d).map(id => { const ps = CASES[id].pass || {}; return `<li><a href="cases/${id}.html">${esc(CASES[id].title)}</a>${real(ps.клиент) ? ` — ${esc(ps.клиент)}` : ''}${real(ps.год) ? `, ${esc(ps.год)}` : ''}</li>`; }).join('')}</ul><!-- /cases:${d} -->`;
    const a = h.indexOf(`<!-- cases:${d} -->`), e = h.indexOf(`<!-- /cases:${d} -->`);
    h = e > a ? h.slice(0, a) + ul + h.slice(e + `<!-- /cases:${d} -->`.length) : h.replace(`<!-- cases:${d} -->`, ul); }
  writeFileSync(ip, h); }

// sitemap, robots, llms
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc><lastmod>${today}</lastmod></url>
${ids.map(id => `  <url><loc>${SITE}/cases/${id}.html</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(ROOT, 'robots.txt'), `# поисковики и ИИ-поиск открыты; обучающие боты (GPTBot, ClaudeBot, Google-Extended) — решение руководства, пока не закрыты
# на черновике страницы закрыты meta robots noindex; на боевом домене — пересобрать с INDEX=1
User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);
const line = id => { const c = CASES[id], ps = c.pass || {}; return `- [${c.title}](${SITE}/cases/${id}.html): ${[real(ps.клиент) && ps.клиент, real(ps.год) && ps.год].filter(Boolean).join(', ')}${c.task ? `. ${c.task}` : ''}`; };
writeFileSync(join(ROOT, 'llms.txt'), `# Oxygen

> AI-first рекламное агентство из Петербурга: федеральные кампании, бренд-зоны и ивенты, продакшн полного цикла. Здесь идеи разгораются, а не тлеют в рутине.

Агентство маркетинговых коммуникаций полного цикла. Основано в 2007 году, 52 специалиста в штате, проекты по всей России, дом — Петербург.

## Что делаем
- ATL и AI: креатив и федеральные кампании, брендинг, дизайн, продакшн (видео, 3d, cg, анимация, съёмка, ИИ-продакшн, звук), диджитал, it-решения, промо.
- BTL: механики и промо-персонал, event (бренд-зоны, фестивали, корпоративы, презентации), MICE, спорт (гонки, марафоны, клубы), промо, продакшн (застройка, декорации, мерч, печать, свет и звук).

## Контакты
- Почта: ask@oxygen-agency.ru
- Телефон: +7 (812) 679 05 59
- Адрес: Санкт-Петербург, набережная Мойки 37

## Кейсы: ATL и AI
${byDir('atl').map(line).join('\n')}

## Кейсы: BTL
${byDir('btl').map(line).join('\n')}
`);
console.log(`страниц кейсов: ${ids.length} (atl ${byDir('atl').length}, btl ${byDir('btl').length}); SITE ${SITE}; noindex ${NOINDEX}`);
