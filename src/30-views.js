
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
  const box = h('header', { class: 'hero' });
  box.appendChild(waves(h('div', { class: 'waves', 'aria-hidden': 'true' }), 600, [[190, 60, '#F25C00'], [290, -60, '#8F2F00'], [385, 50, '#140802']]));
  box.appendChild(art('<svg class="art" aria-hidden="true" width="190" height="230" viewBox="170 90 190 230"><g fill="#1F0C00"><circle cx="318" cy="150" r="22"/><circle cx="346" cy="128" r="8"/><circle cx="290" cy="176" r="6"/><circle cx="352" cy="164" r="4"/><circle cx="298" cy="124" r="3.5"/><path d="M310 168 q-4 46 2 74 q6 8 9 -2 q-4 -34 1 -70 Z"/></g><path d="M214 292 C262 256 246 320 304 296 C326 284 330 308 352 298" fill="none" stroke="#FFF4E0" stroke-width="4" stroke-linecap="round"/><path d="M336 290 L355 298 L340 313" fill="none" stroke="#FFF4E0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
  box.appendChild(h('div', { class: 'pill' },
    h('button', { class: 'round', 'aria-label': 'Назад', onclick: () => go(o.back) }, art(ICON.back)),
    h('b', null, o.label),
    o.right || null));
  const size = o.title.length > 16 ? ' long' : o.title.length > 6 ? ' mid' : '';
  box.appendChild(h('div', { class: 'hero-body' },
    h('h1', { class: 'hero-title' + size }, o.title),
    o.about ? h('p', { class: 'pre' }, o.about) : null,
    o.action || null));
  return box;
}

/* ---------- главная ---------- */
function viewHome() {
  const root = h('div', { class: 'wrap home' });
  root.appendChild(h('div', { class: 'home-art', 'aria-hidden': 'true' }, art('<svg width="390" height="260" viewBox="0 0 390 260" style="display:block;margin:0 auto"><g fill="#1F0C00"><circle cx="206" cy="62" r="21"/><circle cx="236" cy="42" r="8"/><circle cx="180" cy="90" r="6"/><circle cx="236" cy="82" r="5"/><circle cx="184" cy="38" r="4"/><path d="M198 80 q-4 34 2 54 q6 9 10 -2 q-5 -24 1 -48 Z"/></g><g fill="none" stroke="#FFF4E0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M28 152 C70 116 62 182 112 156 C138 142 136 174 166 162"/><path d="M148 150 L170 161 L154 180"/></g><path d="M326 132 l22 22 M350 130 l-26 26" fill="none" stroke="#1F0C00" stroke-width="4" stroke-linecap="round"/></svg>')));
  root.appendChild(h('div', { class: 'home-top', style: 'position:relative' },
    h('h1', null, 'Моя', h('br'), 'учёба'),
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

  root.appendChild(h('div', { class: 'sec-grid' }, SEC_IDS.map((id) => h('a', { class: 'sec-card ' + id, href: '#section-' + id, style: '--c:' + SEC[id].color },
    h('span', { class: 'sec-mark', 'aria-hidden': 'true' }, SEC[id].mark),
    h('span', null,
      h('span', { class: 'sec-name' }, SEC[id].name),
      h('span', { class: 'sec-count' }, ready() ? topicsWord(topicList(id).length) : ' '))))));

  const last = S.topics.get(lsGet('last') || '');
  if (last) {
    root.appendChild(h('p', { style: 'position:relative;margin-top:30px' },
      h('a', { class: 'btn wide light', href: '#topic-' + last.id }, 'Продолжить: ' + (last.title.length > 26 ? last.title.slice(0, 25) + '…' : last.title))));
  }
  const line = 'M-20 752 C30 752 55 694 96 696 C142 698 132 756 100 746 C70 736 100 680 154 702 C204 722 196 762 172 752 C148 742 172 704 224 712 L196 734 C262 752 318 704 420 628';
  root.appendChild(art('<svg class="home-line" aria-hidden="true" viewBox="0 620 390 150" style="overflow:visible"><path d="' + line + '" fill="none" stroke="#FF7A00" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path class="burst" d="' + line + '" fill="none" stroke="#FFF6E5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M296 742 L344 712 M322 746 L382 708 M354 744 L380 728" stroke="#FF7A00" stroke-width="3" stroke-linecap="round"/></svg>'));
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
