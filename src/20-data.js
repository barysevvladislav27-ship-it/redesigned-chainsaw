
/* ---------- разбор того, что пришло из хранилища ---------- */
const KINDS = ['def', 'note', 'breakdown', 'video', 'hw', 'question'];
const TOO_BIG = 250000;

function normTopic(id, raw) {
  const d = obj(raw);
  return {
    id: id,
    section: SEC[d.section] ? d.section : 'chem',
    title: str(d.title).trim() || 'Без названия',
    about: str(d.about),
    slot: Number.isInteger(d.slot) && d.slot >= 0 && d.slot < 5000 ? d.slot : 0,
    pos: normPos(d.pos),
    links: obj(d.links),
    steps: obj(d.steps),
    example: d.example === true,
    kind: d.kind === 'exam' ? 'exam' : 'topic',
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(d.date)) ? d.date : '',
    etype: d.etype === 'colloq' || d.etype === 'zachet' ? d.etype : '',
    /* этаж карты — курс (1–4). Раньше хранили семестр (1–8): он переводится в свой курс, поле course важнее */
    sem: Number.isInteger(d.course) && d.course >= 1 && d.course <= SEMS ? d.course : Number.isInteger(d.sem) && d.sem >= 1 && d.sem <= 8 ? Math.ceil(d.sem / 2) : 1,
    chapter: str(d.chapter).trim().slice(0, 90),
    created: num(d.created)
  };
}
function normItems(raw) {
  const items = obj(obj(raw).items), out = {};
  for (const k in items) {
    const v = items[k];
    if (goodId(k) && v && KINDS.indexOf(v.kind) >= 0) out[k] = v;
  }
  return out;
}

/* ---------- выборки ---------- */
const byAge = (a, b) => num(a.created) - num(b.created) || a.id.localeCompare(b.id);
function topicList(section) {
  return Array.from(S.topics.values()).filter((t) => t.kind !== 'exam' && (!section || t.section === section)).sort(byAge);
}
/* экзамены живут рядом с темами (topics/…, kind: 'exam'), но на карте и в списках показываются отдельно */
function examList(section) {
  return Array.from(S.topics.values()).filter((t) => t.kind === 'exam' && (!section || t.section === section)).sort(byAge);
}
/* карта показывает один курс (этаж); у каждого предмета одно скопление тем, экзамен в его середине (пока его не передвинули).
   В коде этаж по-прежнему называется sem, но это курс: 1–4 */
const SEMS = 4;
const semName = (n) => n + ' курс';
const CLUSTER = { chem: { x: 0, y: -1300 }, math: { x: -1450, y: 1350 }, phys: { x: 1450, y: 1350 } };
const homeOf = (sec) => CLUSTER[sec];
const examPos = (x) => (x.pos ? clampPos(x.section, x.pos) : homeOf(x.section));
const inSem = (sem) => (t) => t.sem === sem;
/* вопросы экзамена по порядку; у каждого: n, text, topics (где учить), cover: full | part | none, gap (чего нет) */
function examQs(x) {
  const k = (q) => (q.lvl === '45' ? 1e6 : 0) + (num(q.n) || 1e5);
  return itemsOf(x.id, 'question').sort((a, b) => k(a) - k(b) || byAge(a, b));
}
function qTopics(q) {
  return (Array.isArray(q.topics) ? q.topics : []).map((id) => S.topics.get(id)).filter((t) => t && t.kind !== 'exam');
}
function qCover(q) {
  if (!qTopics(q).length) return 'none';
  return q.cover === 'part' ? 'part' : 'full';
}
function examStats(x) {
  const qs = examQs(x), c = { q: qs.length, full: 0, part: 0, none: 0, learned: 0 };
  qs.forEach((q) => { c[qCover(q)]++; if (q.learned === true) c.learned++; });
  return c;
}
function itemsOf(tid, kind) {
  const m = S.content.get(tid) || {};
  return Object.keys(m).map((id) => Object.assign({}, m[id], { id: id })).filter((x) => !kind || x.kind === kind).sort(byAge);
}
/* список правок «Исправлено по учебнику» (что было в тетради → что стало): не конспект, на странице темы он свёрнут внизу */
const isFixNote = (x) => !!x && x.kind === 'note' && /^исправлено по учебнику/i.test(str(x.title).trim());
const itemOf = (tid, iid) => itemsOf(tid).find((x) => x.id === iid) || null;
const photoIds = (it) => (it && Array.isArray(it.photos) ? it.photos.filter(goodId) : []);
const photoUrl = (id) => (S.assets && S.assets.urlFor && S.assets.urlFor(id)) || S.urls[id] || '/_blob/' + id;

function allLinks() {
  const seen = new Map();
  topicList().forEach((t) => {
    for (const o in t.links) {
      if (!t.links[o] || !S.topics.has(o) || o === t.id) continue;
      const key = t.id < o ? t.id + '|' + o : o + '|' + t.id;
      if (!seen.has(key)) seen.set(key, { a: t.id, b: o, why: str(obj(t.links[o]).why) });
    }
  });
  return Array.from(seen.values());
}
function linksOf(tid) {
  return allLinks().filter((l) => l.a === tid || l.b === tid).map((l) => ({ id: l.a === tid ? l.b : l.a, why: l.why }));
}
function stats(tid) {
  const all = itemsOf(tid);
  const of = (k) => all.filter((x) => x.kind === k);
  return {
    def: of('def').length, defLearned: of('def').filter((x) => x.learned === true).length,
    note: of('note').filter((x) => !isFixNote(x)).length, video: of('video').length, breakdown: of('breakdown').length,
    hw: of('hw').length, hwOpen: of('hw').filter((x) => x.done !== true).length,
    question: of('question').length, qLearned: of('question').filter((x) => x.learned === true).length
  };
}
function nextSlot(section) {
  const used = new Set(topicList(section).map((t) => t.slot));
  let k = 0;
  while (used.has(k)) k++;
  return k;
}

/* ---------- где стоят темы на карте ---------- */
/* отсчёт идёт от точки, где сходятся три раздела: химия выше, математика ниже слева, физика ниже справа */
const HOME = CLUSTER;
const TITLE_AT = { chem: { x: 0, y: -2450 }, math: { x: -1450, y: 2450 }, phys: { x: 1450, y: 2450 } };
const CELL_W = 380, CELL_H = 270, FAR = 7000, EDGE_GAP_X = 260, EDGE_GAP_Y = 260;

function normPos(v) {
  const p = obj(v);
  const fine = (n) => typeof n === 'number' && isFinite(n) && Math.abs(n) <= 20000;
  return fine(p.x) && fine(p.y) ? { x: p.x, y: p.y } : null;
}
/* тема не может уехать из своего раздела */
function clampPos(sec, p) {
  const lim = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)));
  if (sec === 'chem') return { x: lim(p.x, -FAR, FAR), y: lim(p.y, -FAR, -EDGE_GAP_Y) };
  return { x: sec === 'math' ? lim(p.x, -FAR, -EDGE_GAP_X) : lim(p.x, EDGE_GAP_X, FAR), y: lim(p.y, EDGE_GAP_Y, FAR) };
}
function idHash(id) {
  let n = 7;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n;
}
/* небольшой сдвиг, чтобы темы не стояли по линейке */
function jitterOf(id) {
  const n = idHash(id);
  return { x: (n % 41) - 20, y: ((n >>> 8) % 37) - 18 };
}
/* клетки по квадратной спирали */
function spiral(k) {
  let x = 0, y = 0, dx = 1, dy = 0, len = 1, step = 0, turns = 0;
  for (let i = 0; i < k; i++) {
    x += dx; y += dy; step++;
    if (step === len) {
      step = 0;
      const t = dx; dx = -dy; dy = t;
      turns++;
      if (turns % 2 === 0) len++;
    }
  }
  return [x, y];
}
/* ближайшая свободная клетка вокруг точки: внутри раздела, не под названием и не поверх другой темы */
function findSpot(sec, center, taken, from, jitter) {
  const title = TITLE_AT[sec];
  for (let k = from; k < from + 1500; k++) {
    const c = spiral(k);
    const p = { x: Math.round(center.x + c[0] * CELL_W + jitter.x), y: Math.round(center.y + c[1] * CELL_H + jitter.y) };
    const q = clampPos(sec, p);
    if (q.x !== p.x || q.y !== p.y) continue;
    if (Math.abs(p.x - title.x) < 520 && Math.abs(p.y - title.y) < 200) continue;

    if (taken.some((o) => Math.abs(o.x - p.x) < 300 && Math.abs(o.y - p.y) < 200)) continue;
    return p;
  }
  return clampPos(sec, center);
}
/* места, которые уже перетащили, но хранилище ещё не подтвердило */
const pendingPos = new Map();
const savedPos = (t) => pendingPos.get(t.id) || t.pos;
/* ---------- живые созвездия: «острова» ----------
   математика: каждая глава (поле chapter) — своё кольцо; химия: кольца по смыслу (строение вещества, энергетика,
   растворы, электрохимия). Кольца стоят вокруг звезды экзамена по порядку, темы по кольцу — в порядке лекций.
   Физика остаётся как есть. */
const STYLE = { math: 'islands', chem: 'islands' };
const ROMAN = { I: 1, V: 5, X: 10, L: 50 };
function chapterNo(ch) {
  const m = /([IVXL]+)\b/.exec(str(ch));
  if (!m) return 999;
  let n = 0;
  for (let i = 0; i < m[1].length; i++) { const a = ROMAN[m[1][i]], b = ROMAN[m[1][i + 1]] || 0; n += a < b ? -a : a; }
  return n;
}
/* группы химии: порядок колец и слова в названии темы; что не подошло — в группу темы, с которой больше всего связей */
const CHEM_GROUPS = [
  ['Строение вещества', /атом|периодическ|связ|гибридиз|орбитал|полярн|межмолекул|комплексн|кристалл|изотоп|ядр/],
  ['Энергетика и скорость', /термохим|термодинам|энтальп|энтроп|гиббс|кинетик|катализ|скорост|равновеси/],
  ['Растворы', /раствор|диссоциац|электролит|(^|[^а-яё])ph|кислот|основани|гидролиз|буфер|ионн/],
  ['Электрохимия', /(^|[^а-яё])овр|окисл|восстанов|гальванич|электрод|электролиз|источник\S* тока|коррози|аккумулятор/]
];
const CHEM_ORDER = ['Строение вещества', 'Энергетика и скорость', 'Растворы', 'Электрохимия'];
function chemGroupOf(t, pool) {
  if (t.chapter) return t.chapter;
  const s = str(t.title).toLowerCase();
  /* «Равновесия в растворах» — это растворы, поэтому электрохимия и растворы проверяются раньше энергетики */
  for (const k of [3, 2, 1, 0]) if (CHEM_GROUPS[k][1].test(s)) return CHEM_GROUPS[k][0];
  const votes = {};
  pool.forEach((o) => {
    if (o.id === t.id || (!t.links[o.id] && !o.links[t.id])) return;
    const s2 = str(o.title).toLowerCase(), g = CHEM_GROUPS.find((x) => x[1].test(s2));
    if (g) votes[g[0]] = (votes[g[0]] || 0) + 1;
  });
  const best = Object.keys(votes).sort((x, y) => votes[y] - votes[x])[0];
  return best || 'Другое';
}
/* главы (у химии — группы) раздела по порядку: [{ ch, topics }] */
function chaptersOf(sec, sem) {
  const by = new Map(), ts = topicList(sec).filter(inSem(sem));
  ts.forEach((t) => { const k = sec === 'chem' ? chemGroupOf(t, ts) : (t.chapter || ''); if (!by.has(k)) by.set(k, []); by.get(k).push(t); });
  const rank = (ch) => (sec === 'chem' ? (CHEM_ORDER.indexOf(ch) + 1 || 50) : ch ? chapterNo(ch) : 1e4);
  return Array.from(by.entries()).map(([ch, list]) => ({ ch: ch, topics: list })).sort((a, b) => rank(a.ch) - rank(b.ch));
}
/* радиус кольца: соседние звёзды на кольце стоят не ближе ширины подписи */
const ringRadius = (n) => (n < 2 ? 0 : Math.max(250, 175 / Math.sin(Math.PI / n)));
function layIslands(sec, sem) {
  const out = new Map(), chs = chaptersOf(sec, sem).filter((c) => c.topics.length);
  if (!chs.length) return out;
  const home = homeOf(sec), title = TITLE_AT[sec];
  const rr = chs.map((c) => ringRadius(c.topics.length)), sz = rr.map((r) => r + 210);
  const total = sz.reduce((a, q) => a + 2 * q + 80, 0), R = Math.max(total / (2 * Math.PI), Math.max.apply(null, sz) + 330);
  /* химия зажата между названием сверху и границей снизу, поэтому её эллипс плоский; у математики — почти круг */
  const fx = sec === 'chem' ? 1.75 : 1.25, fy = sec === 'chem' ? 0.55 : 0.95;
  /* 1) кольца по эллипсу вокруг экзамена (по часовой стрелке, начиная сверху) и раздвигаем, пока не перестанут налезать */
  let acc = -Math.PI / 2;
  const B = chs.map((c, k) => { const da = (2 * sz[k] + 80) / total * 2 * Math.PI, a = acc + da / 2; acc += da; return { x: Math.cos(a) * R * fx, y: Math.sin(a) * R * fy, s: sz[k] }; });
  const C = { x: 0, y: 0 };
  const apart = () => {
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const dx = B[j].x - B[i].x, dy = B[j].y - B[i].y, d = Math.hypot(dx, dy) || 1, need = B[i].s + B[j].s + 40;
      if (d < need) { const k = (need - d) / 2 / d; B[i].x -= dx * k; B[i].y -= dy * k; B[j].x += dx * k; B[j].y += dy * k; }
    }
  };
  const away = (o, rad) => B.forEach((b) => {
    const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy) || 1, need = b.s + rad;
    if (d < need) { b.x += dx / d * (need - d); b.y += dy / d * (need - d); }
  });
  for (let it = 0; it < 400; it++) {
    apart(); away(C, 300);
    if (it < 300) B.forEach((b) => { b.x -= b.x * 0.004; b.y -= b.y * 0.004; });
  }
  /* 2) весь рисунок вместе с экзаменом сдвигаем в свой раздел: середина — на место раздела, края — внутри границ */
  const x0 = Math.min.apply(null, B.map((b) => b.x - b.s)), x1 = Math.max.apply(null, B.map((b) => b.x + b.s));
  const y0 = Math.min.apply(null, B.map((b) => b.y - b.s)), y1 = Math.max.apply(null, B.map((b) => b.y + b.s));
  let dx = home.x - (x0 + x1) / 2, dy = home.y - (y0 + y1) / 2;
  if (sec === 'chem') dy = Math.min(dy, -EDGE_GAP_Y - 60 - y1);
  if (sec === 'math') { dx = Math.min(dx, -EDGE_GAP_X - 60 - x1); dy = Math.max(dy, EDGE_GAP_Y + 60 - y0); }
  B.forEach((b) => { b.x += dx; b.y += dy; });
  C.x += dx; C.y += dy;
  /* 3) добивка: не залезать на название раздела и за границы, не налезать друг на друга и на экзамен */
  const keepIn = (b) => {
    if (sec === 'chem') b.y = Math.min(b.y, -EDGE_GAP_Y - 60 - b.s * 0.8);
    if (sec === 'math') { b.x = Math.min(b.x, -EDGE_GAP_X - 60 - b.s * 0.9); b.y = Math.max(b.y, EDGE_GAP_Y + 60 + b.s * 0.8); }
  };
  for (let it = 0; it < 300; it++) { away(title, 560); apart(); away(C, 300); B.forEach(keepIn); }
  chs.forEach((c, k) => {
    const n = c.topics.length, r = rr[k];
    c.topics.forEach((t, i) => {
      const a = -Math.PI / 2 + i / n * Math.PI * 2;
      out.set(t.id, { x: Math.round(B[k].x + Math.cos(a) * r * 1.15), y: Math.round(B[k].y + Math.sin(a) * r * 0.88) });
    });
  });
  out.exam = { x: Math.round(C.x), y: Math.round(C.y) };
  return out;
}
/* раскладка раздела по его правилу */
function layoutSection(sec, sem) {
  return STYLE[sec] === 'islands' ? layIslands(sec, sem) : null;
}
/* места тем одного курса; экзамены курса тоже занимают место */
function placeTopics(sem) {
  const out = new Map(), taken = { chem: [], math: [], phys: [] }, loose = [];
  const put = (t, p) => { out.set(t.id, p); taken[t.section].push(p); };
  examList().filter(inSem(sem)).forEach((x) => taken[x.section].push(examPos(x)));
  topicList().filter(inSem(sem)).forEach((t) => {
    const p = savedPos(t);
    if (p) put(t, clampPos(t.section, p)); else loose.push(t);
  });
  /* темы без сохранённого места встают по правилу раздела, а если там занято — в ближайшую свободную клетку */
  const lay = {};
  loose.forEach((t) => {
    const sec = t.section;
    if (STYLE[sec] && !lay[sec]) lay[sec] = layoutSection(sec, sem);
    const want = lay[sec] && lay[sec].get(t.id);
    if (want) {
      const q = clampPos(sec, want), title = TITLE_AT[sec];
      const busy = taken[sec].some((o) => Math.abs(o.x - q.x) < 280 && Math.abs(o.y - q.y) < 180) || (Math.abs(q.x - title.x) < 520 && Math.abs(q.y - title.y) < 200);
      put(t, busy ? findSpot(sec, q, taken[sec], 0, { x: 0, y: 0 }) : q);
    } else put(t, findSpot(sec, homeOf(sec), taken[sec], 0, jitterOf(t.id)));
  });
  return out;
}
function freeSpot(section, id, near, sem) {
  const t0 = S.topics.get(id), s = sem || (t0 ? t0.sem : 1);
  const placed = placeTopics(s);
  const taken = topicList(section).filter((t) => t.id !== id && t.sem === s).map((t) => placed.get(t.id))
    .concat(examList(section).filter(inSem(s)).map(examPos));
  return findSpot(section, near ? clampPos(section, near) : homeOf(section), taken, 0, near ? { x: 0, y: 0 } : jitterOf(id));
}
/* «Разложить заново»: математика и химия текущего курса встают по своему правилу; возвращает старые места для отмены */
async function relayout(sem) {
  await freezeLayout();
  const before = [], jobs = [];
  Object.keys(STYLE).forEach((sec) => {
    const lay = layoutSection(sec, sem);
    if (!lay) return;
    const placed = placeTopics(sem), xs = examList(sec).filter(inSem(sem)), taken = xs.map(examPos);
    /* экзамен раздела встаёт в середину колец */
    if (lay.exam && xs.length) {
      const x = xs[0], was = savedPos(x) ? clampPos(sec, savedPos(x)) : examPos(x), p = clampPos(sec, lay.exam);
      taken[0] = p;
      if (Math.hypot(was.x - p.x, was.y - p.y) >= 4) { before.push({ id: x.id, back: was }); jobs.push(moveTopic(x.id, p)); }
    }
    topicList(sec).filter(inSem(sem)).forEach((t) => {
      let p = clampPos(sec, lay.get(t.id)), title = TITLE_AT[sec];
      if (Math.abs(p.x - title.x) < 520 && Math.abs(p.y - title.y) < 200) p = findSpot(sec, p, taken, 0, { x: 0, y: 0 });
      taken.push(p);
      const was = placed.get(t.id);
      if (was && Math.hypot(was.x - p.x, was.y - p.y) < 4) return;
      before.push({ id: t.id, back: was });
      jobs.push(moveTopic(t.id, p));
    });
  });
  await Promise.all(jobs);
  return before;
}
/* перед первым перетаскиванием места всех тем записываются: иначе темы без места пересчитываются и прыгают */
function freezeLayout(except) {
  const placed = new Map(), jobs = [];
  for (let s = 1; s <= SEMS; s++) placeTopics(s).forEach((p, id) => placed.set(id, p));
  topicList().forEach((t) => {
    if (t.id === except || savedPos(t)) return;
    const p = placed.get(t.id);
    pendingPos.set(t.id, p);
    jobs.push(updateTopic(t.id, { pos: p }).then((ok) => {
      if (pendingPos.get(t.id) === p) { pendingPos.delete(t.id); if (ok) t.pos = p; }
    }));
  });
  return Promise.all(jobs);
}

/* ---------- запись ---------- */
/* два быстрых нажатия не должны писать в один документ одновременно */
const chains = new Map();
function inTurn(path, fn) {
  const next = (chains.get(path) || Promise.resolve()).catch(() => {}).then(() => withTimeout(fn(), 15000));
  chains.set(path, next);
  next.catch(() => {}).then(() => { if (chains.get(path) === next) chains.delete(path); });
  return next;
}
function ref(path) {
  return {
    get: () => S.db.doc(path).get(),
    set: (v) => inTurn(path, () => S.db.doc(path).set(v)),
    update: (v) => inTurn(path, () => S.db.doc(path).update(v)),
    delete: () => inTurn(path, () => S.db.doc(path).delete())
  };
}
async function createTopic(data) {
  const id = newId(), now = Date.now();
  const sem = Number.isInteger(data.sem) && data.sem >= 1 && data.sem <= SEMS ? data.sem : 1;
  const doc = { section: data.section, course: sem, title: data.title, about: data.about || '', slot: nextSlot(data.section), links: {}, steps: {}, example: false, created: now, updated: now };
  if (data.chapter) doc.chapter = data.chapter;
  /* в разделах с живым созвездием новая тема встаёт по правилу раздела (на время расчёта она «примеряется» к карте) */
  if (data.near || !STYLE[data.section]) doc.pos = freeSpot(data.section, id, data.near, sem);
  else {
    S.topics.set(id, normTopic(id, doc));
    try { doc.pos = placeTopics(sem).get(id); } finally { S.topics.delete(id); }
  }
  const ok = await attempt(async () => {
    await ref('content/' + id).set({ items: {} });
    await ref('topics/' + id).set(doc);
  });
  return ok ? id : null;
}
function updateTopic(id, patch) {
  return attempt(() => ref('topics/' + id).update(Object.assign({ updated: Date.now() }, patch)));
}
/* новое место видно сразу; если сохранить не вышло, тема вернётся туда, где записана */
async function moveTopic(id, pos) {
  const frozen = freezeLayout(id);
  pendingPos.set(id, pos);
  const ok = await updateTopic(id, { pos: pos });
  await frozen;
  if (pendingPos.get(id) === pos) {
    pendingPos.delete(id);
    const t = S.topics.get(id);
    if (ok && t) t.pos = pos;
  }
  return ok;
}
/* map: ключ записи -> новые поля или null, если запись удаляется */
async function putItems(tid, map) {
  const merged = Object.assign({}, S.content.get(tid) || {});
  for (const k in map) merged[k] = map[k] === null ? null : Object.assign({}, merged[k], map[k]);
  if (bytes({ items: merged }) > TOO_BIG) {
    toast('В этой теме накопилось слишком много текста. Заведи ещё одну тему и продолжи в ней.');
    return false;
  }
  return attempt(async () => {
    const doc = ref('content/' + tid);
    if (S.content.has(tid)) { await doc.update({ items: map }); return; }
    const snap = await doc.get();
    if (snap.exists) await doc.update({ items: map }); else await doc.set({ items: map });
  });
}
function patchItem(tid, iid, patch) {
  return putItems(tid, { [iid]: Object.assign({ updated: Date.now() }, patch) });
}
function dropPhotos(ids) {
  if (!S.assets) return;
  ids.forEach((id) => { S.assets.delete(id).catch(() => {}); });
}
async function removeItem(tid, iid) {
  const photos = photoIds(itemOf(tid, iid));
  const ok = await putItems(tid, { [iid]: null });
  if (ok) dropPhotos(photos);
  return ok;
}
async function deleteTopic(id) {
  const photos = itemsOf(id).reduce((a, x) => a.concat(photoIds(x)), []);
  const linked = topicList().filter((t) => t.links[id]);
  const ok = await attempt(async () => {
    for (const t of linked) await ref('topics/' + t.id).update({ links: { [id]: null } });
    await ref('topics/' + id).delete();
    await ref('content/' + id).delete();
  });
  if (ok) dropPhotos(photos);
  return ok;
}
function setLink(a, b, why) {
  return attempt(async () => {
    const B = S.topics.get(b);
    if (B && B.links[a]) await ref('topics/' + b).update({ links: { [a]: null } });
    await ref('topics/' + a).update({ links: { [b]: { why: why } } });
  });
}
function removeLink(a, b) {
  return attempt(async () => {
    const A = S.topics.get(a), B = S.topics.get(b);
    if (A && A.links[b]) await ref('topics/' + a).update({ links: { [b]: null } });
    if (B && B.links[a]) await ref('topics/' + b).update({ links: { [a]: null } });
  });
}

/* ---------- подключение ---------- */
let slowTimer = 0;
const fresh = {};
function connect() {
  /* на GitHub записи отдаёт cloud.js (Supabase), внутри Claude — само окно Claude */
  const host = window.studyCloud || window.claude;
  const use = (name) => (host && host.use ? host.use(name).catch(() => null) : Promise.resolve(null));
  use('db').then((db) => {
    if (!db) { S.status = 'off'; render(); return; }
    S.db = db;
    slowTimer = setTimeout(() => { S.slow = true; render(); }, 10000);
    ['topics', 'content'].forEach(listen);
  });
  use('assets').then((a) => { S.assets = a; if (a) render(); });
  use('downloads').then((d) => { S.downloads = d; });
}
function listen(name) {
  S.db.collection(name).limit(1000).onSnapshot((snap) => {
    if (snap.empty && snap.metadata && snap.metadata.fromCache && !S.got[name]) return;
    const m = new Map();
    snap.docs.forEach((d) => {
      if (goodId(d.id)) m.set(d.id, name === 'topics' ? normTopic(d.id, d.data()) : normItems(d.data()));
    });
    S[name] = m;
    S.got[name] = true;
    if (S.got.topics && S.got.content) S.status = 'ok';
    if (!snap.metadata || snap.metadata.fromCache === false) fresh[name] = true;
    if (fresh.topics && fresh.content) { clearTimeout(slowTimer); S.slow = false; }
    render();
    if (S.status === 'ok') maybeImport();
  }, () => { clearTimeout(slowTimer); S.slow = false; S.status = 'error'; render(); });
}

/* ---------- переходы между экранами ---------- */
function parseHash(raw) {
  let m;
  if (raw === 'map' || raw === 'exam' || raw === 'repeat' || raw === 'ticket' || raw === 'weak' || raw === 'reactions' || raw === 'symbols') return { view: raw, arg: '' };
  if ((m = /^sheet-([A-Za-z0-9]{1,60})$/.exec(raw))) return { view: 'sheet', arg: m[1] };
  if ((m = /^ticket-([A-Za-z0-9]{1,60})$/.exec(raw))) return { view: 'ticket', arg: m[1] };
  if ((m = /^section-(chem|math|phys)$/.exec(raw))) return { view: 'section', arg: m[1] };
  if ((m = /^topic-([A-Za-z0-9]{1,60})$/.exec(raw))) return { view: 'topic', arg: m[1] };
  return { view: 'home', arg: '' };
}
function applyRoute(r) {
  if (r.view === S.route.view && r.arg === S.route.arg && S.renderedKey) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  closeLayers();
  if (r.view === 'repeat' && S.route.view !== 'repeat') Object.assign(S.ui.rep, { on: false, all: false });
  S.route = r;
  S.ui.routeMode = 't';
  S.ui.examTab = 'q';
  S.ui.routeAll = false;
  S.ui.filter = '';
  if (r.view === 'topic') lsSet('last', r.arg);
  render();
}
function go(hash) {
  try { location.hash = hash; } catch (e) { /* адрес не меняется, экран всё равно откроется */ }
  applyRoute(parseHash(hash));
}
function isTyping() {
  const a = document.activeElement;
  if (!a || !$('app').contains(a)) return false;
  return a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox' && a.type !== 'file');
}
/* анимация открытия темы и зачёта: шапка раскрывается, по ней пролетает линия, блоки поднимаются по очереди */
function opening(node) {
  node.classList.add('enter');
  const top = node.querySelector('.hero');
  if (top) top.appendChild(art('<svg class="swoosh" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M-30 262 C70 150 140 300 222 182 S350 70 440 36"/></svg>'));
  setTimeout(() => {
    node.classList.remove('enter');
    const s = node.querySelector('.swoosh');
    if (s) s.remove();
  }, 1600);
}
function render() {
  const r = S.route;
  const wave = r.view === 'map';
  const glass = r.view === 'topic' || r.view === 'exam' || r.view === 'repeat' || r.view === 'ticket';
  const tp = r.view === 'topic' ? S.topics.get(r.arg) : null;
  const sec = r.view === 'section' ? r.arg : tp ? tp.section : r.view === 'exam' && S.ui.exam.sec !== 'all' ? S.ui.exam.sec : '';
  if (sec) document.body.dataset.sec = sec; else delete document.body.dataset.sec;
  document.body.classList.toggle('on-wave', wave);
  document.body.classList.toggle('locked', r.view === 'map' || $('layers').childElementCount > 0);
  $('bg').hidden = true;
  $('map').hidden = r.view !== 'map';
  $('app').hidden = r.view === 'map';
  ['home', 'map', 'exam'].forEach((v) => {
    if (r.view === v) $('nav-' + v).setAttribute('aria-current', 'page');
    else $('nav-' + v).removeAttribute('aria-current');
  });
  if (r.view === 'map') { Stage3D.leave(); S.renderedKey = 'map:'; MapView.update(); return; }
  MapView.leave();
  if (isTyping()) { S.pendingRender = true; return; }
  Stage3D.leave();
  const key = r.view + ':' + r.arg, y = window.scrollY, app = $('app');
  /* при перерисовке того же экрана держимся за запись, которая была наверху экрана:
     блоки вне экрана браузер не рисует и угадывает их высоту, поэтому одна только прокрутка уводит не туда */
  let anchor = null;
  if (S.renderedKey === key) {
    const els = app.querySelectorAll('[data-k], section[id], article[id]');
    for (let i = 0; i < els.length; i++) {
      const rc = els[i].getBoundingClientRect();
      if (rc.bottom > 70 && rc.height) { anchor = { k: els[i].dataset.k || els[i].id, top: rc.top }; break; }
    }
  }
  const oldTrack = app.querySelector('.track'), x = oldTrack ? oldTrack.scrollLeft : 0;
  const node = r.view === 'section' ? viewSection(r.arg)
    : r.view === 'exam' ? viewExam()
    : r.view === 'topic' ? viewTopic(r.arg)
    : r.view === 'repeat' ? viewRepeat()
    : r.view === 'ticket' ? viewTicket(r.arg)
    : r.view === 'weak' ? viewWeak()
    : r.view === 'sheet' ? viewSheet(r.arg)
    : r.view === 'reactions' ? viewReactions()
    : r.view === 'symbols' ? viewSymbols()
    : viewHome();
  app.replaceChildren(node);
  fitWords(app);
  stickBar(node);
  const same = S.renderedKey === key;
  if (!same && glass) opening(node);
  const track = app.querySelector('.track');
  if (track && same) track.scrollLeft = x;
  const ae = anchor && same ? Array.from(app.querySelectorAll('[data-k], section[id], article[id]')).find((el) => (el.dataset.k || el.id) === anchor.k) : null;
  if (ae) window.scrollTo(0, window.scrollY + ae.getBoundingClientRect().top - anchor.top);
  else window.scrollTo(0, same ? y : 0);
  S.renderedKey = key;
}
