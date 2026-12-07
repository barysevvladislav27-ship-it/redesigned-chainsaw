(function () {
'use strict';

const SEC = {
  chem: { name: 'Химия', color: '#FF8A0A', fill: '#2A1204', mark: 'H₂O' },
  math: { name: 'Математика', color: '#A98BFF', fill: '#1A1230', mark: '∫' },
  phys: { name: 'Физика', color: '#2ED3B7', fill: '#06231F', mark: 'F' }
};
const SEC_IDS = ['chem', 'math', 'phys'];
const STEPS = [
  { key: 'notes', title: 'Конспект', kinds: ['note'], target: 'm-notes' },
  { key: 'video', title: 'Видео', kinds: ['video'], target: 'm-media' },
  { key: 'breakdown', title: 'Разбор', kinds: ['breakdown'], target: 'm-media' },
  { key: 'hw', title: 'Домашка', kinds: ['hw'], target: 'm-hw' },
  { key: 'check', title: 'Проверка', kinds: ['def'], target: 'm-defs' }
];

const S = {
  db: null, assets: null, downloads: null,
  status: 'loading',            // loading | ok | off | error
  slow: false,
  got: { topics: false, content: false },
  topics: new Map(), content: new Map(),
  route: { view: 'home', arg: '' },
  ui: { mapSem: Math.min(4, Math.max(1, parseInt(lsGet('mapCourse') || '1', 10) || 1)), routeMode: 't', examTab: 'q', routeAll: false, shown: {}, open: {}, hwDraft: {}, exam: { sec: 'all', mode: 'defs', type: 'all', skip: [], current: null, reveal: false }, quiz: {}, examFilter: 'all', filter: '', rep: { sec: 'all', on: false, queue: [], i: 0, reveal: false, done: 0, all: false }, ticket: null, qmode: {}, pairs: {}, cloze: {}, sym: {} },
  urls: {}, pendingRender: false, renderedKey: ''
};

/* ---------- мелочи ---------- */
const $ = (id) => document.getElementById(id);
const str = (v) => (typeof v === 'string' ? v : '');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const clone = (v) => JSON.parse(JSON.stringify(v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const goodId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length;

function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return n + ' ' + one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return n + ' ' + few;
  return n + ' ' + many;
}
const topicsWord = (n) => (n ? plural(n, 'тема', 'темы', 'тем') : 'пока нет тем');

function safeUrl(raw) {
  let s = str(raw).trim();
  if (!s || /\s/.test(s)) return '';
  if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7);
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : '';
  } catch (e) { return ''; }
}
function dateRu(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(str(iso));
  return m ? m[3] + '.' + m[2] + '.' + m[1] : str(iso);
}
const EXW = { colloq: ['Коллоквиум', 'коллоквиума'], zachet: ['Зачёт', 'зачёта'], '': ['Экзамен', 'экзамена'] };
const exWord = (x, up) => { const w = (EXW[(x && x.etype) || ''] || EXW[''])[0]; return up ? w.toUpperCase() : w; };
const exOf = (x) => (EXW[(x && x.etype) || ''] || EXW[''])[1];
function lsGet(k) { try { return localStorage.getItem('study:' + k); } catch (e) { return null; } }
function lsSet(k, v) { try { if (v === null) localStorage.removeItem('study:' + k); else localStorage.setItem('study:' + k, v); } catch (e) { /* только удобство */ } }

/* ---------- построение элементов (текст всегда вставляется как текст) ---------- */
function h(tag, props) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button' && !(props && props.type)) el.type = 'button';
  for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, kid) {
  if (kid === null || kid === undefined || kid === false) return;
  if (Array.isArray(kid)) kid.forEach((k) => add(el, k));
  else el.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
}
/* только для постоянных рисунков из этого файла, без данных пользователя */
function art(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstChild;
}
/* ---------- сессия: зимняя или летняя ----------
   С сентября по январь — зимняя (сюда же коллоквиумы осеннего семестра), с февраля по август — летняя.
   Если даты нет — по сегодняшнему дню. Цвет предмета остаётся, сезон добавляет снежинку или звезду в листьях */
const SEASON = { winter: { name: 'зимний', c: '#BFE6FF' }, summer: { name: 'летний', c: '#FFD27A' } };
function seasonOf(x) {
  const m = x && /^\d{4}-(\d{2})-\d{2}$/.exec(str(x.date)), mon = m ? Number(m[1]) : new Date().getMonth() + 1;
  return mon >= 9 || mon <= 1 ? 'winter' : 'summer';
}
const leafPath = (x, y, a, k, c) => '<path transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + a.toFixed(0) + ') scale(' + k + ')" d="M0 8C-6 4-6-4 0-8 6-4 6 4 0 8Z" fill="' + c + '"/>';
/* звезда сессии для SVG: снежинка или звезда в венке из листьев; r — радиус */
function seasonStar(season, cx, cy, r) {
  if (season === 'winter') {
    let o = '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 1.3).toFixed(1) + '" fill="#BFE6FF" fill-opacity=".14"/><g transform="translate(' + cx + ' ' + cy + ')" stroke="#EAF8FF" stroke-width="' + (r / 9).toFixed(2) + '" stroke-linecap="round" fill="none">';
    for (let i = 0; i < 6; i++) o += '<g transform="rotate(' + i * 60 + ')"><path d="M0 0V-' + r + 'M0 -' + (r * .62).toFixed(1) + ' -' + (r * .22).toFixed(1) + ' -' + (r * .84).toFixed(1) + 'M0 -' + (r * .62).toFixed(1) + ' ' + (r * .22).toFixed(1) + ' -' + (r * .84).toFixed(1) + '"/></g>';
    return o + '</g>';
  }
  let o = '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 1.3).toFixed(1) + '" fill="#FFD27A" fill-opacity=".14"/>';
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; o += leafPath(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, i * 36 + 90, (r / 24).toFixed(2), i % 2 ? '#9BE37A' : '#6CC04A'); }
  const q = r * 0.62, w = q * 0.24;
  return o + '<path transform="translate(' + cx + ' ' + cy + ')" d="M0 -' + q + ' L' + w + ' -' + w + ' L' + q + ' 0 L' + w + ' ' + w + ' L0 ' + q + ' L-' + w + ' ' + w + ' L-' + q + ' 0 L-' + w + ' -' + w + 'Z" fill="#FFD27A"/>';
}
/* снежинки или светлячки по полю w×h; seed — чтобы у каждого экзамена был свой, но постоянный узор */
function seasonDust(season, w, hgt, n, seed) {
  let s = 7; for (let i = 0; i < str(seed).length; i++) s = (s * 31 + str(seed).charCodeAt(i)) % 2147483647;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  let o = '';
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * hgt;
    if (season === 'winter') {
      const r = 1.6 + rnd() * 2.6, c = (r * .87).toFixed(1), d = (r / 2).toFixed(1);
      o += '<path transform="translate(' + x.toFixed(0) + ' ' + y.toFixed(0) + ')" d="M0 -' + r.toFixed(1) + 'V' + r.toFixed(1) + 'M-' + c + ' -' + d + ' ' + c + ' ' + d + 'M-' + c + ' ' + d + ' ' + c + ' -' + d + '" stroke="#EAF8FF" stroke-opacity="' + (0.25 + rnd() * 0.4).toFixed(2) + '" stroke-width="1" stroke-linecap="round"/>';
    } else {
      const yy = hgt * 0.3 + y * 0.7;
      o += '<circle cx="' + x.toFixed(0) + '" cy="' + yy.toFixed(0) + '" r="5" fill="#FFD27A" fill-opacity=".14"/><circle cx="' + x.toFixed(0) + '" cy="' + yy.toFixed(0) + '" r="1.6" fill="#FFF4C2"/>';
    }
  }
  return o;
}
const SEASON_ICON = {
  winter: '<svg aria-hidden="true" width="13" height="13" viewBox="-10 -10 20 20"><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M0-9V9M-7.8-4.5 7.8 4.5M-7.8 4.5 7.8-4.5"/></g></svg>',
  summer: '<svg aria-hidden="true" width="13" height="13" viewBox="-10 -10 20 20"><path d="M0 9C-7 4.5-7-4.5 0-9 7-4.5 7 4.5 0 9Z" fill="currentColor"/></svg>'
};
/* табличка «зимний экзамен» / «летний зачёт» / «зимний коллоквиум» */
function seasonChip(x) {
  const s = seasonOf(x);
  return h('span', { class: 'tg-chip ssn ssn-' + s }, art(SEASON_ICON[s]), SEASON[s].name + ' ' + exWord(x).toLowerCase());
}
const ICON = {
  map: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
  back: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  search: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  save: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
  play: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>'
};

/* ---------- волны ---------- */
function wavePath(y, amp, height) {
  let d = 'M0 ' + y;
  for (let x = 0; x < 3510; x += 390) {
    d += ' C' + (x + 98) + ' ' + (y - amp) + ' ' + (x + 292) + ' ' + (y + amp) + ' ' + (x + 390) + ' ' + y;
  }
  return d + ' L3510 ' + height + ' L0 ' + height + ' Z';
}
/* волна рисуется один раз маленькой картинкой и размывается уменьшением-увеличением:
   на экране её растягивает видеокарта, поэтому не нужен дорогой фильтр размытия на огромном слое */
function waveCanvas(l, height) {
  try {
    const W = 3510, steps = [24, 12, 6];
    let prev = null;
    for (const k of steps) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(W / k); c.height = Math.ceil(height / k);
      const g = c.getContext('2d');
      if (!g) return null;
      g.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
      if (prev) g.drawImage(prev, 0, 0, c.width, c.height);
      else { g.scale(1 / k, 1 / k); g.fillStyle = l[2]; g.fill(new Path2D(wavePath(l[0], l[1], height))); }
      prev = c;
    }
    return prev;
  } catch (e) { return null; }
}
function waves(host, height, layers) {
  layers.forEach((l, i) => {
    const c = waveCanvas(l, height);
    const box = art('<div class="wl w' + (i + 1) + '">' + (c ? '' : '<svg viewBox="0 0 3510 ' + height + '" preserveAspectRatio="none"><path fill="' + l[2] + '" d="' + wavePath(l[0], l[1], height) + '"/></svg>') + '</div>');
    if (c) box.appendChild(c);
    host.appendChild(box);
  });
  host.appendChild(h('div', { class: 'dots' }));
  return host;
}

/* ---------- сообщения ---------- */
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}
function errorText(e) {
  const c = e && e.code;
  if (c === 'quota_exceeded' || c === 'quota_or_state') return 'Хранилище заполнено. Удали ненужное и попробуй снова.';
  if (c === 'resource_exhausted' || c === 'rate_limited') return 'Слишком много действий подряд. Подожди немного и повтори.';
  if (c === 'invalid_argument') return 'Не получилось сохранить. Возможно, текст слишком длинный.';
  if (c === 'revoked' || c === 'not_granted') return 'Пропал доступ к сохранению. Обнови страницу.';
  if (c === 'too_large') return 'Файл слишком большой.';
  return 'Не сохранилось. Проверь интернет и попробуй ещё раз.';
}
function withTimeout(p, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej({ code: 'unavailable' }), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}
/* любая запись идёт через attempt: true — сохранено, false — нет (сообщение уже показано) */
async function attempt(fn) {
  if (!S.db) { toast('Сохранение сейчас недоступно, поэтому ничего не записано.'); return false; }
  try { await withTimeout(fn(), 15000); return true; } catch (first) {
    let e = first;
    if (e && e.code === 'unavailable') {
      await sleep(700 + Math.random() * 600);
      try { await withTimeout(fn(), 15000); return true; } catch (second) { e = second; }
    }
    toast(errorText(e));
    return false;
  }
}
