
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
  const s = stats(id);
  const steps = themeSteps(t), stepsDone = steps.filter((x) => x.done).length;
  const quick = [
    ['m-defs', String(s.def), '#FF6B7D', 'Определения', 'дословно'],
    ['m-notes', String(s.note), 'var(--acc2)', 'Конспект', 'главное по теме'],
    ['m-media', String(s.breakdown + s.video), 'var(--acc2)', 'Разборы', 'и видео'],
    ['m-hw', String(s.hwOpen), 'var(--acc2)', 'Домашка', s.hwOpen ? 'не сделано' : s.hw ? 'всё сделано' : 'пока пусто']
  ];
  const ord = (el, n) => { if (el && el.style) el.style.order = n; return el; };
  return h('div', { class: 'page' },
    hero({
      back: 'section-' + t.section, label: SEC[t.section].name + (t.example ? ' · пример' : ''), title: t.title, about: t.about,
      progress: { done: stepsDone, total: steps.length, label: stepsDone === steps.length ? 'тема пройдена' : 'шагов пройдено: ' + stepsDone + ' из ' + steps.length },
      right: h('button', { class: 'btn line small', onclick: () => { S.ui.routeMode = 'z'; render(); scrollToId('sec-route'); } }, 'Итоги и проверка'),
      action: h('button', { class: 'btn', style: 'margin-top:10px;min-width:170px', onclick: () => scrollToId('sec-route') }, 'Продолжить')
    }),
    h('div', { class: 'wrap' },
      h('nav', { class: 'strip', 'aria-label': 'Блоки темы' }, quick.map((q) => h('button', { onclick: () => scrollToId(q[0]) },
        h('i', { 'aria-hidden': 'true', style: 'color:' + q[2] }, q[1]),
        h('span', { class: 'grow' }, h('b', null, q[3]), h('small', null, q[4]))))),
      h('div', { class: 'tgrid' },
        h('div', { class: 'tcol tmain' }, ord(topicNotes(t), 3), ord(topicMedia(t), 4), ord(topicHomework(t), 5), ord(topicQuestions(t), 6)),
        h('div', { class: 'tcol tside' }, ord(topicRoute(t), 1), ord(topicDefs(t), 2), ord(topicLinks(t), 7))),
      h('div', { class: 'block row', style: 'flex-direction:row;justify-content:space-between' },
        h('button', { class: 'btn line', onclick: () => openTopicForm(t) }, 'Изменить тему'),
        armed('Удалить тему', 'Удалить вместе с записями?', 'btn danger', async () => {
          if (await deleteTopic(id)) go('section-' + t.section);
        }))));
}

/* ---------- маршрут: светящаяся линия ---------- */
function themeSteps(t) {
  const items = itemsOf(t.id);
  const count = (kinds) => items.filter((x) => kinds.indexOf(x.kind) >= 0).length;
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
function defAnswer(d) {
  const w = str(d.text).trim(), s = str(d.sym).trim();
  return w && s ? w + '\n\nСимволами:\n' + s : w || s;
}
function topicPool(t) {
  const pool = [];
  itemsOf(t.id, 'def').filter((d) => str(d.text).trim() || str(d.sym).trim()).forEach((d) => pool.push({ tid: t.id, id: d.id, label: '! Определение дословно' + (d.red ? ' · выделено красным' : ''), prompt: str(d.term) || 'Определение', answer: defAnswer(d), hint: str(d.sym).trim() ? 'Можно ответить словами или символами.' : '', learned: d.learned === true }));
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
    rateItem(cur.tid, cur.id, r);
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
  return h('div', { class: 'col', style: 'gap:18px' },
    h('div', { class: 'sumcard' },
      h('h3', null, 'Итоги темы'),
      main ? h('div', { class: 'nbody' }, noteBody(main))
        : h('p', { class: 'sub' }, (t.about ? t.about + ' ' : '') + 'Добавь в конспект запись с названием «Главное», и она появится здесь как итог темы.')),
    h('div', null, h('h3', { class: 'qh' }, 'Проверка знаний'),
      topicCheck(t)));
}
function routeDrawing(shown, now, from) {
  const n = shown.length, height = (n - 1) * 90 + 92;
  const px = (i) => ((i + from) % 2 ? 96 : 38), py = (i) => 45 + i * 90;
  const line = (a, b) => 'M' + px(a) + ' ' + py(a) + ' L' + px(b) + ' ' + py(b);
  let base = 'M' + px(0) + ' ' + py(0);
  for (let i = 1; i < n; i++) base += ' L' + px(i) + ' ' + py(i);
  let lit = '';
  for (let i = 0; i < n - 1; i++) {
    if (!shown[i].done) continue;
    const d = line(i, i + 1);
    lit += '<path d="' + d + '" stroke="#FF8A0A" stroke-width="18" opacity="0.35"/><path d="' + d + '" stroke="#FFC21A" stroke-width="8"/><path d="' + d + '" stroke="#FFF6C8" stroke-width="3"/><path class="spark" d="' + d + '" stroke="#FFFFFF" stroke-width="5"/>';
  }
  const area = h('div', { class: 'route-area', style: 'height:' + height + 'px' },
    art('<svg aria-hidden="true" width="140" height="' + height + '" viewBox="0 0 140 ' + height + '"><g fill="none" stroke-linecap="round" stroke-linejoin="round">' + (n > 1 ? '<path d="' + base + '" stroke="#8A5A2B" stroke-width="3" stroke-dasharray="4 9"/>' : '') + lit + '</g></svg>'));
  shown.forEach((st, i) => {
    const num = i + from, state = st.done ? ' done' : num === now ? ' now' : '';
    area.appendChild(h('button', { class: 'dotbtn' + state, style: 'left:' + (px(i) - 22) + 'px;top:' + (py(i) - 22) + 'px', 'aria-pressed': String(st.done), 'aria-label': st.title + ': отметить пройденным или снять отметку', onclick: st.toggle }, h('i', null, st.done ? '✓' : String(num + 1))));
    area.appendChild(h('button', { class: 'stepbtn' + state, style: 'top:' + (8 + i * 90) + 'px', onclick: st.open },
      h('b', null, h('span', null, st.title), st.tag ? h('span', { class: 'tag' }, '! дословно') : null),
      h('small', null, st.sub)));
  });
  return area;
}
function topicRoute(t) {
  const sum = S.ui.routeMode === 'z';
  let box;
  if (sum) box = topicSummary(t);
  else {
    const steps = themeSteps(t);
    const done = steps.filter((x) => x.done).length;
    const now = steps.findIndex((x) => !x.done);
    box = h('div', { class: 'route' },
      h('p', { class: 'progress', 'aria-live': 'polite' }, done === steps.length ? 'Тема пройдена' : 'Пройдено шагов: ' + done + ' из ' + steps.length),
      routeDrawing(steps, now, 0),
      now >= 0
        ? h('button', { class: 'btn yellow', onclick: steps[now].toggle }, 'Готово: ' + steps[now].title)
        : armed('Пройти тему заново', 'Снять все отметки?', 'btn yellow', () => updateTopic(t.id, { steps: { notes: false, video: false, breakdown: false, hw: false, check: false } })),
      h('p', { class: 'hint' }, 'Кружок ставит или снимает отметку, карточка открывает материал.'));
  }
  return h('section', { class: 'block', id: 'sec-route' },
    h('h2', { class: 'h2' }, sum ? 'ИТОГИ' : 'МАРШРУТ'),
    segmented([['t', 'По теме'], ['z', 'Итоги и проверка']], S.ui.routeMode, (v) => { S.ui.routeMode = v; render(); }, 'Что показать'),
    box);
}

/* ---------- определения преподавателя ---------- */
function topicDefs(t) {
  const defs = itemsOf(t.id, 'def');
  return h('section', { class: 'block' },
    h('div', null, h('h2', { class: 'h2' }, 'МАТЕРИАЛЫ'), h('p', { class: 'sub' }, 'Всё по теме в одном месте')),
    h('div', { class: 'defs', id: 'm-defs' },
      h('span', { class: 'stamp' }, '! УЧИТЬ ДОСЛОВНО'),
      h('h3', null, 'Определения преподавателя'),
      h('p', { class: 'hand' }, 'только его словами, не из интернета'),
      defs.map((d) => {
        const hidden = !!S.ui.shown['h:' + d.id], words = str(d.text).trim(), sym = str(d.sym).trim(), text = words || sym, learned = d.learned === true;
        return h('div', { class: 'def' + (d.red ? ' red' : ''), 'data-k': 'd:' + d.id },
          h('b', null, str(d.term)),
          d.red ? h('span', { class: 'redtag' }, 'выделено красным в тетради') : null,
          !text ? h('p', { class: 'def-text none' }, 'Ещё не записано. Нажми «Изменить» и впиши слова преподавателя.')
            : hidden ? h('div', { class: 'bars', role: 'img', 'aria-label': 'Определение скрыто' }, h('i'), h('i'))
            : [words ? h('p', { class: 'def-text pre' }, h('mark', null, inlineText(words))) : null,
               sym ? h('div', { class: 'def-sym' }, h('span', null, 'Символами:'), h('p', { class: 'def-text pre' }, h('mark', null, inlineText(sym)))) : null],
          str(d.source) ? h('span', { class: 'meta' }, 'Откуда: ' + str(d.source)) : null,
          hidden ? null : thumbs(photoIds(d)),
          h('div', { class: 'row' },
            text ? h('button', { class: 'btn line small', onclick: () => { S.ui.shown['h:' + d.id] = !hidden; render(); } }, hidden ? 'Показать' : 'Проверить себя') : null,
            text ? h('button', { class: 'btn small ' + (learned ? 'yellow' : 'line'), 'aria-pressed': String(learned), onclick: () => setLearned(t.id, d.id, !learned) }, learned ? 'Помню ✓' : 'Помню') : null,
            h('button', { class: 'linkbtn', onclick: () => openItemForm(t.id, 'def', d.id) }, 'Изменить')),
          text ? repNote(d) : null);
      }),
      h('button', { class: 'btn wide', onclick: () => openItemForm(t.id, 'def') }, '+ Определение'),
      h('p', { class: 'meta' }, 'Сюда попадает только то, что нужно учить по твоим правилам: выделенное красным в тетради и символьные записи. Остальное добавляешь сам.')));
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
function inlineText(s) {
  return s.split(/\*\*([^*\n]+)\*\*/).map((p, i) => (i % 2 ? h('b', null, p) : p)).filter((p) => p !== '');
}
function textPart(s) {
  const nodes = [];
  let buf = [];
  const flush = () => {
    const tx = buf.join('\n').replace(/^\n+|\n+$/g, '');
    if (tx) nodes.push(h('p', { class: 'pre' }, inlineText(tx)));
    buf = [];
  };
  s.split('\n').forEach((line) => {
    const m = /^#{2,3} (.+)$/.exec(line), li = /^( *)[-•] (.+)$/.exec(line);
    if (m) { flush(); nodes.push(h('h3', { class: 'nh' }, inlineText(m[1]))); }
    else if (li) { flush(); const lvl = Math.min(3, Math.floor(li[1].length / 2)); nodes.push(h('div', { class: 'li', style: '--l:' + lvl }, inlineText(li[2]))); }
    else buf.push(line);
  });
  flush();
  return nodes;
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
function topicNotes(t) {
  const notes = itemsOf(t.id, 'note');
  return h('section', { class: 'block', id: 'm-notes' },
    h('h2', { class: 'h2' }, 'КОНСПЕКТ'),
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
    h('button', { class: 'btn', onclick: () => openItemForm(t.id, 'note') }, '+ Конспект'));
}

/* ---------- разборы и видео ---------- */
function topicMedia(t) {
  const cards = itemsOf(t.id).filter((x) => x.kind === 'breakdown' || x.kind === 'video');
  const track = h('div', { class: 'track' }, cards.map((c) => {
    const video = c.kind === 'video', url = safeUrl(c.url);
    const inner = [
      video ? h('span', { class: 'play', 'aria-hidden': 'true' }, art(ICON.play)) : h('span'),
      h('span', null, h('b', null, str(c.title)), h('small', null, video ? (str(c.comment) || (url ? new URL(url).hostname : 'ссылка не добавлена')) : (str(c.task) || str(c.text))))
    ];
    const open = video && url
      ? h('a', { class: 'open', href: url, target: '_blank', rel: 'noopener noreferrer' }, inner)
      : h('button', { class: 'open', onclick: () => (video ? openItemForm(t.id, 'video', c.id) : openReader(t.id, c.id)) }, inner);
    return h('div', { class: 'mcard' },
      h('em', { class: video ? 'video' : '' }, video ? 'Видео' : 'Разбор'),
      open,
      h('button', { class: 'edit', onclick: () => openItemForm(t.id, c.kind, c.id) }, 'Изменить'));
  }));
  const slide = (dir) => track.scrollBy({ left: dir * 188, behavior: 'smooth' });
  return h('section', { class: 'media', id: 'm-media' },
    h('div', null, h('h2', { class: 'h2' }, 'РАЗБОРЫ', h('br'), 'И ВИДЕО'), h('p', { style: 'font-weight:500;font-size:14px;margin-top:6px' }, 'Примеры из домашки и ролики с YouTube')),
    cards.length ? track : h('p', { style: 'font-weight:600' }, 'Пока пусто. Добавь разбор задания или ссылку на ролик.'),
    cards.length > 1 ? h('div', { class: 'arrows' }, h('button', { 'aria-label': 'Назад по карточкам', onclick: () => slide(-1) }, '‹'), h('button', { 'aria-label': 'Вперёд по карточкам', onclick: () => slide(1) }, '›')) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn light grow', onclick: () => openItemForm(t.id, 'breakdown') }, '+ Разбор'),
      h('button', { class: 'btn grow', onclick: () => openItemForm(t.id, 'video') }, '+ Видео')));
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
  return h('section', { class: 'block', id: 'm-hw' },
    h('button', { class: 'hw-photo', disabled: !S.assets, onclick: () => file.click() },
      art('<svg aria-hidden="true" width="200" height="166" viewBox="160 0 200 176"><g fill="#FF7A0A"><circle cx="270" cy="70" r="26"/><circle cx="304" cy="48" r="9"/><circle cx="236" cy="98" r="7"/><circle cx="312" cy="92" r="5"/><circle cx="244" cy="40" r="4"/><path d="M262 90 q-4 36 2 58 q6 8 9 -2 q-4 -26 1 -52 Z"/></g><path d="M178 56 C218 18 206 92 256 60 C288 44 284 84 320 64" fill="none" stroke="#FFD23B" stroke-width="4" stroke-linecap="round"/></svg>'),
      h('span', null, !S.assets ? 'ФОТО ЗДЕСЬ СЕЙЧАС НЕДОСТУПНЫ' : draft.busy ? 'ЗАГРУЖАЮ ФОТО…' : ['СФОТКАЙ РЕШЕНИЕ', h('br'), 'И ПРИКРЕПИ СЮДА'])),
    file,
    draft.photos.length ? h('div', { class: 'thumbs' }, draft.photos.map((pid) => h('div', { class: 'thumb' },
      h('button', { 'aria-label': 'Открыть фото', onclick: () => openPhoto(photoUrl(pid)) }, h('img', { src: photoUrl(pid), alt: 'Фото решения' })),
      h('button', { class: 'x', 'aria-label': 'Убрать фото', onclick: () => { draft.photos = draft.photos.filter((x) => x !== pid); dropPhotos([pid]); render(); } }, '×')))) : null,
    h('div', null, h('h2', { class: 'h2' }, 'ДОМАШКА'), h('p', { class: 'sub' }, 'Быстрая запись. Срок и условие можно добавить потом.')),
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
  return h('section', { class: 'block', id: 'm-q' },
    h('div', null, h('h2', { class: 'h2' }, 'ВОПРОСЫ'), h('p', { class: 'sub' }, 'Свои вопросы по теме')),
    itemsOf(t.id, 'question').map((q) => { const row = questionRow(t.id, q); row.id = 'q-' + q.id; return row; }),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => openItemForm(t.id, 'question') }, '+ Вопрос'),
      h('button', { class: 'btn line grow', onclick: () => openBulk(t.id) }, 'Вставить списком')));
}
function topicLinks(t) {
  const links = linksOf(t.id);
  return h('section', { class: 'block', id: 'm-links' },
    h('h2', { class: 'h2 small' }, 'СВЯЗАННЫЕ ТЕМЫ'),
    links.length ? null : h('p', { class: 'sub' }, 'Свяжи эту тему с другой, из любого раздела, и на карте между ними появится линия.'),
    links.map((l) => {
      const o = S.topics.get(l.id);
      return h('div', { class: 'link-row' },
        h('a', { href: '#topic-' + o.id, style: '--c:' + SEC[o.section].color }, h('b', null, o.title), h('small', null, SEC[o.section].name + (l.why ? ' · ' + l.why : ''))),
        armed('×', 'Убрать?', 'btn line small', () => removeLink(t.id, o.id)));
    }),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => openLinkForm(t.id) }, '+ Связать с темой'),
      h('button', { class: 'btn line', onclick: () => { MapView.focusZone(t.section); go('map'); } }, 'На карте')));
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
function examRow(x, q) {
  const ts = qTopics(q), cov = qCover(q), learned = q.learned === true;
  return h('article', { class: 'exq ' + cov, id: 'q-' + q.id },
    h('button', { class: 'tick', 'aria-pressed': String(learned), 'aria-label': learned ? 'Выучено. Снять отметку' : 'Отметить как выученный', onclick: () => setLearned(x.id, q.id, !learned) }, h('i', null, learned ? '✓' : '')),
    h('div', { class: 'grow col', style: 'gap:7px;min-width:0' },
      h('p', { class: 'extext' }, q.n ? h('b', null, (q.lvl === '45' ? '★' : '') + q.n + '. ') : null, inlineText(str(q.text))),
      h('div', { class: 'chips' },
        q.lvl === '45' ? h('span', { class: 'lvl45' }, 'на 4–5') : null,
        h('span', { class: 'cov ' + cov }, COVER_NAME[cov]),
        ts.map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title))),
      str(q.gap) ? h('p', { class: 'sub' }, str(q.gap)) : null,
      str(q.answer) ? h('button', { class: 'linkbtn', 'aria-expanded': String(!!S.ui.open['qa:' + q.id]), onclick: () => {
        const was = !!S.ui.open['qa:' + q.id];
        S.ui.open['qa:' + q.id] = !was; render();
        const el = was ? $('q-' + q.id) : null;
        if (el && el.getBoundingClientRect().top < 70) window.scrollBy(0, el.getBoundingClientRect().top - 80);
      } }, S.ui.open['qa:' + q.id] ? 'Скрыть ответ' : 'Ответ') : null,
      str(q.answer) && S.ui.open['qa:' + q.id] ? h('div', { class: 'nbody qans' }, noteBody({ text: q.answer, art: q.art })) : null));
}
function viewExamPage(x) {
  const qs = examQs(x), c = examStats(x), f = S.ui.examFilter;
  const shown = qs.filter((q) => f === 'all' || (f === 'left' ? q.learned !== true : f === 'l45' ? q.lvl === '45' : qCover(q) === f));
  const has45 = qs.some((q) => q.lvl === '45');
  const pool = qs.map((q) => {
    const ts = qTopics(q);
    return {
      tid: x.id, id: q.id, label: 'Вопрос ' + (q.n ? '№' + q.n : '') + (q.lvl === '45' ? ' · на 4–5' : ''), prompt: str(q.text), answer: str(q.answer), art: q.art, learned: q.learned === true,
      hint: ts.length ? 'Где учить:' : 'Конспекта по этому вопросу пока нет.',
      links: ts.length ? h('div', { class: 'chips' }, ts.map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title))) : null
    };
  });
  return h('div', { class: 'page exam-page' },
    hero({ back: 'map', label: exWord(x) + ' · ' + SEC[x.section].name, title: x.title,
      about: c.q ? 'Вопросов: ' + c.q + '. Выучено: ' + c.learned + '.' : 'Вопросы ещё не добавлены',
      progress: c.q ? { done: c.learned, total: c.q, label: 'выучено ' + c.learned + ' из ' + c.q } : null,
      action: h('label', { class: 'exdate' }, 'Дата ' + exOf(x),
        h('input', { type: 'date', value: x.date, onchange: (e) => { const v = e.target.value; if (v !== x.date && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v))) updateTopic(x.id, { date: v }).then((ok) => { if (ok) toast(v ? 'Дата сохранена' : 'Дата убрана'); }); } })),
      right: c.q ? h('button', { class: 'btn line small', onclick: () => scrollToId('ex-check') }, 'Проверка') : null }),
    h('div', { class: 'wrap col', style: 'gap:6px' },
      statusBanner(),
      c.q ? h('section', { class: 'block' },
        h('h2', { class: 'h2' }, 'ЧТО УЖЕ ЕСТЬ'),
        coverBar(c),
        h('p', { class: 'covlegend' },
          h('span', { class: 'cov full' }, 'есть: ' + c.full), h('span', { class: 'cov part' }, 'частично: ' + c.part), h('span', { class: 'cov none' }, 'нет: ' + c.none))) : null,
      h('section', { class: 'block' },
        h('h2', { class: 'h2' }, 'ВОПРОСЫ'),
        c.q ? segmented([['all', 'Все']].concat(has45 ? [['l45', 'На 4–5']] : [], [['full', 'Есть'], ['part', 'Частично'], ['none', 'Нет'], ['left', 'Не выучены']]), f, (v) => { S.ui.examFilter = v; render(); }, 'Какие вопросы показать', 'wrapseg') : null,
        c.q && !shown.length ? h('p', { class: 'sub' }, 'Таких вопросов нет.') : null,
        shown.map((q) => examRow(x, q)),
        h('button', { class: 'btn line', onclick: () => openBulk(x.id) }, 'Добавить вопросы списком')),
      h('section', { class: 'block', id: 'ex-check' },
        h('h2', { class: 'h2' }, 'ПРОВЕРКА ЗНАНИЙ'),
        c.q ? h('a', { class: 'tkcta', href: '#ticket-' + x.id, style: '--c:' + SEC[x.section].color },
          h('span', { class: 'tk-ic', 'aria-hidden': 'true' }, '№'),
          h('span', { class: 'grow' }, h('b', null, 'Пробный билет'), h('small', null, '5 вопросов на время, потом сам оцениваешь ответы')),
          h('span', { class: 'rep-go', 'aria-hidden': 'true' }, '→')) : null,
        quizBox('x:' + x.id, pool, emptyBox('Вопросов пока нет', 'Добавь вопросы к экзамену списком.'))),
      h('div', { class: 'block row', style: 'flex-direction:row;justify-content:flex-end' },
        armed('Удалить экзамен', 'Удалить вместе с вопросами?', 'btn danger', async () => { if (await deleteTopic(x.id)) go('map'); }))));
}
