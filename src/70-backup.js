
/* ---------- примеры ---------- */
async function removeExamples() {
  for (const t of topicList().filter((x) => x.example)) {
    if (!(await deleteTopic(t.id))) return;
  }
}

/* ---------- копия записей ---------- */
function backupData() {
  const content = {}, all = topicList().concat(examList());
  all.forEach((t) => { content[t.id] = S.content.get(t.id) || {}; });
  return {
    app: 'moya-ucheba', version: 1, saved: new Date().toISOString(),
    topics: all.map((t) => ({ id: t.id, kind: t.kind === 'exam' ? 'exam' : undefined, etype: t.etype || undefined, date: t.date || undefined, course: t.sem, section: t.section, title: t.title, about: t.about, slot: t.slot, pos: (t.kind === 'exam' ? t.pos : savedPos(t)) || undefined, links: t.links, steps: t.steps, created: t.created })),
    content: content
  };
}
function backupText() {
  const out = ['# Моя учёба', '', 'Копия от ' + dateRu(today()) + '. Фото в этот файл не входят.', ''];
  const line = (...a) => out.push.apply(out, a);
  SEC_IDS.forEach((sec) => {
    const topics = topicList(sec);
    if (!topics.length) return;
    line('## ' + SEC[sec].name, '');
    topics.forEach((t) => {
      line('### ' + t.title, '');
      if (t.about) line(t.about, '');
      const of = (k) => itemsOf(t.id, k);
      if (of('def').length) {
        line('#### Учить дословно', '');
        of('def').forEach((d) => line('**' + str(d.term) + '**' + (d.red ? ' (выделено красным)' : ''), str(d.text) || '(ещё не записано)', str(d.sym) ? 'Символами: ' + str(d.sym) : '', str(d.source) ? '(' + str(d.source) + ')' : '', ''));
      }
      if (of('note').length) { line('#### Конспект', ''); of('note').forEach((n) => line('**' + str(n.title) + '**', str(n.text), '')); }
      if (of('breakdown').length) { line('#### Разборы', ''); of('breakdown').forEach((b) => line('**' + str(b.title) + '**', str(b.task) ? 'Условие: ' + str(b.task) : '', str(b.text), str(b.url), '')); }
      if (of('video').length) { line('#### Видео', ''); of('video').forEach((v) => line('- ' + str(v.title) + ': ' + str(v.url) + (str(v.comment) ? ' (' + str(v.comment) + ')' : ''))); line(''); }
      if (of('hw').length) { line('#### Домашка', ''); of('hw').forEach((w) => line((w.done === true ? '- [x] ' : '- [ ] ') + str(w.title) + (str(w.due) ? ', до ' + dateRu(w.due) : ''), str(w.text), str(w.unclear) ? 'Непонятно: ' + str(w.unclear) : '')); line(''); }
      if (of('question').length) { line('#### Вопросы', ''); of('question').forEach((q, i) => line((i + 1) + '. ' + str(q.text) + (q.verbatim === true ? ' (нужно определение дословно)' : ''), str(q.answer) ? 'Ответ: ' + str(q.answer) : '')); line(''); }
    });
  });
  examList().forEach((x) => {
    line('## ' + exWord(x) + ': ' + x.title, '');
    examQs(x).forEach((q) => line((q.n ? q.n + '. ' : '- ') + str(q.text) + (qTopics(q).length ? ' (где учить: ' + qTopics(q).map((t) => t.title).join('; ') + ')' : ' (конспекта нет)')));
    line('');
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
async function saveFile(filename, data) {
  try {
    await S.downloads.save({ filename: filename, data: data });
  } catch (e) {
    if (e && e.code === 'declined') return;
    toast(e && e.code === 'host_unavailable' ? 'Это приложение не умеет сохранять файлы. Открой сайт в браузере или на компьютере.' : 'Не получилось скачать файл. Попробуй ещё раз.');
  }
}
/* проверяет файл копии и приводит его к тому виду, в котором записи лежат на сайте */
function readBackup(textValue) {
  let data;
  try { data = JSON.parse(textValue); } catch (e) { return null; }
  if (!data || data.app !== 'moya-ucheba' || !Array.isArray(data.topics)) return null;
  return data.topics.filter((r) => r && goodId(r.id)).map((r) => {
    const t = normTopic(r.id, r), links = {}, steps = {};
    for (const k in t.links) if (goodId(k) && t.links[k]) links[k] = { why: str(obj(t.links[k]).why) };
    STEPS.forEach((st) => { steps[st.key] = t.steps[st.key] === true; });
    const topic = { section: t.section, course: t.sem, title: t.title, about: t.about, slot: t.slot, links: links, steps: steps, example: false, created: t.created, updated: Date.now() };
    if (t.pos) topic.pos = t.pos;
    if (t.chapter) topic.chapter = t.chapter;
    if (t.kind === 'exam') topic.kind = 'exam';
    if (t.etype) topic.etype = t.etype;
    if (t.date) topic.date = t.date;
    return {
      id: r.id,
      topic: topic,
      items: normItems({ items: obj(data.content)[r.id] })
    };
  });
}
async function restore(list, progress) {
  let n = 0;
  for (const r of list) {
    const ok = await attempt(async () => {
      await ref('content/' + r.id).set({ items: r.items });
      await ref('topics/' + r.id).set(r.topic);
    });
    if (!ok) return n;
    progress(++n);
    await sleep(150);
  }
  return n;
}
function openData() {
  const layer = openSheet('Копия записей');
  const status = h('div', { class: 'col', 'aria-live': 'polite' });
  const file = h('input', { id: 'backup-file', type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0];
    if (!f) return;
    const list = readBackup(await f.text());
    file.value = '';
    status.replaceChildren();
    if (!list || !list.length) { status.appendChild(h('p', { class: 'error' }, 'Это не копия с этого сайта, или в ней нет тем.')); return; }
    const same = list.filter((r) => S.topics.has(r.id)).length;
    const go1 = h('button', { class: 'btn', onclick: async () => {
      go1.disabled = true;
      const done = await restore(list, (n) => { go1.textContent = 'Загружаю: ' + n + ' из ' + list.length; });
      status.replaceChildren(h('p', null, done === list.length ? 'Готово. Загружено тем: ' + done : 'Загрузка остановилась. Успели загрузиться темы: ' + done + ' из ' + list.length + '. Выбери файл ещё раз.'));
    } }, 'Загрузить');
    status.appendChild(h('div', { class: 'ask' },
      h('p', null, 'В копии тем: ' + list.length + '.' + (same ? ' Из них уже есть на сайте: ' + same + '. Их заменит версия из файла.' : '') + ' Остальные темы сайта не изменятся.'), go1));
  } });
  const day = today();
  add(layer.body, [
    h('p', null, window.studyCloud ? window.studyCloud.storageNote : 'Записи хранятся вместе с сайтом в Claude. Иногда скачивай копию, чтобы она была и у тебя.'),
    S.downloads
      ? [h('button', { class: 'btn', disabled: !ready() || !S.topics.size, onclick: () => saveFile('moya-ucheba-' + day + '.md', backupText()) }, 'Скачать всё текстом (.md)'),
        h('button', { class: 'btn line', disabled: !ready() || !S.topics.size, onclick: () => saveFile('moya-ucheba-' + day + '.json', JSON.stringify(backupData(), null, 1)) }, 'Копия для восстановления (.json)')]
      : h('p', { class: 'sub' }, 'Скачивание в этом окне сейчас недоступно.'),
    h('p', { class: 'sub' }, 'Фото в копию не входят.'),
    h('button', { class: 'btn line', disabled: !ready(), onclick: () => file.click() }, 'Загрузить из копии'),
    file, status,
    window.studyCloud ? h('button', { class: 'btn line small', onclick: () => window.studyCloud.signOut() }, 'Выйти из аккаунта') : null
  ]);
}

/* ---------- темы из лекций: пакет, который готовит Claude ----------
   Ссылка вида #import=имя:ключ. Файл imports/имя.bin лежит рядом с сайтом зашифрованным,
   ключ есть только в ссылке, поэтому без неё пакет не прочитать. Добавляет темы только после нажатия «Добавить». */
function takeImport() {
  const m = /^#import=([A-Za-z0-9_-]{1,40}):([A-Za-z0-9_-]{40,60})$/.exec(location.hash);
  if (!m) return;
  S.pendingImport = { name: m[1], key: m[2] };
  try { history.replaceState(null, '', location.pathname + location.search + '#home'); } catch (e) { location.hash = 'home'; }
}
async function readImport(p) {
  const res = await fetch('imports/' + p.name + '.bin', { cache: 'no-store' });
  if (!res.ok) throw new Error('nofile');
  const buf = new Uint8Array(await res.arrayBuffer());
  const k = await crypto.subtle.importKey('raw', b64bytes(p.key.replace(/-/g, '+').replace(/_/g, '/')), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
  return new TextDecoder().decode(plain);
}
/* после добавления ведём в тот раздел, где больше всего новых тем */
function openSecBtn(list, layer) {
  const cnt = {};
  list.forEach((r) => { cnt[r.topic.section] = (cnt[r.topic.section] || 0) + 1; });
  const sec = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 'chem';
  const acc = { chem: 'химию', math: 'математику', phys: 'физику' };
  return h('button', { class: 'btn', onclick: () => { layer.close(); go('section-' + sec); } }, 'Открыть ' + (acc[sec] || 'раздел'));
}
function maybeImport() {
  if (!S.pendingImport || !ready()) return;
  const p = S.pendingImport;
  S.pendingImport = null;
  const layer = openSheet('Темы из лекций');
  const status = h('div', { class: 'col', 'aria-live': 'polite' }, h('p', null, 'Открываю темы…'));
  add(layer.body, status);
  readImport(p).then((textValue) => {
    const list = readBackup(textValue);
    if (!list || !list.length) throw new Error('empty');
    const same = list.filter((r) => S.topics.has(r.id)).length;
    const go1 = h('button', { class: 'btn', onclick: async () => {
      go1.disabled = true;
      const done = await restore(list, (n) => { go1.textContent = 'Добавляю: ' + n + ' из ' + list.length; });
      status.replaceChildren(
        h('p', null, done === list.length ? 'Готово. Добавлено тем: ' + done + '.' : 'Добавление остановилось: успели ' + done + ' из ' + list.length + '. Открой ссылку ещё раз.'),
        openSecBtn(list, layer));
    } }, 'Добавить');
    status.replaceChildren(
      h('p', null, 'Тем в пакете: ' + list.length + '.' + (same ? ' Уже есть на сайте: ' + same + ', их заменит эта версия.' : '') + ' Остальные темы не изменятся.'),
      h('ol', { class: 'imp-list' }, list.map((r) => h('li', null, r.topic.title))),
      go1);
  }).catch(() => {
    status.replaceChildren(h('p', { class: 'error' }, 'Не получилось открыть темы. Проверь интернет и открой ссылку ещё раз.'));
  });
}

/* ---------- запуск ---------- */
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  go(a.getAttribute('href').slice(1));
});
window.addEventListener('hashchange', () => {
  if (location.hash.indexOf('#import=') === 0) { takeImport(); maybeImport(); return; }
  applyRoute(parseHash(location.hash.slice(1)));
});
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (S.pendingRender && !isTyping()) { S.pendingRender = false; render(); }
  }, 350);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && layers.length) layers[layers.length - 1].ask();
  /* пока открыта шторка, Tab ходит только по ней */
  if (e.key === 'Tab' && layers.length) {
    const box = layers[layers.length - 1].el;
    const f = Array.from(box.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
takeImport();
applyRoute(parseHash(location.hash.slice(1)));
connect();
})();
