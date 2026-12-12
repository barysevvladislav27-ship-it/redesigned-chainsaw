
/* ---------- общие кусочки экранов ---------- */
function armed(label, again, cls, onYes) {
  let timer = 0;
  const b = h('button', { class: cls }, label);
  b.addEventListener('click', async () => {
    if (!b.classList.contains('armed')) {
      b.classList.add('armed');
      b.textContent = again;
      timer = setTimeout(() => { b.classList.remove('armed'); b.textContent = label; }, 4500);
      return;
    }
    clearTimeout(timer);
    b.disabled = true;
    await onYes();
    b.disabled = false;
  });
  return b;
}
function emptyBox(title, text, action) {
  return h('div', { class: 'empty' }, h('b', null, title), text ? h('p', null, text) : null, action || null);
}
function statusBanner() {
  if (S.slow && S.status !== 'error' && S.status !== 'off') {
    return h('div', { class: 'banner', role: 'status' }, S.status === 'ok'
      ? 'Нет связи с хранилищем, поэтому записи на экране могут быть не самыми свежими.'
      : 'Пока не получается загрузить записи. Проверь интернет: когда связь появится, всё загрузится само.');
  }
  if (S.status === 'loading') return h('div', { class: 'banner', role: 'status' }, 'Загружаю твои записи…');
  if (S.status === 'off') return h('div', { class: 'banner', role: 'status' }, 'Здесь ничего не сохранится: у этого окна нет доступа к хранилищу. Открой сайт, войдя в свой аккаунт Claude.');
  if (S.status === 'error') return h('div', { class: 'banner', role: 'status' }, 'Не получается загрузить записи. Проверь интернет и обнови страницу.');
  return null;
}
const ready = () => S.status === 'ok';
function thumbs(ids) {
  if (!ids.length) return null;
  return h('div', { class: 'thumbs' }, ids.map((id, i) => h('div', { class: 'thumb' },
    h('button', { 'aria-label': 'Открыть фото ' + (i + 1), onclick: () => openPhoto(photoUrl(id)) },
      h('img', { src: photoUrl(id), alt: 'Фото ' + (i + 1), loading: 'lazy' })))));
}
function hero(o) {
  const box = h('header', { class: 'hero', 'data-title': o.title, 'data-back': o.back });
  const pct = o.progress && o.progress.total ? Math.round(o.progress.done / o.progress.total * 100) : -1;
  if (pct >= 0) box.dataset.pct = pct;
  box.appendChild(h('div', { class: 'pill' },
    h('button', { class: 'round', 'aria-label': 'Назад', onclick: () => go(o.back) }, art(ICON.back)),
    h('b', null, o.label),
    o.right || null));
  const size = o.title.length > 28 ? ' long' : o.title.length > 14 ? ' mid' : '';
  box.appendChild(h('div', { class: 'hero-body' },
    h('h1', { class: 'hero-title' + size }, o.title),
    o.about ? h('p', { class: 'pre' }, o.about) : null,
    pct >= 0 ? h('div', { class: 'hprog' },
      h('span', { class: 'hbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': o.progress.label }, h('i', { style: 'width:' + pct + '%' })),
      h('small', null, o.progress.label)) : null,
    o.action || null));
  return box;
}
let stickObs = null;
function stickBar(node) {
  if (stickObs) { stickObs.disconnect(); stickObs = null; }
  const hb = node.querySelector('.hero, .tstage, .pstage');
  if (!hb || !('IntersectionObserver' in window)) return;
  const pct = hb.dataset.pct;
  const bar = h('div', { class: 'stick', 'aria-hidden': 'true' },
    h('button', { class: 'round', tabindex: '-1', 'aria-label': 'Назад', onclick: () => go(hb.dataset.back) }, art(ICON.back)),
    h('b', null, hb.dataset.title),
    pct !== undefined ? h('span', { class: 'hbar' }, h('i', { style: 'width:' + pct + '%' })) : null);
  node.appendChild(bar);
  stickObs = new IntersectionObserver((es) => {
    const e = es[es.length - 1];
    const on = !e.isIntersecting && e.boundingClientRect.top < 0;
    bar.classList.toggle('show', on);
    bar.setAttribute('aria-hidden', String(!on));
  });
  stickObs.observe(hb);
}

/* ---------- общие детали нового стиля: верх, витрина, полоски, две колонки ---------- */
function daysTo(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00'), now = new Date();
  now.setHours(0, 0, 0, 0);
  return isNaN(d) ? null : Math.round((d - now) / 86400000);
}
const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function longDate(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(str(iso));
  return m ? parseInt(m[3], 10) + ' ' + MONTH_GEN[parseInt(m[2], 10) - 1] : '';
}
/* «через 3 дня», «завтра», «сегодня», «дата прошла», «дата не указана» */
function untilWord(iso) {
  const d = daysTo(iso);
  return d === null ? 'дата не указана' : d < 0 ? 'дата прошла' : d === 0 ? 'сегодня' : d === 1 ? 'завтра' : 'через ' + plural(d, 'день', 'дня', 'дней');
}
/* экзамены по дате: ближайшие, потом без даты, в конце прошедшие */
function examsByDate(sec) {
  const rank = (x) => { const d = daysTo(x.date); return d === null ? 1e5 : d < 0 ? 2e5 - d : d; };
  return examList(sec).slice().sort((a, b) => rank(a) - rank(b));
}
/* верх страницы: назад, переключатель посередине, кнопка справа */
function npTop(back, backLabel, mid, right) {
  return h('div', { class: 'ttop' },
    back ? h('button', { class: 'round', 'aria-label': backLabel || 'Назад', onclick: () => go(back) }, art(ICON.back)) : null,
    mid || h('span', { class: 'grow' }),
    right || null);
}
/* полоска: части [доля, класс] */
function npBar(parts, label) {
  return h('div', { class: 'xbar', role: label ? 'img' : null, 'aria-label': label || null, 'aria-hidden': label ? null : 'true' },
    parts.filter((p) => p[0] > 0).map((p) => h('i', { class: p[1] || '', style: 'flex:' + p[0] })));
}
/* две колонки на компьютере; на телефоне всё одной лентой */
function npCols(head, a, b, tail) {
  return h('div', { class: 'wrap ncols' },
    h('div', { class: 'ncol-a' }, head || null, a),
    h('div', { class: 'ncol-b' }, b),
    tail ? h('div', { class: 'ncol-t' }, tail) : null);
}
/* крупные узкие заголовки: если самое длинное слово не влезает (например, шрифт не загрузился), уменьшаем размер */
let fitWordsCtx = null;
function fitWords(root) {
  if (!root) return;
  root.querySelectorAll('.ptitle, .hx-name, .xterm').forEach((el) => {
    el.style.fontSize = '';
    const box = el.clientWidth;
    if (!box) return;
    const cs = getComputedStyle(el), start = parseFloat(cs.fontSize);
    const words = el.innerText.split(/\s+/).filter(Boolean);
    if (!words.length) return;
    fitWordsCtx = fitWordsCtx || document.createElement('canvas').getContext('2d');
    let size = start;
    for (; size > 22; size -= 2) {
      fitWordsCtx.font = cs.fontWeight + ' ' + size + 'px ' + cs.fontFamily;
      if (Math.max.apply(null, words.map((w) => fitWordsCtx.measureText(w).width)) <= box) break;
    }
    if (size < start) el.style.fontSize = size + 'px';
  });
}
window.addEventListener('resize', () => fitWords($('app')));
if (document.fonts) document.fonts.addEventListener('loadingdone', () => fitWords($('app')));
/* бусины тем вокруг звезды или по спирали: чем больше выучено, тем ярче */
function beadArt(w, hgt, color, shares, kind, season, seed) {
  const cx = w * (kind === 'spiral' ? 0.64 : 0.74), cy = hgt * (kind === 'spiral' ? 0.58 : 0.6), n = Math.min(shares.length, 14);
  let dots = '';
  for (let i = 0; i < n; i++) {
    const a = kind === 'spiral' ? i * 0.9 : (i / Math.max(n, 1)) * Math.PI * 2 - 1.2;
    const r = kind === 'spiral' ? 18 + i * 7.5 : 56 + (i % 2 ? 10 : -4);
    const op = (0.28 + 0.72 * Math.max(0, Math.min(1, shares[i]))).toFixed(2);
    dots += '<circle cx="' + (cx + Math.cos(a) * r).toFixed(1) + '" cy="' + (cy + Math.sin(a) * r * 0.82).toFixed(1) + '" r="' + (shares[i] > 0.6 ? 6.5 : 5) + '" fill="' + color + '" fill-opacity="' + op + '"/>';
  }
  const ring = kind === 'spiral'
    ? '<path d="' + Array.from({ length: 60 }, (x, i) => (i ? 'L' : 'M') + (cx + Math.cos(i * 0.22) * (12 + i * 1.9)).toFixed(1) + ' ' + (cy + Math.sin(i * 0.22) * (12 + i * 1.9) * 0.82).toFixed(1)).join(' ') + '" fill="none" stroke="' + color + '" stroke-opacity=".28" stroke-dasharray="2 6"/>'
    : '<circle cx="' + cx + '" cy="' + cy + '" r="58" fill="none" stroke="' + color + '" stroke-opacity=".22" stroke-dasharray="2 6"/>'
      /* у экзамена в середине звезда его сессии и снежинки или светлячки вокруг; иначе — точка цвета предмета */
      + (season ? seasonDust(season, w, hgt, season === 'winter' ? 16 : 9, seed) + seasonStar(season, cx, cy, 20) : '<circle cx="' + cx + '" cy="' + cy + '" r="28" fill="' + color + '" fill-opacity=".16"/><circle cx="' + cx + '" cy="' + cy + '" r="12" fill="' + color + '"/>');
  return art('<svg class="nart" viewBox="0 0 ' + w + ' ' + hgt + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + ring + dots + '</svg>');
}
/* витрина без 3D: большое узкое название и бусины тем */
function npStage(o) {
  const size = o.title.length > 16 ? ' long' : o.title.length > 10 ? ' mid' : '';
  return h('section', { class: 'pstage', 'data-title': o.title, 'data-back': o.back || 'home', style: '--c:' + SEC[o.sec].color },
    beadArt(360, 300, SEC[o.sec].color, o.shares || [], o.kind || 'spiral'),
    h('div', { class: 'ttl' }, h('p', null, o.kick), h('h1', { class: 'ptitle' + size }, o.title)));
}
const learnedShare = (t) => { const s = stats(t.id), all = s.def + s.question; return all ? (s.defLearned + s.qLearned) / all : 0; };

/* ---------- главная ---------- */
function homeExCard(x) {
  const c = examStats(x), d = daysTo(x.date), color = SEC[x.section].color;
  /* «Коллоквиум «Электричество»» → «Электричество»: слово «коллоквиум» уже есть строкой выше */
  const m = new RegExp('^' + exWord(x) + '\\s*«(.+)»$', 'i').exec(x.title.trim());
  const name = m ? m[1] : x.title;
  const size = name.length > 26 ? ' long' : name.length > 14 ? ' mid' : '';
  const shares = examTopicStats(x).map((s) => (s.n ? s.k / s.n : 0));
  const season = seasonOf(x);
  return h('a', { class: 'hx ssn-' + season, href: '#topic-' + x.id, style: '--c:' + color },
    beadArt(320, 250, color, shares, 'star', season, x.id),
    h('span', { class: 'hx-ttl' },
      h('span', { class: 'hx-kick' }, h('span', null, h('span', { class: 'exbadge' }, exWord(x)), ', ' + SEC[x.section].name.toLowerCase()), seasonChip(x)),
      h('span', { class: 'hx-name' + size }, name)),
    h('span', { class: 'hx-glass' },
      h('span', { class: 'hx-row' },
        h('span', null, h('small', null, x.date ? longDate(x.date) : 'Дата не указана'), h('b', null, d === null ? 'Укажи дату' : untilWord(x.date).replace(/^./, (m) => m.toUpperCase()))),
        c.q ? h('span', { class: 'tg-chip' }, plural(c.q, 'вопрос', 'вопроса', 'вопросов')) : null),
      c.q ? npBar([[c.learned, 'k'], [c.q - c.learned, '']]) : null,
      h('span', { class: 'hx-facts' },
        c.q ? h('span', null, 'Выучено ', h('b', null, c.learned + ' из ' + c.q)) : h('span', null, 'Вопросы ещё не добавлены'),
        c.q ? h('span', null, c.none ? 'нет конспекта: ' + c.none : c.part ? 'частично: ' + c.part : 'конспект есть ко всем') : null),
      planLine(x) ? h('span', { class: 'hx-plan' }, planLine(x)) : null));
}
function homeExams() {
  const xs = examsByDate().filter((x) => examQs(x).length || x.date);
  if (!xs.length) return null;
  if (xs.length === 1) return h('section', { class: 'hxwrap one' }, h('div', { class: 'hxtrack' }, homeExCard(xs[0])));
  const dots = xs.map((x, i) => h('button', { class: 'hxdot', 'aria-label': (i + 1) + ' из ' + xs.length + ': ' + x.title, 'aria-current': i === 0 ? 'true' : 'false', onclick: () => track.children[i].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' }) }));
  const track = h('div', { class: 'hxtrack', role: 'region', 'aria-label': 'Экзамены, зачёты и коллоквиумы' }, xs.map(homeExCard));
  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = track.children[0].getBoundingClientRect().width + 12;
      const end = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
      const i = end ? xs.length - 1 : Math.max(0, Math.min(xs.length - 1, Math.round(track.scrollLeft / w)));
      dots.forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
    });
  }, { passive: true });
  return h('section', { class: 'hxwrap' }, track, h('div', { class: 'hxdots' }, dots));
}
function readiness(sec) {
  const ts = topicList(sec);
  /* яркая часть полоски — помню, бледная — выучено, но пора повторить */
  const items = repItems(sec), all = items.length;
  const fresh = items.filter((r) => r.st === 'ok').length, due = items.filter((r) => r.st === 'due').length;
  const pct = (n) => (all ? n / all * 100 : 0);
  return h('a', { class: 'rd', href: '#section-' + sec, style: '--c:' + SEC[sec].color },
    h('i', { class: 'dot', 'aria-hidden': 'true' }),
    h('span', { class: 'grow' }, h('b', null, SEC[sec].name),
      h('small', null, all ? 'помню ' + fresh + ' из ' + all + (due ? ', пора повторить ' + due : '') : ts.length ? topicsWord(ts.length) + ', учить пока нечего' : 'пока нет тем')),
    h('span', { class: 'hbar rdbar', role: 'img', 'aria-label': 'Помню ' + fresh + ', пора повторить ' + due + ', всего ' + all },
      h('i', { style: 'width:' + Math.max(pct(fresh), all && !fresh && !due ? 3 : 0) + '%' }),
      due ? h('i', { class: 'due', style: 'width:' + pct(due) + '%' }) : null));
}
function viewHome() {
  const head = h('div', { class: 'home-top' },
    h('h1', { class: 'ptitle' }, 'Моя', h('br'), 'учёба'),
    h('button', { class: 'round', 'aria-label': 'Поиск', onclick: openSearch }, art(ICON.search)),
    h('button', { class: 'round', 'aria-label': 'Копия записей', onclick: openData }, art(ICON.save)));
  const a = [statusBanner()];
  if (ready() && topicList().some((t) => t.example)) {
    a.push(h('div', { class: 'banner' },
      h('span', null, 'Темы с пометкой «пример» показывают, как всё работает. Когда разберёшься, убери их.'),
      armed('Убрать примеры', 'Точно убрать?', 'btn small', removeExamples)));
  } else if (ready() && !S.topics.size) {
    a.push(h('div', { class: 'banner' }, 'Начни с первой темы: выбери раздел и нажми «Новая тема».'));
  }
  const b = [];
  if (ready()) {
    a.push(homeExams(), homeRepeat(), homeWeak(), homeTicket());
    b.push(h('section', { class: 'rdlist' }, h('h2', { class: 'ptitle sm' }, 'Готовность'), SEC_IDS.map(readiness)));
  }
  const last = S.topics.get(lsGet('last') || '');
  if (last && last.kind !== 'exam') a.push(h('a', { class: 'btn wide line', href: '#topic-' + last.id }, 'Продолжить: ' + (last.title.length > 26 ? last.title.slice(0, 25) + '…' : last.title)));
  b.push(h('div', { class: 'sec-grid' }, SEC_IDS.map((id) => h('a', { class: 'sec-card ' + id, href: '#section-' + id, style: '--c:' + SEC[id].color },
    h('span', { class: 'sec-name' }, id === 'math' ? 'Матем.' : SEC[id].name),
    h('small', null, topicList(id).length ? topicsWord(topicList(id).length) : 'нет тем')))));
  return h('div', { class: 'page npage tpage home' }, npCols(head, a, b));
}

/* ---------- раздел ---------- */
function topicCard(t, near) {
  const s = stats(t.id), share = learnedShare(t);
  const due = itemsOf(t.id, 'def').filter((d) => (str(d.text).trim() || str(d.sym).trim()) && repState(d, near.get(t.id)) === 'due').length;
  const bits = [];
  if (t.example) bits.push('пример');
  if (due) bits.push('пора повторить ' + due);
  if (s.def) bits.push((t.section === 'math' ? 'дословно ' : 'определения ') + s.defLearned + ' из ' + s.def);
  if (s.question) bits.push('вопросы ' + s.qLearned + ' из ' + s.question);
  if (s.note) bits.push(plural(s.note, 'конспект', 'конспекта', 'конспектов'));
  return h('a', { class: 'tcard' + (due ? ' due' : ''), href: '#topic-' + t.id, style: '--c:' + SEC[t.section].color },
    h('i', { class: 'dot', 'aria-hidden': 'true', style: 'opacity:' + (s.def + s.question ? 0.3 + 0.7 * share : 0.25).toFixed(2) }),
    h('span', { class: 'grow' },
      h('b', null, t.title),
      h('small', null, bits.length ? bits.join(', ') : t.about || 'пока пусто'),
      s.hwOpen ? h('small', { class: 'hot' }, 'домашка не сделана: ' + s.hwOpen) : null),
    h('span', { class: 'mini', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.round(share * 100) + '%' })));
}
/* стеклянная карточка ближайшего экзамена раздела */
function secExam(sec, topics) {
  const xs = examsByDate(sec), x = xs[0];
  if (!x) {
    return h('div', { class: 'tglass' },
      h('div', { class: 'tg-ex' }, h('span', null, h('small', null, 'Экзамен'), h('b', null, 'Пока не добавлен')), h('span', { class: 'tg-chip' }, topicsWord(topics.length))),
      h('p', { class: 'tg-about' }, 'Экзамен, зачёт или коллоквиум добавляется на карте тем.'),
      h('button', { class: 'btn line', onclick: () => { MapView.focusZone(sec); go('map'); } }, 'Открыть карту'));
  }
  const c = examStats(x), near = nearExams().get(x.id);
  const due = examQs(x).filter((q) => q.learned === true && repState(q, near) === 'due').length;
  return [h('div', { class: 'tglass sexam' },
    h('a', { class: 'tg-ex', href: '#topic-' + x.id },
      h('span', null, h('small', null, exWord(x) + (x.date ? ', ' + longDate(x.date) : '')), h('b', null, x.title)),
      h('span', { class: 'tg-chip' }, untilWord(x.date))),
    c.q ? npBar([[c.learned, 'k'], [c.q - c.learned, '']], 'Выучено ' + c.learned + ' из ' + c.q) : null,
    h('div', { class: 'tg-facts' },
      c.q ? h('span', null, 'Выучено ', h('b', null, c.learned + ' из ' + c.q), due ? ', пора повторить ' + due : '') : h('span', null, 'Вопросы ещё не добавлены'),
      c.q && c.none ? h('span', null, 'без конспекта: ', h('b', null, String(c.none))) : null),
    h('div', { class: 'tg-acts' },
      c.q ? h('a', { class: 'btn line', href: '#ticket-' + x.id }, 'Пробный билет') : h('button', { class: 'btn line', onclick: () => openBulk(x.id) }, 'Добавить вопросы'),
      h('button', { class: 'btn', onclick: () => { go('topic-' + x.id); if (c.q) { S.ui.examTab = 'c'; render(); } } }, c.q ? 'Учить вопросы' : 'Открыть'))),
  xs.length > 1 ? h('div', { class: 'xtopics more-ex' }, xs.slice(1).map((e) => {
    const k = examStats(e);
    return h('a', { class: 'xtp', href: '#topic-' + e.id },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      h('span', { class: 'grow' }, h('b', null, e.title), h('small', null, (e.date ? longDate(e.date) + ', ' : '') + (k.q ? 'выучено ' + k.learned + ' из ' + k.q : 'вопросов пока нет'))),
      h('span', { class: 'mini', 'aria-hidden': 'true' }, h('i', { style: 'width:' + (k.q ? Math.round(k.learned / k.q * 100) : 0) + '%' })));
  })) : null];
}
function viewSection(sec) {
  const topics = topicList(sec), near = nearExams();
  const list = h('div', { class: 'tlist' });
  const fill = () => {
    const q = S.ui.filter.trim().toLowerCase();
    const found = topics.filter((t) => (t.title + ' ' + t.about).toLowerCase().includes(q));
    const groups = new Map();
    found.forEach((t) => { const k = t.chapter || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
    const keys = Array.from(groups.keys()).sort((a, b) => (a ? chapterNo(a) : 1e4) - (b ? chapterNo(b) : 1e4));
    const kids = [];
    keys.forEach((k) => { if (k && keys.length > 0) kids.push(h('p', { class: 'xgrp' }, k)); groups.get(k).forEach((t) => kids.push(topicCard(t, near))); });
    list.replaceChildren.apply(list, kids);
    if (q && !found.length) list.appendChild(h('p', { class: 'sub' }, 'Тем с таким названием нет.'));
  };
  fill();
  const top = npTop('home', 'Назад на главную',
    segmented([['t', 'Темы'], ['x', 'Экзамен']].concat(sec === 'chem' ? [['r', 'Реакции']] : sec === 'math' ? [['s', 'Символы']] : []), 't', (v) => { if (v === 'r') { go('reactions'); return; } if (v === 's') { go('symbols'); return; } if (v !== 'x') return; const ex = examsByDate(sec)[0]; if (ex) go('topic-' + ex.id); else { S.ui.exam.sec = sec; go('exam'); } }, 'Что показать', sec === 'chem' || sec === 'math' ? 'seg4' : ''),
    h('button', { class: 'btn line small', onclick: () => { MapView.focusZone(sec); go('map'); } }, 'На карте'));
  const sems = Array.from(new Set(topics.map((t) => t.sem || 1))).sort();
  const stage = npStage({ sec: sec, title: SEC[sec].name, back: 'home', kind: sec === 'chem' ? 'star' : 'spiral',
    kick: (sems.length === 1 ? sems[0] + ' курс, ' : '') + topicsWord(topics.length), shares: topics.map(learnedShare) });
  const a = [top, stage, ready() ? secExam(sec, topics) : null, statusBanner()];
  const b = [
    topics.length > 6 ? h('label', { class: 'nsearch' }, art(ICON.search), h('input', { id: 'sec-filter', type: 'search', placeholder: 'Найти тему', 'aria-label': 'Найти тему в разделе', value: S.ui.filter, oninput: (e) => { S.ui.filter = e.target.value; fill(); } })) : null,
    ready() && !topics.length ? emptyBox('Здесь появятся твои темы', 'Нажми «Новая тема», дай ей название. Внутри будут определения, конспект, разборы, видео, домашка и вопросы.') : list,
    h('button', { class: 'btn newtopic', disabled: !ready(), onclick: () => openTopicForm(null, sec) }, '+ Новая тема')];
  return h('div', { class: 'page npage tpage' }, npCols(null, a, b));
}

/* ---------- вопрос к зачёту ---------- */
const EXAM_NAME = { zachet: 'Зачёт', session: 'Сессия' };
function questionRow(tid, q) {
  const open = !!S.ui.open[q.id];
  const learned = q.learned === true;
  return h('div', { class: 'item' },
    h('button', { class: 'tick', 'aria-pressed': String(learned), 'aria-label': learned ? 'Выучено. Снять отметку' : 'Отметить как выученный', onclick: () => patchItem(tid, q.id, { learned: !learned }) }, h('i', null, learned ? '✓' : '')),
    h('div', { class: 'grow col', style: 'gap:4px' },
      h('p', { class: 'item-title pre' }, str(q.text)),
      h('p', { class: 'row', style: 'gap:8px' },
        q.verbatim === true ? h('span', { class: 'tag' }, '! дословно') : null),
      open ? h('p', { class: 'pre' }, str(q.answer)) : null,
      h('div', { class: 'row', style: 'gap:16px' },
        str(q.answer) ? h('button', { class: 'linkbtn', 'aria-expanded': String(open), onclick: () => { S.ui.open[q.id] = !open; render(); } }, open ? 'Скрыть ответ' : 'Показать ответ') : null,
        h('button', { class: 'linkbtn', onclick: () => openItemForm(tid, 'question', q.id) }, str(q.answer) ? 'Изменить' : 'Добавить ответ'))));
}

/* ---------- зачёт по всем темам ---------- */
function segmented(options, value, onPick, label, extra) {
  return h('div', { class: 'seg' + (extra ? ' ' + extra : ''), role: 'group', 'aria-label': label },
    options.map((o) => h('button', { 'aria-pressed': String(o[0] === value), onclick: () => onPick(o[0]) }, o[1])));
}
function viewExam() {
  const e = S.ui.exam;
  const topics = topicList(e.sec === 'all' ? null : e.sec);
  const set = (patch) => { Object.assign(e, patch); render(); };
  const xs = examsByDate();
  const a = [
    h('h1', { class: 'ptitle' }, 'Экзамены'),
    statusBanner(),
    ready() ? (xs.length ? h('div', { class: 'xlist' }, xs.map((x) => {
      const c = examStats(x), d = daysTo(x.date);
      return h('a', { class: 'xrow', href: '#topic-' + x.id, style: '--c:' + SEC[x.section].color },
        h('span', { class: 'xd' }, d === null ? '—' : d < 0 ? '✓' : String(d),
          h('small', null, d === null ? 'нет даты' : d < 0 ? 'прошёл' : d === 0 ? 'сегодня' : plural(d, 'день', 'дня', 'дней').replace(/^\d+ /, ''))),
        h('span', { class: 'grow' },
          h('b', null, x.title),
          c.q ? npBar([[c.learned, 'k'], [c.q - c.learned, '']]) : null,
          h('small', null, (x.date ? longDate(x.date) + ', ' : '') + (c.q ? 'выучено ' + c.learned + ' из ' + c.q : 'вопросы ещё не добавлены'))));
    })) : emptyBox('Экзаменов пока нет', 'Экзамен, зачёт или коллоквиум добавляется на карте тем.')) : null];
  const b = [
    h('h2', { class: 'ptitle sm' }, 'Повторить', h('br'), 'все темы'),
    segmented([['all', 'Все'], ['chem', 'Химия'], ['math', 'Матем.'], ['phys', 'Физика']], e.sec, (v) => set({ sec: v, current: null, reveal: false, skip: [] }), 'Раздел'),
    segmented([['defs', 'Определения'], ['questions', 'Вопросы']], e.mode, (v) => set({ mode: v }), 'Что повторять')];
  if (ready()) b.push(e.mode === 'defs' ? examDefs(topics) : examQuestions(topics, set));
  return h('div', { class: 'page npage tpage' }, npCols(null, a, b));
}
function examDefs(topics) {
  const e = S.ui.exam;
  const all = [];
  topics.forEach((t) => itemsOf(t.id, 'def').forEach((d) => all.push({ t: t, d: d })));
  const usable = all.filter((x) => str(x.d.text).trim());
  const blank = all.length - usable.length;
  const note = blank ? h('p', { class: 'sub' }, 'Без текста пока: ' + blank + '. Такие в проверку не попадают, впиши текст в самой теме.') : null;
  if (!usable.length) {
    return [emptyBox('Проверять пока нечего', 'Открой тему и впиши определение. Оно появится здесь.'), note];
  }
  const learned = usable.filter((x) => x.d.learned === true).length, near = nearExams();
  const queue = usable.filter((x) => repState(x.d, near.get(x.t.id)) !== 'ok').sort((a, b) => e.skip.indexOf(a.d.id) - e.skip.indexOf(b.d.id));
  const head = h('p', { class: 'sub', 'aria-live': 'polite' }, 'Помню ' + learned + ' из ' + usable.length);
  if (!queue.length) {
    return [head, emptyBox('На сегодня всё повторено', 'Определения вернутся сами, когда придёт срок. Можно пройти всё заново.',
      armed('Пройти заново', 'Снять все отметки?', 'btn', async () => { for (const x of usable) await patchItem(x.t.id, x.d.id, { learned: false, rep: null }); })), note];
  }
  const cur = queue.find((x) => x.d.id === e.current) || queue[0];
  e.current = cur.d.id;
  const answer = (r) => {
    e.reveal = false;
    e.current = null;
    e.skip = e.skip.filter((id) => id !== cur.d.id);
    rateItem(cur.t.id, cur.d.id, r);
    if (r === 0) e.skip.push(cur.d.id);
    render();
  };
  return [head,
    h('div', { class: 'qcard xdef', style: '--c:' + SEC[cur.t.section].color },
      h('div', { class: 'xdef-top' }, h('a', { href: '#topic-' + cur.t.id }, cur.t.title), h('span', null, 'осталось ' + queue.length)),
      h('div', null,
        h('p', { class: 'sub' }, defExact(cur.t, cur.d) ? 'Определение преподавателя, дословно' : byTeacher(cur.t) ? 'Определение преподавателя, знать смысл' : 'Определение'),
        h('h3', { class: 'xterm' }, str(cur.d.term))),
      e.reveal ? defTextNode(defAnswer(cur.d, cur.t.section)) : h('div', { class: 'bars', role: 'img', 'aria-label': 'Определение скрыто' }, h('i'), h('i'), h('i')),
      e.reveal ? thumbs(photoIds(cur.d)) : null,
      e.reveal
        ? rateRow(cur.d, answer)
        : h('button', { class: 'btn', onclick: () => { e.reveal = true; render(); } }, 'Показать'),
      h('p', { class: 'sub' }, defExact(cur.t, cur.d) ? 'Сначала скажи определение вслух слово в слово, потом открой и сравни.' : 'Сначала скажи определение вслух своими словами, потом открой и сравни.')),
    note];
}
function examQuestions(topics, set) {
  void set;
  const groups = topics.map((t) => ({ t: t, qs: itemsOf(t.id, 'question') })).filter((g) => g.qs.length);
  const total = groups.reduce((n, g) => n + g.qs.length, 0);
  const learned = groups.reduce((n, g) => n + g.qs.filter((q) => q.learned === true).length, 0);
  return [
    total ? h('p', { class: 'sub', 'aria-live': 'polite' }, 'Выучено ' + learned + ' из ' + total) : emptyBox('Вопросов здесь пока нет', 'Открой тему и добавь вопросы. Список от преподавателя можно вставить целиком.'),
    groups.map((g) => h('section', { class: 'col', style: 'gap:10px' },
      h('a', { class: 'xgrp', href: '#topic-' + g.t.id, style: '--c:' + SEC[g.t.section].color }, g.t.title),
      g.qs.map((q) => questionRow(g.t.id, q))))
  ];
}
