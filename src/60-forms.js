
/* ---------- шторки поверх экрана ---------- */
const layers = [];
function pushLayer(el, extra) {
  const layer = Object.assign({
    el: el, guard: null,
    close: function () {
      const i = layers.indexOf(layer);
      if (i < 0) return;
      layers.splice(i, 1);
      el.remove();
      if (!layers.length) document.body.classList.toggle('locked', S.route.view === 'map');
    },
    ask: function () { if (!layer.guard || layer.guard()) layer.close(); }
  }, extra || {});
  layers.push(layer);
  $('layers').appendChild(el);
  document.body.classList.add('locked');
  return layer;
}
function closeLayers() { while (layers.length) layers[layers.length - 1].close(); }
function openSheet(title) {
  const body = h('div', { class: 'col' });
  let layer = null;
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
    h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'round', 'aria-label': 'Закрыть', onclick: () => layer.ask() }, '×')),
    body);
  let downOnShade = false;
  const shade = h('div', { class: 'shade', onpointerdown: (e) => { downOnShade = e.target === shade; }, onclick: (e) => { if (downOnShade && e.target === shade) layer.ask(); } }, panel);
  layer = pushLayer(shade, { body: body });
  panel.focus({ preventScroll: true });
  return layer;
}
function openPhoto(url) {
  let layer = null;
  const box = h('div', { class: 'light-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Фото' },
    h('img', { src: url, alt: 'Фото крупно', onclick: () => box.classList.toggle('big') }),
    h('button', { class: 'round', 'aria-label': 'Закрыть фото', onclick: () => layer.close() }, '×'));
  layer = pushLayer(box);
}

/* ---------- фото ---------- */
async function shrinkPhoto(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej({ code: 'decode' })), 'image/jpeg', 0.84));
  } catch (e) {
    throw { code: 'decode' };
  } finally {
    URL.revokeObjectURL(src);
  }
}
async function uploadPhotos(files, onEach) {
  if (!S.assets) { toast('Фото здесь сейчас загрузить нельзя.'); return; }
  for (const f of files.slice(0, 10)) {
    try {
      const r = await S.assets.upload(await shrinkPhoto(f), { type: 'image/jpeg' });
      S.urls[r.id] = r.url;
      onEach(r.id);
    } catch (e) {
      toast(e && e.code === 'decode' ? 'Не получилось открыть это фото. Попробуй JPG или PNG.' : e && e.code === 'quota_or_state' ? 'Место для фото закончилось. Удали ненужные.' : 'Фото не загрузилось. Проверь интернет и попробуй ещё раз.');
    }
  }
}

/* ---------- одна форма на все случаи ---------- */
function openForm(o) {
  const layer = openSheet(o.title);
  const draftName = 'draft:' + o.draftKey;
  const initial = {};
  o.fields.forEach((f) => { initial[f.key] = o.values[f.key] !== undefined ? o.values[f.key] : f.type === 'check' ? false : f.type === 'select' ? f.options[0][0] : ''; });
  const startPhotos = (o.photos || []).slice();
  let saved = null;
  try { saved = JSON.parse(lsGet(draftName) || 'null'); } catch (e) { saved = null; }
  if (saved && saved.base !== (o.base || 0)) saved = null;
  const values = Object.assign({}, initial, saved ? obj(saved.values) : {});
  let photos = saved && Array.isArray(saved.photos) ? saved.photos.filter(goodId) : startPhotos.slice();
  let uploading = false, saving = false;
  const dirty = () => JSON.stringify([values, photos]) !== JSON.stringify([initial, startPhotos]);
  const remember = () => lsSet(draftName, dirty() ? JSON.stringify({ base: o.base || 0, values: values, photos: photos }) : null);
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (text) => { error.textContent = text; error.hidden = !text; };
  const discard = () => {
    dropPhotos(photos.filter((p) => startPhotos.indexOf(p) < 0));
    lsSet(draftName, null);
  };

  if (saved && dirty()) {
    layer.body.appendChild(h('div', { class: 'row' }, h('span', { class: 'sub grow' }, 'Вернул то, что не было сохранено.'),
      h('button', { class: 'linkbtn', onclick: () => { discard(); layer.close(); openForm(o); } }, 'Сбросить')));
  }
  o.fields.forEach((f) => {
    const id = 'f-' + f.key;
    const change = (e) => { values[f.key] = f.type === 'check' ? e.target.checked : e.target.value; fail(''); remember(); if (o.onChange) o.onChange(values); };
    let input;
    if (f.type === 'area') input = h('textarea', { id: id, class: f.tall ? 'tall' : '', maxlength: f.max || 60000, placeholder: f.placeholder, oninput: change });
    else if (f.type === 'select') {
      input = h('select', { id: id, onchange: change }, f.groups
        ? f.groups.map((g) => h('optgroup', { label: g[0] }, g[1].map((p) => h('option', { value: p[0] }, p[1]))))
        : f.options.map((p) => h('option', { value: p[0] }, p[1])));
    } else if (f.type === 'check') input = h('input', { id: id, type: 'checkbox', checked: values[f.key] === true, onchange: change });
    else input = h('input', { id: id, type: f.type === 'date' ? 'date' : 'text', inputmode: f.type === 'url' ? 'url' : null, maxlength: f.max || (f.type === 'url' ? 2000 : 300), placeholder: f.placeholder, autocomplete: 'off', oninput: change });
    if (f.type !== 'check') input.value = str(values[f.key]);
    layer.body.appendChild(f.type === 'check'
      ? h('label', { class: 'field check' }, input, h('span', null, f.label))
      : h('label', { class: 'field' }, f.label + (f.required ? ' *' : ''), input, f.hint ? h('small', null, f.hint) : null));
  });

  if (o.photos) {
    const grid = h('div', { class: 'thumbs' });
    const picker = h('input', { id: 'f-photos', type: 'file', accept: 'image/*', multiple: true, hidden: true });
    const button = h('button', { class: 'btn line small', disabled: !S.assets, onclick: () => picker.click() }, 'Прикрепить фото');
    const drawPhotos = () => {
      grid.replaceChildren.apply(grid, photos.map((pid) => h('div', { class: 'thumb' },
        h('button', { 'aria-label': 'Открыть фото', onclick: () => openPhoto(photoUrl(pid)) }, h('img', { src: photoUrl(pid), alt: 'Фото' })),
        h('button', { class: 'x', 'aria-label': 'Убрать фото', onclick: () => {
          photos = photos.filter((x) => x !== pid);
          if (startPhotos.indexOf(pid) < 0) dropPhotos([pid]);
          drawPhotos(); remember();
        } }, '×'))));
    };
    picker.addEventListener('change', async () => {
      const files = Array.from(picker.files);
      picker.value = '';
      uploading = true; button.disabled = true; button.textContent = 'Загружаю фото…';
      await uploadPhotos(files, (pid) => { photos.push(pid); drawPhotos(); remember(); });
      uploading = false; button.disabled = false; button.textContent = 'Прикрепить фото';
    });
    drawPhotos();
    add(layer.body, [grid, button, picker]);
  }

  const askBox = h('div', { class: 'ask', hidden: true },
    h('p', null, 'Закрыть без сохранения? Введённое пропадёт.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn danger small', onclick: () => { discard(); layer.close(); } }, 'Закрыть'),
      h('button', { class: 'btn small', onclick: () => { askBox.hidden = true; } }, 'Остаться')));
  layer.guard = () => {
    if (!dirty()) { lsSet(draftName, null); return true; }
    askBox.hidden = false;
    askBox.scrollIntoView({ block: 'nearest' });
    return false;
  };

  const label = o.submit || 'Сохранить';
  const submit = h('button', { class: 'btn' + (o.onDelete ? '' : ' wide'), onclick: async () => {
    if (saving) return;
    if (uploading) { fail('Подожди, фото ещё загружается.'); return; }
    const out = {};
    for (const f of o.fields) {
      let v = values[f.key];
      if (typeof v === 'string' && f.type !== 'area') v = v.trim();
      if (f.required && !str(v).trim()) { fail('Заполни поле «' + f.label + '».'); return; }
      if (f.type === 'url' && str(v).trim()) {
        v = safeUrl(v);
        if (!v) { fail('Это не похоже на ссылку. Скопируй адрес целиком и вставь ещё раз.'); return; }
      }
      out[f.key] = v;
    }
    saving = true; submit.disabled = true; submit.textContent = 'Сохраняю…';
    const result = await o.onSave(out, photos.slice(), fail);
    saving = false; submit.disabled = false; submit.textContent = label;
    if (!result) return;
    dropPhotos(startPhotos.filter((p) => photos.indexOf(p) < 0));
    lsSet(draftName, null);
    layer.close();
    if (typeof result === 'function') result();
  } }, label);
  add(layer.body, [error, askBox, h('div', { class: 'sheet-foot' },
    o.onDelete ? armed('Удалить', 'Точно удалить?', 'btn danger', async () => {
      if (await o.onDelete()) { dropPhotos(photos.filter((p) => startPhotos.indexOf(p) < 0)); lsSet(draftName, null); layer.close(); }
    }) : null,
    submit)]);
  return layer;
}

/* ---------- формы тем и записей ---------- */
const SEC_OPTIONS = SEC_IDS.map((k) => [k, SEC[k].name]);
function markReal(tid) {
  const t = S.topics.get(tid);
  if (t && t.example) updateTopic(tid, { example: false });
}
/* near — место на карте, куда смотрит пользователь: там и появится новая тема */
function openTopicForm(t, section, near) {
  if (!ready()) { toast('Записи ещё не загрузились.'); return; }
  const nearSem = S.ui.mapSem;
  openForm({
    title: t ? 'Тема' : 'Новая тема',
    draftKey: t ? 'topic:' + t.id : 'topic:new',
    values: t ? { title: t.title, about: t.about, section: t.section, sem: String(t.sem), chapter: t.chapter } : { section: section || 'chem', sem: String(nearSem), chapter: '' },
    fields: [
      { key: 'title', label: 'Название темы', type: 'text', required: true, max: 90 },
      { key: 'section', label: 'Раздел', type: 'select', options: SEC_OPTIONS },
      { key: 'sem', label: 'Курс', type: 'select', options: Array.from({ length: SEMS }, (_, i) => [String(i + 1), semName(i + 1)]) },
      { key: 'chapter', label: 'Глава', type: 'text', max: 90, hint: 'Необязательно. Например: Глава VI. Дифференциальное исчисление. В математике темы одной главы встают на карте своим созвездием.' },
      { key: 'about', label: 'Коротко о теме', type: 'area', max: 500, hint: 'Необязательно' }
    ],
    submit: t ? 'Сохранить' : 'Создать тему',
    onSave: async (v) => {
      const sem = Math.min(SEMS, Math.max(1, parseInt(v.sem, 10) || 1));
      const data = { section: v.section, sem: sem, title: v.title, about: v.about.trim(), chapter: str(v.chapter).trim() };
      if (!t) {
        if (near && v.section === section && sem === nearSem) data.near = near;
        const id = await createTopic(data);
        return id ? () => go('topic-' + id) : false;
      }
      if (v.section !== t.section || sem !== t.sem) { data.slot = nextSlot(v.section); data.pos = freeSpot(v.section, t.id, null, sem); }
      data.example = false;
      delete data.sem; data.course = sem;
      return updateTopic(t.id, data);
    }
  });
}

const FORMS = {
  def: { add: 'Новое определение', edit: 'Определение', photos: true, fields: [
    { key: 'term', label: 'Что определяем', type: 'text', required: true, placeholder: 'Термин или вопрос' },
    { key: 'text', label: 'Словами преподавателя', type: 'area', tall: true, hint: 'Переписывай слово в слово. Можно прикрепить фото тетради или доски.' },
    { key: 'sym', label: 'Символами', type: 'area', hint: 'Запись через ∀, ∃, ⇒. На экзамене можно отвечать ей вместо слов.' },
    { key: 'source', label: 'Откуда', type: 'text', placeholder: 'Лекция, дата' }] },
  note: { add: 'Новый конспект', edit: 'Конспект', photos: true, fields: [
    { key: 'title', label: 'Заголовок', type: 'text', required: true },
    { key: 'text', label: 'Текст', type: 'area', tall: true }] },
  breakdown: { add: 'Новый разбор', edit: 'Разбор', photos: true, fields: [
    { key: 'title', label: 'Название разбора', type: 'text', required: true },
    { key: 'task', label: 'Условие задачи', type: 'area' },
    { key: 'text', label: 'Решение по шагам', type: 'area', tall: true },
    { key: 'answer', label: 'Ответ', type: 'text', hint: 'Если есть ответ, решение будет спрятано: сначала попробуешь сам' },
    { key: 'hint', label: 'Подсказка', type: 'area', hint: 'Необязательно' },
    { key: 'level', label: 'Сложность', type: 'select', options: [['', 'не указана'], ['base', 'простая'], ['mid', 'средняя'], ['hard', 'сложная']] },
    { key: 'url', label: 'Видео с этим разбором', type: 'url', hint: 'Если есть' }] },
  video: { add: 'Новое видео', edit: 'Видео', photos: false, fields: [
    { key: 'title', label: 'Название', type: 'text', required: true },
    { key: 'url', label: 'Ссылка на ролик', type: 'url', required: true, hint: 'Скопируй ссылку в YouTube и вставь сюда' },
    { key: 'comment', label: 'Заметка к ролику', type: 'text', placeholder: 'Например: с какой минуты смотреть' }] },
  hw: { add: 'Новое задание', edit: 'Задание', photos: true, fields: [
    { key: 'title', label: 'Номер задания', type: 'text', required: true },
    { key: 'text', label: 'Что задано и как решал', type: 'area' },
    { key: 'unclear', label: 'Что осталось непонятным', type: 'area' },
    { key: 'due', label: 'Срок сдачи', type: 'date' },
    { key: 'done', label: 'Сделано', type: 'check' }] },
  question: { add: 'Новый вопрос', edit: 'Вопрос', photos: false, fields: [
    { key: 'text', label: 'Вопрос', type: 'area', required: true, max: 2000 },
    { key: 'answer', label: 'Мой ответ', type: 'area', tall: true },
    { key: 'verbatim', label: 'Нужно определение преподавателя дословно', type: 'check' },
    { key: 'learned', label: 'Выучил', type: 'check' }] }
};
function openItemForm(tid, kind, iid) {
  if (!ready()) { toast('Записи ещё не загрузились.'); return; }
  const item = iid ? itemOf(tid, iid) : null;
  if (iid && !item) { toast('Этой записи уже нет.'); return; }
  const f = FORMS[kind];
  const key = iid || newId();
  openForm({
    title: item ? f.edit : f.add,
    draftKey: tid + ':' + kind + ':' + (iid || 'new'),
    base: item ? num(item.updated) : 0,
    values: item || {},
    fields: kind === 'def' && S.topics.get(tid) && S.topics.get(tid).section === 'chem'
      ? f.fields.concat([{ key: 'exact', label: 'Учить дословно (в тетради отмечено «!»)', type: 'check' }]) : f.fields,
    photos: f.photos ? photoIds(item) : null,
    onSave: async (v, photos) => {
      const now = Date.now();
      const data = Object.assign({ kind: kind, updated: now }, v);
      if (f.photos) data.photos = photos;
      if (!item) data.created = now;
      /* поменялся текст определения: учить придётся заново */
      if (kind === 'def' && (!item || str(item.text) !== v.text || str(item.sym) !== str(v.sym))) data.learned = false;
      if (kind === 'def' && 'exact' in v) data.exact = v.exact === true;
      const ok = await putItems(tid, { [key]: data });
      if (ok) markReal(tid);
      return ok;
    },
    onDelete: item ? () => removeItem(tid, iid) : null
  });
}
function splitQuestions(text) {
  return str(text).split('\n').map((l) => l.trim().replace(/^(\d{1,3}\s*[.)](?=\s)|[-•–—*](?=\s))\s*/, '').trim()).filter(Boolean);
}
function openBulk(tid) {
  if (!ready()) { toast('Записи ещё не загрузились.'); return; }
  const counter = h('p', { class: 'sub', 'aria-live': 'polite' });
  const count = (v) => { counter.textContent = 'Получится вопросов: ' + splitQuestions(v.list).length; };
  const layer = openForm({
    title: 'Список вопросов',
    draftKey: tid + ':bulk',
    values: {},
    fields: [
      { key: 'list', label: 'Каждый вопрос с новой строки', type: 'area', tall: true, required: true, hint: 'Номера в начале строк уберутся сами' }
    ],
    submit: 'Добавить вопросы',
    onChange: count,
    onSave: async (v, photos, fail) => {
      const lines = splitQuestions(v.list);
      if (lines.length > 150) { fail('За один раз можно добавить не больше 150 вопросов.'); return false; }
      const now = Date.now(), map = {};
      lines.forEach((text, i) => { map[newId() + i] = { kind: 'question', text: text.slice(0, 2000), answer: '', exam: v.exam, verbatim: false, learned: false, created: now + i, updated: now }; });
      const ok = await putItems(tid, map);
      if (ok) markReal(tid);
      return ok;
    }
  });
  count({ list: layer.el.querySelector('textarea').value });
  layer.body.appendChild(counter);
}
function openLinkForm(tid) {
  if (!ready()) { toast('Записи ещё не загрузились.'); return; }
  const taken = new Set(linksOf(tid).map((l) => l.id).concat(tid));
  const groups = SEC_IDS.map((k) => [SEC[k].name, topicList(k).filter((t) => !taken.has(t.id)).map((t) => [t.id, t.title])]).filter((g) => g[1].length);
  if (!groups.length) {
    openSheet('Связать с темой').body.appendChild(h('p', null, 'Связывать пока не с чем. Создай ещё одну тему.'));
    return;
  }
  openForm({
    title: 'Связать с темой',
    draftKey: tid + ':link',
    values: { other: groups[0][1][0][0] },
    fields: [
      { key: 'other', label: 'С какой темой', type: 'select', groups: groups, options: groups[0][1] },
      { key: 'why', label: 'Почему они связаны', type: 'area', max: 300, hint: 'Необязательно. Эта подпись видна на карте.' }
    ],
    submit: 'Связать',
    onSave: async (v, photos, fail) => {
      if (!S.topics.has(v.other)) { fail('Выбери тему из списка.'); return false; }
      const ok = await setLink(tid, v.other, v.why.trim());
      if (ok) markReal(tid);
      return ok;
    }
  });
}
/* задача: простая / средняя / сложная (поле level у разбора) */
const LEVEL_NAME = { base: 'простая', mid: 'средняя', hard: 'сложная' };
const levelTag = (b) => (LEVEL_NAME[b.level] ? h('span', { class: 'lvtag ' + b.level }, LEVEL_NAME[b.level]) : null);
const isProblem = (b) => !!str(b.answer).trim();
/* разбор: условие, подсказка, ответ и решение. У задачи (есть ответ) решение спрятано, пока не попросишь */
function openReader(tid, iid) {
  const b = itemOf(tid, iid);
  if (!b) return;
  const layer = openSheet(str(b.title));
  const url = safeUrl(b.url), prob = isProblem(b);
  const st = { hint: false, ans: false, sol: !prob };
  const box = h('div', { class: 'col rd' });
  const draw = () => {
    const it = itemOf(tid, iid) || b, solved = it.solved === true;
    const tog = (k, label) => h('button', { class: 'btn line small', 'aria-expanded': 'false', onclick: () => { st[k] = true; draw(); } }, label);
    box.replaceChildren.apply(box, [
      prob ? h('div', { class: 'row', style: 'gap:8px' }, levelTag(it), solved ? h('span', { class: 'lvtag ok' }, 'решена ✓') : null) : null,
      str(it.task) ? h('div', { class: 'note' }, h('b', null, 'Условие'), h('div', { class: 'nbody' }, noteBody({ text: str(it.task) }))) : null,
      str(it.hint) ? (st.hint ? h('div', { class: 'rd-hint' }, h('b', null, 'Подсказка. '), inlineText(str(it.hint))) : null) : null,
      prob && st.ans ? h('div', { class: 'rd-ans' }, h('b', null, 'Ответ: '), inlineText(str(it.answer))) : null,
      str(it.text) && st.sol ? h('div', { class: 'col', style: 'gap:6px' }, h('b', null, 'Решение'), h('div', { class: 'nbody rd-sol' }, noteBody({ text: str(it.text) }))) : null,
      prob && (!st.hint && str(it.hint) || !st.ans || !st.sol) ? h('div', { class: 'row', style: 'gap:8px' },
        str(it.hint) && !st.hint ? tog('hint', 'Подсказка') : null,
        !st.ans ? tog('ans', 'Ответ') : null,
        !st.sol && str(it.text) ? tog('sol', 'Решение') : null) : null,
      thumbs(photoIds(it)),
      url ? h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть видео') : null,
      h('div', { class: 'row', style: 'gap:8px' },
        prob ? h('button', { class: 'btn small ' + (solved ? 'yellow' : 'line'), 'aria-pressed': String(solved), onclick: () => patchItem(tid, iid, { solved: !solved }).then((ok) => { if (ok) { it.solved = !solved; draw(); render(); } }) }, solved ? 'Решил ✓' : 'Решил') : null,
        h('button', { class: 'btn line small', onclick: () => { layer.close(); openItemForm(tid, 'breakdown', iid); } }, 'Изменить'))
    ].filter(Boolean));
  };
  draw();
  add(layer.body, box);
}

/* ---------- поиск ---------- */
const KIND_NAME = { def: 'определение', note: 'конспект', breakdown: 'разбор', video: 'видео', hw: 'домашка', question: 'вопрос' };
function findAll(query) {
  const q = query.trim().toLowerCase(), out = [];
  if (q.length < 2) return out;
  topicList().forEach((t) => {
    if ((t.title + '\n' + t.about).toLowerCase().includes(q)) out.push({ t: t, main: t.title, kind: 'тема' });
    itemsOf(t.id).forEach((x) => {
      if (isFixNote(x)) return;
      const all = [x.term, x.title, x.text, x.task, x.comment, x.unclear, x.answer, x.source].map(str).join('\n');
      if (all.toLowerCase().includes(q)) out.push({ t: t, main: str(x.term) || str(x.title) || str(x.text).slice(0, 90), kind: KIND_NAME[x.kind] });
    });
  });
  return out;
}
function openSearch() {
  const layer = openSheet('Поиск');
  const list = h('div', { class: 'col', style: 'gap:8px' });
  const input = h('input', { id: 'search-q', type: 'search', placeholder: 'Тема, термин, слово из конспекта', autocomplete: 'off', oninput: () => {
    const found = findAll(input.value);
    list.replaceChildren.apply(list, found.slice(0, 40).map((r) => h('a', { class: 'hit', href: '#topic-' + r.t.id, onclick: () => layer.close() },
      h('b', null, r.main), h('small', null, SEC[r.t.section].name + ' → ' + r.t.title + ' · ' + r.kind))));
    if (input.value.trim().length >= 2 && !found.length) list.appendChild(h('p', { class: 'sub' }, 'Ничего не нашлось.'));
    if (found.length > 40) list.appendChild(h('p', { class: 'sub' }, 'Показаны первые 40 совпадений. Уточни запрос.'));
  } });
  add(layer.body, [h('label', { class: 'field' }, 'Что найти', input), list]);
  input.focus();
}
