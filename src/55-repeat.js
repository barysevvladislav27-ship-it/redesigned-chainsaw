/* ---------- повтор по расписанию ----------
   у определения и вопроса экзамена есть learned (помню / нет) и rep: { step, last, due }.
   Чем легче вспомнил, тем дальше следующий повтор: 1, 3, 7, 14, 30 дней.
   За 3 дня до экзамена всё, что к нему относится и не повторялось с тех пор, снова просится в повтор. */
const LADDER = [1, 3, 7, 14, 30];
const REP_START = '2026-12-02';
const isoDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(str(v));
function dayOf(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dayOf(d.getTime());
}
const inDays = (d) => (d <= 0 ? 'сегодня' : d === 7 ? 'через неделю' : d === 14 ? 'через 2 недели' : d === 30 ? 'через месяц' : 'через ' + plural(d, 'день', 'дня', 'дней'));
function shortDate(iso) {
  const m = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  return isoDay(iso) ? parseInt(iso.slice(8), 10) + ' ' + m[parseInt(iso.slice(5, 7), 10) - 1] : '';
}
function repOf(it) {
  const r = obj(it.rep);
  if (it.learned === true) {
    if (isoDay(r.due)) return { step: Number.isInteger(r.step) && r.step >= 0 ? r.step : 1, last: isoDay(r.last) ? r.last : '', due: r.due };
    /* старые отметки «Помню»: считаем, что выучено в день отметки, но не раньше, чем появилась лесенка */
    let last = num(it.updated) ? dayOf(it.updated) : REP_START;
    if (last < REP_START) last = REP_START;
    return { step: 1, last: last, due: addDays(last, 3) };
  }
  return { step: 0, last: isoDay(r.last) ? r.last : '', due: '' };
}
/* ближайший экзамен (дата) для каждой темы и каждого экзамена */
function nearExams() {
  const m = new Map();
  const put = (id, date) => { const d = daysTo(date); if (d === null || d < 0) return; const was = m.get(id); if (!was || date < was) m.set(id, date); };
  examList().forEach((x) => {
    if (!x.date) return;
    put(x.id, x.date);
    examQs(x).forEach((q) => (Array.isArray(q.topics) ? q.topics : []).forEach((id) => put(id, x.date)));
  });
  return m;
}
/* new — ещё не учил, forgot — сказал «не помню», due — пора повторить, ok — всё в порядке */
function repState(it, near) {
  const r = repOf(it), t = today();
  if (it.learned !== true) return r.last ? 'forgot' : 'new';
  if (r.due <= t) return 'due';
  if (near && daysTo(near) <= 3 && r.last < addDays(near, -3)) return 'due';
  return 'ok';
}
/* всё, что учится: определения тем и вопросы экзаменов */
function repItems(sec) {
  const near = nearExams(), out = [];
  topicList(sec).forEach((t) => itemsOf(t.id, 'def').forEach((d) => {
    if (!str(d.text).trim() && !str(d.sym).trim()) return;
    const nd = near.get(t.id) || '';
    out.push({ tid: t.id, id: d.id, kind: 'def', sec: t.section, it: d, near: nd, st: repState(d, nd), red: d.red === true,
      title: str(d.term) || 'Определение', sub: (defExact(t, d) ? 'определение дословно' : byTeacher(t) ? 'определение преподавателя' : 'определение') + (d.red ? ', выделено красным' : ''), where: t.title });
  }));
  examList(sec).forEach((x) => examQs(x).forEach((q) => {
    if (!str(q.text).trim()) return;
    const nd = near.get(x.id) || '';
    out.push({ tid: x.id, id: q.id, kind: 'q', sec: x.section, it: q, near: nd, st: repState(q, nd), red: false,
      title: (q.n ? q.n + '. ' : '') + str(q.text), sub: 'вопрос: ' + exWord(x).toLowerCase() + (q.lvl === '45' ? ', на 4–5' : ''), where: x.title });
  }));
  return out;
}
const REP_RANK = { forgot: 0, due: 1, new: 2 };
/* что повторить сегодня: сначала забытое, потом то, чему пришёл срок, потом новое; ближе экзамен — выше */
/* новых карточек в день не больше NEW_PER_DAY (считаются и те, что уже начаты сегодня); остальные ждут следующих дней */
const NEW_PER_DAY = 30;
function toRepeat(sec) {
  const k = (r) => REP_RANK[r.st] * 10 + (r.st === 'new' && !r.red ? 1 : 0);
  const soon = (r) => (r.near ? daysTo(r.near) : 999);
  const all = repItems(), t = today();
  let left = Math.max(0, NEW_PER_DAY - all.filter((r) => obj(r.it.rep).first === t).length), waiting = 0;
  const out = all.filter((r) => r.st !== 'ok').sort((a, b) => k(a) - k(b) || soon(a) - soon(b)).filter((r) => {
    if (r.st !== 'new') return true;
    if (left > 0) { left--; return true; }
    if (!sec || r.sec === sec) waiting++;
    return false;
  }).filter((r) => !sec || r.sec === sec);
  out.waiting = waiting;
  return out;
}
function repCounts(list) {
  const c = { all: list.length, forgot: 0, due: 0, new: 0 };
  list.forEach((r) => { c[r.st]++; });
  return c;
}
/* через сколько дней вернётся при «С трудом» и «Помню» */
function repGaps(it) {
  const s = it.learned === true ? repOf(it).step : 0;
  return [LADDER[Math.min(s, LADDER.length - 1)], LADDER[Math.min(s + 1, LADDER.length - 1)]];
}
/* промахи для «Слабых мест»: miss — последние «не помню» [день, откуда: r — повтор, t — билет, q — квиз],
   ok — сколько раз подряд после этого вспомнил («Помню»). Вспомнил 3 раза подряд — пункт уходит из слабых */
function missLog(was, r, src, t) {
  const miss = (Array.isArray(was.miss) ? was.miss : []).filter((m) => Array.isArray(m) && isoDay(m[0]));
  let ok = Number.isInteger(was.ok) ? was.ok : 0;
  if (r === 0) { miss.push([t, src === 't' || src === 'q' ? src : 'r']); ok = 0; } else if (r === 2) ok++;
  return miss.length ? { miss: miss.slice(-8), ok: ok } : {};
}
/* r: 0 — не помню, 1 — с трудом, 2 — помню; src — откуда оценка (для «Слабых мест») */
function rateItem(tid, iid, r, src) {
  const it = itemOf(tid, iid);
  if (!it) return Promise.resolve(false);
  const t = today(), was = obj(it.rep);
  /* first — день, когда карточку начал учить: по нему считается дневной лимит новых */
  const first = isoDay(was.first) ? was.first : it.learned !== true && !repOf(it).last ? t : '';
  const keep = Object.assign(first ? { first: first } : {}, missLog(was, r, src, t));
  if (r === 0) return patchItem(tid, iid, { learned: false, rep: Object.assign({ step: 0, last: t, due: t }, keep) });
  const s = it.learned === true ? repOf(it).step : 0, gap = repGaps(it)[r - 1];
  return patchItem(tid, iid, { learned: true, rep: Object.assign({ step: r === 2 ? s + 1 : s, last: t, due: addDays(t, gap) }, keep) });
}
/* кнопка «Помню» на странице темы и галочка у вопроса: включить — как «Помню», выключить — снова учить */
function setLearned(tid, iid, on) {
  return on ? rateItem(tid, iid, 2) : patchItem(tid, iid, { learned: false, rep: null });
}
function rateRow(it, onRate) {
  const g = repGaps(it);
  const b = (r, cls, label, small) => h('button', { class: 'rbtn ' + cls, onclick: () => onRate(r) }, h('b', null, label), h('small', null, small));
  return h('div', { class: 'rate', role: 'group', 'aria-label': 'Как вспомнил' },
    b(0, 'r0', 'Не помню', 'снова сегодня'),
    b(1, 'r1', 'С трудом', inDays(g[0])),
    b(2, 'r2', 'Помню', inDays(g[1])));
}
/* строчка под определением: когда вернётся */
function repNote(it) {
  if (it.learned !== true) return null;
  const r = repOf(it), d = daysTo(r.due);
  return h('p', { class: 'repnote' }, d <= 0 ? 'Пора повторить' : 'Повтор ' + shortDate(r.due) + ' (' + inDays(d) + ')');
}

/* ---------- главная: короткий блок «Сегодня повторить» и вход в билет ---------- */
const GO_ARROW = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const GO_CHEV = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
/* примерно 40 секунд на карточку */
const repMinutes = (n) => Math.max(1, Math.round(n * 0.65));
/* «забыл 1, пора вспомнить 3, новых 11» */
function repParts(c) {
  const parts = [];
  if (c.forgot) parts.push('забыл ' + c.forgot);
  if (c.due) parts.push('пора вспомнить ' + c.due);
  if (c.new) parts.push('новых ' + c.new);
  return parts.join(', ');
}
function repMix(list) {
  const by = {};
  list.forEach((r) => { by[r.sec] = (by[r.sec] || 0) + 1; });
  return SEC_IDS.filter((s) => by[s]).map((s) => ({ sec: s, n: by[s] }));
}
function homeRepeat() {
  const list = toRepeat(), c = repCounts(list);
  const mix = repMix(list);
  return h('a', { class: 'replink', href: '#repeat' },
    h('span', { class: 'rep-row' },
      h('span', { class: 'grow' }, h('h2', { class: 'ptitle sm' }, 'Сегодня повторить'),
        c.all
          ? h('small', null, h('b', { class: 'rep-n' }, String(c.all)), ' ' + plural(c.all, 'карточка', 'карточки', 'карточек').replace(/^\d+ /, '') + ', около ' + plural(repMinutes(c.all), 'минуты', 'минут', 'минут') + '. ' + repParts(c).replace(/^./, (m) => m.toUpperCase()) + '.')
          : h('small', null, list.waiting ? 'На сегодня всё. Завтра будут новые карточки.' : 'Всё повторено. Новое появится, когда придёт срок.')),
      h('span', { class: 'rep-go', 'aria-hidden': 'true' }, art(GO_ARROW))),
    c.all ? h('span', { class: 'xbar rep-mix', 'aria-hidden': 'true' }, mix.map((m) => h('i', { style: 'flex:' + m.n + ';background:' + SEC[m.sec].color }))) : null);
}
function ticketExams() {
  return examList().filter((x) => examQs(x).some((q) => str(q.text).trim()));
}
function homeTicket() {
  const xs = ticketExams();
  if (!xs.length) return null;
  const rank = (x) => { const d = daysTo(x.date); return d === null || d < 0 ? 1e5 : d; };
  const x = xs.slice().sort((a, b) => rank(a) - rank(b))[0];
  return h('a', { class: 'tkcta', href: '#ticket', style: '--c:' + SEC[x.section].color },
    h('span', { class: 'tk-ic', 'aria-hidden': 'true' }, '№'),
    h('span', { class: 'grow' }, h('b', null, 'Пробный билет'), h('small', null, (xs.length > 1 ? '5 вопросов на время, как на экзамене' : x.title + ', 5 вопросов на время'))),
    h('span', { class: 'chev', 'aria-hidden': 'true' }, art(GO_CHEV)));
}

/* ---------- экран «Сегодня повторить» ---------- */
function repCardOf(k) {
  const tp = S.topics.get(k.tid), it = itemOf(k.tid, k.id);
  if (!tp || !it) return null;
  if (it.kind === 'def') {
    return { it: it, sec: tp.section, label: tp.title + (it.red ? ', выделено красным' : ''), prompt: str(it.term) || 'Определение',
      body: h('div', { class: 'col', style: 'gap:8px' }, defTextNode(defAnswer(it, tp.section)), thumbs(photoIds(it))),
      hint: !defExact(tp, it) ? 'Скажи определение своими словами: главное — смысл.' : str(it.sym).trim() ? 'Можно ответить словами или символами.' : 'Определение дословно: скажи слово в слово.' };
  }
  const ts = qTopics(it);
  return { it: it, sec: tp.section, label: tp.title + (it.n ? ', вопрос №' + it.n : '') + (it.lvl === '45' ? ', на 4–5' : ''), prompt: str(it.text),
    body: h('div', { class: 'col', style: 'gap:8px' },
      str(it.answer) ? h('div', { class: 'nbody qans' }, noteBody({ text: it.answer, art: it.art })) : h('p', { class: 'sub' }, 'Ответа пока нет. Найди его в конспекте темы.'),
      ts.length ? h('div', { class: 'chips' }, h('span', { class: 'sub' }, 'Где учить:'), ts.map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title))) : null),
    hint: 'Расскажи ответ вслух или набросай план на листке.' };
}
function repRow(r) {
  const soon = r.st === 'due' && r.near && repOf(r.it).due > today();
  return h('a', { class: 'rrow', href: '#topic-' + r.tid, style: '--c:' + SEC[r.sec].color },
    h('i', { class: r.st, 'aria-hidden': 'true' }),
    h('span', { class: 'grow' }, h('b', null, r.title), h('small', null, r.sub)),
    h('span', { class: 'rtag ' + r.st + (soon ? ' soon' : '') }, r.st === 'forgot' ? 'забыл' : r.st === 'new' ? 'новое' : soon ? exWordFor(r.tid) + ' ' + inDays(daysTo(r.near)) : 'пора'));
}
/* какое слово писать у карточки: коллоквиум, зачёт или экзамен */
function exWordFor(tid) {
  const t = S.topics.get(tid);
  if (t && t.kind === 'exam') return exWord(t).toLowerCase();
  const near = nearExams().get(tid);
  const x = examList(t && t.section).find((e) => e.date === near);
  return (x ? exWord(x) : 'Экзамен').toLowerCase();
}
function viewRepeat() {
  const st = S.ui.rep;
  const subj = segmented([['all', 'Все'], ['chem', 'Химия'], ['math', 'Матем.'], ['phys', 'Физика']], st.sec, (v) => { st.sec = v; st.all = false; render(); }, 'Какой предмет');
  if (st.sec !== 'all') document.body.dataset.sec = st.sec;
  const top = npTop('home', 'Назад на главную', st.on ? null : subj);
  const title = h('h1', { class: 'ptitle' }, 'Сегодня', h('br'), 'повторить');
  if (!ready()) return h('div', { class: 'page npage tpage' }, npCols(null, [top, title, statusBanner()], []));
  if (st.on) return h('div', { class: 'page npage tpage' }, h('div', { class: 'wrap tcolumn nsolo' }, top, statusBanner(), repSession(st)));
  const list = toRepeat(st.sec === 'all' ? null : st.sec), c = repCounts(list);
  const a = [top, title, statusBanner()];
  if (!c.all) {
    const later = repItems(st.sec === 'all' ? null : st.sec).filter((r) => r.st === 'ok').map((r) => repOf(r.it).due).sort();
    a.push(emptyBox('Сегодня всё повторено', list.waiting ? 'Новые на сегодня закончились (не больше ' + NEW_PER_DAY + ' в день). Завтра будут ещё, а пока можно потренироваться на пробном билете.' : later.length ? 'Следующий повтор: ' + shortDate(later[0]) + '. Пока можно потренироваться на пробном билете.' : 'Добавь определения в темы или вопросы к экзамену, и они появятся здесь.'));
    return h('div', { class: 'page npage tpage' }, npCols(null, a, []));
  }
  const mix = repMix(list);
  a.push(h('p', { class: 'lead' }, plural(c.all, 'карточка', 'карточки', 'карточек') + ', это около ' + plural(repMinutes(c.all), 'минуты', 'минут', 'минут') + '. ' + repParts(c).replace(/^./, (m) => m.toUpperCase()) + '.'));
  a.push(h('div', { class: 'rep-legend' },
    h('span', { class: 'xbar', 'aria-hidden': 'true' }, mix.map((m) => h('i', { style: 'flex:' + m.n + ';background:' + SEC[m.sec].color }))),
    mix.length > 1 ? h('span', { class: 'rep-keys' }, mix.map((m) => h('span', null, h('i', { style: 'background:' + SEC[m.sec].color }), SEC[m.sec].name.toLowerCase() + ' ' + m.n))) : null));
  if (list.waiting) a.push(h('p', { class: 'sub' }, 'Новых карточек в день не больше ' + NEW_PER_DAY + ', чтобы не завалить себя. Ещё ' + list.waiting + ' ждут следующих дней.'));
  const old = list.filter((r) => r.st !== 'new'), fresh = list.filter((r) => r.st === 'new');
  const cap = st.all ? 1e6 : 8;
  const showOld = old.slice(0, cap), showNew = fresh.slice(0, Math.max(0, cap - showOld.length));
  const b = [h('div', { class: 'rep-list' },
    showOld.length ? h('p', { class: 'xgrp' }, 'Сначала то, что забыл и что пора вспомнить') : null,
    showOld.map(repRow),
    showNew.length ? h('p', { class: 'xgrp' }, 'Новые на сегодня') : null,
    showNew.map(repRow),
    list.length > showOld.length + showNew.length ? h('button', { class: 'linkbtn', onclick: () => { st.all = true; render(); } }, 'Показать все (ещё ' + (list.length - showOld.length - showNew.length) + ')') : null)];
  const start = h('div', { class: 'rep-start' },
    h('span', { class: 'grow' }, plural(c.all, 'карточка', 'карточки', 'карточек'), h('b', null, 'около ' + plural(repMinutes(c.all), 'минуты', 'минут', 'минут'))),
    h('button', { class: 'btn', onclick: () => {
      Object.assign(st, { on: true, queue: list.map((r) => ({ tid: r.tid, id: r.id })), i: 0, reveal: false, done: 0 });
      render(); window.scrollTo(0, 0);
    } }, 'Начать повторять'));
  return h('div', { class: 'page npage tpage rep-page' }, npCols(null, a, b, start));
}
function repSession(st) {
  while (st.i < st.queue.length && !repCardOf(st.queue[st.i])) st.i++;
  const stop = h('button', { class: 'btn line wide', onclick: () => { st.on = false; render(); } }, st.i < st.queue.length ? 'Закончить на сегодня' : 'К списку');
  if (st.i >= st.queue.length) {
    return [h('div', { class: 'qcard' },
      h('h2', { class: 'ptitle sm' }, 'Готово!'),
      h('p', null, 'Повторено: ' + plural(st.done, 'карточка', 'карточки', 'карточек') + '. Что вспомнил, вернётся позже, в свой срок.'),
      h('a', { class: 'btn', href: '#home' }, 'На главную')), stop];
  }
  const k = st.queue[st.i], card = repCardOf(k), n = st.queue.length;
  const rate = (r) => {
    rateItem(k.tid, k.id, r);
    if (r === 0) st.queue.push(k);
    st.i++; st.done++; st.reveal = false;
    toast(r === 0 ? 'Покажу ещё раз в конце' : 'Вернётся ' + inDays(repGaps(card.it)[r - 1]));
    render(); window.scrollTo(0, 0);
  };
  return [
    h('div', { class: 'rep-prog' }, h('span', null, 'Карточка ' + (st.i + 1) + ' из ' + n), h('span', null, 'осталось ' + (n - st.i))),
    npBar([[st.i, 'k'], [n - st.i, '']]),
    h('div', { class: 'qcard', 'data-k': 'rep-card', style: '--c:' + SEC[card.sec].color },
      h('span', { class: 'meta rep-where' }, card.label),
      h('h3', { class: 'pre' }, inlineText(card.prompt)),
      st.reveal ? card.body : h('div', { class: 'bars', role: 'img', 'aria-label': 'Ответ скрыт' }, h('i'), h('i')),
      st.reveal ? [h('p', { class: 'sub', style: 'text-align:center' }, 'Как вспомнил?'), rateRow(card.it, rate)]
        : h('button', { class: 'btn', onclick: () => { st.reveal = true; render(); } }, 'Показать ответ')),
    h('p', { class: 'sub' }, card.hint + ' Потом открой и сравни.'),
    stop];
}

/* ---------- пробный билет ---------- */
const TK_SIZE = 5;
function ticketState() {
  if (!S.ui.ticket) {
    let saved = null;
    try { saved = JSON.parse(lsGet('ticket') || 'null'); } catch (e) { saved = null; }
    S.ui.ticket = saved && typeof saved === 'object' && Array.isArray(saved.items) ? saved : { xid: '', mins: 30, step: 'pick', items: [], marks: {}, start: 0, used: 0, last: null };
  }
  return S.ui.ticket;
}
function saveTicket() { lsSet('ticket', JSON.stringify(S.ui.ticket)); }
function pickSome(arr, n) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, n);
}
/* 5 вопросов: обычные, один «на 4–5» (если такие есть) и одно определение по темам этого экзамена.
   Если к темам есть задачи — ещё одна задача (как на коллоквиуме по физике): сначала нерешённые, сложная — через раз */
function drawTicket(x) {
  const qs = examQs(x).filter((q) => str(q.text).trim());
  const hard = qs.filter((q) => q.lvl === '45'), easy = qs.filter((q) => q.lvl !== '45');
  const tids = new Set();
  qs.forEach((q) => qTopics(q).forEach((t) => tids.add(t.id)));
  let ts = topicList(x.section).filter((t) => tids.has(t.id));
  if (!ts.length) ts = topicList(x.section);
  const defs = [];
  ts.forEach((t) => itemsOf(t.id, 'def').forEach((d) => { if (str(d.text).trim() || str(d.sym).trim()) defs.push({ tid: t.id, id: d.id, kind: 'def' }); }));
  const nDef = defs.length ? 1 : 0, n45 = hard.length ? 1 : 0;
  let picked = pickSome(easy, TK_SIZE - nDef - n45);
  if (picked.length < TK_SIZE - nDef - n45) picked = picked.concat(pickSome(hard.slice(n45), TK_SIZE - nDef - n45 - picked.length));
  const items = picked.sort((a, b) => num(a.n) - num(b.n)).map((q) => ({ tid: x.id, id: q.id, kind: 'q' }));
  pickSome(hard, n45).forEach((q) => items.push({ tid: x.id, id: q.id, kind: 'q' }));
  pickSome(defs, nDef).forEach((d) => items.push(d));
  const probs = [];
  ts.forEach((t) => itemsOf(t.id, 'breakdown').forEach((p) => { if (isProblem(p)) probs.push(Object.assign({ tid: t.id }, p)); }));
  if (probs.length) {
    const left = probs.filter((p) => p.solved !== true), pool = left.length ? left : probs;
    const hard = pool.filter((p) => p.level === 'hard'), from = hard.length && Math.random() < 0.5 ? hard : pool;
    const p = pickSome(from, 1)[0];
    items.push({ tid: p.tid, id: p.id, kind: 'task' });
  }
  return items;
}
const tkHasTask = (x) => examProblems(x).length > 0;
function tkLine(k) {
  const it = itemOf(k.tid, k.id);
  if (!it) return null;
  if (it.kind === 'breakdown') return { text: str(it.task).replace(/\s*\n\s*/g, ' '), sub: 'задача' + (LEVEL_NAME[it.level] ? ', ' + LEVEL_NAME[it.level] : ''), it: it, task: true,
    answer: '**Ответ:** ' + str(it.answer) + (str(it.text) ? '\n\n' + str(it.text) : ''), hard: it.level === 'hard' };
  return it.kind === 'def'
    ? { text: str(it.term) || 'Определение', sub: S.topics.get(k.tid) && defExact(S.topics.get(k.tid), it) ? 'определение дословно' : 'определение', it: it, answer: defAnswer(it, S.topics.get(k.tid) && S.topics.get(k.tid).section) }
    : { text: str(it.text), sub: it.lvl === '45' ? 'вопрос на 4–5' : 'вопрос' + (it.n ? ' №' + it.n : ''), it: it, answer: str(it.answer), art: it.art, hard: it.lvl === '45' };
}
function tkGrade(lines, marks) {
  if (lines.some((l, i) => marks[i] === undefined)) return null;
  const sum = lines.reduce((s, l, i) => s + marks[i], 0), pct = sum / (2 * lines.length);
  let g = pct >= 0.85 ? 5 : pct >= 0.65 ? 4 : pct >= 0.45 ? 3 : 2;
  if (g === 5 && lines.some((l, i) => l.hard && marks[i] < 2)) g = 4;
  return g;
}
const GRADE_NAME = { 5: 'отлично', 4: 'хорошо', 3: 'удовлетворительно', 2: 'неудовлетворительно' };
function fmtTime(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
/* часы билета идут сами, без перерисовки экрана */
setInterval(() => {
  const c = document.getElementById('tk-clock'), st = S.ui.ticket;
  if (!c || !st || st.step !== 'run') return;
  const total = st.mins * 60, left = total - (Date.now() - st.start) / 1000;
  c.textContent = left > 0 ? fmtTime(left) : 'Время вышло';
  const ring = document.getElementById('tk-ring');
  if (ring) { ring.setAttribute('stroke-dashoffset', String(213.6 * Math.min(1, Math.max(0, 1 - left / total)))); ring.classList.toggle('late', left < 180); }
}, 1000);
function viewTicket(arg) {
  const st = ticketState(), xs = ticketExams();
  const title = h('h1', { class: 'ptitle' }, 'Пробный', h('br'), 'билет');
  /* пока записи грузятся, билет не трогаем: иначе начатый билет сбросится после перезагрузки */
  if (!ready()) return h('div', { class: 'page npage tpage' }, npCols(null, [npTop('home'), title, statusBanner()], []));
  if (arg && xs.some((x) => x.id === arg) && st.step === 'pick') st.xid = arg;
  if (!xs.some((x) => x.id === st.xid)) {
    const rank = (x) => { const d = daysTo(x.date); return d === null || d < 0 ? 1e5 : d; };
    st.xid = xs.length ? xs.slice().sort((a, b) => rank(a) - rank(b))[0].id : '';
    if (st.step !== 'pick') Object.assign(st, { step: 'pick', items: [], marks: {} });
  }
  const x = S.topics.get(st.xid);
  const top = npTop(x ? 'topic-' + x.id : 'home', x ? 'Назад: ' + x.title : 'Назад на главную');
  const head = [top, h('div', { class: 'tk-head' }, x ? h('p', { class: 'kick' }, x.title) : null, title), statusBanner()];
  const a = head.slice(), b = [], t = [];
  const page = () => h('div', { class: 'page npage tpage tk-page' }, npCols(null, a, b, t.length ? t : null));
  if (x) document.body.dataset.sec = x.section;
  if (!x) { a.push(emptyBox('Пока не из чего тянуть билет', 'Добавь вопросы к экзамену или коллоквиуму, и здесь можно будет потренироваться.')); return page(); }
  const set = (patch) => { Object.assign(st, patch); saveTicket(); render(); window.scrollTo(0, 0); };
  const lines = st.items.map(tkLine);
  if (st.step !== 'pick' && lines.some((l) => !l)) { set({ step: 'pick', items: [], marks: {} }); return page(); }
  const paper = (withSub) => h('div', { class: 'tk' },
    h('div', { class: 'tk-h' }, h('b', null, 'Билет'), h('span', null, plural(lines.filter((l) => !l.task).length, 'вопрос', 'вопроса', 'вопросов') + (lines.some((l) => l.task) ? ' и задача' : '') + ', ' + st.mins + ' мин')),
    h('ol', null, lines.map((l, i) => h('li', { class: l.hard ? 'hard' : null }, h('span', { class: 'tk-n' }, String(i + 1)), h('span', null, inlineText(l.text), withSub ? h('small', null, (l.hard ? '★ ' : '') + l.sub) : null)))));

  if (st.step === 'pick') {
    if (st.last) a.push(h('div', { class: 'grade' }, h('strong', null, String(st.last.g)), h('div', null, h('b', null, 'Прошлый билет: «' + GRADE_NAME[st.last.g] + '»'), h('small', null, st.last.miss ? 'Что не получилось (' + st.last.miss + '), уже в «Сегодня повторить».' : 'Всё ответил, так держать.'))));
    /* выбранный экзамен пишем и в адрес: иначе #ticket-<id> со страницы экзамена возвращал бы старый выбор */
    if (xs.length > 1) a.push(h('div', { class: 'col', style: 'gap:8px' }, h('span', { class: 'sub' }, 'Экзамен'),
      h('div', { class: 'tk-pick' }, xs.map((e) => h('button', { 'aria-pressed': String(e.id === st.xid), style: '--c:' + SEC[e.section].color, onclick: () => { if (S.route.arg) { S.route.arg = e.id; history.replaceState(null, '', '#ticket-' + e.id); } set({ xid: e.id }); } }, e.title)))));
    a.push(h('div', { class: 'col', style: 'gap:8px' }, h('span', { class: 'sub' }, 'Время на подготовку'),
      segmented([[20, '20 мин'], [30, '30 мин'], [45, '45 мин']], st.mins, (v) => set({ mins: v }), 'Сколько минут', 'tk-mins')));
    const qn = examQs(x).filter((q) => str(q.text).trim()).length;
    t.push(h('button', { class: 'btn wide', onclick: () => set({ step: 'drawn', items: drawTicket(x), marks: {}, start: 0 }) }, 'Тянуть билет'));
    b.push(h('div', { class: 'tk tk-blank' },
      h('div', { class: 'tk-h' }, h('b', null, 'Билет'), h('span', null, TK_SIZE + ' вопросов' + (tkHasTask(x) ? ' и задача' : ''))),
      h('p', null, 'В билете ' + TK_SIZE + ' вопросов из ' + qn + ': обычные, один «на 4–5», если такие есть, и одно определение по темам ' + exOf(x) + '.' + (tkHasTask(x) ? ' После вопросов — задача, как любит преподаватель: решай на листке.' : '')),
      h('p', { class: 'sub' }, 'Потом сам оценишь каждый ответ: ответил, частично или не смог. Что не вышло, попадёт в повтор.')));
    return page();
  }
  if (st.step === 'drawn') {
    b.push(paper(true));
    t.push(h('div', { class: 'tk-acts' },
      h('button', { class: 'btn line', onclick: () => set({ items: drawTicket(x) }) }, 'Тянуть другой'),
      h('button', { class: 'btn', onclick: () => set({ step: 'run', start: Date.now() }) }, 'Начать отвечать')));
    t.push(h('p', { class: 'sub' }, 'Время: ' + st.mins + ' минут. Отвечай вслух или на листке, потом откроешь ответы и сам оценишь.'));
    return page();
  }
  if (st.step === 'run') {
    const left = st.mins * 60 - (Date.now() - st.start) / 1000;
    a.push(h('div', { class: 'tglass tk-timer' },
      art('<svg class="tk-ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" class="tk-bg"/><circle id="tk-ring" cx="40" cy="40" r="34" stroke-dasharray="213.6" stroke-dashoffset="' + (213.6 * Math.min(1, Math.max(0, 1 - left / (st.mins * 60)))) + '" transform="rotate(-90 40 40)"/></svg>'),
      h('div', null, h('div', { class: 'tk-clock', id: 'tk-clock', role: 'timer' }, left > 0 ? fmtTime(left) : 'Время вышло'), h('small', { class: 'sub' }, 'Отвечай вслух или на листке'))));
    t.push(h('div', { class: 'tk-acts' },
      armed('Бросить билет', 'Точно бросить?', 'btn line', async () => set({ step: 'pick', items: [], marks: {} })),
      h('button', { class: 'btn', onclick: () => set({ step: 'check', used: Math.round((Date.now() - st.start) / 1000) }) }, 'Готово, проверить')));
    b.push(paper(false));
    return page();
  }
  /* проверка: открыть ответы и честно отметить */
  const g = tkGrade(lines, st.marks);
  a.push(h('p', { class: 'sub' }, 'Ушло ' + fmtTime(st.used) + ' из ' + st.mins + ' минут. Открой ответы и честно отметь каждый вопрос.'));
  t.push(h('div', { class: 'grade' }, h('strong', null, g ? String(g) : '—'),
    h('div', null, h('b', null, g ? 'Примерно «' + GRADE_NAME[g] + '»' : 'Отметь все ' + lines.length), h('small', null, g ? 'Не смог и частично — уйдут в повтор.' : 'Тогда появится примерная оценка.'))));
  t.push(h('button', { class: 'btn wide', disabled: !g, onclick: async () => {
    let miss = 0;
    for (let i = 0; i < st.items.length; i++) {
      const m = st.marks[i];
      if (m < 2) miss++;
      if (st.items[i].kind === 'task') await patchItem(st.items[i].tid, st.items[i].id, { solved: m === 2 });
      else await rateItem(st.items[i].tid, st.items[i].id, m === 2 ? 2 : m === 1 ? 1 : 0, 't');
    }
    Object.keys(S.ui.open).forEach((k) => { if (k.indexOf('tk:') === 0) delete S.ui.open[k]; });
    set({ step: 'pick', items: [], marks: {}, last: { g: g, miss: miss } });
    toast('Итог записан');
  } }, 'Записать итог'));
  lines.forEach((l, i) => {
    const open = !!S.ui.open['tk:' + i];
    b.push(h('div', { class: 'selfq', 'data-k': 'tk-' + i },
      h('p', null, h('span', { class: 'tk-n' }, String(i + 1)), h('span', null, inlineText(l.text), h('small', null, (l.hard ? '★ ' : '') + l.sub))),
      h('button', { class: 'linkbtn', 'aria-expanded': String(open), onclick: () => { S.ui.open['tk:' + i] = !open; render(); } }, open ? 'Скрыть ответ' : 'Показать ответ'),
      open ? (l.answer ? h('div', { class: 'nbody qans' }, noteBody({ text: l.answer, art: l.art })) : h('p', { class: 'sub' }, 'Ответа пока нет.')) : null,
      h('div', { class: 'chips3', role: 'group', 'aria-label': 'Как ответил' },
        [[2, 'Ответил'], [1, 'Частично'], [0, 'Не смог']].map((m) => h('button', { 'data-v': String(m[0]), 'aria-pressed': String(st.marks[i] === m[0]), onclick: () => { st.marks[i] = m[0]; saveTicket(); render(); } }, m[1])))));
  });
  return page();
}

/* ---------- новые виды проверки на странице темы ---------- */
const QMODES = [['cards', 'Карточки'], ['pairs', 'Пары'], ['cloze', 'Пропуск'], ['sym', 'Символы']];
const textDefs = (tid) => itemsOf(tid, 'def').filter((d) => str(d.term).trim() && str(d.text).trim());
/* «Пропуск» проверяет слова дословно, поэтому в химии берёт только определения с «!» */
const clozeDefs = (t) => textDefs(t.id).filter((d) => t.section !== 'chem' || d.exact === true);
/* слова, которые можно спрятать: русские, от 5 букв, не внутри **жирного** */
function clozeWords(text) {
  const out = [], re = /[А-Яа-яЁё]{5,}/g;
  const stop = /^(котор|являе|такой|такая|такое|также|между|через|когда|может|можно|которы|этого|этому|всего|более|менее|после|перед|только)/i;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    if ((before.match(/\*\*/g) || []).length % 2) continue;
    if (stop.test(m[0])) continue;
    out.push({ w: m[0], at: m.index });
  }
  return out;
}
function qModesFor(t) {
  const defs = textDefs(t.id);
  const sec = topicList(t.section).reduce((a, x) => a.concat(itemsOf(x.id, 'def')), []);
  const ok = { cards: true, pairs: defs.length >= 2, cloze: clozeDefs(t).some((d) => clozeWords(str(d.text)).length) && sec.length >= 2,
    sym: t.section === 'math' && itemsOf(t.id, 'def').some((d) => str(d.sym).trim()) && sec.filter((d) => str(d.term).trim()).length >= 2 };
  return QMODES.filter((m) => ok[m[0]]);
}
/* итог тренировки идёт в ту же лесенку: ошибка — снова учить, верно — «с трудом», если ещё не выучено или пора повторить */
function quizResult(tid, iid, right) {
  const it = itemOf(tid, iid);
  if (!it) return;
  if (!right) { rateItem(tid, iid, 0, 'q'); return; }
  const st = repState(it, nearExams().get(tid));
  if (st !== 'ok') rateItem(tid, iid, 1, 'q');
}
function topicCheck(t) {
  const modes = qModesFor(t);
  const key = S.ui.qmode[t.id] && modes.some((m) => m[0] === S.ui.qmode[t.id]) ? S.ui.qmode[t.id] : 'cards';
  const box = key === 'pairs' ? pairsBox(t) : key === 'cloze' ? clozeBox(t) : key === 'sym' ? symBox(t)
    : quizBox('t:' + t.id, topicPool(t), emptyBox('Проверять пока нечего', 'Сюда попадут определения, вопросы к экзамену по этой теме и твои вопросы.'));
  return [modes.length > 1 ? h('div', { class: 'qmodes' }, segmented(modes, key, (v) => { S.ui.qmode[t.id] = v; render(); }, 'Вид проверки', 'wrapseg')) : null, box];
}
/* «Пары»: в определении прячем сам термин (обычно он стоит в начале: «Электролиз — …»), иначе пару находят по первым словам */
function maskTerm(text, term) {
  const L = 'А-Яа-яЁёA-Za-z0-9', split = (v) => v.split(/[^А-Яа-яЁёA-Za-z0-9-]+/);
  const stemOf = (w) => (w.length >= 7 ? w.slice(0, -2) : w.length >= 5 ? w.slice(0, -1) : w).toLowerCase();
  const main = split(str(term).replace(/\([^)]*\)/g, ' ')).filter((w) => w.length >= 4 || /^[A-ZА-ЯЁ0-9]{2,}$/.test(w)).map(stemOf);
  const alt = split((str(term).match(/\(([^)]*)\)/) || [])[1] || '').filter((w) => w.length >= 4).map(stemOf);
  if (!main.length && !alt.length) return text;
  const which = (w) => { const lw = w.toLowerCase(); return main.findIndex((s) => lw.indexOf(s) === 0); };
  const isAlt = (w) => { const lw = w.toLowerCase(); return alt.some((s) => lw.indexOf(s) === 0); };
  const toks = [], re = new RegExp('[' + L + ']+(?:-[' + L + ']+)*', 'g');
  let m;
  while ((m = re.exec(text))) toks.push({ w: m[0], a: m.index, b: m.index + m[0].length, k: which(m[0]), alt: isAlt(m[0]) });
  /* термин целиком: подряд слова термина (между ними можно короткое «в», «и»), обязательно с главным первым словом */
  const need = Math.min(2, main.length), cuts = [];
  const gap = (x, y) => /^[\s,]*$/.test(text.slice(x.b, y.a));
  for (let i = 0; i < toks.length;) {
    if (toks[i].alt) { cuts.push([toks[i].a, toks[i].b]); i++; continue; }
    if (toks[i].k < 0) { i++; continue; }
    let j = i, n = 1, head = toks[i].k === 0;
    for (let q = i + 1; q < toks.length && gap(toks[q - 1], toks[q]); q++) {
      if (toks[q].k >= 0) { j = q; n++; if (toks[q].k === 0) head = true; }
      else if (toks[q].w.length <= 2 && q + 1 < toks.length && toks[q + 1].k >= 0) continue;
      else break;
    }
    if (n >= need && head) cuts.push([toks[i].a, toks[j].b]);
    i = j + 1;
  }
  let out = text;
  for (let k = cuts.length - 1; k >= 0; k--) out = out.slice(0, cuts[k][0]) + '…' + out.slice(cuts[k][1]);
  return out.replace(/…\s*\(\s*…\s*\)/g, '…');
}
function pairsBox(t) {
  const st = S.ui.pairs[t.id];
  const defs = textDefs(t.id);
  const fresh = () => {
    const near = nearExams().get(t.id);
    const first = defs.filter((d) => repState(d, near) !== 'ok'), rest = defs.filter((d) => repState(d, near) === 'ok');
    const ids = pickSome(first, 4).concat(pickSome(rest, Math.max(0, 4 - first.length))).map((d) => d.id);
    S.ui.pairs[t.id] = { ids: ids, left: pickSome(ids, 4), right: pickSome(ids, 4), done: [], miss: [] };
    return S.ui.pairs[t.id];
  };
  const s = st && st.ids.every((id) => defs.some((d) => d.id === id)) ? st : fresh();
  const byId = (id) => defs.find((d) => d.id === id);
  const short = (v) => { v = str(v).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); return v.length > 130 ? v.slice(0, 127).replace(/\s\S*$/, '') + '…' : v; };
  const status = h('p', { class: 'sub', style: 'text-align:center', 'aria-live': 'polite' }, s.done.length === s.ids.length ? 'Все пары собраны!' : 'Собрано ' + s.done.length + ' из ' + s.ids.length);
  let sel = null;
  const tap = (b) => {
    if (b.classList.contains('done')) return;
    if (!sel || sel.dataset.side === b.dataset.side) { if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); return; }
    const a = sel; sel = null; a.classList.remove('sel');
    if (a.dataset.id === b.dataset.id) {
      a.classList.add('done'); b.classList.add('done'); s.done.push(a.dataset.id);
      status.textContent = s.done.length === s.ids.length ? 'Все пары собраны!' : 'Собрано ' + s.done.length + ' из ' + s.ids.length;
      if (s.done.length === s.ids.length) {
        s.ids.forEach((id) => quizResult(t.id, id, s.miss.indexOf(id) < 0));
        if (again) again.hidden = false;
      }
    } else {
      const termId = a.dataset.side === 'l' ? a.dataset.id : b.dataset.id;
      if (s.miss.indexOf(termId) < 0) s.miss.push(termId);
      [a, b].forEach((x) => { x.classList.add('bad'); setTimeout(() => x.classList.remove('bad'), 450); });
    }
  };
  const btn = (id, side) => {
    const d = byId(id);
    const b = h('button', { class: 'pr ' + (side === 'l' ? 'term' : 'what') + (s.done.indexOf(id) >= 0 ? ' done' : ''), onclick: () => tap(b) }, side === 'l' ? str(d.term) : short(maskTerm(str(d.text), d.term)));
    b.dataset.id = id; b.dataset.side = side;
    return b;
  };
  const again = h('button', { class: 'btn line wide', hidden: s.done.length !== s.ids.length, onclick: () => { delete S.ui.pairs[t.id]; render(); } }, 'Ещё раз');
  return h('div', { class: 'quiz' },
    h('p', { class: 'sub' }, 'Нажми термин, потом его определение. Ошибка вернёт определение в повтор.'),
    h('div', { class: 'pairs' }, h('div', { class: 'pcol' }, s.left.map((id) => btn(id, 'l'))), h('div', { class: 'pcol' }, s.right.map((id) => btn(id, 'r')))),
    status, again);
}
function clozeBox(t) {
  const defs = clozeDefs(t).filter((d) => clozeWords(str(d.text)).length);
  let s = S.ui.cloze[t.id];
  const fresh = () => {
    const near = nearExams().get(t.id);
    const pool = defs.filter((d) => repState(d, near) !== 'ok');
    const d = pickSome(pool.length ? pool : defs, 1)[0];
    /* прячем не слово из самого термина (его подсказывает заголовок) и не обязательно самое длинное */
    const tstem = str(d.term).toLowerCase().split(/[^а-яё]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, Math.max(4, w.length - 2)));
    const all = clozeWords(str(d.text)).sort((a, b) => b.w.length - a.w.length);
    const free = all.filter((w) => !tstem.some((st) => w.w.toLowerCase().indexOf(st) === 0));
    const hide = pickSome((free.length ? free : all).slice(0, 6), 1)[0], lw = hide.w.toLowerCase();
    /* лишние варианты — похожие: то же окончание и длина, сначала из этой же темы; иногда то же слово в другой форме */
    const src = new Map();
    topicList(t.section).forEach((x) => itemsOf(x.id, 'def').forEach((o) => {
      if (x.id === t.id && o.id === d.id) return;
      clozeWords(str(o.text)).forEach((w) => { const k = w.w.toLowerCase(); if (k !== lw) src.set(k, Math.min(src.has(k) ? src.get(k) : 9, x.id === t.id ? 0 : 1)); });
    }));
    const uniq = Array.from(src.keys());
    const score = (w) => (w.slice(-3) === lw.slice(-3) ? 0 : w.slice(-2) === lw.slice(-2) ? 1 : 3) + (Math.abs(w.length - lw.length) > 4 ? 1 : 0) + src.get(w);
    const kin = pickSome(uniq.filter((w) => w.slice(0, 5) === lw.slice(0, 5)), 1);
    const rest = pickSome(uniq.filter((w) => kin.indexOf(w) < 0), uniq.length).sort((x, y) => score(x) - score(y));
    const fake = kin.concat(rest).slice(0, 4);
    S.ui.cloze[t.id] = { id: d.id, at: hide.at, w: hide.w, opts: pickSome([lw].concat(fake), 5), pick: '', n: (s ? s.n : 0) + 1 };
    return S.ui.cloze[t.id];
  };
  if (!s || !defs.some((d) => d.id === s.id)) s = fresh();
  const d = defs.find((x) => x.id === s.id), text = str(d.text);
  const right = !!s.pick && s.pick === s.w.toLowerCase();
  const gap = h('span', { class: 'gap' + (right ? ' ok' : '') }, right ? s.w : '?');
  return h('div', { class: 'quiz' },
    h('div', { class: 'qcard' },
      h('span', { class: 'meta' }, 'Вставь пропущенное слово'),
      h('h3', null, str(d.term)),
      h('p', { class: 'cloze' }, inlineText(text.slice(0, s.at)), gap, inlineText(text.slice(s.at + s.w.length)))),
    h('div', { class: 'opts' }, s.opts.map((o) => h('button', {
      class: s.pick === o ? (o === s.w.toLowerCase() ? 'ok' : 'no') : '', disabled: right,
      onclick: () => { const first = !s.pick; s.pick = o; quizIfFirst(first, o === s.w.toLowerCase()); render(); }
    }, o))),
    h('p', { class: 'sub', 'aria-live': 'polite' }, right ? 'Верно.' : s.pick ? 'Не то. Попробуй ещё.' : 'Выбери слово, которое подходит.'),
    right ? h('button', { class: 'btn wide', onclick: () => { fresh(); render(); } }, 'Дальше') : null);
  function quizIfFirst(first, ok) { if (first) quizResult(t.id, d.id, ok); }
}
const symText = (s) => (MX_HINT.test(s) ? textPart(s) : inlineText(s));
function symBox(t) {
  /* у определений в разных темах одинаковые номера (d01…), поэтому вариант ответа — «тема/номер» */
  const mine = itemsOf(t.id, 'def').filter((d) => str(d.sym).trim() && str(d.term).trim());
  const chap = str(t.chapter).trim();
  const all = topicList(t.section).reduce((a, x) => a.concat(itemsOf(x.id, 'def').map((d) => Object.assign({}, d, {
    tid: x.id, key: x.id + '/' + d.id, near: x.id === t.id ? 0 : chap && str(x.chapter).trim() === chap ? 1 : 2 }))), []).filter((d) => str(d.term).trim());
  const myKey = (d) => t.id + '/' + d.id;
  let s = S.ui.sym[t.id];
  const fresh = (rev) => {
    const d = pickSome(mine, 1)[0];
    const pool = all.filter((o) => o.key !== myKey(d) && (rev ? str(o.sym).trim() : true) && str(o.term).trim() !== str(d.term).trim());
    /* лишние варианты: сначала из этой темы, потом из той же главы, потом из раздела */
    const fake = [0, 1, 2].reduce((a, n) => a.concat(pickSome(pool.filter((o) => o.near === n), pool.length)), []).slice(0, 2);
    S.ui.sym[t.id] = { id: d.id, rev: rev, opts: pickSome([myKey(d)].concat(fake.map((o) => o.key)), 3), pick: '' };
    return S.ui.sym[t.id];
  };
  if (!s || !mine.some((d) => d.id === s.id) || !s.opts.every((k) => all.some((o) => o.key === k))) s = fresh(false);
  if (s.rev && all.filter((o) => str(o.sym).trim()).length < 2) s = fresh(false);
  const d = mine.find((x) => x.id === s.id), dk = myKey(d), byKey = (k) => all.find((o) => o.key === k);
  const right = s.pick === dk;
  const canRev = all.filter((o) => str(o.sym).trim()).length >= 2;
  return h('div', { class: 'quiz' },
    d.red === true ? h('span', { class: 'tag', style: 'align-self:flex-start' }, 'выделено красным') : null,
    canRev ? h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'sub' }, 'Показать:'), h('button', { class: 'chip', onclick: () => { fresh(!s.rev); render(); } }, s.rev ? 'слова → символы' : 'символы → слова')) : null,
    h('div', { class: s.rev ? 'symq words' : 'symq' }, s.rev ? str(d.term) : symText(str(d.sym))),
    h('p', { class: 'sub' }, s.rev ? 'Какая запись подходит?' : 'Что это за определение?'),
    h('div', { class: 'opts' + (s.rev ? ' symopts' : '') }, s.opts.map((k) => {
      const o = byKey(k);
      return o ? h('button', { class: s.pick === k ? (k === dk ? 'ok' : 'no') : '', disabled: right, onclick: () => { const first = !s.pick; s.pick = k; if (first) quizResult(t.id, d.id, k === dk); render(); } }, s.rev ? (str(o.sym) ? symText(str(o.sym)) : str(o.term)) : str(o.term)) : null;
    })),
    h('p', { class: 'sub', 'aria-live': 'polite' }, right ? 'Верно. Символами можно отвечать и на экзамене.' : s.pick ? 'Не то. Попробуй ещё.' : ''),
    right ? h('button', { class: 'btn wide', onclick: () => { fresh(s.rev); render(); } }, 'Дальше') : null);
}
