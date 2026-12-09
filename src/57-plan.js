/* ---------- план подготовки к экзамену ----------
   Невыученные вопросы делятся на дни до экзамена; последние 3 дня (1, если до экзамена меньше 10 дней) — повтор всего.
   По воскресеньям отдых (можно выключить). «Сегодня пропускаю» переносит сегодняшнее на остальные дни.
   Настройки — в этом браузере (study:plan:<id>), выученное за сегодня считается по rep.first */
const PLAN_MIN = 9;
const WEEK_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const weekDay = (iso) => (new Date(iso + 'T12:00:00').getDay() + 6) % 7;
function planCfg(xid) {
  let c = null;
  try { c = JSON.parse(lsGet('plan:' + xid) || 'null'); } catch (e) { c = null; }
  c = obj(c);
  return { sun: c.sun !== false, skip: isoDay(c.skip) ? c.skip : '' };
}
function setPlanCfg(xid, patch) {
  lsSet('plan:' + xid, JSON.stringify(Object.assign(planCfg(xid), patch)));
  render();
}
function planOf(x) {
  const span = daysTo(x.date);
  if (span === null || span < 0) return null;
  const t = today(), cfg = planCfg(x.id), qs = examQs(x).filter((q) => str(q.text).trim());
  const reserve = span >= 10 ? 3 : 1, until = addDays(x.date, -reserve - 1);
  const left = qs.filter((q) => q.learned !== true);
  const doneToday = qs.filter((q) => q.learned === true && obj(q.rep).first === t).length;
  const skip = cfg.skip === t;
  const days = [];
  for (let d = t; d <= until; d = addDays(d, 1)) {
    if (d === t && skip) continue;
    if (cfg.sun && span >= 10 && weekDay(d) === 6) continue;
    days.push(d);
  }
  if (!days.length && span > 0 && !skip) days.push(t);
  const pool = left.length + (skip ? 0 : doneToday), load = new Map();
  if (days.length) {
    const base = Math.floor(pool / days.length), extra = pool % days.length;
    days.forEach((d, i) => load.set(d, base + (i < extra ? 1 : 0)));
  }
  const counts = Array.from(load.values()).filter((n) => n > 0);
  const lo = counts.length ? Math.min.apply(null, counts) : 0, hi = counts.length ? Math.max.apply(null, counts) : 0;
  const quota = load.get(t) || 0, todayLeft = Math.max(0, quota - doneToday);
  return { span: span, reserve: reserve, until: until, cfg: cfg, skip: skip, total: qs.length, left: left, doneToday: doneToday,
    load: load, lo: lo, hi: hi, quota: quota, todayLeft: todayLeft, todayList: left.slice(0, todayLeft), tight: hi > 6 };
}
/* строчка для главной: «Сегодня по плану: 2 вопроса» */
function planLine(x) {
  const p = planOf(x);
  if (!p || !p.total) return '';
  if (!p.left.length) return 'Все вопросы выучены';
  if (p.skip) return 'Сегодня отдых по плану';
  if (p.todayLeft) return 'Сегодня по плану: ' + plural(p.todayLeft, 'вопрос', 'вопроса', 'вопросов');
  return p.quota ? 'План на сегодня выполнен' : 'Сегодня отдых по плану';
}
function planPerDay(p) {
  return p.lo === p.hi ? String(p.hi) : p.lo + '–' + p.hi;
}
function startQuestions(list) {
  if (!list.length) return;
  go('repeat');
  Object.assign(S.ui.rep, { on: true, queue: list.map((r) => ({ tid: r.tid, id: r.id })), i: 0, reveal: false, done: 0 });
  render(); window.scrollTo(0, 0);
}
function planCal(x, p) {
  const t = today(), first = addDays(t, -weekDay(t)), last = addDays(x.date, 6 - weekDay(x.date)), max = p.hi || 1;
  const cells = WEEK_RU.map((w) => h('span', { class: 'pc-h' }, w));
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const n = p.load.get(d) || 0, day = parseInt(d.slice(8), 10);
    const mon = day === 1 || d === first ? h('i', null, MONTH_GEN[parseInt(d.slice(5, 7), 10) - 1].slice(0, 3)) : null;
    let cls = 'pcell', txt = String(day), label = shortDate(d);
    if (d < t || d > x.date) cls += ' past';
    else if (d === x.date) { cls += ' exam ssn-' + seasonOf(x); txt = '★'; label += ': ' + exWord(x).toLowerCase(); }
    else if (d > p.until) { cls += ' rep'; txt = '↻'; label += ': повтор всего'; }
    else if (n) { cls += ' n'; txt = String(n); label += ': ' + plural(n, 'вопрос', 'вопроса', 'вопросов'); }
    else if (d === t && p.skip) { cls += ' miss'; label += ': пропуск'; }
    else { cls += ' off'; label += ': отдых'; }
    if (d === t) cls += ' today';
    cells.push(h('span', { class: cls, title: label, style: n ? '--k:' + Math.round((45 + 55 * n / max)) + '%' : null }, mon, txt));
  }
  return h('div', { class: 'pcal', role: 'img', 'aria-label': 'Календарь подготовки: сколько вопросов в какой день' }, cells);
}
function planBlock(x) {
  const p = planOf(x);
  const head = h('div', null, h('h2', { class: 'th2' }, 'План'), h('p', { class: 'sub' }, 'Вопросы, которые ещё не выучены, разложены по дням до ' + exOf(x) + '. Учил больше или пропустил день — план сам пересчитается.'));
  if (!x.date) return h('section', { class: 'tblock', id: 'ex-plan' }, head, emptyBox('Нужна дата', 'Укажи дату ' + exOf(x) + ' на карточке, и сайт разложит вопросы по дням.'));
  if (!p) return h('section', { class: 'tblock', id: 'ex-plan' }, head, emptyBox('Дата уже прошла', 'Если ' + exWord(x).toLowerCase() + ' перенесли, поменяй дату на карточке.'));
  if (!p.total) return h('section', { class: 'tblock', id: 'ex-plan' }, head, emptyBox('Вопросов пока нет', 'Добавь вопросы на вкладке «Вопросы», и здесь появится план.'));
  const sentence = !p.left.length
    ? 'Все ' + plural(p.total, 'вопрос', 'вопроса', 'вопросов') + ' выучены. До ' + exOf(x) + ' просто повторяй по «Сегодня повторить».'
    : 'До ' + longDate(x.date) + ' ' + plural(p.span, 'день', 'дня', 'дней') + '. Осталось ' + plural(p.left.length, 'вопрос', 'вопроса', 'вопросов') + ', по ' + planPerDay(p) + ' в день, ' + (p.reserve > 1 ? 'последние ' + p.reserve + ' дня на повтор всего.' : 'последний день на повтор всего.');
  let todayBox;
  if (!p.left.length) todayBox = null;
  else if (p.skip) {
    todayBox = h('div', { class: 'pglass' }, h('b', null, 'Сегодня пропускаешь'), h('p', { class: 'sub' }, 'Ничего страшного: сегодняшние вопросы разложены на остальные дни.'));
  } else if (p.todayLeft) {
    todayBox = h('div', { class: 'pglass' },
      h('b', null, 'Сегодня: ' + plural(p.todayLeft, 'новый вопрос', 'новых вопроса', 'новых вопросов') + ', около ' + plural(p.todayLeft * PLAN_MIN, 'минуты', 'минут', 'минут')),
      p.doneToday ? h('p', { class: 'sub' }, 'Уже выучено сегодня: ' + p.doneToday + '.') : null,
      h('div', { class: 'plist' }, p.todayList.map((q) => h('a', { class: 'pq', href: '#topic-' + x.id, onclick: (e) => { e.preventDefault(); S.ui.examTab = 'q'; S.ui.examFilter = 'all'; render(); setTimeout(() => scrollToId('q-' + q.id), 60); } },
        h('i', { class: 'dot', 'aria-hidden': 'true' }),
        h('span', { class: 'grow' }, h('b', null, (q.lvl === '45' ? '★' : '') + (q.n ? q.n + '. ' : ''), inlineText(str(q.text))), h('small', null, COVER_NAME[qCover(q)]))))),
      h('button', { class: 'btn', onclick: () => startQuestions(p.todayList.map((q) => ({ tid: x.id, id: q.id }))) }, 'Учить сегодняшние'));
  } else {
    const next = Array.from(p.load.keys()).find((d) => d > today() && p.load.get(d));
    todayBox = h('div', { class: 'pglass' }, h('b', null, p.quota ? 'План на сегодня выполнен' : 'Сегодня отдых'),
      h('p', { class: 'sub' }, (p.quota ? 'Выучено сегодня: ' + p.doneToday + '. ' : '') + (next ? 'Дальше: ' + shortDate(next) + ', ' + plural(p.load.get(next), 'вопрос', 'вопроса', 'вопросов') + '.' : '')));
  }
  return h('section', { class: 'tblock', id: 'ex-plan' }, head,
    h('p', { class: 'lead' }, sentence),
    p.tight && p.left.length ? h('p', { class: 'pwarn' }, 'Выходит тесно: около ' + plural(p.hi * PLAN_MIN, 'минуты', 'минут', 'минут') + ' в день. Начни с вопросов, к которым есть конспект.') : null,
    planCal(x, p),
    h('div', { class: 'plegend' }, h('span', null, h('em', { class: 'n' }), 'новые вопросы'), h('span', null, h('em', { class: 'rep' }), 'повтор всего'), h('span', null, h('em', { class: 'off' }), 'отдых')),
    todayBox,
    p.span >= 10 ? h('label', { class: 'pswitch' }, h('span', null, 'Отдыхать по воскресеньям'),
      h('input', { type: 'checkbox', role: 'switch', checked: p.cfg.sun, onchange: (e) => setPlanCfg(x.id, { sun: e.target.checked }) })) : null,
    p.left.length && p.span > 0 ? h('button', { class: 'btn line', onclick: () => setPlanCfg(x.id, { skip: p.skip ? '' : today() }) }, p.skip ? 'Нет, сегодня учу' : 'Сегодня пропускаю') : null);
}

/* ---------- слабые места ----------
   то, что за последние 2 недели забывал («Не помню» в повторе, «Не смог» в билете, ошибка в квизе) и ещё не вспомнил 3 раза подряд */
const WEAK_DAYS = 14;
const WEAK_SRC = { r: 'не помню в повторе', t: 'не смог в пробном билете', q: 'ошибка в проверке темы' };
function weakItems(sec) {
  const from = addDays(today(), -WEAK_DAYS);
  return repItems(sec).map((r) => {
    const rp = obj(r.it.rep), ms = (Array.isArray(rp.miss) ? rp.miss : []).filter((m) => Array.isArray(m) && isoDay(m[0]) && m[0] >= from);
    return Object.assign({}, r, { misses: ms, okRun: Number.isInteger(rp.ok) ? rp.ok : 0 });
  }).filter((r) => r.misses.length && r.okRun < 3)
    .sort((a, b) => b.misses.length - a.misses.length || (a.misses[a.misses.length - 1][0] < b.misses[b.misses.length - 1][0] ? 1 : -1));
}
/* к какой теме отнести промах: определение — своя тема, вопрос — первая тема, где учить, иначе сам экзамен */
function weakTopic(r) {
  if (r.kind === 'def') return S.topics.get(r.tid);
  return qTopics(r.it)[0] || S.topics.get(r.tid);
}
function weakRow(r) {
  const last = r.misses[r.misses.length - 1];
  return h('a', { class: 'wrow', href: '#topic-' + r.tid, style: '--c:' + SEC[r.sec].color },
    h('i', { class: 'dot', 'aria-hidden': 'true' }),
    h('span', { class: 'grow' }, h('b', null, inlineText(r.title)), h('small', null, (r.kind === 'def' ? r.where : r.sub.replace(/^вопрос: /, '') + ', ' + r.where) + ' · ' + WEAK_SRC[last[1]])),
    h('span', { class: 'wdots', role: 'img', 'aria-label': 'забыл ' + plural(r.misses.length, 'раз', 'раза', 'раз') }, [0, 1, 2, 3, 4].map((i) => h('i', { class: i < r.misses.length ? 'f' : '' }))));
}
function homeWeak() {
  const list = weakItems();
  if (!list.length) return null;
  return h('a', { class: 'tkcta wklink', href: '#weak' },
    h('span', { class: 'tk-ic', 'aria-hidden': 'true' }, '!'),
    h('span', { class: 'grow' }, h('b', null, 'Слабые места'), h('small', null, plural(list.length, 'пункт', 'пункта', 'пунктов') + ', которые ты чаще всего забываешь')),
    h('span', { class: 'chev', 'aria-hidden': 'true' }, art(GO_CHEV)));
}
function viewWeak() {
  S.ui.weakSec = S.ui.weakSec || 'all';
  const sec = S.ui.weakSec;
  if (sec !== 'all') document.body.dataset.sec = sec;
  const subj = segmented([['all', 'Все'], ['chem', 'Химия'], ['math', 'Матем.'], ['phys', 'Физика']], sec, (v) => { S.ui.weakSec = v; render(); }, 'Какой предмет');
  const a = [npTop('home', 'Назад на главную', subj), h('h1', { class: 'ptitle' }, 'Слабые', h('br'), 'места'), statusBanner()];
  if (!ready()) return h('div', { class: 'page npage tpage' }, npCols(null, a, []));
  const list = weakItems(sec === 'all' ? null : sec);
  if (!list.length) {
    a.push(emptyBox('Слабых мест нет', 'Сюда попадает то, что за последние 2 недели ты забыл: «Не помню» в повторе, «Не смог» в пробном билете, ошибка в проверке темы. Когда вспомнишь 3 раза подряд, пункт сам уходит.'));
    return h('div', { class: 'page npage tpage' }, npCols(null, a, []));
  }
  const total = list.reduce((n, r) => n + r.misses.length, 0);
  a.push(h('p', { class: 'lead' }, 'Чаще всего забываешь ', h('b', null, plural(list.length, 'пункт', 'пункта', 'пунктов')), ', за 2 недели ' + plural(total, 'промах', 'промаха', 'промахов') + '. Пройтись по всем — около ' + plural(repMinutes(list.length), 'минуты', 'минут', 'минут') + '.'));
  const by = new Map();
  list.forEach((r) => { const t = weakTopic(r); if (!t) return; if (!by.has(t.id)) by.set(t.id, { t: t, n: 0 }); by.get(t.id).n += r.misses.length; });
  const tops = Array.from(by.values()).sort((p, q) => q.n - p.n).slice(0, 5), mx = tops.length ? tops[0].n : 1;
  if (tops.length) {
    a.push(h('div', { class: 'tglass wtops' }, h('b', null, 'Где больше всего пробелов'),
      tops.map((s) => h('a', { class: 'wbar', href: '#topic-' + s.t.id, style: '--c:' + SEC[s.t.section].color },
        h('span', null, s.t.title), h('span', { class: 'wb' }, h('i', { style: 'width:' + Math.round(s.n / mx * 100) + '%' })), h('span', { class: 'wn' }, String(s.n))))));
  }
  const b = [h('div', { class: 'rep-list wlist' }, list.map(weakRow)),
    h('p', { class: 'sub' }, 'Точки — сколько раз забыл за 2 недели. Когда вспомнишь 3 раза подряд («Помню»), пункт уйдёт из списка.')];
  const start = h('div', { class: 'rep-start' },
    h('span', { class: 'grow' }, plural(list.length, 'пункт', 'пункта', 'пунктов'), h('b', null, 'около ' + plural(repMinutes(list.length), 'минуты', 'минут', 'минут'))),
    h('button', { class: 'btn', onclick: () => startQuestions(list) }, 'Повторить все'));
  return h('div', { class: 'page npage tpage rep-page' }, npCols(null, a, b, start));
}

/* ---------- шпаргалка ----------
   со всех тем экзамена: формулы (строки «Главного» со знаком =, символьные определения математики),
   остальное «Главное» и определения «дословно». «Сохранить PDF» — печать браузера, на печать идёт только лист */
const SHEET_CHARS = 7000;
function sheetOpts() {
  let o = null;
  try { o = JSON.parse(lsGet('sheet') || 'null'); } catch (e) { o = null; }
  o = obj(o);
  return { f: o.f !== false, m: o.m !== false, d: o.d !== false, light: o.light !== false };
}
/* «Главное» по пунктам: строка с «- » начинает пункт, остальные строки (матрицы, системы) — продолжение */
function noteBullets(text) {
  const out = [];
  str(text).replace(FIG_RE, '').split('\n').forEach((line) => {
    if (!line.trim()) return;
    const m = /^\s*[-•–]\s+(.*)$/.exec(line);
    if (m || !out.length) out.push(m ? m[1] : line.trim());
    else out[out.length - 1] += '\n' + line;
  });
  return out;
}
const isFormula = (s) => /=|⇄/.test(s);
function sheetData(x) {
  let ts = examTopicStats(x).map((s) => s.t);
  if (!ts.length) ts = topicList(x.section);
  return ts.map((t) => {
    const main = mainNote(t.id), bl = main ? noteBullets(main.text) : [];
    const defs = itemsOf(t.id, 'def');
    const sym = t.section === 'math' ? defs.filter((d) => str(d.sym).trim()).map((d) => str(d.term) + ': ' + str(d.sym).trim()) : [];
    return { t: t, f: bl.filter(isFormula).concat(sym), m: bl.filter((s) => !isFormula(s)),
      d: defs.filter((d) => defExact(t, d) && str(d.text).trim()).map((d) => ({ term: str(d.term), text: str(d.text) })) };
  });
}
function sheetLine(s) {
  return MX_HINT.test(s) ? h('div', { class: 'sh-l' }, textPart(s)) : h('p', { class: 'sh-l' }, inlineText(s));
}
function viewSheet(xid) {
  const x = S.topics.get(xid);
  const back = x ? 'topic-' + x.id : 'home';
  const a = [npTop(back, 'Назад'), h('div', { class: 'tk-head' }, x ? h('p', { class: 'kick' }, x.title) : null, h('h1', { class: 'ptitle' }, 'Шпаргалка')), statusBanner()];
  if (!ready()) return h('div', { class: 'page npage tpage' }, npCols(null, a, []));
  if (!x || x.kind !== 'exam') { a.push(emptyBox('Экзамена нет', 'Шпаргалка собирается со страницы экзамена, коллоквиума или зачёта.')); return h('div', { class: 'page npage tpage' }, npCols(null, a, [])); }
  document.body.dataset.sec = x.section;
  const o = sheetOpts(), data = sheetData(x);
  const has = { f: data.some((g) => g.f.length), m: data.some((g) => g.m.length), d: data.some((g) => g.d.length) };
  const set = (k, v) => { o[k] = v; lsSet('sheet', JSON.stringify(o)); render(); };
  const sw = (k, label) => h('label', { class: 'pswitch' }, h('span', null, label), h('input', { type: 'checkbox', role: 'switch', checked: o[k], onchange: (e) => set(k, e.target.checked) }));
  let chars = 0;
  const groups = data.map((g) => {
    const f = o.f ? g.f : [], m = o.m ? g.m : [], d = o.d ? g.d : [];
    if (!f.length && !m.length && !d.length) return null;
    chars += g.t.title.length + 40 + f.concat(m).join('').length + d.reduce((n, x) => n + x.term.length + x.text.length + 3, 0);
    return h('section', { class: 'sh-g' },
      h('h5', null, g.t.title),
      f.map(sheetLine),
      m.map(sheetLine),
      d.length ? h('div', { class: 'sh-d' }, d.map((x) => h('p', null, h('b', null, x.term), ' — ', inlineText(x.text)))) : null);
  }).filter(Boolean);
  const pages = Math.max(1, Math.ceil(chars / SHEET_CHARS));
  a.push(h('div', { class: 'tglass' },
    has.f ? sw('f', 'Формулы и законы') : null,
    has.m ? sw('m', 'Главное по темам') : null,
    has.d ? sw('d', x.section === 'math' ? 'Определения (дословно)' : 'Определения «дословно»') : null,
    sw('light', 'Светлый лист для печати'),
    h('p', { class: 'sub' }, groups.length ? 'Примерно ' + plural(pages, 'лист', 'листа', 'листов') + ' А4 в две колонки.' : 'Ничего не выбрано.'),
    h('button', { class: 'btn', disabled: !groups.length, onclick: () => { document.body.classList.add('printing-sheet'); try { window.print(); } finally { setTimeout(() => document.body.classList.remove('printing-sheet'), 500); } } }, 'Сохранить PDF')));
  a.push(h('p', { class: 'sub' }, 'Берётся «Главное» и определения из всех тем ' + exOf(x) + '. Строки со знаком «=» идут в формулы. В окне печати выбери «Сохранить как PDF».'));
  const paper = h('article', { class: 'sheet' + (o.light ? '' : ' dark') },
    h('h4', null, h('span', null, x.title), h('small', null, (x.date ? longDate(x.date) + ', ' : '') + plural(pages, 'лист', 'листа', 'листов'))),
    groups.length ? h('div', { class: 'sh-cols' }, groups) : h('p', { class: 'sub' }, 'Включи хотя бы один пункт сверху.'));
  return h('div', { class: 'page npage tpage sheet-page' }, npCols(null, a, [paper]));
}
/* на вкладке «Проверка» экзамена: вход в слабые места, если по нему что-то забывал */
function examWeakLink(x) {
  const ids = new Set(examTopicStats(x).map((s) => s.t.id).concat([x.id]));
  const n = weakItems(x.section).filter((r) => ids.has(r.tid)).length;
  if (!n) return null;
  return h('a', { class: 'tkcta wklink', href: '#weak', style: '--c:' + SEC[x.section].color, onclick: () => { S.ui.weakSec = x.section; } },
    h('span', { class: 'tk-ic', 'aria-hidden': 'true' }, '!'),
    h('span', { class: 'grow' }, h('b', null, 'Слабые места'), h('small', null, plural(n, 'пункт', 'пункта', 'пунктов') + ' по ' + exOf(x) + ', которые ты чаще всего забываешь')),
    h('span', { class: 'chev', 'aria-hidden': 'true' }, art(GO_CHEV)));
}
