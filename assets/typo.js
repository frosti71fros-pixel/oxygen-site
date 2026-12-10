// Типограф: без висячих предлогов и союзов. Неразрывный пробел после коротких слов (в, и, к, на, по, для, без, что…),
// перед тире, перед частицами (же, ли, бы) и между числом и словом. Работает по всему тексту страницы,
// в том числе по тому, что main.js вставляет позже (подписи кейсов, заметки, список) — через MutationObserver.
(() => {
  const NB = ' ';
  const SHORT = /(?<=^|[\s («„"“'—–\-\/])([а-яёa-z]{1,2}|для|без|под|над|при|про|обо|изо|ото|что|как|или|это|все|всё|чем|так|уже|ещё|еще|его|её|их|нас|вас|нам|вам|из-за|из-под|через|перед|между|после|около)\s+(?=\S)/giu;
  const DASH = /\s+([—–])/g;                                   // тире не уходит в начало строки
  const PART = /\s+(же|ли|бы|б)(?=[\s.,!?…:;)»]|$)/giu;       // частицы держатся за предыдущее слово
  const NUM = /(\d)\s+(?=[а-яёa-z%№])/giu;                     // «40 секунд», «2007 год»
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT', 'INPUT', 'OPTION']);
  const fix = s => s.replace(SHORT, `$1${NB}`).replace(SHORT, `$1${NB}`)   // дважды: «и в доме» — оба подряд
    .replace(DASH, `${NB}$1`).replace(PART, `${NB}$1`).replace(NUM, `$1${NB}`);
  const run = root => {
    if (!root) return;
    if (root.nodeType === 3) { const p = root.parentNode; if (p && !SKIP.has(p.nodeName)) { const v = fix(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; } return; }
    if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentNode && SKIP.has(n.parentNode.nodeName)) || !/\s/.test(n.nodeValue) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = w.nextNode(); n; n = w.nextNode()) { const v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
  };
  const start = () => {
    run(document.body);
    new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') run(m.target); else m.addedNodes.forEach(run); }))
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // ===== контакты по всему сайту: телефон — ссылка для звонка; почта — без подчёркивания, с иконкой копирования, клик копирует адрес =====
  // (кнопки с mailto и своим текстом, например «отправить резюме», остаются письмом)
  const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/, PHONE = /\+7\s?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/;
  const ICO_COPY = '<svg class="ml-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
  const ICO_OK = '<svg class="ml-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const cst = document.createElement('style');
  cst.textContent = `a.ml-copy{text-decoration:none!important;display:inline-flex;align-items:center;gap:.35em;cursor:copy;position:relative}
a.ml-copy .ml-ic{width:1em;height:1em;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;opacity:.65;transition:opacity .2s,transform .2s}
a.ml-copy:hover .ml-ic{opacity:1}a.ml-copy.done .ml-ic{opacity:1;color:#f40709;transform:scale(1.15)}
a.ml-copy::after{content:"скопировано";position:absolute;left:50%;bottom:calc(100% + 8px);transform:translate(-50%,6px);padding:6px 10px;border-radius:20px;background:#f40709;color:#E1D9CF;font:12px/1 "AP",monospace;letter-spacing:0;text-transform:none;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .2s,transform .25s;z-index:99}
a.ml-copy.done::after{opacity:1;transform:translate(-50%,0)}
a[href^="tel:"]{text-decoration:none}`;
  const contacts = root => {
    if (!root || root.nodeType !== 1) return;
    // голый текст с почтой или телефоном — в ссылки
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => { const p = n.parentNode; if (!p || SKIP.has(p.nodeName) || p.closest('a,button,label,[contenteditable]')) return NodeFilter.FILTER_REJECT;
      return EMAIL.test(n.nodeValue.replace(/ /g, ' ')) || PHONE.test(n.nodeValue.replace(/ /g, ' ')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    const found = []; for (let n = w.nextNode(); n; n = w.nextNode()) found.push(n);
    found.forEach(n => { const s = n.nodeValue, re = new RegExp(`(${EMAIL.source})|(${PHONE.source.replace(/\\s/g, '[\\s\\u00a0]')})`, 'g'); let m, i = 0; const frag = document.createDocumentFragment();
      while ((m = re.exec(s))) { frag.append(s.slice(i, m.index)); const a = document.createElement('a'); a.textContent = m[0];
        a.href = m[1] ? `mailto:${m[1]}` : `tel:+${m[0].replace(/\D/g, '')}`; frag.append(a); i = m.index + m[0].length; }
      frag.append(s.slice(i)); n.parentNode.replaceChild(frag, n); });
    // ссылки на почту с самим адресом в тексте — копирование
    const links = root.matches && root.matches('a[href^="mailto:"]') ? [root] : [...root.querySelectorAll('a[href^="mailto:"]')];
    links.forEach(a => { if (a.classList.contains('ml-copy')) return; const mail = a.getAttribute('href').slice(7).split('?')[0];
      if (a.textContent.trim().replace(/ /g, '') !== mail) return;
      a.classList.add('ml-copy'); a.setAttribute('aria-label', `скопировать почту ${mail}`); a.insertAdjacentHTML('beforeend', ICO_COPY); });
  };
  const copy = async s => { try { await navigator.clipboard.writeText(s); return true; } catch (e) {
    const t = document.createElement('textarea'); t.value = s; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} t.remove(); return ok; } };
  document.addEventListener('click', async e => { const a = e.target.closest && e.target.closest('a.ml-copy'); if (!a) return; e.preventDefault(); e.stopPropagation();
    const mail = a.getAttribute('href').slice(7).split('?')[0]; if (!(await copy(mail))) { location.href = a.href; return; }
    const ic = a.querySelector('.ml-ic'); if (ic) ic.outerHTML = ICO_OK; a.classList.add('done'); clearTimeout(a._t);
    a._t = setTimeout(() => { a.classList.remove('done'); const i2 = a.querySelector('.ml-ic'); if (i2) i2.outerHTML = ICO_COPY; }, 1600); }, true);
  const goContacts = () => { document.head.appendChild(cst); contacts(document.body);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && !n.closest?.('a.ml-copy') && contacts(n)))).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', goContacts); else goContacts();
  // ===== соцсети в мобильном меню. Ссылки — здесь; пустая ссылка = значок виден, но не нажимается (вписать, когда будут адреса) =====
  // значки — официальные актуальные (Simple Icons v13, CC0; DProfile — знак с dprofile.ru), заливка currentColor
  const SOC = [
    { k: 'tg', name: 'Telegram', url: '', vb: '4.3 6.1 13.6 13.6', d: 'M16.906 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z' },   // только самолётик, без круга
    { k: 'wa', name: 'WhatsApp', url: 'https://wa.me/79633031284', vb: '0 0 24 24', d: 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z' },
    { k: 'ig', name: 'Instagram*', url: '', vb: '0 0 24 24', d: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077' },
    { k: 'be', name: 'Behance', url: '', vb: '0 0 24 24', d: 'M16.969 16.927a2.561 2.561 0 0 0 1.901.677 2.501 2.501 0 0 0 1.531-.475c.362-.235.636-.584.779-.99h2.585a5.091 5.091 0 0 1-1.9 2.896 5.292 5.292 0 0 1-3.091.88 5.839 5.839 0 0 1-2.284-.433 4.871 4.871 0 0 1-1.723-1.211 5.657 5.657 0 0 1-1.08-1.874 7.057 7.057 0 0 1-.383-2.393c-.005-.8.129-1.595.396-2.349a5.313 5.313 0 0 1 5.088-3.604 4.87 4.87 0 0 1 2.376.563c.661.362 1.231.87 1.668 1.485a6.2 6.2 0 0 1 .943 2.133c.194.821.263 1.666.205 2.508h-7.699c-.063.79.184 1.574.688 2.187ZM6.947 4.084a8.065 8.065 0 0 1 1.928.198 4.29 4.29 0 0 1 1.49.638c.418.303.748.711.958 1.182.241.579.357 1.203.341 1.83a3.506 3.506 0 0 1-.506 1.961 3.726 3.726 0 0 1-1.503 1.287 3.588 3.588 0 0 1 2.027 1.437c.464.747.697 1.615.67 2.494a4.593 4.593 0 0 1-.423 2.032 3.945 3.945 0 0 1-1.163 1.413 5.114 5.114 0 0 1-1.683.807 7.135 7.135 0 0 1-1.928.259H0V4.084h6.947Zm-.235 12.9c.308.004.616-.029.916-.099a2.18 2.18 0 0 0 .766-.332c.228-.158.411-.371.534-.619.142-.317.208-.663.191-1.009a2.08 2.08 0 0 0-.642-1.715 2.618 2.618 0 0 0-1.696-.505h-3.54v4.279h3.471Zm13.635-5.967a2.13 2.13 0 0 0-1.654-.619 2.336 2.336 0 0 0-1.163.259 2.474 2.474 0 0 0-.738.62 2.359 2.359 0 0 0-.396.792c-.074.239-.12.485-.137.734h4.769a3.239 3.239 0 0 0-.679-1.785l-.002-.001Zm-13.813-.648a2.254 2.254 0 0 0 1.423-.433c.399-.355.607-.88.56-1.413a1.916 1.916 0 0 0-.178-.891 1.298 1.298 0 0 0-.495-.533 1.851 1.851 0 0 0-.711-.274 3.966 3.966 0 0 0-.835-.073H3.241v3.631h3.293v-.014ZM21.62 5.122h-5.976v1.527h5.976V5.122Z' },
    { k: 'dp', name: 'DProfile', url: '', vb: '0 0 40 40', d: 'M28.327 3.45l8.224 8.223c4.599 4.599 4.599 12.055 0 16.654l-8.224 8.224c-4.599 4.599-12.055 4.599-16.654 0l-8.224-8.224c-4.599-4.599-4.599-12.055 0-16.654l8.224-8.224c4.599-4.599 12.055-4.599 16.654 0zM5.5 24.792v-9.586C5.5 9.846 9.846 5.5 15.207 5.5h9.586c5.361 0 9.707 4.346 9.707 9.707v9.586c0 5.361-4.346 9.707-9.707 9.707h-9.586c-5.361 0-9.707-4.346-9.707-9.707z', rule: 'evenodd' },
  ];  const socHTML = cls => `<div class="${cls}">${SOC.map(s => { const ic = `<svg viewBox="${s.vb}" aria-hidden="true"><path fill="currentColor"${s.rule ? ' fill-rule="evenodd"' : ''} d="${s.d}"/></svg>`;
    return s.url ? `<a href="${s.url}" target="_blank" rel="noopener" aria-label="${s.name}">${ic}</a>` : `<span aria-label="${s.name}" title="${s.name}">${ic}</span>`; }).join('')}</div>`;
  const META = '<span style="font-family:TT,Arial,sans-serif">*</span> Meta, признанной экстремистской и запрещённой на территории РФ'   // звёздочка — обычным шрифтом (в моноширинном AP она выглядит как точка-буллит);
  window.OXY_SOC = { html: socHTML, meta: META };   // страница «Контакты» берёт отсюда ряд соцсетей
  // попап «связаться» (главная): ряд соцсетей внизу, почта и телефон — с воздухом между ними
  const formSoc = () => { const f = document.querySelector('#form form'); if (!f || f.querySelector('.socr')) return;
    const st2 = document.createElement('style');
    st2.textContent = `#form .cts{gap:10px!important}#form .cts a{padding:2px 0}
#form .socw{display:flex;align-items:center;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;margin-top:28px;padding-top:22px;border-top:1px solid rgba(225,217,207,.1)}
#form .socr{display:flex;gap:10px}
#form .socr a,#form .socr span{display:grid;place-items:center;flex:none;aspect-ratio:1;width:46px;height:46px;border-radius:50%;color:#E1D9CF;text-decoration:none;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,0) 60%),rgba(12,9,9,.75);border:1px solid rgba(225,217,207,.16);transition:background .25s,border-color .25s,transform .25s}
#form .socr a:hover{background:#f40709;border-color:#f40709;transform:translateY(-2px)}#form .socr span{cursor:default}
#form .socr svg{width:19px;height:19px}
#form .socw p{margin:0;max-width:34ch;font:11px/1.4 "AP",monospace;color:#6f6862}
@media(max-width:760px){#form .socw{flex-direction:column;align-items:flex-start}#form .socr{width:100%;justify-content:space-between}#form .socr a,#form .socr span{width:min(52px,13vw);height:auto}}`;
    document.head.appendChild(st2);
    const w = document.createElement('div'); w.className = 'socw'; w.innerHTML = socHTML('socr') + `<p>${META}</p>`; f.appendChild(w); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', formSoc); else formSoc();
  // ===== мобильное меню-бургер: строится из пунктов шапки на любой странице; клик по пункту нажимает исходную кнопку (на главной она открывает окна) =====
  const burger = () => {
    const header = document.querySelector('header'); if (!header || header.querySelector('.bg-btn')) return;
    const links = [...header.querySelectorAll('nav a, nav button')], cta = header.querySelector('.pill.cta');
    const st = document.createElement('style');
    st.textContent = `.bg-btn,.bg-menu{display:none}.pill.cta .ml{display:none}
@media(max-width:760px){
header nav{display:none!important}
.bg-btn{display:grid;place-items:center;position:relative;z-index:61;width:50px;height:50px;margin-left:auto;padding:0;border-radius:50%;cursor:pointer;color:var(--cream,#E1D9CF);
  background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 60%),rgba(10,8,8,.8);border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 8px 24px rgba(0,0,0,.45);transition:background .3s,border-color .3s}
.bg-btn i{position:absolute;left:15px;right:15px;height:2px;border-radius:2px;background:currentColor;transition:transform .45s cubic-bezier(.3,.7,.2,1),opacity .25s}
.bg-btn i:nth-child(1){transform:translateY(-4px)}.bg-btn i:nth-child(2){display:none}.bg-btn i:nth-child(3){transform:translateY(4px)}   /* бургер в две полосы */
.bg-open .bg-btn{background:#f40709;border-color:#f40709}.bg-open .bg-btn i:nth-child(1){transform:rotate(45deg)}.bg-open .bg-btn i:nth-child(2){opacity:0;transform:scaleX(0)}.bg-open .bg-btn i:nth-child(3){transform:rotate(-45deg)}
.bg-menu{display:flex;flex-direction:column;position:fixed;inset:0;z-index:60;padding:110px 22px 34px;background:#010101;opacity:0;visibility:hidden;transition:opacity .4s,visibility 0s .4s;overflow:hidden}
.bg-open .bg-menu{opacity:1;visibility:visible;transition:opacity .4s}
.bg-menu::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(60% 45% at 85% 8%,rgba(244,7,9,.45),rgba(244,7,9,0) 70%),radial-gradient(70% 50% at 10% 100%,rgba(255,106,61,.25),rgba(255,106,61,0) 70%);filter:blur(30px);animation:bgGlow 8s ease-in-out infinite alternate}
@keyframes bgGlow{from{transform:translate(0,0) scale(1.1)}to{transform:translate(-4%,3%) scale(1.2)}}
.bg-menu a,.bg-menu button.bg-it{all:unset;display:flex;align-items:baseline;gap:14px;padding:10px 0;border-bottom:1px solid rgba(225,217,207,.1);color:var(--cream,#E1D9CF);font:520 clamp(40px,12vw,58px)/1 "TT",system-ui,sans-serif;letter-spacing:-.025em;cursor:pointer;
  opacity:0;transform:translateY(24px);transition:opacity .5s,transform .6s cubic-bezier(.2,.8,.2,1),color .25s}
.bg-menu a small,.bg-menu .bg-it small{font:13px "AP",monospace;letter-spacing:0;color:#f40709}
.bg-open .bg-menu .bg-it{opacity:1;transform:none}
.bg-menu .bg-it:active{color:#f40709}
.bg-foot{margin-top:auto;display:flex;flex-direction:column;gap:14px;opacity:0;transition:opacity .6s .35s}.bg-open .bg-foot{opacity:1}
.bg-soc{display:flex;justify-content:space-between;gap:10px;margin:auto 0;padding:24px 0}.bg-open .bg-foot{margin-top:0}
.bg-soc a,.bg-soc span{all:unset;box-sizing:border-box;display:grid;place-items:center;flex:none;aspect-ratio:1;width:min(58px,15vw);height:auto;border-radius:50%;cursor:pointer;color:var(--cream,#E1D9CF);background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,0) 60%),rgba(12,9,9,.75);border:1px solid rgba(225,217,207,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.08);transition:background .25s,border-color .25s,transform .25s}
.bg-soc span{cursor:default}
.bg-soc svg{width:21px;height:21px}
.bg-soc a:active{background:#f40709;border-color:#f40709;transform:scale(.95)}
.bg-soc>*{opacity:0;transform:translateY(10px);transition:opacity .45s,transform .55s cubic-bezier(.2,.8,.2,1),background .25s,border-color .25s}.bg-open .bg-soc>*{opacity:1;transform:none}
.bg-open .bg-soc>:nth-child(1){transition-delay:.28s}.bg-open .bg-soc>:nth-child(2){transition-delay:.32s}.bg-open .bg-soc>:nth-child(3){transition-delay:.36s}.bg-open .bg-soc>:nth-child(4){transition-delay:.4s}.bg-open .bg-soc>:nth-child(5){transition-delay:.44s}
.bg-note{margin:2px 0 0;font:10.5px/1.4 "AP",monospace;color:#6f6862}
.bg-foot .bg-c{font:15px "AP",monospace;color:#8d867e;display:flex;flex-direction:column;align-items:flex-start;gap:4px}.bg-foot .bg-c a{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:.4em;padding:11px 0}
.bg-foot .bg-cta{all:unset;cursor:pointer;text-align:center;padding:18px;border-radius:40px;color:#E1D9CF;font:500 18px "TT",sans-serif;border:1px solid rgba(244,7,9,.75);
  background:radial-gradient(55% 130% at 20% 30%,#ff6a3d 0%,rgba(255,106,61,0) 60%),radial-gradient(45% 140% at 80% 70%,#ff9d7a 0%,rgba(255,157,122,0) 55%),radial-gradient(80% 170% at 50% 50%,#f40709 0%,#8c0003 75%);background-size:220% 220%;animation:bgFlow 2.2s ease-in-out infinite alternate;box-shadow:0 8px 28px rgba(244,7,9,.35)}
@keyframes bgFlow{0%{background-position:0% 0%}50%{background-position:100% 40%}100%{background-position:30% 100%}}
html.bg-open{overflow:hidden}
.bg-open header{z-index:70!important;background:none!important}.bg-open header .pill.cta{opacity:0;pointer-events:none}
/* окно из меню: вместо крестика — стрелка назад */
html[data-from-menu] :is(#list,#jobs,#form,#page) .x svg,:is(#list,#page) .x svg{display:none}   /* список кейсов и кейс — всегда стрелка */
html[data-from-menu] :is(#list,#jobs,#form,#page) .x::before,:is(#list,#page) .x::before{content:"";width:22px;height:22px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23E1D9CF' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M19 12H5'/%3E%3Cpath d='m11 6-6 6 6 6'/%3E%3C/svg%3E") no-repeat center/contain}
/* «связаться» на телефоне — круглая кнопка с письмом */
header .pill.cta{width:58px;height:58px;padding:0!important;border-radius:50%!important;display:flex!important;align-items:center;justify-content:center;font-size:0!important;line-height:0!important;letter-spacing:0}
header .pill.cta .ml{display:block;flex:none;width:24px;height:24px;margin:0;position:relative;z-index:2}
/* «листайте» на телефоне — палец свайпает вверх, в левом нижнем углу (вместо мышки) */
.ov.hint.sh{left:16px!important;right:auto!important;bottom:22px!important;transform:none!important}
#arrows.sh{left:16px!important;bottom:22px!important;transform:translateY(8px)!important}#arrows.sh.on{transform:none!important}
.sh .ch{display:none!important}
.sh .ms{width:30px!important;height:40px!important;border:0!important;border-radius:0!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 32' fill='none' stroke='%23E1D9CF' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M9 16V5a2 2 0 0 1 4 0v8'/%3E%3Cpath d='M13 13v-1a2 2 0 0 1 4 0v3'/%3E%3Cpath d='M17 14.5a2 2 0 0 1 4 0V21c0 5-3 9-8 9h-1c-3 0-5-1.5-6.5-4L3 21.5a2 2 0 0 1 3.2-2.4L9 22'/%3E%3C/svg%3E") no-repeat center/contain;animation:swipeUp 1.8s cubic-bezier(.5,0,.3,1) infinite}
.sh .ms::after{display:none!important}
@keyframes swipeUp{0%{transform:translateY(10px) rotate(-45deg);opacity:0}15%{opacity:1}70%{transform:translateY(-12px) rotate(-45deg);opacity:1}100%{transform:translateY(-12px) rotate(-45deg);opacity:0}}
@keyframes swipeTrail{0%,15%{transform:translateY(14px) scaleY(.2);opacity:0}70%{transform:translateY(0) scaleY(1);opacity:1}100%{opacity:0}}
}`;
    document.head.appendChild(st);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bg-btn'; btn.setAttribute('aria-label', 'меню'); btn.setAttribute('aria-expanded', 'false'); btn.innerHTML = '<i></i><i></i><i></i>';
    const menu = document.createElement('div'); menu.className = 'bg-menu'; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'меню');
    if (cta && !cta.querySelector('.ml')) cta.insertAdjacentHTML('beforeend', '<svg class="ml" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>');
    menu.innerHTML = links.map((a, k) => `<button type="button" class="bg-it" data-k="${k}" style="transition-delay:${0.06 + k * 0.06}s">${a.textContent.trim()}</button>`).join('')
      + socHTML('bg-soc') + `<div class="bg-foot">`
      + `<div class="bg-c"><a href="mailto:ask@oxygen-agency.ru">ask@oxygen-agency.ru</a><a href="tel:+78126790559">+7 (812) 679 05 59</a></div>${cta ? '<button type="button" class="bg-cta">связаться с нами</button>' : ''}`
      + `<p class="bg-note">${META}</p></div>`;
    const html = document.documentElement;
    const set = on => { html.classList.toggle('bg-open', on); btn.setAttribute('aria-expanded', on); };
    btn.addEventListener('click', () => set(!html.classList.contains('bg-open')));
    // окно, открытое из меню (кейсы, вакансии, контакты), закрывается стрелкой «назад» — и снова открывается меню
    const fire = el => { set(false); setTimeout(() => { if (el.id || el.tagName === 'BUTTON' || /#(contact|jobs)$/.test(el.getAttribute('href') || '')) { html.dataset.fromMenu = '1'; el.click(); } else location.href = el.href; }, 220); };
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#list .grid a, #form [type=submit]')) delete html.dataset.fromMenu;
      const x = e.target.closest && e.target.closest('#list .x, #jobs .x, #form .x, #page .x');
      if (!x || !html.dataset.fromMenu || !matchMedia('(max-width: 760px)').matches) return; delete html.dataset.fromMenu; setTimeout(() => set(true), 120); }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape') delete html.dataset.fromMenu; });
    menu.querySelectorAll('.bg-it').forEach(b => b.addEventListener('click', () => fire(links[+b.dataset.k])));
    menu.querySelector('.bg-cta')?.addEventListener('click', () => fire(cta));
    addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    header.appendChild(btn); document.body.appendChild(menu);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', burger); else burger();
  // на тач-экранах нет наведения: карточки (превью кейсов, соседние кейсы) «загораются», когда доезжают до середины экрана
  if (matchMedia('(hover: none)').matches) {
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('vis', e.isIntersecting)), { rootMargin: '-38% 0px -38% 0px' });
    const scan = root => (root.querySelectorAll ? root.querySelectorAll('.nc') : []).forEach(el => { if (!el.dataset.io) { el.dataset.io = 1; io.observe(el); } });
    const go = () => { scan(document); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && scan(n.parentNode || n)))).observe(document.body, { childList: true, subtree: true }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  // блик на кнопках шапки идёт за курсором
  addEventListener('pointermove', e => { const b = e.target.closest && e.target.closest('.pill'); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty('--mx', `${e.clientX - r.left}px`); b.style.setProperty('--my', `${e.clientY - r.top}px`); }, { passive: true });
})();
// ===== «связаться с нами» на внутренних страницах: форма всплывает поверх текущей страницы (не уводит на главную);
// закрыли — остались там же. На главной своя такая же форма (index.html #form + main.js), там этот блок не включается.
// Ссылки вида …#contact и …?brief=<кейс>#contact перехватываются; отправка — письмом, как на главной
(() => {
  const ROOT = new URL('..', document.currentScript ? document.currentScript.src : location.href).href;
  const install = () => {
    if (document.getElementById('form')) return;   // главная
    const st = document.createElement('style');
    st.textContent = `
#form,#jobs{position:fixed;inset:0;z-index:80;display:flex;padding:40px 16px;overflow-y:auto;overflow-x:hidden;background:rgba(1,1,1,.8);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);opacity:0;pointer-events:none;visibility:hidden;transition:opacity .35s,visibility 0s .4s}
#form.on,#jobs.on{opacity:1;pointer-events:auto;visibility:visible;transition:opacity .35s}
#form::before,#jobs::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(50% 40% at 80% 10%,rgba(244,7,9,.32),rgba(244,7,9,0) 70%),radial-gradient(60% 45% at 10% 95%,rgba(255,106,61,.16),rgba(255,106,61,0) 70%);filter:blur(30px);opacity:0;transition:opacity .8s}
#form.on::before,#jobs.on::before{opacity:1}
#form form,#jobs .card{position:relative;z-index:1;isolation:isolate;margin:auto;width:min(820px,calc(100vw - 32px));box-sizing:border-box;padding:clamp(28px,3.4vw,52px);border-radius:34px;color:var(--cream,#E1D9CF);
  background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,0) 26%),rgba(8,7,7,.92);border:1px solid rgba(255,255,255,.09);box-shadow:0 30px 80px rgba(0,0,0,.7);
  opacity:0;transform:translateY(36px) scale(.965);filter:blur(10px);transition:transform .7s cubic-bezier(.2,.8,.2,1),opacity .5s,filter .6s}
#form.on form,#jobs.on .card{opacity:1;transform:none;filter:none}
#form .t,#jobs .t{display:block;color:#F40709;font:14px "AP",monospace}
#jobs p{color:#b4aca3;font:clamp(18px,1.5vw,23px)/1.45 "TT",sans-serif;max-width:44ch;margin:0}#jobs .card .send{display:inline-block;margin-top:26px}
#form h2,#jobs h2{color:var(--cream,#E1D9CF);font:520 clamp(52px,6vw,104px)/.88 "TT",sans-serif;letter-spacing:-.025em;margin:14px 0 clamp(26px,3vw,40px);text-transform:lowercase}
#form fieldset{border:0;margin:0 0 22px;padding:0}#form legend{margin-bottom:12px}
#form .ask{display:flex;flex-wrap:wrap;gap:8px}#form .ask label{margin:0}
#form .ask input{position:absolute;opacity:0;width:1px;height:1px}
#form .ask span{display:inline-block;padding:9px 16px;border-radius:30px;border:1px solid rgba(225,217,207,.22);color:var(--cream,#E1D9CF);font:15px "TT",sans-serif;cursor:pointer;transition:background .25s,border-color .25s}
#form .ask input:checked+span{background:#F40709;border-color:#F40709}#form .ask input:focus-visible+span{outline:2px solid #E1D9CF}
#form label{display:block;margin-bottom:18px}#form label>span.t{color:#8d867e;margin-bottom:6px}
#form input,#form textarea{width:100%;box-sizing:border-box;background:none;border:0;border-bottom:1px solid #3a3632;color:var(--cream,#E1D9CF);font:clamp(18px,1.4vw,22px)/1.4 "TT",sans-serif;padding:6px 0 10px;outline:none;resize:none;transition:border-color .25s}
#form input:focus,#form textarea:focus{border-color:#F40709}#form ::placeholder{color:#5d5852}
#form .two{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
#form .pd{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:#8d867e}#form .pd input{width:auto;margin-top:3px;accent-color:#F40709}#form .pd a{color:var(--cream,#E1D9CF)}
#form .note{font-size:13px;color:#8d867e;margin:-6px 0 4px}
#form .row{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:10px}
#form .send,#jobs .send{all:unset;cursor:pointer;padding:17px 36px;border-radius:40px;color:#E1D9CF;font:500 clamp(17px,1.3vw,20px) "TT",sans-serif;border:1px solid rgba(244,7,9,.75);
  background:radial-gradient(55% 130% at 20% 30%,#ff6a3d 0%,rgba(255,106,61,0) 60%),radial-gradient(45% 140% at 80% 70%,#ff9d7a 0%,rgba(255,157,122,0) 55%),radial-gradient(80% 170% at 50% 50%,#f40709 0%,#8c0003 75%);background-size:220% 220%;animation:bgFlow 2.2s ease-in-out infinite alternate;box-shadow:0 8px 28px rgba(244,7,9,.35);transition:background .3s,color .3s}
#form .send:hover,#jobs .send:hover{background:var(--cream,#E1D9CF);color:#010101;border-color:var(--cream,#E1D9CF);animation:none}
#form .cts{display:flex;flex-direction:column;align-items:flex-end;font:13px "AP",monospace}#form .cts a{color:#8d867e;text-decoration:none}#form .cts a:hover{color:var(--cream,#E1D9CF)}
#form .ok{display:none}#form.sent .ok{display:block}#form.sent label,#form.sent .row,#form.sent .ask,#form.sent .two,#form.sent .note{display:none}
#form .x,#jobs .x{position:absolute;top:0;right:-80px;width:60px;height:60px;padding:0;display:grid;place-items:center;border-radius:50%;cursor:pointer;color:var(--cream,#E1D9CF);background:rgba(10,8,8,.7);border:1px solid rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 10px 30px rgba(0,0,0,.5);transition:background .25s,border-color .25s}
:is(#form,#jobs) .x:hover{background:#F40709;border-color:#F40709}:is(#form,#jobs) .x svg{width:24px;height:24px;transition:transform .35s}:is(#form,#jobs) .x:hover svg{transform:rotate(90deg)}
@keyframes bgFlow{0%{background-position:0% 0%}50%{background-position:100% 40%}100%{background-position:30% 100%}}
html.cf-lock{overflow:hidden}
@media(max-width:980px){#form .x,#jobs .x{top:14px;right:14px;width:48px;height:48px}}
@media(max-width:760px){#form .two{grid-template-columns:1fr}#form .row{flex-direction:column-reverse;align-items:stretch;gap:18px}#form .cts{align-items:flex-start;gap:6px;font-size:15px}#form .send{text-align:center;min-height:64px;display:flex;align-items:center;justify-content:center}}
@media(prefers-reduced-motion:reduce){#form form,#form::before,#jobs .card,#jobs::before{transition:none;filter:none}}`;
    document.head.appendChild(st);
    const ASK = ['Нужна кампания к запуску', 'Скоро тендер', 'Нужно мероприятие или промо', 'Хотим выйти на новую аудиторию', 'Нужен спецпроект'];
    const fm = document.createElement('div'); fm.id = 'form'; fm.setAttribute('role', 'dialog'); fm.setAttribute('aria-modal', 'true'); fm.setAttribute('aria-labelledby', 'formH');
    fm.innerHTML = `<form novalidate><button type="button" class="x" aria-label="закрыть"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
    <span class="t">контакты</span><h2 id="formH">Горит? Раздуем</h2>
    <fieldset class="ask"><legend class="t">С чем вы приходите?</legend>${ASK.map(a => `<label><input type="checkbox" name="ask" value="${a}"><span>${a}</span></label>`).join('')}</fieldset>
    <div class="two"><label><span class="t">имя</span><input name="name" autocomplete="name" required></label><label><span class="t">компания</span><input name="company" autocomplete="organization"></label></div>
    <label><span class="t">как связаться</span><input name="contact" placeholder="телефон, почта или телеграм" required></label>
    <label><span class="t">задача</span><textarea name="task" rows="2" placeholder="коротко, что нужно"></textarea></label>
    <label class="pd"><input type="checkbox" name="pd" required><span>согласен на обработку персональных данных по <a href="${ROOT}policy.html" target="_blank">политике</a></span></label>
    <p class="note">приём заявок на сайте ещё не подключён: «отправить» откроет письмо с заявкой в вашей почте</p>
    <div class="row"><button type="submit" class="send">отправить</button><span class="cts"><a href="mailto:ask@oxygen-agency.ru">ask@oxygen-agency.ru</a><a href="tel:+78126790559">+7 (812) 679 05 59</a></span></div>
    <p class="ok">письмо с заявкой открылось в вашей почте — отправьте его, и мы ответим. если почта не открылась, напишите на ask@oxygen-agency.ru или позвоните</p></form>`;
    document.body.appendChild(fm);
    const form = fm.querySelector('form'), html = document.documentElement; let back = null;
    const open = brief => { if (brief) { const h = document.querySelector('h1'); form.elements.task.value = `по мотивам кейса «${(h ? h.textContent : brief).trim()}»\n`; }
      fm.classList.remove('sent'); fm.classList.add('on'); html.classList.add('cf-lock'); back = document.activeElement; setTimeout(() => form.elements.name.focus({ preventScroll: true }), 80); };
    const close = () => { fm.classList.remove('on'); html.classList.remove('cf-lock'); if (back && document.contains(back)) back.focus({ preventScroll: true }); };
    fm.querySelector('.x').addEventListener('click', close);
    fm.addEventListener('click', e => { if (e.target === fm) close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && fm.classList.contains('on')) close(); });
    form.addEventListener('submit', e => { e.preventDefault(); const d = form.elements; let bad = false;
      [d.name, d.contact].forEach(i => { const v = !i.value.trim(); i.style.borderColor = v ? '#F40709' : ''; bad ||= v; });
      const pd = form.querySelector('.pd'); pd.style.color = d.pd.checked ? '' : '#F40709'; bad ||= !d.pd.checked; if (bad) return;
      const asks = [...form.querySelectorAll('input[name=ask]:checked')].map(i => i.value);
      const L = [`Имя: ${d.name.value.trim()}`]; if (d.company.value.trim()) L.push(`Компания: ${d.company.value.trim()}`); L.push(`Контакт: ${d.contact.value.trim()}`);
      if (asks.length) L.push(`С чем приходим: ${asks.join('; ')}`); if (d.task.value.trim()) L.push('', d.task.value.trim());
      location.href = `mailto:ask@oxygen-agency.ru?subject=${encodeURIComponent('Задача с сайта')}&body=${encodeURIComponent(L.join('\n'))}`; fm.classList.add('sent'); });
    // «вакансии» — такое же окно поверх страницы (текст — как на главной)
    const X = '<button type="button" class="x" aria-label="закрыть"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>';
    const jb = document.createElement('div'); jb.id = 'jobs'; jb.setAttribute('role', 'dialog'); jb.setAttribute('aria-modal', 'true'); jb.setAttribute('aria-labelledby', 'jobsH');
    jb.innerHTML = `<div class="card">${X}<span class="t">вакансии</span><h2 id="jobsH">Ищем тех, кто превращает чужие искры в пламя</h2>
      <p>открытые вакансии появятся здесь. если хотите в команду — пришлите портфолио и пару слов о себе</p>
      <a class="send" href="mailto:ask@oxygen-agency.ru?subject=%D0%92%D0%B0%D0%BA%D0%B0%D0%BD%D1%81%D0%B8%D0%B8">написать нам</a></div>`;
    document.body.appendChild(jb);
    let jBack = null;
    const openJ = () => { jb.classList.add('on'); html.classList.add('cf-lock'); jBack = document.activeElement; setTimeout(() => jb.querySelector('.x').focus({ preventScroll: true }), 80); };
    const closeJ = () => { jb.classList.remove('on'); html.classList.remove('cf-lock'); if (jBack && document.contains(jBack)) jBack.focus({ preventScroll: true }); };
    jb.querySelector('.x').addEventListener('click', closeJ);
    jb.addEventListener('click', e => { if (e.target === jb) closeJ(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && jb.classList.contains('on')) closeJ(); });
    // любая кнопка/ссылка «связаться» или «вакансии» на странице открывает окно здесь же
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      const h = a.getAttribute('href');
      if (/#jobs$/.test(h)) { e.preventDefault(); openJ(); return; }
      if (!/#contact$/.test(h)) return; e.preventDefault(); const m = /[?&]brief=([\w-]+)/.exec(h); open(m && m[1]); });
    window.OXY_CONTACT = open; window.OXY_JOBS = openJ;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
