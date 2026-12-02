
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
  const hb = node.querySelector('.hero');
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

/* ---------- главная: пульт подготовки ---------- */
function daysTo(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00'), now = new Date();
  now.setHours(0, 0, 0, 0);
  return isNaN(d) ? null : Math.round((d - now) / 86400000);
}
function homeExCard(x) {
  const c = examStats(x), d = daysTo(x.date);
  const big = d === null ? null : d === 0 ? 'сегодня' : d < 0 ? 'дата прошла' : null;
  return h('a', { class: 'hx', href: '#topic-' + x.id, style: '--c:' + SEC[x.section].color },
    h('span', { class: 'hx-top' }, h('span', { class: 'exbadge' }, exWord(x, true)), h('b', null, SEC[x.section].name)),
    h('span', { class: 'hx-name' }, x.title),
    d !== null && d > 0
      ? h('span', { class: 'hx-days' }, h('strong', null, String(d)), h('span', null, plural(d, 'день', 'дня', 'дней').replace(/^\d+ /, ''), h('br'), 'осталось'))
      : h('span', { class: 'hx-days' }, h('span', null, big || 'Укажи дату — тут будет счётчик дней')),
    c.q ? [coverBar(c), h('small', null, plural(c.q, 'вопрос', 'вопроса', 'вопросов') + ': ' + c.full + ' есть в конспектах, ' + c.part + ' частично, ' + c.none + ' нет')] : null);
}
/* экзамены, зачёты и коллоквиумы листаются вбок: сначала ближайшие по дате, потом без даты, в конце прошедшие */
function homeExams() {
  const rank = (x) => { const d = daysTo(x.date); return d === null ? 1e5 : d < 0 ? 2e5 - d : d; };
  const xs = examList().filter((x) => examQs(x).length || x.date).sort((a, b) => rank(a) - rank(b));
  if (!xs.length) return null;
  if (xs.length === 1) return homeExCard(xs[0]);
  const dots = xs.map((x, i) => h('button', { class: 'hxdot', 'aria-label': (i + 1) + ' из ' + xs.length + ': ' + x.title, 'aria-current': i === 0 ? 'true' : 'false', onclick: () => track.children[i].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' }) }));
  const track = h('div', { class: 'hxtrack', role: 'region', 'aria-label': 'Экзамены, зачёты и коллоквиумы' }, xs.map(homeExCard));
  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = track.children[0].getBoundingClientRect().width + 10;
      const end = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
      const i = end ? xs.length - 1 : Math.max(0, Math.min(xs.length - 1, Math.round(track.scrollLeft / w)));
      dots.forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
    });
  }, { passive: true });
  return h('section', { class: 'hxwrap' }, track, h('div', { class: 'hxdots' }, dots));
}
function toRepeat() {
  const out = [];
  topicList().forEach((t) => itemsOf(t.id, 'def').forEach((d) => {
    if (d.learned !== true && (str(d.text).trim() || str(d.sym).trim())) out.push({ rank: d.red ? 0 : 1, sec: t.section, title: str(d.term) || 'Определение', sub: SEC[t.section].name + (d.red ? ' · выделено красным' : ' · определение'), href: '#topic-' + t.id });
  }));
  examList().forEach((x) => examQs(x).forEach((q) => {
    if (q.learned !== true) out.push({ rank: 2, sec: x.section, title: (q.n ? q.n + '. ' : '') + str(q.text), sub: SEC[x.section].name + ' · вопрос экзамена', href: '#topic-' + x.id });
  }));
  return out.sort((a, b) => a.rank - b.rank);
}
function readiness(sec) {
  const ts = topicList(sec);
  let all = 0, got = 0;
  ts.forEach((t) => itemsOf(t.id, 'def').forEach((d) => { all++; if (d.learned === true) got++; }));
  examList(sec).forEach((x) => examQs(x).forEach((q) => { all++; if (q.learned === true) got++; }));
  const pct = all ? Math.round(got / all * 100) : 0;
  return h('a', { class: 'rd', href: '#section-' + sec, style: '--c:' + SEC[sec].color },
    h('span', { class: 'rd-top' }, h('b', null, SEC[sec].name), h('span', null, topicsWord(ts.length))),
    h('span', { class: 'hbar' }, h('i', { style: 'width:' + Math.max(pct, all ? 2 : 0) + '%' })),
    h('small', null, all ? 'выучено ' + got + ' из ' + all + ' (определения и вопросы экзамена)' : 'пока нечего учить'));
}
function viewHome() {
  const root = h('div', { class: 'wrap home' });
  root.appendChild(h('div', { class: 'home-top' },
    h('h1', null, 'Моя учёба'),
    h('button', { class: 'round', 'aria-label': 'Поиск', onclick: openSearch }, art(ICON.search)),
    h('button', { class: 'round', 'aria-label': 'Копия записей', onclick: openData }, art(ICON.save))));

  add(root, statusBanner());
  if (ready() && topicList().some((t) => t.example)) {
    root.appendChild(h('div', { class: 'banner' },
      h('span', null, 'Темы с пометкой «пример» показывают, как всё работает. Когда разберёшься, убери их.'),
      armed('Убрать примеры', 'Точно убрать?', 'btn small', removeExamples)));
  } else if (ready() && !S.topics.size) {
    root.appendChild(h('div', { class: 'banner' }, 'Начни с первой темы: выбери раздел и нажми «Новая тема».'));
  }

  if (ready()) {
    add(root, homeExams());
    const rep = toRepeat();
    root.appendChild(h('section', { class: 'panel' },
      h('h2', { class: 'h2 small' }, 'Сегодня повторить'),
      rep.length ? rep.slice(0, 3).map((r) => h('a', { class: 'rrow', href: r.href, style: '--c:' + SEC[r.sec].color },
        h('i', { 'aria-hidden': 'true' }),
        h('span', { class: 'grow' }, h('b', null, r.title), h('small', null, r.sub)))) : h('p', { class: 'sub' }, 'Пока нечего повторять: всё отмечено «Помню» или определений ещё нет.'),
      rep.length ? h('button', { class: 'btn yellow wide', onclick: () => { Object.assign(S.ui.exam, { sec: 'all', mode: 'defs', current: null, reveal: false, skip: [] }); go('exam'); } }, 'Начать повтор') : null));
    root.appendChild(h('section', { class: 'col' }, h('h2', { class: 'h2 small' }, 'Готовность'), SEC_IDS.map(readiness)));
  }

  const last = S.topics.get(lsGet('last') || '');
  if (last && last.kind !== 'exam') root.appendChild(h('a', { class: 'btn wide light', href: '#topic-' + last.id }, 'Продолжить: ' + (last.title.length > 26 ? last.title.slice(0, 25) + '…' : last.title)));

  root.appendChild(h('div', { class: 'sec-grid' }, SEC_IDS.map((id) => h('a', { class: 'sec-card ' + id, href: '#section-' + id, style: '--c:' + SEC[id].color },
    h('span', { class: 'sec-mark', 'aria-hidden': 'true' }, SEC[id].mark),
    h('span', { class: 'sec-name' }, SEC[id].name)))));
  return root;
}

/* ---------- раздел ---------- */
function topicCard(t) {
  const s = stats(t.id);
  const chips = [];
  if (t.example) chips.push(h('span', { class: 'chip' }, 'пример'));
  if (s.def) chips.push(h('span', { class: 'chip' }, 'дословно: ' + s.defLearned + ' из ' + s.def));
  if (s.question) chips.push(h('span', { class: 'chip' }, 'вопросы: ' + s.qLearned + ' из ' + s.question));
  if (s.note) chips.push(h('span', { class: 'chip' }, plural(s.note, 'конспект', 'конспекта', 'конспектов')));
  if (s.hwOpen) chips.push(h('span', { class: 'chip hot' }, 'домашка не сделана: ' + s.hwOpen));
  return h('a', { class: 'tcard', href: '#topic-' + t.id, style: '--c:' + SEC[t.section].color },
    h('b', null, t.title),
    t.about ? h('p', { class: 'clamp' }, t.about) : null,
    chips.length ? h('span', { class: 'chips' }, chips) : null);
}
function viewSection(sec) {
  const topics = topicList(sec);
  const list = h('div', { class: 'col', style: 'gap:16px;padding-right:6px' });
  const fill = () => {
    const q = S.ui.filter.trim().toLowerCase();
    const found = topics.filter((t) => (t.title + ' ' + t.about).toLowerCase().includes(q));
    list.replaceChildren.apply(list, found.map(topicCard));
    if (q && !found.length) list.appendChild(h('p', { class: 'sub' }, 'Тем с таким названием нет.'));
  };
  fill();
  return h('div', { class: 'page' },
    hero({ back: 'home', label: 'Раздел', title: SEC[sec].name, about: ready() ? topicsWord(topics.length) : '',
      right: h('button', { class: 'btn line small', onclick: () => { const ex = examList(sec)[0]; if (ex) go('topic-' + ex.id); else { S.ui.exam.sec = sec; go('exam'); } } }, 'Экзамен') }),
    h('div', { class: 'wrap col', style: 'gap:18px' },
      statusBanner(),
      examList(sec).map((x) => h('div', { style: 'margin-top:24px' }, examCard(x))),
      h('div', { class: 'row', style: 'margin-top:24px' },
        h('button', { class: 'btn grow', disabled: !ready(), onclick: () => openTopicForm(null, sec) }, '+ Новая тема'),
        h('button', { class: 'btn line', onclick: () => { MapView.focusZone(sec); go('map'); } }, 'На карте')),
      topics.length > 6 ? h('label', { class: 'line-field' }, 'Найти тему в разделе', h('input', { id: 'sec-filter', type: 'search', value: S.ui.filter, oninput: (e) => { S.ui.filter = e.target.value; fill(); } })) : null,
      ready() && !topics.length ? emptyBox('Здесь появятся твои темы', 'Нажми «Новая тема», дай ей название. Внутри будут определения, конспект, разборы, видео, домашка и вопросы.') : list));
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
  const body = h('div', { class: 'wrap col', style: 'gap:16px' },
    statusBanner(),
    examList(e.sec === 'all' ? null : e.sec).map((x) => h('div', { style: 'margin-top:20px' }, examCard(x))),
    h('h2', { class: 'h2', style: 'margin-top:26px' }, 'ПОВТОРЕНИЕ ПО ВСЕМ ТЕМАМ'),
    h('div', null, segmented([['all', 'Все'], ['chem', 'Химия'], ['math', 'Матем.'], ['phys', 'Физика']], e.sec, (v) => set({ sec: v, current: null, reveal: false, skip: [] }), 'Раздел')),
    segmented([['defs', 'Определения'], ['questions', 'Вопросы']], e.mode, (v) => set({ mode: v }), 'Что повторять'));
  if (ready()) add(body, e.mode === 'defs' ? examDefs(topics) : examQuestions(topics, set));
  return h('div', { class: 'page' },
    hero({ back: 'home', label: 'Подготовка', title: 'ЭКЗАМЕН', about: 'Вопросы к экзаменам и повторение по всем темам' }),
    body);
}
function examDefs(topics) {
  const e = S.ui.exam;
  const all = [];
  topics.forEach((t) => itemsOf(t.id, 'def').forEach((d) => all.push({ t: t, d: d })));
  const usable = all.filter((x) => str(x.d.text).trim());
  const blank = all.length - usable.length;
  const note = blank ? h('p', { class: 'sub' }, 'Без текста пока: ' + blank + '. Такие в проверку не попадают, впиши слова преподавателя в самой теме.') : null;
  if (!usable.length) {
    return [emptyBox('Проверять пока нечего', 'Открой тему и впиши определение в блок «Учить дословно». Оно появится здесь.'), note];
  }
  const learned = usable.filter((x) => x.d.learned === true).length;
  const queue = usable.filter((x) => x.d.learned !== true).sort((a, b) => e.skip.indexOf(a.d.id) - e.skip.indexOf(b.d.id));
  const head = h('p', { 'aria-live': 'polite', style: 'font-weight:700' }, 'Помню ' + learned + ' из ' + usable.length);
  if (!queue.length) {
    return [head, emptyBox('Все определения отмечены', 'Перед экзаменом пройди их ещё раз.',
      armed('Пройти заново', 'Снять все отметки?', 'btn', async () => { for (const x of usable) await patchItem(x.t.id, x.d.id, { learned: false }); })), note];
  }
  const cur = queue.find((x) => x.d.id === e.current) || queue[0];
  e.current = cur.d.id;
  const answer = (known) => {
    e.reveal = false;
    e.current = null;
    e.skip = e.skip.filter((id) => id !== cur.d.id);
    if (known) patchItem(cur.t.id, cur.d.id, { learned: true });
    else e.skip.push(cur.d.id);
    render();
  };
  return [head,
    h('div', { class: 'defs' },
      h('span', { class: 'stamp' }, '! УЧИТЬ ДОСЛОВНО'),
      h('a', { class: 'meta', href: '#topic-' + cur.t.id }, SEC[cur.t.section].name + ' → ' + cur.t.title),
      h('h3', null, str(cur.d.term)),
      e.reveal ? h('p', { class: 'def-text pre' }, str(cur.d.text)) : h('div', { class: 'bars', role: 'img', 'aria-label': 'Определение скрыто' }, h('i'), h('i')),
      e.reveal ? thumbs(photoIds(cur.d)) : null,
      e.reveal
        ? h('div', { class: 'row' }, h('button', { class: 'btn yellow grow', onclick: () => answer(true) }, 'Помню'), h('button', { class: 'btn line grow', onclick: () => answer(false) }, 'Ещё учить'))
        : h('button', { class: 'btn', onclick: () => { e.reveal = true; render(); } }, 'Показать'),
      h('p', { class: 'meta' }, 'Сначала скажи определение вслух слово в слово, потом открой и сравни.')),
    note];
}
function examQuestions(topics, set) {
  const e = S.ui.exam;
  const groups = topics.map((t) => ({ t: t, qs: itemsOf(t.id, 'question') })).filter((g) => g.qs.length);
  const total = groups.reduce((n, g) => n + g.qs.length, 0);
  const learned = groups.reduce((n, g) => n + g.qs.filter((q) => q.learned === true).length, 0);
  return [
    total ? h('p', { 'aria-live': 'polite', style: 'font-weight:700' }, 'Выучено ' + learned + ' из ' + total) : emptyBox('Вопросов здесь пока нет', 'Открой тему и добавь вопросы. Список от преподавателя можно вставить целиком.'),
    groups.map((g) => h('section', { class: 'col', style: 'gap:10px' },
      h('a', { href: '#topic-' + g.t.id, style: 'font-weight:700;overflow-wrap:anywhere' }, SEC[g.t.section].name + ' → ' + g.t.title),
      g.qs.map((q) => questionRow(g.t.id, q))))
  ];
}
