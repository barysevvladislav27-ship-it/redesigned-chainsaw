
/* ---------- страница темы ---------- */
function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function viewTopic(id) {
  const t = S.topics.get(id);
  if (!t) {
    return h('div', { class: 'page' },
      hero({ back: 'home', label: 'Тема', title: ready() ? 'Темы нет' : 'Тема' }),
      h('div', { class: 'wrap col' }, statusBanner(),
        ready() ? h('div', { style: 'margin-top:24px' }, emptyBox('Такой темы больше нет', 'Возможно, она удалена.', h('button', { class: 'btn', onclick: () => go('map') }, 'Открыть карту'))) : null));
  }
  if (t.kind === 'exam') return viewExamPage(t);
  const sum = S.ui.routeMode === 'z';
  return h('div', { class: 'page tpage' },
    h('div', { class: 'wrap tcolumn' },
      h('div', { class: 'tcol-a' },
        topicTop(t),
        topicStage(t),
        topicGlass(t)),
      h('div', { class: 'tcol-b' },
        statusBanner(),
        sum ? topicSummary(t) : topicRoute(t),
        sum ? null : topicQuestions(t),
        sum ? null : topicLinks(t),
        h('div', { class: 'tfoot' },
          h('button', { class: 'btn line', onclick: () => openTopicForm(t) }, 'Изменить тему'),
          armed('Удалить тему', 'Удалить вместе с записями?', 'btn danger', async () => {
            if (await deleteTopic(id)) go('section-' + t.section);
          })))));
}
/* верх: назад, «Тема / Итоги», карта */
function topicTop(t) {
  return h('div', { class: 'ttop' },
    h('button', { class: 'round', 'aria-label': 'Назад к разделу «' + SEC[t.section].name + '»', onclick: () => go('section-' + t.section) }, art(ICON.back)),
    segmented([['t', 'Тема'], ['z', 'Итоги']], S.ui.routeMode, (v) => { S.ui.routeMode = v; render(); }, 'Что показать'),
    h('button', { class: 'btn line small', onclick: () => { MapView.focusTopic(t.id); go('map'); } }, 'На карте'));
}
/* витрина: огромное название и 3D-модель. Элемент один на весь сайт, чтобы модель не пересоздавалась на каждой перерисовке */
function topicStage(t) {
  let st = S.stage;
  if (!st) {
    const cv = h('canvas', { 'aria-hidden': 'true' }), kick = h('p'), title = h('h1', { class: 'hero-title' });
    st = S.stage = { el: h('section', { class: 'tstage' }, cv, h('div', { class: 'ttl' }, kick, title)), cv: cv, kick: kick, title: title };
  }
  const kind = stageKind(t), opts = t.kind === 'exam' ? { n: examTopicStats(t).length, season: seasonOf(t) } : {};
  st.el.dataset.title = t.title;
  st.el.dataset.back = t.kind === 'exam' ? 'map' : 'section-' + t.section;
  st.el.setAttribute('aria-label', 'Обложка: ' + t.title);
  st.kick.textContent = (t.kind === 'exam' ? exWord(t) + ', ' + SEC[t.section].name.toLowerCase() : SEC[t.section].name) + ', ' + (t.sem || 1) + ' курс';
  if (st.title.textContent !== t.title) { st.title.textContent = t.title; st.title.style.fontSize = ''; }
  requestAnimationFrame(() => { if (st.el.isConnected) { fitStageTitle(st); Stage3D.show(st.cv, kind, SEC[t.section].color, t.id + ':' + kind + ':' + (opts.n || 0) + ':' + (opts.season || ''), opts); } });
  if (document.fonts && !st.fontWait) { st.fontWait = true; document.fonts.ready.then(() => { if (st.el.isConnected) fitStageTitle(st); }); document.fonts.addEventListener('loadingdone', () => { if (st.el.isConnected) fitStageTitle(st); }); }
  return st.el;
}
/* название во всю ширину: самое длинное слово должно влезть */
let fitCtx = null;
function fitStageTitle(st) {
  const box = st.title.parentElement.clientWidth;
  if (!box) return;
  const fam = getComputedStyle(st.title).fontFamily, words = st.title.textContent.toUpperCase().split(/\s+/);
  fitCtx = fitCtx || document.createElement('canvas').getContext('2d');
  const lines = Math.max(1, words.length);
  let size = Math.min(lines > 3 ? 84 : 120, box * 0.36);
  for (; size > 34; size -= 2) {
    fitCtx.font = '800 ' + size + 'px ' + fam;
    if (Math.max.apply(null, words.map((w) => fitCtx.measureText(w).width)) <= box) break;
  }
  st.title.style.fontSize = size + 'px';
  /* длинное название не должно закрывать модель: не выше 45% витрины */
  const maxH = st.el.clientHeight * 0.45;
  while (maxH && st.title.offsetHeight > maxH && size > 30) { size -= 2; st.title.style.fontSize = size + 'px'; }
}
window.addEventListener('resize', () => { if (S.stage && S.stage.el.isConnected) fitStageTitle(S.stage); });

/* стеклянная карточка: ближайший экзамен по теме, шаги, сколько выучено */
function topicGlass(t) {
  const steps = themeSteps(t), done = steps.filter((x) => x.done).length, now = steps.findIndex((x) => !x.done);
  const eq = examQsFor(t.id), defs = itemsOf(t.id, 'def');
  const byEx = new Map();
  eq.forEach((e) => { if (!byEx.has(e.x.id)) byEx.set(e.x.id, { x: e.x, n: 0 }); byEx.get(e.x.id).n++; });
  const exs = Array.from(byEx.values()).sort((a, b) => {
    const da = daysTo(a.x.date), db = daysTo(b.x.date);
    const ka = da === null || da < 0 ? 1e6 : da, kb = db === null || db < 0 ? 1e6 : db;
    return ka - kb;
  });
  const ex = exs[0];
  const total = defs.length + eq.length, known = defs.filter((d) => d.learned === true).length + eq.filter((e) => e.q.learned === true).length;
  let chip = null;
  if (ex) {
    const d = daysTo(ex.x.date);
    chip = d === null ? plural(ex.n, 'вопрос', 'вопроса', 'вопросов') + ' по теме' : d < 0 ? 'дата прошла' : d === 0 ? 'сегодня' : d === 1 ? 'завтра' : 'через ' + plural(d, 'день', 'дня', 'дней');
  }
  return h('div', { class: 'tglass' },
    ex ? h('a', { class: 'tg-ex', href: '#topic-' + ex.x.id }, h('span', null, h('small', null, exWord(ex.x)), h('b', null, ex.x.title)), h('span', { class: 'tg-chip' }, chip))
      : h('div', { class: 'tg-ex' }, h('span', null, h('small', null, SEC[t.section].name), h('b', null, t.about || 'Экзамена по этой теме пока нет'))),
    ex && t.about ? h('p', { class: 'tg-about' }, t.about) : null,
    h('div', { class: 'tg-pips', 'aria-hidden': 'true' }, steps.map((x) => h('i', { class: x.done ? 'done' : '' }))),
    h('div', { class: 'tg-facts' },
      h('span', null, 'Пройдено ', h('b', null, done + ' из ' + steps.length)),
      total ? h('span', null, 'Выучено ', h('b', null, known + ' из ' + total)) : null),
    h('div', { class: 'tg-acts' },
      h('button', { class: 'btn line', onclick: () => { S.ui.routeMode = 'z'; render(); scrollToId('sec-check'); } }, 'Проверить тему'),
      now >= 0
        ? h('button', { class: 'btn', onclick: () => { if (S.ui.routeMode !== 't') { S.ui.routeMode = 't'; render(); } scrollToId('st-' + STEPS[now].key); } }, 'Дальше: ' + steps[now].title.toLowerCase())
        : h('button', { class: 'btn', onclick: () => { S.ui.routeMode = 'z'; render(); } }, 'Тема пройдена')));
}

/* ---------- маршрут: светящаяся линия ---------- */
function themeSteps(t) {
  const items = itemsOf(t.id);
  const count = (kinds) => items.filter((x) => kinds.indexOf(x.kind) >= 0 && !isFixNote(x)).length;
  return STEPS.map((st) => {
    const n = count(st.kinds);
    let sub = 'пока пусто';
    if (st.key === 'check') sub = 'главное и проверка знаний';
    else if (n) {
      sub = st.key === 'notes' ? plural(n, 'запись', 'записи', 'записей')
        : st.key === 'video' ? plural(n, 'ролик', 'ролика', 'роликов')
        : st.key === 'breakdown' ? plural(n, 'пример', 'примера', 'примеров')
        : plural(n, 'задание', 'задания', 'заданий');
    }
    const done = t.steps[st.key] === true;
    return {
      title: st.title, sub: sub, done: done, tag: false,
      toggle: () => updateTopic(t.id, { steps: { [st.key]: !done } }),
      open: st.key === 'check' ? () => { S.ui.routeMode = 'z'; render(); scrollToId('sec-route'); } : () => scrollToId(st.target)
    };
  });
}
/* ---------- итоги темы и проверка знаний ---------- */
function mainNote(tid) {
  return itemsOf(tid, 'note').find((n) => /^главное/i.test(str(n.title).trim())) || null;
}
function examQsFor(tid) {
  const out = [];
  examList().forEach((x) => examQs(x).forEach((q) => { if (Array.isArray(q.topics) && q.topics.indexOf(tid) >= 0) out.push({ x: x, q: q }); }));
  return out;
}
function defAnswer(d, sec) {
  const w = str(d.text).trim(), s = str(d.sym).trim();
  return w && s ? w + '\n\n' + (sec === 'phys' ? 'Формулой:' : 'Символами:') + '\n' + s : w || s;
}
function topicPool(t) {
  const pool = [];
  itemsOf(t.id, 'def').filter((d) => str(d.text).trim() || str(d.sym).trim()).forEach((d) => pool.push({ tid: t.id, id: d.id, label: (defExact(t, d) ? 'Определение дословно' : 'Определение') + (d.red ? ' · выделено красным' : ''), prompt: str(d.term) || 'Определение', answer: defAnswer(d, t.section), hint: str(d.sym).trim() && byTeacher(t) ? 'Можно ответить словами или символами.' : defExact(t, d) ? '' : 'Своими словами: главное — смысл.', learned: d.learned === true }));
  examQsFor(t.id).forEach((e) => pool.push({ tid: e.x.id, id: e.q.id, label: 'Вопрос: ' + exWord(e.x).toLowerCase() + (e.q.n ? ' №' + e.q.n : '') + (e.q.lvl === '45' ? ' · на 4–5' : ''), prompt: str(e.q.text), answer: str(e.q.answer), art: e.q.art, hint: str(e.q.answer) ? '' : 'Ответ ищи в «Главном» и в конспекте этой темы.', learned: e.q.learned === true }));
  itemsOf(t.id, 'question').forEach((q) => pool.push({ tid: t.id, id: q.id, label: 'Вопрос по теме', prompt: str(q.text), answer: str(q.answer), learned: q.learned === true }));
  return pool;
}
/* карточки по одной: сначала вспомнить самому, потом открыть ответ и честно отметить */
function quizBox(key, pool, empty) {
  const st = S.ui.quiz[key] || (S.ui.quiz[key] = { skip: [], current: null, reveal: false });
  const known = pool.filter((p) => p.learned).length;
  const head = h('p', { class: 'progress', 'aria-live': 'polite' }, pool.length ? 'Знаю: ' + known + ' из ' + pool.length : '');
  if (!pool.length) return h('div', { class: 'quiz' }, empty);
  const near = nearExams();
  const needs = (p) => { const it = itemOf(p.tid, p.id); return !it || repState(it, near.get(p.tid)) !== 'ok'; };
  const queue = pool.filter(needs).sort((a, b) => st.skip.indexOf(a.id) - st.skip.indexOf(b.id));
  if (!queue.length) {
    return h('div', { class: 'quiz' }, head,
      h('p', null, 'На сегодня всё повторено. Карточки вернутся сами, когда придёт срок.'),
      armed('Проверить заново', 'Снять все отметки?', 'btn yellow', async () => {
        const by = {};
        pool.forEach((p) => { (by[p.tid] = by[p.tid] || {})[p.id] = { learned: false, rep: null, updated: Date.now() }; });
        for (const tid in by) await putItems(tid, by[tid]);
      }));
  }
  const cur = queue.find((p) => p.id === st.current) || queue[0];
  st.current = cur.id;
  const mark = (r) => {
    st.reveal = false; st.current = null;
    st.skip = st.skip.filter((id) => id !== cur.id);
    rateItem(cur.tid, cur.id, r, 'q');
    if (r === 0) st.skip.push(cur.id);
    render();
  };
  const curItem = itemOf(cur.tid, cur.id) || {};
  return h('div', { class: 'quiz' }, head,
    h('div', { class: 'qcard' },
      h('span', { class: 'meta' }, cur.label),
      h('h3', { class: 'pre' }, inlineText(cur.prompt)),
      st.reveal
        ? [cur.answer ? h('div', { class: 'nbody qans' }, noteBody({ text: cur.answer, art: cur.art })) : null, cur.hint || !cur.answer ? h('p', { class: 'sub' }, cur.hint || 'Ответа пока нет. Найди его в материалах темы и впиши.') : null, cur.links || null]
        : h('div', { class: 'bars', role: 'img', 'aria-label': 'Ответ скрыт' }, h('i'), h('i')),
      st.reveal
        ? [h('p', { class: 'sub', style: 'text-align:center' }, 'Как вспомнил?'), rateRow(curItem, mark)]
        : h('button', { class: 'btn', onclick: () => { st.reveal = true; render(); } }, 'Показать ответ')),
    h('p', { class: 'hint' }, 'Сначала ответь вслух или на бумаге, потом открой и сравни.'));
}
function topicSummary(t) {
  const main = mainNote(t.id);
  return h('section', { class: 'tsum', id: 'sec-route' },
    h('h2', { class: 'th2' }, 'Итоги темы'),
    h('div', { class: 'sumcard' },
      main ? h('div', { class: 'nbody' }, noteBody(main))
        : h('p', { class: 'sub' }, (t.about ? t.about + ' ' : '') + 'Добавь в конспект запись с названием «Главное», и она появится здесь как итог темы.')),
    h('div', { class: 'col', id: 'sec-check' }, h('h2', { class: 'th2' }, 'Проверка знаний'), topicCheck(t)));
}
/* маршрут темы: одна линия, на ней пять шагов, у каждого свой материал */
const STEP_HINT = { notes: 'Главное по теме и записи с пар', video: 'Ролики с YouTube по теме', breakdown: 'Разбор задачи из домашки или с пары', hw: 'Быстрая запись. Срок и условие можно добавить потом.', check: 'Определения, вопросы экзаменов и твои вопросы' };
function topicRoute(t) {
  const steps = themeSteps(t), now = steps.findIndex((x) => !x.done);
  let last = -1;
  steps.forEach((x, i) => { if (x.done) last = i; });
  const body = {
    notes: () => [topicNotes(t), topicDefs(t)],
    video: () => mediaList(t, 'video'),
    breakdown: () => mediaList(t, 'breakdown'),
    hw: () => topicHomework(t),
    check: () => h('div', { class: 'col', id: 'sec-check' }, topicCheck(t))
  };
  const lit = h('span', { class: 'rt-lit', 'aria-hidden': 'true' });
  const box = h('section', { class: 'troute', id: 'sec-route', 'aria-label': 'Маршрут темы' }, lit,
    steps.map((st, i) => {
      const key = STEPS[i].key, empty = st.sub === 'пока пусто';
      return h('section', { class: 'stop' + (st.done ? ' done' : i === now ? ' now' : '') + (empty && !st.done ? ' blank' : ''), id: 'st-' + key },
        h('button', { class: 'mark', 'aria-pressed': String(st.done), 'aria-label': st.title + ': отметить пройденным или снять отметку', onclick: st.toggle }, h('i', null, st.done ? '✓' : String(i + 1))),
        h('div', null, h('h2', { class: 'th2' }, st.title), h('p', { class: 'state' }, empty || key === 'check' ? STEP_HINT[key] : st.sub)),
        body[key]());
    }));
  /* светящаяся часть линии доходит до первого непройденного шага */
  const fit = () => {
    const stops = box.querySelectorAll(':scope > .stop');
    if (!stops.length) return;
    const tgt = stops[Math.min(last + 1, stops.length - 1)];
    lit.style.height = last < 0 ? '0px' : Math.max(0, tgt.offsetTop - 12) + 'px';
  };
  requestAnimationFrame(fit);
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(box);
  return box;
}

/* ---------- определения: в химии и математике — слова преподавателя, в физике — свои ---------- */
const byTeacher = (t) => t.section !== 'phys';
/* учить слово в слово: в математике все определения преподавателя, в химии — только отмеченные «!» в тетради (exact) */
const defExact = (t, d) => t.section === 'math' || (t.section === 'chem' && d.exact === true);
function topicDefs(t) {
  const defs = itemsOf(t.id, 'def');
  const teacher = byTeacher(t);
  return h('div', { class: 'tdefs' },
    h('div', { class: 'defs', id: 'm-defs' },
      h('header', { class: 'defs-head' },
        h('h3', null, teacher ? 'Определения преподавателя' : 'Определения'),
        h('p', { class: 'sub' }, teacher ? (t.section === 'math' ? 'Учить дословно. Выделенное красным и символьные записи обязательно, символами можно отвечать.' : 'С пометкой «дословно» (в тетради «!») — его словами. Остальные — знать смысл, можно своими словами.') : 'Записывай так, как тебе удобно запомнить')),
      defs.map((d) => {
        const hidden = !!S.ui.shown['h:' + d.id], words = str(d.text).trim(), sym = str(d.sym).trim(), text = words || sym, learned = d.learned === true;
        return h('div', { class: 'def' + (d.red ? ' red' : ''), 'data-k': 'd:' + d.id },
          h('b', null, str(d.term)),
          d.red ? h('span', { class: 'redtag' }, 'выделено красным в тетради') : null,
          t.section === 'chem' && d.exact === true ? h('span', { class: 'exacttag' }, 'дословно') : null,
          !text ? h('p', { class: 'def-text none' }, teacher ? 'Ещё не записано. Нажми «Изменить» и впиши слова преподавателя.' : 'Ещё не записано. Нажми «Изменить» и впиши определение.')
            : hidden ? h('div', { class: 'bars', role: 'img', 'aria-label': 'Определение скрыто' }, h('i'), h('i'))
            : [words ? defTextNode(words, true) : null,
               sym ? h('div', { class: 'def-sym' }, h('span', null, teacher ? 'Символами:' : 'Формулой:'), defTextNode(sym, true)) : null,
               t.section === 'math' ? signLegend(d.id, words + '\n' + sym) : null],
          str(d.source) ? h('span', { class: 'meta' }, 'Откуда: ' + str(d.source)) : null,
          hidden ? null : thumbs(photoIds(d)),
          h('div', { class: 'row' },
            text ? h('button', { class: 'btn line small', onclick: () => { S.ui.shown['h:' + d.id] = !hidden; render(); } }, hidden ? 'Показать' : 'Проверить себя') : null,
            text ? h('button', { class: 'btn small ' + (learned ? 'yellow' : 'line'), 'aria-pressed': String(learned), onclick: () => setLearned(t.id, d.id, !learned) }, learned ? 'Помню ✓' : 'Помню') : null,
            h('button', { class: 'linkbtn', onclick: () => openItemForm(t.id, 'def', d.id) }, 'Изменить')),
          text ? repNote(d) : null);
      }),
      h('button', { class: 'btn line wide', onclick: () => openItemForm(t.id, 'def') }, '+ Определение')));
}

/* ---------- конспект ---------- */
/* ---------- конспект: текст со схемами ----------
   В тексте схема стоит строкой [[fig id | подпись]] (вырезка из тетради) или [[art id | подпись]] (перерисованная).
   Вырезки лежат рядом с сайтом зашифрованными (figs/id.bin), ключ хранится в самой записи (figkey),
   поэтому без входа в аккаунт их не открыть. Перерисованные схемы хранятся в записи как SVG (art). */
/* подпись может содержать скобки формул, например [PtCl₄]²⁻, поэтому конец метки — первые ]] без ] следом */
const FIG_RE = /\[\[(fig|art) ([A-Za-z0-9_-]{1,60})(?: *\| *(.*?))?\]\](?!\])/g;
const figCache = new Map();
function b64bytes(s) {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function figUrl(id, key) {
  if (!figCache.has(id)) {
    figCache.set(id, (async () => {
      const res = await fetch('figs/' + id + '.bin');
      if (!res.ok) throw new Error('nofig');
      const buf = new Uint8Array(await res.arrayBuffer());
      const k = await crypto.subtle.importKey('raw', b64bytes(key), 'AES-GCM', false, ['decrypt']);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
      return URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }));
    })());
  }
  return figCache.get(id);
}
/* схему расшифровываем, только когда до неё почти доскроллили */
let nearObs = null;
const nearJobs = new WeakMap();
function whenNear(el, job) {
  if (!('IntersectionObserver' in window)) { job(); return; }
  if (!nearObs) {
    nearObs = new IntersectionObserver((list) => list.forEach((e) => {
      if (!e.isIntersecting) return;
      nearObs.unobserve(e.target);
      const f = nearJobs.get(e.target);
      nearJobs.delete(e.target);
      if (f) f();
    }), { rootMargin: '700px 0px' });
  }
  nearJobs.set(el, job);
  nearObs.observe(el);
}
function boldText(s) {
  return s.split(/\*\*([^*\n]+)\*\*/).map((p, i) => (i % 2 ? h('b', null, p) : p)).filter((p) => p !== '');
}
/* ---------- матрицы, определители, системы и таблицы ----------
   В расшифровках тетради матрицы нарисованы скобками ⎛⎜⎝ ⎞⎟⎠ и пробелами (под моноширинный шрифт),
   системы — скобкой ⎧⎨⎪⎩, определители — палочками | | в соседних строках, таблицы — | a | b | со строкой |---|.
   Обычным шрифтом такие рисунки разъезжаются, поэтому здесь они собираются в настоящие матрицы и таблицы.
   Однострочные ⎛ a b ; c d ⎞ и | a b ; c d | (строки через «;») рисуются прямо в тексте. */
const MX_POS = { '⎛': 0, '⎜': 1, '⎝': 2, '⎧': 0, '⎨': 1, '⎪': 1, '⎩': 2 };
const MX_HINT = /[⎛⎜⎝⎧⎨⎪⎩]|\n\s*\|/;
function mxCells(inner) {
  const t = inner.trim();
  return t ? t.split(/\s{2,}/.test(t) ? /\s{2,}/ : /\s+/) : [];
}
function mxGrid(rows, kind, inline) {
  const n = Math.max(1, ...rows.map((r) => r.length));
  const g = h('span', { class: 'mxg', style: 'grid-template-columns:repeat(' + n + ',auto)' });
  rows.forEach((r) => { for (let c = 0; c < n; c++) g.appendChild(r[c] === '|' ? h('span', { class: 'mxbar' }) : h('span', null, boldText(r[c] || ''))); });
  return h('span', { class: 'mx ' + kind + (inline ? ' in' : '') }, g);
}
function inlineText(s) {
  const out = [], re = /⎛([^⎛⎞\n]*;[^⎛⎞\n]*)⎞|\|((?:[^|\n;]+ ; )+[^|\n;]+)\|/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    const rows = (m[1] || m[2]).split(';').map(mxCells);
    if (m[2] && rows.some((r) => r.length < 2 || r.length !== rows[0].length)) { re.lastIndex = m.index + 1; continue; }
    out.push.apply(out, boldText(s.slice(last, m.index)));
    out.push(mxGrid(rows, m[1] ? 'par' : 'det', true));
    last = m.index + m[0].length;
  }
  out.push.apply(out, boldText(s.slice(last)));
  return out;
}
const mxInside = (ps, i) => ps.some((p) => i >= p.a && i < p.b);
/* куски одной строки: ряд матрицы ⎛…⎞, ряд системы ⎧…, ряд определителя |…| — с колонкой, где начинаются */
function mxPieces(line) {
  const out = [];
  let m;
  const pr = /[⎛⎜⎝]([^⎛⎜⎝⎞⎟⎠]*)[⎞⎟⎠]/g;
  while ((m = pr.exec(line))) {
    if (m[0][0] === '⎛' && m[1].indexOf(';') >= 0) continue;
    out.push({ k: 'p', pos: MX_POS[m[0][0]], a: m.index, b: m.index + m[0].length, inner: m[1] });
  }
  for (let i = 0; i < line.length; i++) {
    if (MX_POS[line[i]] === undefined || '⎧⎨⎪⎩'.indexOf(line[i]) < 0 || mxInside(out, i)) continue;
    const gap = /\s{3,}|[⎧⎨⎪⎩]/.exec(line.slice(i + 1));
    const e = gap ? i + 1 + gap.index : line.length;
    out.push({ k: 'b', pos: MX_POS[line[i]], a: i, b: e, inner: line.slice(i + 1, e) });
    i = e - 1;
  }
  const dr = /\|([^|]+)\|/g;
  while ((m = dr.exec(line))) {
    const c = mxCells(m[1]), end = m.index + m[0].length;
    if (mxInside(out, m.index) || mxInside(out, end - 1) || c.length < 2 || /[<>≤≥=;]/.test(m[1]) || c.some((x) => /^[−+·×/±-]$/.test(x))) { dr.lastIndex = m.index + 1; continue; }
    out.push({ k: 'd', pos: 1, a: m.index, b: end, inner: m[1] });
  }
  return out.sort((x, y) => x.a - y.a);
}
/* полоса строк, где стоят матрицы: начинается с ⎛ или ⎧ (или с определителя, который продолжается ниже),
   идёт, пока следующие строки продолжают начатые скобки. Ряды одной матрицы находим по близкой колонке. */
function mxBand(lines, i) {
  const first = mxPieces(lines[i]);
  if (!first.length) return null;
  const next = i + 1 < lines.length ? mxPieces(lines[i + 1]) : [];
  const starts = first.some((p) => (p.k === 'd' ? next.some((q) => q.k === 'd' && Math.abs(q.a - p.a) <= 3) : p.pos === 0));
  if (!starts) return null;
  const st = [], rows = [];
  let j = i;
  for (;;) {
    const ps = j === i ? first : mxPieces(lines[j]);
    const used = new Set(), pairs = [];
    ps.forEach((p) => {
      let s = null, best = Infinity;
      if (p.k === 'd' || p.pos > 0) st.forEach((x) => {
        const dc = Math.abs(x.a - p.a);
        if (x.open && x.k === p.k && !used.has(x) && dc <= (p.k === 'd' ? 3 : 8) && dc < best) { best = dc; s = x; }
      });
      if (s) used.add(s);
      pairs.push([p, s]);
    });
    if (j > i && !used.size) break;
    const mine = [];
    pairs.forEach(([p, s]) => {
      if (!s) {
        if (p.k !== 'd' && p.pos > 0) return;
        s = { k: p.k, a: p.a, rows: [], open: true };
        st.push(s);
      }
      s.rows.push(p);
      if (p.k !== 'd' && p.pos === 2) s.open = false;
      p.s = s;
      mine.push(p);
    });
    st.forEach((x) => { if (x.k === 'd' && x.open && mine.indexOf(x.rows[x.rows.length - 1]) < 0) x.open = false; });
    rows.push({ line: lines[j], ps: mine });
    j++;
    if (j >= lines.length || !st.some((x) => x.open)) break;
  }
  const real = st.filter((x) => x.rows.length >= 2).sort((x, y) => x.a - y.a);
  if (!real.length) return null;
  /* текст вокруг матриц: по колонке понимаем, между какими матрицами он стоит; строки одного промежутка — столбиком */
  const gaps = real.map(() => []).concat([[]]);
  rows.forEach((r) => {
    const ps = r.ps.filter((p) => real.indexOf(p.s) >= 0);
    let at = 0;
    ps.concat([{ a: r.line.length, b: r.line.length }]).forEach((p) => {
      const tx = r.line.slice(at, p.a), lead = tx.length - tx.trimStart().length;
      if (tx.trim()) gaps[real.filter((x) => x.a <= at + lead).length].push(tx.trim());
      at = p.b;
    });
  });
  const kids = [];
  const gapNode = (g) => (g.length === 1 ? h('span', { class: 'mxt' }, inlineText(g[0])) : h('span', { class: 'mxt stack' }, g.map((t) => h('span', null, inlineText(t)))));
  /* подпись перед матрицей («A =», «⇔») держится вместе с ней, короткий хвост («= E») — с последней */
  const tail = gaps[real.length], shortTail = tail.length && tail.join(' ').length <= 14;
  real.forEach((x, n) => {
    const unit = [gaps[n].length ? gapNode(gaps[n]) : null, x.k === 'b'
      ? h('span', { class: 'mx sys' }, h('span', { class: 'mxs' }, x.rows.map((p) => h('span', null, inlineText(p.inner.trim())))))
      : mxGrid(x.rows.map((p) => mxCells(p.inner)), x.k === 'p' ? 'par' : 'det')];
    if (n === real.length - 1 && shortTail) unit.push(gapNode(tail));
    kids.push(h('span', { class: 'mxu' }, unit));
  });
  if (tail.length && !shortTail) kids.push(gapNode(tail));
  return { node: h('div', { class: 'mxl' }, kids), next: j };
}
function mxTable(lines, i) {
  const row = /^\s*\|(.*)\|\s*$/;
  if (!row.test(lines[i]) || i + 1 >= lines.length || !/^\s*\|[\s:|-]*-{3}[\s:|-]*$/.test(lines[i + 1])) return null;
  const cells = (l) => row.exec(l)[1].split('|').map((c) => c.trim());
  const head = cells(lines[i]), body = [];
  let j = i + 2;
  while (j < lines.length && row.test(lines[j])) body.push(cells(lines[j++]));
  const tr = (r, tag) => h('tr', null, r.map((c) => h(tag, null, inlineText(c))));
  return { node: h('div', { class: 'mxtab' }, h('table', null,
    head.some(Boolean) ? h('thead', null, tr(head, 'th')) : null,
    h('tbody', null, body.map((r) => tr(r, 'td'))))), next: j };
}
function textPart(s) {
  const nodes = [], lines = s.split('\n');
  let buf = [];
  const flush = () => {
    const tx = buf.join('\n').replace(/^\n+|\n+$/g, '');
    if (tx) nodes.push(h('p', { class: 'pre' }, inlineText(tx)));
    buf = [];
  };
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    const blk = mxTable(lines, i) || mxBand(lines, i);
    if (blk) { flush(); nodes.push(blk.node); i = blk.next; continue; }
    const m = /^#{2,3} (.+)$/.exec(line), li = /^( *)[-•] (.+)$/.exec(line);
    if (m) { flush(); nodes.push(h('h3', { class: 'nh' }, inlineText(m[1]))); }
    else if (li) { flush(); const lvl = Math.min(3, Math.floor(li[1].length / 2)); nodes.push(h('div', { class: 'li', style: '--l:' + lvl }, inlineText(li[2]))); }
    else buf.push(line);
    i++;
  }
  flush();
  return nodes;
}
/* текст определения: обычный — строкой, с матрицами или системами — как конспект */
function defTextNode(s, marked) {
  if (MX_HINT.test(s)) return h('div', { class: 'def-text rich' }, textPart(s));
  return h('p', { class: 'def-text pre' }, marked ? h('mark', null, inlineText(s)) : inlineText(s));
}
function noteFigure(n, kind, id, caption) {
  const cap = caption ? h('figcaption', null, caption) : null;
  const missing = (why) => h('figure', { class: 'nfig missing' }, h('span', null, why), cap);
  if (kind === 'art') {
    const svg = n.art && typeof n.art[id] === 'string' ? n.art[id] : '';
    if (svg.indexOf('<svg') !== 0) return missing('Схема не найдена');
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return h('figure', { class: 'nfig art' },
      h('button', { 'aria-label': 'Открыть схему крупно', onclick: () => openPhoto(url) }, h('img', { src: url, alt: caption || 'Схема' })), cap);
  }
  if (typeof n.figkey !== 'string' || !n.figkey) return missing('Схема не найдена');
  const img = h('img', { alt: caption || 'Схема из конспекта' });
  const btn = h('button', { 'aria-label': 'Открыть схему крупно', disabled: true }, img);
  const box = h('figure', { class: 'nfig wait' }, btn, cap);
  whenNear(box, () => figUrl(id, n.figkey).then((u) => {
    img.src = u;
    btn.disabled = false;
    btn.addEventListener('click', () => openPhoto(u));
    box.classList.remove('wait');
  }).catch(() => {
    figCache.delete(id);
    box.classList.remove('wait');
    box.classList.add('missing');
    btn.replaceWith(h('span', null, 'Схема не загрузилась. Проверь интернет и открой тему ещё раз.'));
  }));
  return box;
}
function noteBody(n) {
  const text = str(n.text), nodes = [];
  let last = 0, m;
  FIG_RE.lastIndex = 0;
  while ((m = FIG_RE.exec(text))) {
    nodes.push.apply(nodes, textPart(text.slice(last, m.index)));
    nodes.push(noteFigure(n, m[1], m[2], (m[3] || '').trim()));
    last = FIG_RE.lastIndex;
  }
  nodes.push.apply(nodes, textPart(text.slice(last)));
  return nodes;
}
/* «Исправлено по учебнику» — одна тихая строчка внизу конспекта, список открывается по нажатию */
function fixNotes(t, list) {
  return list.map((n) => {
    const key = 'fix:' + n.id, open = !!S.ui.open[key], k = str(n.text).split('\n').filter((l) => /^\s*[-•]\s/.test(l)).length;
    return h('div', { class: 'fixnote', 'data-k': 'n:' + n.id },
      h('button', { class: 'linkbtn fixline', 'aria-expanded': String(open), onclick: () => { S.ui.open[key] = !open; render(); } },
        str(n.title) + (k ? ': ' + k : ''), h('span', { class: 'fixchev', 'aria-hidden': 'true' }, open ? '▴' : '▾')),
      open ? h('div', { class: 'fixbox' },
        h('p', { class: 'sub' }, 'Что было в тетради и как исправлено (в тексте лекции уже исправлено).'),
        h('div', { class: 'nbody' }, noteBody(n)),
        h('button', { class: 'linkbtn', onclick: () => openItemForm(t.id, 'note', n.id) }, 'Изменить')) : null);
  });
}
function topicNotes(t) {
  const all = itemsOf(t.id, 'note'), notes = all.filter((n) => !isFixNote(n)), fixes = all.filter(isFixNote);
  return h('div', { class: 'col tnotes', id: 'm-notes' },
    notes.map((n) => {
      const text = str(n.text), open = !!S.ui.open[n.id];
      const long = text.length > 320 || text.split('\n').length > 6 || text.indexOf('[[') >= 0;
      return h('article', { class: 'note', 'data-k': 'n:' + n.id },
        h('b', null, str(n.title)),
        text ? h('div', { class: 'nbody' + (long && !open ? ' fold' : '') }, noteBody(n)) : null,
        thumbs(photoIds(n)),
        h('div', { class: 'row', style: 'gap:18px' },
          long ? h('button', { class: 'linkbtn', 'aria-expanded': String(open), onclick: () => {
            S.ui.open[n.id] = !open; render();
            const el = open ? $('app').querySelector('[data-k="n:' + n.id + '"]') : null;
            if (el && el.getBoundingClientRect().top < 70) window.scrollBy(0, el.getBoundingClientRect().top - 80);
          } }, open ? 'Свернуть' : 'Читать целиком') : null,
          h('button', { class: 'linkbtn', onclick: () => openItemForm(t.id, 'note', n.id) }, 'Изменить')));
    }),
    fixNotes(t, fixes),
    h('button', { class: 'btn wide', onclick: () => openItemForm(t.id, 'note') }, '+ Конспект'));
}

/* ---------- разборы и видео: два отдельных шага маршрута ---------- */
function mediaList(t, kind) {
  const video = kind === 'video', cards = itemsOf(t.id, kind);
  return h('div', { class: 'col tmedia', id: video ? 'm-media' : 'm-break' },
    cards.map((c) => {
      const url = safeUrl(c.url);
      const inner = [
        h('span', { class: 'play', 'aria-hidden': 'true' }, video ? art(ICON.play) : '№'),
        h('span', { class: 'grow' }, h('b', null, str(c.title), video ? null : [' ', levelTag(c), c.solved === true ? h('span', { class: 'lvtag ok' }, '✓') : null]), h('small', null, video ? (str(c.comment) || (url ? new URL(url).hostname : 'ссылка не добавлена')) : (str(c.task) || str(c.text))))
      ];
      const open = video && url
        ? h('a', { class: 'open', href: url, target: '_blank', rel: 'noopener noreferrer' }, inner)
        : h('button', { class: 'open', onclick: () => (video ? openItemForm(t.id, 'video', c.id) : openReader(t.id, c.id)) }, inner);
      return h('div', { class: 'mcard' }, open, h('button', { class: 'linkbtn edit', onclick: () => openItemForm(t.id, c.kind, c.id) }, 'Изменить'));
    }),
    h('div', null, h('button', { class: 'btn line small', onclick: () => openItemForm(t.id, kind) }, video ? '+ Видео' : '+ Разбор')));
}

/* ---------- домашка ---------- */
function today() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function topicHomework(t) {
  const draft = S.ui.hwDraft[t.id] || (S.ui.hwDraft[t.id] = { title: lsGet('hw-title:' + t.id) || '', unclear: lsGet('hw-unclear:' + t.id) || '', photos: [], busy: false });
  const keep = (field) => (e) => { draft[field] = e.target.value; lsSet('hw-' + field + ':' + t.id, e.target.value || null); };
  const file = h('input', { id: 'hw-file', type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    draft.busy = true; render();
    await uploadPhotos(files, (pid) => { draft.photos.push(pid); render(); });
    draft.busy = false; render();
  } });
  const save = async (openAfter) => {
    if (draft.busy) { toast('Подожди, фото ещё загружается.'); return; }
    if (!draft.title.trim() && !draft.unclear.trim() && !draft.photos.length) { toast('Впиши номер задания или прикрепи фото решения.'); return; }
    const iid = newId(), now = Date.now();
    const item = { kind: 'hw', title: draft.title.trim() || 'Задание без номера', text: '', unclear: draft.unclear.trim(), due: '', done: false, photos: draft.photos.slice(), created: now, updated: now };
    if (!(await putItems(t.id, { [iid]: item }))) return;
    delete S.ui.hwDraft[t.id];
    lsSet('hw-title:' + t.id, null); lsSet('hw-unclear:' + t.id, null);
    markReal(t.id);
    if (document.activeElement) document.activeElement.blur();
    render();
    toast('Задание сохранено');
    if (openAfter) openItemForm(t.id, 'hw', iid);
  };
  const list = itemsOf(t.id, 'hw').sort((a, b) => (a.done === true) - (b.done === true) || (str(a.due) || '9999').localeCompare(str(b.due) || '9999') || byAge(a, b));
  return h('div', { class: 'col thw', id: 'm-hw' },
    h('button', { class: 'hw-photo', disabled: !S.assets, onclick: () => file.click() },
      h('span', { class: 'play', 'aria-hidden': 'true' }, '+'),
      h('span', null, !S.assets ? 'Фото здесь сейчас недоступны' : draft.busy ? 'Загружаю фото…' : 'Сфоткай решение и прикрепи сюда')),
    file,
    draft.photos.length ? h('div', { class: 'thumbs' }, draft.photos.map((pid) => h('div', { class: 'thumb' },
      h('button', { 'aria-label': 'Открыть фото', onclick: () => openPhoto(photoUrl(pid)) }, h('img', { src: photoUrl(pid), alt: 'Фото решения' })),
      h('button', { class: 'x', 'aria-label': 'Убрать фото', onclick: () => { draft.photos = draft.photos.filter((x) => x !== pid); dropPhotos([pid]); render(); } }, '×')))) : null,
    h('label', { class: 'line-field' }, 'Номер задания', h('input', { id: 'hw-title', type: 'text', maxlength: 200, value: draft.title, oninput: keep('title') })),
    h('label', { class: 'line-field' }, 'Что осталось непонятным', h('input', { id: 'hw-unclear', type: 'text', maxlength: 1000, value: draft.unclear, oninput: keep('unclear') })),
    h('div', { class: 'row', style: 'justify-content:flex-end' },
      h('button', { class: 'btn', style: 'min-width:170px', onclick: () => save(false) }, 'Сохранить'),
      h('button', { class: 'round', style: 'border-radius:25px', 'aria-label': 'Сохранить и дописать подробности', onclick: () => save(true) }, '↗')),
    list.map((w) => {
      const done = w.done === true, late = !done && str(w.due) && str(w.due) < today();
      return h('div', { class: 'item' + (done ? ' isdone' : ''), 'data-k': 'w:' + w.id },
        h('button', { class: 'tick', 'aria-pressed': String(done), 'aria-label': done ? 'Сделано. Снять отметку' : 'Отметить сделанным', onclick: () => patchItem(t.id, w.id, { done: !done }) }, h('i', null, done ? '✓' : '')),
        h('div', { class: 'grow col', style: 'gap:6px' },
          h('p', { class: 'item-title' }, str(w.title)),
          str(w.due) ? h('p', { class: 'row', style: 'gap:8px' }, h('span', { class: 'meta' }, 'Сдать до ' + dateRu(w.due)), late ? h('span', { class: 'tag' }, 'срок прошёл') : null) : null,
          str(w.text) ? h('p', { class: 'pre' }, str(w.text)) : null,
          str(w.unclear) ? h('p', { class: 'unclear pre' }, 'Непонятно: ' + str(w.unclear)) : null,
          thumbs(photoIds(w)),
          h('button', { class: 'linkbtn', onclick: () => openItemForm(t.id, 'hw', w.id) }, 'Изменить')));
    }));
}

/* ---------- вопросы и связи ---------- */
function topicQuestions(t) {
  return h('section', { class: 'tblock', id: 'm-q' },
    h('div', null, h('h2', { class: 'th2' }, 'Вопросы'), h('p', { class: 'sub' }, 'Свои вопросы по теме. Они попадают в проверку.')),
    itemsOf(t.id, 'question').map((q) => { const row = questionRow(t.id, q); row.id = 'q-' + q.id; return row; }),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => openItemForm(t.id, 'question') }, '+ Вопрос'),
      h('button', { class: 'btn line grow', onclick: () => openBulk(t.id) }, 'Вставить списком')));
}
function topicLinks(t) {
  const links = linksOf(t.id);
  return h('section', { class: 'tblock', id: 'm-links' },
    h('h2', { class: 'th2' }, 'Связанные темы'),
    links.length ? h('div', { class: 'tlinks' }, links.map((l) => {
      const o = S.topics.get(l.id);
      return h('div', { class: 'link-row' },
        h('a', { href: '#topic-' + o.id, style: '--c:' + SEC[o.section].color },
          h('span', { class: 'grow' }, h('b', null, o.title), (o.section !== t.section || l.why) ? h('small', null, (o.section !== t.section ? SEC[o.section].name + (l.why ? ' · ' : '') : '') + str(l.why)) : null)),
        armed('×', 'Убрать?', 'lk-x', () => removeLink(t.id, o.id)));
    })) : h('p', { class: 'sub' }, 'Свяжи эту тему с другой, из любого раздела, и на карте между ними появится линия.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => openLinkForm(t.id) }, '+ Связать с темой'),
      h('button', { class: 'btn line', onclick: () => { MapView.focusTopic(t.id); go('map'); } }, 'На карте')));
}

/* ---------- экзамен: вопросы, где их учить и что уже есть в конспектах ---------- */
const COVER_NAME = { full: 'конспект есть', part: 'есть частично', none: 'конспекта нет' };
function coverBar(c) {
  return h('div', { class: 'cbar', role: 'img', 'aria-label': 'Конспект есть: ' + c.full + ', частично: ' + c.part + ', нет: ' + c.none },
    c.full ? h('i', { class: 'full', style: 'flex:' + c.full }) : null,
    c.part ? h('i', { class: 'part', style: 'flex:' + c.part }) : null,
    c.none ? h('i', { class: 'none', style: 'flex:' + c.none }) : null);
}
function examCard(x) {
  const c = examStats(x);
  return h('a', { class: 'excard', href: '#topic-' + x.id },
    h('span', { class: 'exbadge' }, '★ ' + exWord(x, true)),
    h('b', null, x.title),
    c.q ? [coverBar(c), h('small', null, 'Вопросов: ' + c.q + ' · с конспектом: ' + c.full + ' · частично: ' + c.part + ' · нет: ' + c.none)]
      : h('small', null, 'Вопросы ещё не добавлены'));
}
/* строка вопроса: кружок «выучено», номер (★ — на 4–5), есть ли конспект, где учить, ответ */
function examRow(x, q) {
  const ts = qTopics(q), cov = qCover(q), learned = q.learned === true, open = !!S.ui.open['qa:' + q.id];
  return h('article', { class: 'exq ' + cov + (learned ? ' ok' : ''), id: 'q-' + q.id },
    h('button', { class: 'tick', 'aria-pressed': String(learned), 'aria-label': learned ? 'Выучено. Снять отметку' : 'Отметить как выученный', onclick: () => setLearned(x.id, q.id, !learned) }, h('i', null, learned ? '✓' : '')),
    h('div', { class: 'grow col exq-body' },
      h('p', { class: 'extext' }, q.n ? h('b', { class: q.lvl === '45' ? 'star' : null, 'aria-label': q.lvl === '45' ? 'на 4–5, № ' + q.n : null }, (q.lvl === '45' ? '★' : '') + q.n + '. ') : (q.lvl === '45' ? h('b', { class: 'star' }, '★ ') : null), inlineText(str(q.text))),
      h('div', { class: 'exq-meta' },
        h('span', { class: 'ctag ' + cov }, COVER_NAME[cov]),
        ts.map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title)),
        str(q.answer) ? h('button', { class: 'linkbtn ans', 'aria-expanded': String(open), onclick: () => {
          S.ui.open['qa:' + q.id] = !open; render();
          const el = open ? $('q-' + q.id) : null;
          if (el && el.getBoundingClientRect().top < 70) window.scrollBy(0, el.getBoundingClientRect().top - 80);
        } }, open ? 'Скрыть ответ' : 'Ответ') : null),
      str(q.gap) ? h('p', { class: 'sub' }, 'Чего нет: ' + str(q.gap)) : null,
      str(q.answer) && open ? h('div', { class: 'nbody qans' }, noteBody({ text: q.answer, art: q.art })) : null,
      learned ? repNote(itemOf(x.id, q.id) || q) : null));
}
/* задачи к экзамену: разборы с ответом из тем его вопросов, по темам */
function examProblems(x) {
  return examTopicStats(x).map((s) => ({ t: s.t, ps: itemsOf(s.t.id, 'breakdown').filter(isProblem) })).filter((g) => g.ps.length);
}
function probRow(t, p) {
  const solved = p.solved === true, task = str(p.task).replace(/\s*\n\s*/g, ' ');
  return h('article', { class: 'exq prob' + (solved ? ' ok' : '') },
    h('button', { class: 'tick', 'aria-pressed': String(solved), 'aria-label': solved ? 'Решена. Снять отметку' : 'Отметить решённой', onclick: () => patchItem(t.id, p.id, { solved: !solved }) }, h('i', null, solved ? '✓' : '')),
    h('button', { class: 'grow col exq-body prob-open', onclick: () => openReader(t.id, p.id) },
      h('span', { class: 'extext' }, h('b', null, str(p.title)), ' ', levelTag(p)),
      h('span', { class: 'prob-task' }, inlineText(task))));
}
function examProblemsBlock(x, probs) {
  const pf = S.ui.probFilter || 'all', all = [].concat.apply([], probs.map((g) => g.ps));
  const nSolved = all.filter((p) => p.solved === true).length, nHard = all.filter((p) => p.level === 'hard').length;
  const pass = (p) => pf === 'all' || (pf === 'hard' ? p.level === 'hard' : p.solved !== true);
  const groups = probs.map((g) => ({ t: g.t, ps: g.ps.filter(pass) })).filter((g) => g.ps.length);
  return h('section', { class: 'tblock', id: 'ex-probs' },
    h('div', null, h('h2', { class: 'th2' }, 'Задачи'), h('p', { class: 'sub' }, 'После вопросов преподаватель даёт задачи. Сначала реши сам на листке, потом открой подсказку, ответ или разбор.')),
    h('p', { class: 'sub' }, 'Решено ', h('b', null, nSolved + ' из ' + all.length), nHard ? ' · сложных: ' + nHard : ''),
    h('div', { class: 'qmodes' }, segmented([['all', 'Все']].concat(nHard ? [['hard', 'Сложные']] : [], [['left', 'Не решены']]), pf, (v) => { S.ui.probFilter = v; render(); }, 'Какие задачи показать')),
    groups.length ? groups.map((g) => [h('p', { class: 'xgrp' }, g.t.title), h('div', { class: 'xqs' }, g.ps.map((p) => probRow(g.t, p)))]) : h('p', { class: 'sub' }, 'Таких задач нет.'));
}
/* страница экзамена/коллоквиума: витрина со звездой, дата, что уже есть, темы, вопросы, задачи, проверка */
function viewExamPage(x) {
  const probs = examProblems(x), nP = probs.reduce((n, g) => n + g.ps.length, 0);
  const qs = examQs(x), c = examStats(x), f = S.ui.examFilter, tab = S.ui.examTab === 'c' ? 'c' : S.ui.examTab === 'n' ? 'n' : S.ui.examTab === 'p' && nP ? 'p' : 'q';
  const ts = examTopicStats(x);
  const d = daysTo(x.date), n45 = qs.filter((q) => q.lvl === '45').length;
  const until = !x.date ? 'дата не указана' : d < 0 ? 'дата прошла' : d === 0 ? 'сегодня' : d === 1 ? 'завтра' : 'через ' + plural(d, 'день', 'дня', 'дней');
  const glass = h('div', { class: 'tglass' },
    h('div', { class: 'tg-ex' },
      h('label', { class: 'exdate' }, 'Дата ' + exOf(x),
        h('input', { type: 'date', value: x.date, onchange: (e) => { const v = e.target.value; if (v !== x.date && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v))) updateTopic(x.id, { date: v }).then((ok) => { if (ok) toast(v ? 'Дата сохранена' : 'Дата убрана'); }); } })),
      h('span', { class: 'tg-chips' }, seasonChip(x), h('span', { class: 'tg-chip' }, until))),
    c.q ? h('div', { class: 'xbar', role: 'img', 'aria-label': 'Выучено ' + c.learned + ' из ' + c.q }, c.learned ? h('i', { class: 'k', style: 'flex:' + c.learned }) : null, h('i', { style: 'flex:' + (c.q - c.learned) })) : null,
    h('div', { class: 'tg-facts' },
      h('span', null, c.q ? ['Выучено ', h('b', null, c.learned + ' из ' + c.q)] : 'Вопросы ещё не добавлены'),
      n45 ? h('span', null, '★ На 4–5: ', h('b', null, String(n45))) : null,
      nP ? h('span', null, 'Задачи: ', h('b', null, probs.reduce((n, g) => n + g.ps.filter((p) => p.solved === true).length, 0) + ' из ' + nP)) : null),
    d !== null && d >= 0 && d <= 3 && c.q ? h('p', { class: 'tg-about' }, 'До ' + exOf(x) + ' меньше 3 дней: все его вопросы снова в повторе.') : null,
    c.q ? h('div', { class: 'tg-acts' },
      h('a', { class: 'btn line', href: '#ticket-' + x.id }, 'Пробный билет'),
      h('button', { class: 'btn', onclick: () => { S.ui.examTab = 'c'; render(); scrollToId('ex-check'); } }, 'Учить вопросы')) : null,
    c.q ? h('a', { class: 'tg-link', href: '#sheet-' + x.id }, 'Шпаргалка на лист', art(GO_CHEV)) : null);
  let body;
  if (tab === 'p') body = examProblemsBlock(x, probs);
  else if (tab === 'n') body = planBlock(x);
  else if (tab === 'c') {
    const pool = qs.map((q) => {
      const qt = qTopics(q);
      return {
        tid: x.id, id: q.id, label: (q.lvl === '45' ? '★ ' : '') + 'Вопрос ' + (q.n ? '№' + q.n : '') + (q.lvl === '45' ? ' · на 4–5' : ''), prompt: str(q.text), answer: str(q.answer), art: q.art, learned: q.learned === true,
        hint: qt.length ? 'Где учить:' : 'Конспекта по этому вопросу пока нет.',
        links: qt.length ? h('div', { class: 'chips' }, qt.map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title))) : null
      };
    });
    body = h('section', { class: 'tblock', id: 'ex-check' },
      h('h2', { class: 'th2' }, 'Проверка'),
      c.q ? h('a', { class: 'tkcta', href: '#ticket-' + x.id, style: '--c:' + SEC[x.section].color },
        h('span', { class: 'tk-ic', 'aria-hidden': 'true' }, '№'),
        h('span', { class: 'grow' }, h('b', null, 'Пробный билет'), h('small', null, '5 вопросов' + (nP ? ' и задача' : '') + ' на время, потом сам оцениваешь ответы')),
        h('span', { class: 'rep-go', 'aria-hidden': 'true' }, '→')) : null,
      examWeakLink(x),
      quizBox('x:' + x.id, pool, emptyBox('Вопросов пока нет', 'Добавь вопросы списком на вкладке «Вопросы».')));
  } else {
    const coverF = f === 'full' || f === 'part' || f === 'none';
    const pass = (q) => f === 'all' || (f === 'left' ? q.learned !== true : f === 'l45' ? q.lvl === '45' : f === 'nocov' ? qCover(q) !== 'full' : coverF ? qCover(q) === f : true);
    const main = qs.filter((q) => q.lvl !== '45' && pass(q)), top = qs.filter((q) => q.lvl === '45' && pass(q));
    body = [
      c.q ? h('section', { class: 'tblock' },
        h('div', null, h('h2', { class: 'th2' }, 'Что уже есть'), h('p', { class: 'sub' }, 'По скольким вопросам есть конспект. Нажми, чтобы показать только их.')),
        coverBar(c),
        h('div', { class: 'covlegend' }, [['full', 'есть'], ['part', 'частично'], ['none', 'нет']].map((k) =>
          h('button', { class: 'cov ' + k[0], 'aria-pressed': String(f === k[0]), onclick: () => { S.ui.examFilter = f === k[0] ? 'all' : k[0]; render(); scrollToId('ex-qs'); } }, k[1] + ': ', h('b', null, String(c[k[0]])))))) : null,
      ts.length ? h('section', { class: 'tblock' },
        h('div', null, h('h2', { class: 'th2' }, 'По темам'), h('p', { class: 'sub' }, 'Где учить. Нажми тему, чтобы открыть конспект.')),
        h('div', { class: 'xtopics' }, ts.map((s) => h('a', { class: 'xtp', href: '#topic-' + s.t.id },
          h('span', { class: 'dot', style: 'opacity:' + (0.35 + 0.65 * (s.n ? s.k / s.n : 0)).toFixed(2) }),
          h('span', { class: 'grow' }, h('b', null, s.t.title), h('small', null, plural(s.n, 'вопрос', 'вопроса', 'вопросов') + ', выучено ' + s.k)),
          h('span', { class: 'mini', 'aria-hidden': 'true' }, h('i', { style: 'width:' + (s.n ? Math.round(s.k / s.n * 100) : 0) + '%' })))))) : null,
      h('section', { class: 'tblock', id: 'ex-qs' },
        h('div', null, h('h2', { class: 'th2' }, 'Вопросы'), h('p', { class: 'sub' }, c.q ? '★ — вопрос на 4–5. Кружок отмечает выученный.' : 'Вставь вопросы списком — номера и «на 4–5» распознаются сами.')),
        c.q ? h('div', { class: 'qmodes' }, segmented([['all', 'Все']].concat(n45 ? [['l45', '★ На 4–5']] : [], [['left', 'Не выучены'], ['nocov', 'Без конспекта']]), coverF ? '' : f, (v) => { S.ui.examFilter = v; render(); }, 'Какие вопросы показать')) : null,
        coverF ? h('p', { class: 'sub' }, 'Показаны: ' + COVER_NAME[f] + '. ', h('button', { class: 'linkbtn', style: 'display:inline;min-height:0', onclick: () => { S.ui.examFilter = 'all'; render(); } }, 'Показать все')) : null,
        c.q && !main.length && !top.length ? h('p', { class: 'sub' }, 'Таких вопросов нет.') : null,
        main.length && n45 ? h('p', { class: 'xgrp' }, 'Основные вопросы') : null,
        h('div', { class: 'xqs' }, main.map((q) => examRow(x, q))),
        top.length ? h('p', { class: 'xgrp' }, '★ На 4–5') : null,
        top.length ? h('div', { class: 'xqs' }, top.map((q) => examRow(x, q))) : null,
        h('button', { class: 'btn line', onclick: () => openBulk(x.id) }, 'Добавить вопросы списком'))
    ];
  }
  const page = h('div', { class: 'page tpage exam-page' },
    h('div', { class: 'wrap tcolumn' },
      h('div', { class: 'tcol-a' },
        h('div', { class: 'ttop' },
          h('button', { class: 'round', 'aria-label': 'Назад к карте', onclick: () => go('map') }, art(ICON.back)),
          segmented([['q', 'Вопросы']].concat(nP ? [['p', 'Задачи']] : [], [['n', 'План'], ['c', 'Проверка']]), tab, (v) => { S.ui.examTab = v; render(); }, 'Что показать', nP ? 'seg3 seg4' : 'seg3'),
          h('button', { class: 'btn line small tomap', 'aria-label': 'На карте', onclick: () => { MapView.focusTopic(x.id); go('map'); } }, h('span', { class: 'tm-t' }, 'На карте'), h('span', { class: 'tm-i' }, art(ICON.map)))),
        topicStage(x),
        glass),
      h('div', { class: 'tcol-b' },
        statusBanner(),
        body,
        h('div', { class: 'tfoot', style: 'justify-content:flex-end' },
          armed('Удалить ' + exWord(x).toLowerCase(), 'Удалить вместе с вопросами?', 'btn danger', async () => { if (await deleteTopic(x.id)) go('map'); })))));
  Stage3D.glow(ts.map((s) => (s.n ? s.k / s.n : 0)));
  return page;
}
/* темы экзамена по порядку первого упоминания: сколько вопросов и сколько выучено */
function examTopicStats(x) {
  const by = new Map();
  examQs(x).forEach((q) => qTopics(q).forEach((t) => {
    if (!by.has(t.id)) by.set(t.id, { t: t, n: 0, k: 0 });
    const s = by.get(t.id); s.n++; if (q.learned === true) s.k++;
  }));
  return Array.from(by.values());
}
