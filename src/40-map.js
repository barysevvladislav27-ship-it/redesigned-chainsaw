
/* ---------- карта тем ---------- */
const MapView = (function () {
  const NS = 'http://www.w3.org/2000/svg';
  const NEAR = 0.3;    /* с этого масштаба видны названия тем */
  const HOLD = 450;    /* сколько держать палец на теме, чтобы взять её */
  const NEB = { chem: ['#FF8A0A', '#FF4A12'], math: ['#A98BFF', '#6C46FF'], phys: ['#2ED3B7', '#14907E'] };
  const stage = $('stage'), world = $('world'), svg = $('mapsvg'), nodes = $('mapnodes'), beam = $('beam'), eye = $('eye'), iris = $('iris'), info = $('info');
  const bar = $('movebar'), barText = $('movetext'), undoBtn = $('moveundo'), moveBtn = $('movebtn'), addBtn = $('mapadd'), relayBtn = $('moverelay');
  let view = { x: 0, y: 0, s: 0.3 };
  let pos = new Map();
  let links = [];
  let sel = null, look = null, wanted = null, here = null, touched = false, fitted = false, smoothTimer = 0;
  let exams = [];          /* экзамены на карте: { x, p } */
  let focusX = null, hot = null; /* путь к экзамену: его id и темы, нужные для его вопросов */
  let tipFor = null;       /* открыто пояснение на линии: ключ связи */
  let pointers = new Map(), start = null, dragged = false;
  let back = null; /* куда вернуться после подсказки, открытой на общем плане */
  let is3d = lsGet('map3d') === '1'; /* карта в 3D: башня семестров (см. 42-map3d.js) */
  /* передвижение тем */
  let moving = false;      /* включён режим «Двигать темы» */
  let press = null;        /* палец лежит на теме, но она ещё не взята */
  let carry = null;        /* тема «в руке» */
  let trail = [];          /* откуда двигали: для кнопки отмены */
  let quick = false, quickTimer = 0, noClick = false, stale = false;
  /* плавность: пока карту тянут, двигается только слой целиком, линии перерисовываются после */
  let frame = 0, live = false, settleTimer = 0, eyeTop = null;
  let styled = {};
  /* пока тянут двумя пальцами, размеры подправляются, только когда масштаб ушёл заметно (на четверть) */
  const drift = (was) => !was || (live ? Math.abs(Math.log(view.s / was)) > 0.22 : was !== view.s);
  const eyeY = () => (eyeTop === null || eyeTop === 0 ? (eyeTop = eye.offsetTop) : eyeTop);

  const sv = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };
  const nodeOf = (id) => nodes.querySelector('.node[data-id="' + id + '"],.exnode[data-id="' + id + '"]');
  const sem = () => S.ui.mapSem;
  const semTopics = (k) => topicList(k).filter(inSem(sem()));
  const semExams = (k) => examList(k).filter(inSem(sem()));
  const size = () => ({ w: stage.clientWidth || window.innerWidth, h: stage.clientHeight || window.innerHeight });
  const toWorld = (p) => ({ x: (p.x - view.x) / view.s, y: (p.y - view.y) / view.s });

  /* ---------- границы разделов: волнистые линии ---------- */
  const edgeY = (x) => 24 * Math.sin(x / 190) + 12 * Math.sin(x / 71 + 1.3); /* между химией и низом */
  const edgeX = (y) => 22 * Math.sin(y / 170 + 0.7) + 11 * Math.sin(y / 63);  /* между математикой и физикой */
  const joint = (function () {
    let x = 0, y = 0;
    for (let i = 0; i < 8; i++) { x = edgeX(y); y = edgeY(x); }
    return { x: x, y: y };
  })();
  function sample(from, to, at) {
    const out = [], n = Math.max(1, Math.ceil(Math.abs(to - from) / 36));
    for (let i = 0; i <= n; i++) out.push(at(from + (to - from) * i / n));
    return out;
  }
  const pathOf = (pts) => 'M' + pts.map((p) => Math.round(p[0]) + ' ' + Math.round(p[1])).join(' L');
  function sectionAt(p) {
    const up = p.y - edgeY(p.x);
    if (up < -60) return 'chem';
    if (up < 60 || Math.abs(p.x - edgeX(p.y)) < 60) return null;
    return p.x < edgeX(p.y) ? 'math' : 'phys';
  }

  /* цвет, который тает вдали: у разделов нет внешних краёв */
  function fade(id, color, radius, stops) {
    const g = sv('radialGradient', { id: id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: radius });
    stops.forEach((s) => g.appendChild(sv('stop', { offset: s[0], 'stop-color': color, 'stop-opacity': s[1] })));
    return g;
  }
  /* туманность раздела: несколько мягких облаков вокруг его тем (рисуются на холсте неба) */
  let nebulae = [];
  function drawGround() {
    nebulae = [];
    SEC_IDS.forEach((k) => {
      const pts = semTopics(k).map((t) => pos.get(t.id)).concat(semExams(k).map((x) => pos.get(x.id)), [CLUSTER[k]]);
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      let r = 900;
      pts.forEach((p) => { r = Math.max(r, Math.hypot(p.x - cx, p.y - cy) + 650); });
      [[0, 0, 1, 1, 0, 0.5], [0.32, -0.22, 0.62, 0.52, 1, 0.42], [-0.3, 0.26, 0.55, 0.48, 0, 0.36], [0.05, 0.05, 0.3, 0.26, 1, 0.3]].forEach((q) => {
        nebulae.push({ x: cx + q[0] * r, y: cy + q[1] * r, rx: r * q[2] * 1.15, ry: r * q[3] * 0.9, c: NEB[k][q[4]], a: q[5] });
      });
    });
  }

  /* ---------- связи и темы ---------- */
  const endOf = (id) => ({ x: pos.get(id).x, y: pos.get(id).y, sec: S.topics.get(id).section });
  function linkPath(A, B) {
    if (A.sec === B.sec) return 'M' + A.x + ' ' + A.y + ' L' + B.x + ' ' + B.y;
    if (A.sec !== 'chem' && B.sec !== 'chem') {
      const bend = -Math.min(260, 60 + Math.abs(B.x - A.x) * 0.12);
      return 'M' + A.x + ' ' + A.y + ' C' + (A.x + (B.x - A.x) * 0.3) + ' ' + (A.y + bend) + ' ' + (A.x + (B.x - A.x) * 0.7) + ' ' + (B.y + bend) + ' ' + B.x + ' ' + B.y;
    }
    const k = (B.y - A.y) * 0.55;
    return 'M' + A.x + ' ' + A.y + ' C' + A.x + ' ' + (A.y + k) + ' ' + B.x + ' ' + (B.y - k) + ' ' + B.x + ' ' + B.y;
  }
  function drawLinks() {
    const inner = [], cross = [];
    links.forEach((l) => (S.topics.get(l.a).section === S.topics.get(l.b).section ? inner : cross).push(l));
    const put = (l, attrs) => {
      const p = sv('path', Object.assign({ d: linkPath(endOf(l.a), endOf(l.b)), fill: 'none', 'stroke-linecap': 'round' }, attrs));
      p.dataset.a = l.a; p.dataset.b = l.b;
      svg.appendChild(p);
    };
    /* в кольцах: связь внутри главы (группы) яркая, между разными — бледная, чтобы кольца читались */
    const grp = new Map();
    Object.keys(STYLE).filter((sec) => STYLE[sec] === 'islands').forEach((sec) => chaptersOf(sec, sem()).forEach((c, k) => c.topics.forEach((t) => grp.set(t.id, sec + k))));
    inner.forEach((l) => put(l, { stroke: SEC[S.topics.get(l.a).section].color, 'stroke-opacity': grp.has(l.a) && grp.get(l.a) !== grp.get(l.b) ? 0.2 : 0.5, 'data-w': 1.6 }));
    cross.forEach((l) => put(l, { stroke: '#FFE7A0', 'stroke-opacity': 0.42, 'data-w': 1.4, 'data-dash': '5 7' }));
    /* дорожка лекций: внутри главы темы соединены тонким пунктиром по порядку (где нет обычной связи) */
    const has = new Set(links.map((l) => l.a + '|' + l.b).concat(links.map((l) => l.b + '|' + l.a)));
    Object.keys(STYLE).filter((sec) => STYLE[sec] === 'islands').forEach((sec) => chaptersOf(sec, sem()).forEach((c) => {
      const ids = c.topics.map((t) => t.id).filter((id) => pos.has(id));
      for (let i = 1; i < ids.length; i++) {
        if (has.has(ids[i - 1] + '|' + ids[i])) continue;
        put({ a: ids[i - 1], b: ids[i] }, { stroke: SEC[sec].color, 'stroke-opacity': 0.32, 'data-w': 1.1, 'data-dash': '1 9', class: 'trailpath' });
      }
    }));
  }
  /* середина связи: там стоит кнопка с пояснением «почему связаны» */
  function linkMid(A, B) {
    const d = linkPath(A, B), n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    if (n.length === 4) return { x: (n[0] + n[2]) / 2, y: (n[1] + n[3]) / 2 };
    return { x: (n[0] + 3 * n[2] + 3 * n[4] + n[6]) / 8, y: (n[1] + 3 * n[3] + 3 * n[5] + n[7]) / 8 };
  }
  const linkKey = (l) => l.a + '|' + l.b;
  function drawWhy() {
    nodes.querySelectorAll('.why,.whytip').forEach((n) => n.remove());
    links.forEach((l) => {
      if (!l.why) return;
      const m = linkMid(endOf(l.a), endOf(l.b)), k = linkKey(l);
      const b = h('button', { class: 'why' + (hot && !(hot.has(l.a) && hot.has(l.b)) ? ' dim' : ''), 'aria-label': 'Почему связаны: ' + S.topics.get(l.a).title + ' и ' + S.topics.get(l.b).title, 'aria-expanded': String(tipFor === k), style: 'left:' + m.x + 'px;top:' + m.y + 'px',
        onclick: () => { if (dragged || noClick || moving) return; tipFor = tipFor === k ? null : k; drawWhy(); } });
      b.dataset.a = l.a; b.dataset.b = l.b;
      nodes.appendChild(b);
      if (tipFor === k) {
        const sx = view.x + m.x * view.s, w = size().w;
        nodes.appendChild(h('div', { class: 'whytip' + (sx > w * 0.62 ? ' r' : sx < w * 0.38 ? ' l' : ''), role: 'status', style: 'left:' + m.x + 'px;top:' + m.y + 'px' },
          h('b', null, S.topics.get(l.a).title + ' ↔ ' + S.topics.get(l.b).title), h('span', null, l.why)));
      }
    });
  }
  function moveWhy(id) {
    nodes.querySelectorAll('.why[data-a="' + id + '"],.why[data-b="' + id + '"]').forEach((b) => {
      const m = linkMid(endOf(b.dataset.a), endOf(b.dataset.b));
      b.style.left = m.x + 'px'; b.style.top = m.y + 'px';
    });
    nodes.querySelectorAll('.whytip').forEach((n) => n.remove());
    tipFor = null;
  }
  /* перерисовка при изменении тем и связей */
  function draw() {
    pos = placeTopics(sem());
    semExams().forEach((x) => pos.set(x.id, savedPos(x) ? clampPos(x.section, savedPos(x)) : examPos(x)));
    const all = allLinks().filter((l) => S.topics.get(l.a).kind !== 'exam' && S.topics.get(l.b).kind !== 'exam');
    links = all.filter((l) => pos.has(l.a) && pos.has(l.b));
    portals = [];
    all.forEach((l) => {
      const a = pos.has(l.a), b = pos.has(l.b);
      if (a !== b) portals.push({ from: a ? l.a : l.b, to: a ? l.b : l.a });
    });
    styled = {};
    svg.replaceChildren();
    drawGround();
    drawLinks();
    nodes.replaceChildren();
    SEC_IDS.forEach((sec) => {
      const at = TITLE_AT[sec];
      const title = h('button', { class: 'ztitle', style: '--c:' + SEC[sec].color + ';--tilt:' + (sec === 'phys' ? '1.5deg' : '-1.6deg') + ';left:' + at.x + 'px;top:' + at.y + 'px', onclick: () => { if (!dragged) toZone(sec, true); } }, SEC[sec].name);
      title.dataset.sec = sec;
      nodes.appendChild(title);
      if (!semTopics(sec).length && !semExams(sec).length) nodes.appendChild(h('span', { class: 'zempty', style: 'left:' + homeOf(sec).x + 'px;top:' + homeOf(sec).y + 'px' }, ready() ? 'пока пусто' : 'загружаю…'));
    });
    const gc = glowCtx(), exQ = gc.exQ, near = gc.near;
    topicList().filter(inSem(sem())).forEach((t) => {
      const p = pos.get(t.id);
      const g = glowOf(t, exQ, near);
      const b = h('button', { class: 'node' + (g >= 0.8 ? ' lit' : '') + (dueIn(t, exQ, near) ? ' due' : ''), 'aria-label': SEC[t.section].name + ': ' + t.title, style: 'left:' + p.x + 'px;top:' + p.y + 'px;--c:' + SEC[t.section].color + ';--g:' + g, onclick: () => { if (!dragged && !noClick && !moving) pick(t.id); } }, h('i'), h('span', null, t.title));
      b.dataset.id = t.id;
      nodes.appendChild(b);
    });
    /* подписи в серединах колец: «Глава V» (полное название — когда карта приближена), у химии — название группы */
    Object.keys(STYLE).filter((sec) => STYLE[sec] === 'islands').forEach((sec) => {
      const chs = chaptersOf(sec, sem());
      chs.forEach((c, k) => {
        if (!c.ch) return;
        const ps = c.topics.map((t) => pos.get(t.id)).filter(Boolean);
        if (!ps.length) return;
        /* середина кольца: среднее мест его тем (если темы двигали руками, подпись идёт за ними); над одной-двумя темами — чуть выше */
        const p = { x: ps.reduce((a, q) => a + q.x, 0) / ps.length, y: ps.reduce((a, q) => a + q.y, 0) / ps.length - (ps.length < 3 ? 90 : 0) };
        const m = /^(Глава\s+[IVXL]+)\.?\s*(.*)$/i.exec(c.ch);
        nodes.appendChild(h('span', { class: 'chlabel', 'aria-hidden': 'true', style: 'left:' + Math.round(p.x) + 'px;top:' + Math.round(p.y) + 'px;--c:' + SEC[sec].color },
          m ? m[1] : c.ch, m && m[2] ? h('small', null, m[2]) : null));
      });
    });
    /* экзамен: яркая плашка над разделом, открывается сразу */
    exams = semExams().map((x) => ({ x: x, p: pos.get(x.id) }));
    exams.forEach((e) => {
      const c = examStats(e.x);
      nodes.appendChild(h('button', { class: 'exnode', 'data-id': e.x.id, style: 'left:' + e.p.x + 'px;top:' + e.p.y + 'px', 'aria-label': e.x.title + '. Открыть экзамен',
        onclick: () => { if (!dragged && !noClick && !moving) focusExam(e.x.id); } },
        h('i', { 'aria-hidden': 'true' }), h('b', null, exWord(e.x, true)), c.q ? h('small', null, 'в конспектах ' + c.full + ' из ' + c.q) : null));
    });
    drawWhy();
    drawPortals();
    if (focusX && !pos.has(focusX)) focusX = null;
    if (is3d) Map3D.setData(scene3d());
    hot = focusX ? hotOf(focusX) : null;
    semUi();
  }
  /* сколько определений темы пора повторить */
  function dueDefs(t, near) {
    const nd = near.get(t.id);
    return itemsOf(t.id, 'def').filter((d) => repState(d, nd) === 'due').length;
  }
  function dueIn(t, exQ, near) {
    return dueDefs(t, near) + (exQ.get(t.id) || { due: 0 }).due > 0;
  }
  /* яркость звезды: сколько выучено определений и вопросов (своих и экзаменационных) по теме;
     то, что пора повторить, светит чуть слабее (считается за 0.7), но звезда не гаснет */
  function glowOf(t, exQ, near) {
    const st = stats(t.id), e = exQ.get(t.id) || { n: 0, got: 0, due: 0 };
    const all = st.def + st.question + e.n, got = st.defLearned + st.qLearned + e.got - 0.3 * (dueDefs(t, near) + e.due);
    if (all) return Math.round(Math.max(0, got) / all * 100) / 100;
    return Math.round(STEPS.filter((x) => t.steps[x.key] === true).length / STEPS.length * 50) / 100;
  }
  /* вопросы экзаменов по каждой теме: сколько всего, сколько выучено и скольким пора на повтор */
  function glowCtx() {
    const exQ = new Map(), near = nearExams();
    examList().forEach((x) => examQs(x).forEach((q) => (Array.isArray(q.topics) ? q.topics : []).forEach((id) => {
      const c = exQ.get(id) || { n: 0, got: 0, due: 0 };
      c.n++; if (q.learned === true) c.got++;
      if (repState(q, near.get(x.id)) === 'due') c.due++;
      exQ.set(id, c);
    })));
    return { exQ: exQ, near: near };
  }
  /* всё, что нужно башне в 3D: темы, экзамены, связи и главы каждого семестра (места те же, что на плоской карте) */
  function scene3d() {
    const gc = glowCtx(), layers = [];
    for (let n = 1; n <= SEMS; n++) {
      const p = placeTopics(n), xs = examList().filter(inSem(n));
      xs.forEach((x) => p.set(x.id, savedPos(x) ? clampPos(x.section, savedPos(x)) : examPos(x)));
      const ts = topicList().filter(inSem(n)).filter((t) => p.has(t.id));
      const ls = allLinks().filter((l) => S.topics.get(l.a).kind !== 'exam' && S.topics.get(l.b).kind !== 'exam' && p.has(l.a) && p.has(l.b))
        .map((l) => ({ a: l.a, b: l.b, why: l.why || '' }));
      const has = new Set(ls.map((l) => l.a + '|' + l.b).concat(ls.map((l) => l.b + '|' + l.a)));
      const chapters = [];
      Object.keys(STYLE).filter((sec) => STYLE[sec] === 'islands').forEach((sec) => chaptersOf(sec, n).forEach((c) => {
        const ids = c.topics.map((t) => t.id).filter((id) => p.has(id));
        for (let i = 1; i < ids.length; i++) if (!has.has(ids[i - 1] + '|' + ids[i])) ls.push({ a: ids[i - 1], b: ids[i], why: '', trail: true });
        if (!c.ch || !ids.length) return;
        const ps = ids.map((id) => p.get(id)), m = /^(Глава\s+[IVXL]+)\.?\s*(.*)$/i.exec(c.ch);
        chapters.push({ x: Math.round(ps.reduce((a, q) => a + q.x, 0) / ps.length), y: Math.round(ps.reduce((a, q) => a + q.y, 0) / ps.length - (ps.length < 3 ? 90 : 0)), name: m ? m[1] : c.ch, sub: m && m[2] ? m[2] : '', color: SEC[sec].color });
      }));
      layers.push({
        n: n,
        topics: ts.map((t) => { const q = p.get(t.id); return { id: t.id, x: q.x, y: q.y, sec: t.section, title: t.title, g: glowOf(t, gc.exQ, gc.near), due: dueIn(t, gc.exQ, gc.near) }; }),
        exams: xs.map((x) => {
          const q = p.get(x.id), c = examStats(x), hotIds = [];
          examQs(x).forEach((qq) => (Array.isArray(qq.topics) ? qq.topics : []).forEach((id) => { if (p.has(id) && hotIds.indexOf(id) < 0 && S.topics.get(id).kind !== 'exam') hotIds.push(id); }));
          return { id: x.id, x: q.x, y: q.y, sec: x.section, title: x.title, word: exWord(x, true), small: c.q ? 'в конспектах ' + c.full + ' из ' + c.q : '', hot: hotIds };
        }),
        links: ls, chapters: chapters
      });
    }
    return { sem: sem(), layers: layers };
  }
  function hotOf(xid) {
    const x = S.topics.get(xid), set = new Set();
    if (!x) return null;
    examQs(x).forEach((q) => (Array.isArray(q.topics) ? q.topics : []).forEach((id) => { if (pos.has(id)) set.add(id); }));
    return set;
  }
  function focusExam(xid) {
    if (focusX === xid) { go('topic-' + xid); return; }
    focusX = xid; hot = hotOf(xid); sel = null; tipFor = null;
    styled.sel = undefined; styled.nodeSel = undefined;
    nodes.querySelectorAll('.whytip').forEach((n) => n.remove());
    drawInfo();
    const pts = [pos.get(xid)].concat(Array.from(hot).map((id) => pos.get(id)));
    if (!back) back = view;
    const v = fitView(info.offsetHeight + 98, pts);
    setView(v.x, v.y, v.s, true);
  }
  function unfocus() {
    focusX = null; hot = null; styled.sel = undefined; styled.nodeSel = undefined;
  }

  /* связь с темой другого семестра: маленькая галактика рядом с темой */
  let portals = [];
  function portalAt(p, i, n) {
    const t = S.topics.get(p.from), c = homeOf(t.section), at = pos.get(p.from);
    let vx = at.x - c.x, vy = at.y - c.y;
    const l = Math.hypot(vx, vy) || 1;
    vx /= l; vy /= l;
    if (l < 2) { vx = 0.7; vy = -0.7; }
    const a = (i - (n - 1) / 2) * 0.6, cs = Math.cos(a), sn = Math.sin(a);
    return { x: Math.round(at.x + (vx * cs - vy * sn) * 175), y: Math.round(at.y + (vx * sn + vy * cs) * 175) };
  }
  function drawPortals() {
    nodes.querySelectorAll('.portal').forEach((n) => n.remove());
    svg.querySelectorAll('[data-portal]').forEach((n) => n.remove());
    const by = new Map();
    portals.forEach((p) => { if (!by.has(p.from)) by.set(p.from, []); by.get(p.from).push(p); });
    by.forEach((list) => list.forEach((p, i) => {
      const o = S.topics.get(p.to), q = portalAt(p, i, list.length), at = pos.get(p.from);
      const line = sv('path', { d: 'M' + at.x + ' ' + at.y + ' L' + q.x + ' ' + q.y, fill: 'none', stroke: '#FFE7A0', 'stroke-opacity': 0.35, 'data-w': 1.2, 'data-dash': '3 6', 'data-portal': p.from });
      svg.appendChild(line);
      const b = h('button', { class: 'portal', 'data-from': p.from, 'aria-label': 'Связано: ' + o.title + ' (' + semName(o.sem) + ')', style: 'left:' + q.x + 'px;top:' + q.y + 'px', onclick: () => { if (!dragged && !noClick && !moving) jumpSem(o.sem, o.id); } });
      b.dataset.i = i; b.dataset.n = list.length; b.dataset.to = p.to;
      nodes.appendChild(b);
    }));
  }
  function movePortals(id) {
    const list = portals.filter((p) => p.from === id);
    nodes.querySelectorAll('.portal[data-from="' + id + '"]').forEach((b) => {
      const p = list.find((x) => x.to === b.dataset.to);
      if (!p) return;
      const q = portalAt(p, Number(b.dataset.i), Number(b.dataset.n)), at = pos.get(id);
      b.style.left = q.x + 'px'; b.style.top = q.y + 'px';
      svg.querySelectorAll('[data-portal="' + id + '"]').forEach((l, k) => { if (k === Number(b.dataset.i)) l.setAttribute('d', 'M' + at.x + ' ' + at.y + ' L' + q.x + ' ' + q.y); });
    });
  }

  /* ---------- семестры: переключатель, прыжок, все курсы ---------- */
  const semLabel = $('semname'), warp = $('warp');
  function semUi() {
    const n = sem();
    semLabel.querySelector('b').textContent = semName(n);
    $('semprev').disabled = n <= 1;
    $('semnext').disabled = n >= SEMS;
  }
  let jumping = false;
  function jumpSem(n, target) {
    n = Math.min(SEMS, Math.max(1, n));
    if (jumping || (n === sem() && !target)) return;
    const swap = () => {
      S.ui.mapSem = n; lsSet('mapSem', String(n));
      sel = null; look = null; back = null; touched = false; fitted = false; focusX = null; tipFor = null;
      draw(); semUi(); drawInfo();
      const v = fitView(); setView(v.x, v.y, v.s, false);
      if (target && pos.has(target)) pick(target);
    };
    if (n === sem()) { swap(); return; }
    /* в 3D вместо прыжка камера плавно едет на другой этаж башни */
    if (is3d) {
      S.ui.mapSem = n; lsSet('mapSem', String(n));
      sel = null; look = null; back = null; touched = false; fitted = false; focusX = null; hot = null; tipFor = null;
      draw(); semUi(); drawInfo(); Map3D.toSem(n);
      const v = fitView(); setView(v.x, v.y, v.s, false);
      if (target && pos.has(target)) { api3d.pick(target); Map3D.focusOn(target); }
      return;
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return; }
    jumping = true;
    $('warpname').textContent = semName(n);
    warp.hidden = false;
    warp.classList.remove('go'); void warp.offsetWidth; warp.classList.add('go');
    setTimeout(swap, 380);
    setTimeout(() => { warp.hidden = true; warp.classList.remove('go'); jumping = false; }, 1000);
  }
  (function buildWarp() {
    let seed = 17;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const box = $('warpstreaks');
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 360, r1 = 20 + rnd() * 120, len = 60 + rnd() * 280;
      const c = rnd() < 0.5 ? '255,190,110' : rnd() < 0.5 ? '200,180,255' : '255,250,240';
      const sp = document.createElement('span');
      sp.style.cssText = 'transform:rotate(' + a.toFixed(1) + 'deg) translateX(' + r1.toFixed(0) + 'px);width:' + len.toFixed(0) + 'px;background:linear-gradient(90deg,rgba(' + c + ',0),rgba(' + c + ',' + (0.4 + rnd() * 0.5).toFixed(2) + '));animation-delay:' + (rnd() * 0.12).toFixed(2) + 's';
      box.appendChild(sp);
    }
  })();
  const COURSE_AT = [[22, 89], [57, 85], [80, 68], [51, 57], [23, 45], [44, 31], [76, 23], [54, 6]];
  let pickedSem = 0;
  function openCourses() {
    const box = $('courses');
    pickedSem = sem();
    box.hidden = false;
    drawCourses();
  }
  function drawCourses() {
    const box = $('cbox'), lastUsed = Math.max(sem(), ...topicList().map((t) => t.sem));
    box.replaceChildren();
    const line = document.createElementNS(NS, 'svg');
    line.setAttribute('viewBox', '0 0 100 100'); line.setAttribute('preserveAspectRatio', 'none'); line.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < SEMS - 1; i++) {
      const a = COURSE_AT[i], b = COURSE_AT[i + 1], done = i + 1 < lastUsed;
      line.appendChild(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: done ? '#FFD23B' : 'rgba(255,226,170,.5)', 'stroke-width': done ? 3 : 2, 'stroke-dasharray': done ? 'none' : '5 7', 'vector-effect': 'non-scaling-stroke' }));
    }
    box.appendChild(line);
    for (let c = 1; c <= 4; c++) {
      const a = COURSE_AT[(c - 1) * 2], b = COURSE_AT[(c - 1) * 2 + 1];
      box.appendChild(h('span', { class: 'clabel', style: 'left:' + ((a[0] + b[0]) / 2) + '%;top:' + (Math.min(a[1], b[1]) - 9) + '%' }, c + ' КУРС'));
    }
    for (let n = 1; n <= SEMS; n++) {
      const at = COURSE_AT[n - 1], cnt = topicList().filter(inSem(n)).length;
      const cls = 'cstop' + (n === sem() ? ' here' : '') + (n === pickedSem ? ' picked' : '') + (cnt ? ' used' : '');
      box.appendChild(h('button', { class: cls, style: 'left:' + at[0] + '%;top:' + at[1] + '%', 'aria-label': semName(n) + (cnt ? ', тем: ' + cnt : ', пока пусто'), 'aria-pressed': String(n === pickedSem), onclick: () => { pickedSem = n; drawCourses(); } },
        h('i', { 'aria-hidden': 'true' }, SEC_IDS.map((k) => topicList(k).some(inSem(n)) ? h('em', { style: 'background:' + SEC[k].color }) : null)),
        h('span', null, n + ' сем.')));
    }
    const n = pickedSem, by = SEC_IDS.map((k) => SEC[k].name + ' ' + (topicList(k).filter(inSem(n)).length ? topicsWord(topicList(k).filter(inSem(n)).length) : 'пока пусто'));
    $('ccard').replaceChildren(
      h('em', null, n === sem() ? 'СЕЙЧАС НА КАРТЕ' : 'ВЫБРАН'),
      h('h2', null, semName(n)),
      h('p', null, by.join(' · ')),
      h('button', { class: 'btn yellow small', onclick: () => { $('courses').hidden = true; jumpSem(n); } }, n === sem() ? 'Вернуться к карте' : 'Прыгнуть сюда'));
  }
  $('semprev').addEventListener('click', () => jumpSem(sem() - 1));
  $('semnext').addEventListener('click', () => jumpSem(sem() + 1));
  /* в 3D «Все курсы» — башня сбоку, в 2D — экран с путём через галактику */
  semLabel.addEventListener('click', () => {
    if (!is3d) { openCourses(); return; }
    const all = Map3D.toggleAll();
    semLabel.querySelector('small').textContent = all ? 'мой этаж' : 'все курсы';
  });
  $('cback').addEventListener('click', () => { $('courses').hidden = true; });

  /* ---------- положение и масштаб ---------- */
  function boxOf(points) {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    return { l: Math.min.apply(null, xs), r: Math.max.apply(null, xs), t: Math.min.apply(null, ys), b: Math.max.apply(null, ys) };
  }
  /* общий план: названия разделов и все темы */
  function fitView(under, only) {
    const sz = size(), top = 240, bottom = under || 142;
    const availH = Math.max(160, sz.h - top - bottom), availW = Math.max(200, sz.w - 20);
    if (only) { /* только эти точки: путь к экзамену */
      const q = boxOf(only), c2 = { l: q.l - 170, r: q.r + 170, t: q.t - 150, b: q.b + 130 };
      const s2 = Math.min(0.75, Math.max(NEAR, Math.min(availW / (c2.r - c2.l), availH / (c2.b - c2.t))));
      return { s: s2, x: sz.w / 2 - (c2.l + c2.r) / 2 * s2, y: top + availH / 2 - (c2.t + c2.b) / 2 * s2 };
    }
    const c = { l: -2050, r: 2050, t: TITLE_AT.chem.y - 150, b: TITLE_AT.math.y + 150 };
    pos.forEach((p) => { c.l = Math.min(c.l, p.x - 150); c.r = Math.max(c.r, p.x + 150); c.t = Math.min(c.t, p.y - 110); c.b = Math.max(c.b, p.y + 110); });
    exams.forEach((e) => { c.t = Math.min(c.t, e.p.y - 150); c.b = Math.max(c.b, e.p.y + 150); });
    const s = Math.min(1, availW / (c.r - c.l), availH / (c.b - c.t));
    return { s: s, x: sz.w / 2 - (c.l + c.r) / 2 * s, y: top + availH / 2 - (c.t + c.b) / 2 * s };
  }
  const clamp = (s) => Math.min(1.6, Math.max(Math.min(0.14, fitView().s * 0.8), s));
  /* плавный переход двигает карту по кадрам, как палец, а не CSS-анимацией:
     анимация всей карты заставляла Safari на телефоне собирать её в одну огромную картинку, и страница перезагружалась */
  let glideRaf = 0;
  function setView(x, y, s, smooth, later) {
    if (!isFinite(x) || !isFinite(y) || !isFinite(s) || s <= 0) return;
    if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; endLive(0); }
    clearTimeout(smoothTimer);
    world.classList.remove('smooth');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (smooth && !reduce && (Math.abs(x - view.x) + Math.abs(y - view.y) > 2 || Math.abs(s / view.s - 1) > 0.01)) { glide({ x: x, y: y, s: s }); return; }
    view = { x: x, y: y, s: s };
    /* движения пальца собираются в один кадр экрана */
    if (later) { if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); }
    else paint();
  }
  function glide(to) {
    const sz = size(), cx = sz.w / 2, cy = sz.h / 2, from = view, t0 = performance.now(), D = 480;
    const a = { x: (cx - from.x) / from.s, y: (cy - from.y) / from.s }, b = { x: (cx - to.x) / to.s, y: (cy - to.y) / to.s };
    startLive();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const sc = from.s * Math.pow(to.s / from.s, e), px = a.x + (b.x - a.x) * e, py = a.y + (b.y - a.y) * e;
      view = k < 1 ? { x: cx - px * sc, y: cy - py * sc, s: sc } : { x: to.x, y: to.y, s: to.s };
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      paint();
      if (k < 1) glideRaf = requestAnimationFrame(step);
      else { glideRaf = 0; endLive(0); }
    };
    glideRaf = requestAnimationFrame(step);
  }
  function startLive() {
    clearTimeout(settleTimer);
    if (live) return;
    live = true;
    world.classList.add('live');
    document.body.classList.add('panning');
  }
  function endLive(delay) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (!live) return;
      live = false;
      world.classList.remove('live');
      document.body.classList.remove('panning');
      paint();
    }, delay || 0);
  }
  function zoomAt(f, px, py, smooth, later) {
    back = null;
    const s = clamp(view.s * f);
    touched = true;
    setView(px - (px - view.x) * s / view.s, py - (py - view.y) * s / view.s, s, smooth, later);
  }
  function toZone(sec, smooth) {
    const list = semTopics(sec).map((t) => pos.get(t.id));
    const box = boxOf(list.length ? list : [HOME[sec]]);
    const sz = size();
    const s = Math.max(0.3, Math.min(0.8, (sz.w - 40) / (box.r - box.l + 300), (sz.h - 330) / (box.b - box.t + 240)));
    sel = null; look = null; back = null; touched = true;
    setView(sz.w / 2 - (box.l + box.r) / 2 * s, sz.h * 0.55 - (box.t + box.b) / 2 * s, s, smooth);
    drawInfo();
  }
  /* «На карте» со страницы темы: тот же семестр, тема крупно посередине и выбрана; у экзамена — его путь */
  function toTopic(id) {
    const t = S.topics.get(id), p = pos.get(id);
    if (!t || !p) { toZone(t ? t.section : 'chem', false); return; }
    if (t.kind === 'exam') { focusX = null; hot = null; back = null; focusExam(id); return; }
    const sz = size(), s = Math.max(NEAR, 0.75);
    focusX = null; hot = null; back = null; touched = true;
    setView(sz.w / 2 - p.x * s, sz.h * 0.45 - p.y * s, s, false);
    pick(id);
  }
  function pick(id) {
    const p = pos.get(id);
    if (!p) return;
    sel = id; look = null; touched = true; quick = false;
    if (tipFor) { tipFor = null; drawWhy(); }
    const sz = size();
    const px = view.x + p.x * view.s, py = view.y + p.y * view.s;
    drawInfo();
    const low = sz.h - 86 - info.offsetHeight - 40;
    /* на общем плане плавно приближаемся к теме, она встаёт над карточкой (крестик вернёт общий план) */
    if (view.s < NEAR && !focusX) {
      if (!back) back = view;
      const s2 = 0.5, ty = Math.max(244, Math.min(low, (226 + low) / 2));
      setView(sz.w / 2 - p.x * s2, ty - p.y * s2, s2, true);
      return;
    }
    if (py > low || py < 226 || px < 48 || px > sz.w - 48) {
      const nx = Math.min(sz.w - 70, Math.max(70, px)), ny = Math.max(244, Math.min(low, (226 + low) / 2));
      setView(view.x + nx - px, view.y + ny - py, view.s, true);
    } else paint();
  }

  /* небо: один холст размером с экран — звёзды двумя слоями (медленнее карты, поэтому далёкие) и туманности */
  const STAR_T = 512;
  const skyCv = document.createElement('canvas');
  skyCv.className = 'skycv';
  skyCv.setAttribute('aria-hidden', 'true');
  $('map').insertBefore(skyCv, stage);
  const skyG = skyCv.getContext('2d');
  const tiles = [[0.035, 170, 11, 0.55], [0.09, 70, 29, 0.95]].map((q) => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = STAR_T;
      const g = c.getContext('2d');
      let seed = q[2];
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < q[1]; i++) {
        const x = rnd() * STAR_T, y = rnd() * STAR_T, big = rnd() < 0.08, r = big ? 1.5 : rnd() < 0.5 ? 0.9 : 0.6;
        g.fillStyle = (rnd() < 0.35 ? 'rgba(255,196,140,' : 'rgba(255,246,232,') + (q[3] * (0.4 + rnd() * 0.6)).toFixed(2) + ')';
        if (big) { g.shadowColor = 'rgba(255,220,170,.9)'; g.shadowBlur = 5; } else g.shadowBlur = 0;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      return { k: q[0], pat: skyG ? skyG.createPattern(c, 'repeat') : null };
    } catch (e) { return { k: q[0], pat: null }; }
  });
  let skyW = 0, skyH = 0, skyR = 1;
  function sky() {
    if (!skyG) return;
    const sz = size(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (sz.w !== skyW || sz.h !== skyH || dpr !== skyR) {
      skyW = sz.w; skyH = sz.h; skyR = dpr;
      skyCv.width = Math.round(sz.w * dpr); skyCv.height = Math.round(sz.h * dpr);
    }
    const g = skyG, s = view.s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#060302';
    g.fillRect(0, 0, sz.w, sz.h);
    nebulae.forEach((n) => {
      const x = view.x + n.x * s, y = view.y + n.y * s, rx = n.rx * s, ry = n.ry * s;
      if (x + rx < 0 || x - rx > sz.w || y + ry < 0 || y - ry > sz.h) return;
      g.save();
      g.translate(x, y); g.scale(rx, ry);
      const st = [[0, n.a], [0.45, n.a * 0.45], [1, 0]];
      const gr2 = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      st.forEach((q) => gr2.addColorStop(q[0], hexA(n.c, q[1])));
      g.fillStyle = gr2;
      g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
      g.restore();
    });
    tiles.forEach((l) => {
      if (!l.pat) return;
      const ox = ((view.x * l.k) % STAR_T + STAR_T) % STAR_T, oy = ((view.y * l.k) % STAR_T + STAR_T) % STAR_T;
      g.save();
      g.translate(ox - STAR_T, oy - STAR_T);
      g.fillStyle = l.pat;
      g.fillRect(0, 0, sz.w + STAR_T, sz.h + STAR_T);
      g.restore();
    });
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /* всё, что зависит от масштаба и выбора */
  function paint() {
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    const s = view.s, sz = size();
    world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + s + ')';
    sky();
    const near = s >= NEAR;
    world.classList.toggle('labels', near || (moving && s >= 0.28));
    world.classList.toggle('moving', moving);
    /* издали мерцание и пульсация не видны, а на телефоне каждая такая звезда держит в памяти огромную картинку */
    world.classList.toggle('far', s < NEAR);
    /* размеры тем и подписей зависят только от масштаба: при сдвиге не трогаем,
       а пока меняют масштаб двумя пальцами, подправляем их реже (см. drift) */
    if (drift(styled.vars)) {
      styled.vars = s;
      const set = (k, v) => world.style.setProperty(k, v + 'px');
      set('--dot', Math.max(22, 10 / s));
      set('--hit', Math.max(44, 40 / s));
      set('--lab', near ? Math.max(20, 11.5 / s) : 13 / s);
      set('--gap', near ? 4 : 4 / s);
      set('--r1', 3 / s);
      set('--r2', 5 / s);
      set('--title', Math.min(150, Math.max(26, 14 / s)));
    }
    here = near ? sectionAt(toWorld({ x: sz.w / 2, y: sz.h * 0.55 })) : null;

    /* толщина линий: перерисовка всей большой картинки, поэтому только когда карту отпустили */
    if (drift(styled.lines) || styled.sel !== sel) {
      styled.lines = s; styled.sel = sel;
      svg.querySelectorAll('[data-w]').forEach((p) => {
        p.style.strokeWidth = (Number(p.getAttribute('data-w')) / s) + 'px';
        const dash = p.getAttribute('data-dash');
        if (dash) p.style.strokeDasharray = dash.split(' ').map((n) => n / s).join(' ');
        if (!p.dataset.a) return;
        if (hot) p.style.opacity = hot.has(p.dataset.a) && hot.has(p.dataset.b) ? (sel && p.dataset.a !== sel && p.dataset.b !== sel ? 0.55 : 1) : 0.07;
        else p.style.opacity = !sel || p.dataset.a === sel || p.dataset.b === sel ? 1 : 0.2;
      });
    }
    if (styled.here !== here || drift(styled.band)) {
      styled.here = here; styled.band = s;
      svg.querySelectorAll('[data-band]').forEach((p) => {
        const on = here === p.getAttribute('data-band');
        p.style.strokeWidth = ((on ? 10 : 4) / s) + 'px';
        p.style.strokeDasharray = on ? 'none' : (3 / s) + ' ' + (9 / s);
        p.style.strokeLinecap = 'round';
        p.style.opacity = on ? 1 : 0.85;
      });
    }
    const top = eyeY() + 164;
    nodes.querySelectorAll('.ztitle').forEach((n) => {
      const at = TITLE_AT[n.dataset.sec], tx = view.x + at.x * s, ty = view.y + at.y * s;
      n.classList.toggle('here', n.dataset.sec === here);
      /* название, заехавшее под глаз и подпись, прячется, чтобы не наслаиваться */
      const half = Math.max(26, 14 / s) * s * 0.95;
      const v = ty > -60 && ty - half < top && Math.abs(tx - sz.w / 2) < 190 ? 'hidden' : '';
      if (n.style.visibility !== v) n.style.visibility = v;
    });
    const lifted = carry ? carry.id : null;
    if (styled.nodeSel !== sel || styled.lifted !== lifted) {
      styled.nodeSel = sel; styled.lifted = lifted;
      world.classList.toggle('focus', !!hot);
      nodes.querySelectorAll('.why').forEach((n) => n.classList.toggle('dim', !!hot && !(hot.has(n.dataset.a) && hot.has(n.dataset.b))));
      nodes.querySelectorAll('.exnode').forEach((n) => n.classList.toggle('on', n.dataset.id === focusX));
      nodes.querySelectorAll('.node').forEach((n) => {
        n.classList.toggle('hot', !!hot && hot.has(n.dataset.id));
        n.classList.toggle('sel', n.dataset.id === sel);
        n.classList.toggle('lifted', n.dataset.id === lifted);
        n.setAttribute('aria-pressed', String(n.dataset.id === sel));
      });
    }
    status();
  }
  /* подпись под глазом и сам глаз */
  function status() {
    const near = view.s >= NEAR;
    const id = carry ? carry.id : sel;
    const t = id ? S.topics.get(id) : null;
    const say = carry && carry.hit ? 'Граница: раздел меняется в «Изменить тему»'
      : carry && t ? 'Двигаю: ' + t.title
      : t ? 'Смотрю на: ' + t.title
      : focusX && S.topics.get(focusX) ? 'Путь к: ' + S.topics.get(focusX).title
      : here ? 'Ты здесь: ' + SEC[here].name
      : near ? 'Между разделами'
      : moving ? 'Режим передвижения'
      : S.topics.size ? 'Вся карта · приблизь, чтобы видеть названия' : 'Вся карта';
    if ($('place').textContent !== say) $('place').textContent = say;
    if (is3d) return;
    const p = id ? pos.get(id) : focusX ? pos.get(focusX) : null;
    drawEye(p ? { x: view.x + p.x * view.s, y: view.y + p.y * view.s } : null);
  }

  /* ---------- глаз и луч ---------- */
  function drawEye(target) {
    const sz = size();
    const E = { x: sz.w / 2, y: eyeY() + 60 };
    const aim = target || look;
    let ox = 0, oy = 0, f = 1, a = 0;
    if (aim) {
      const dx = aim.x - E.x, dy = aim.y - E.y, len = Math.hypot(dx, dy, 190);
      const vx = dx / len, vy = dy / len;
      ox = vx * 27; oy = vy * 27;
      f = Math.max(0.55, 190 / len);
      a = Math.atan2(vy, vx) * 180 / Math.PI;
    }
    const n = (q) => Math.round(q * 100) / 100;
    iris.style.transform = 'translate(' + n(60 + ox) + 'px,' + n(60 + oy) + 'px) rotate(' + n(a) + 'deg) scale(' + n(f) + ',1) rotate(' + n(-a) + 'deg)';
    const idle = aim ? '' : 'idle';
    if ($('idle').getAttribute('class') !== idle) $('idle').setAttribute('class', idle);
    if (!target) { beam.classList.remove('on'); return null; }
    /* в 3D луч рисует сама сцена: отдаём ей, откуда он выходит */
    if (is3d) { beam.classList.remove('on'); return { x: E.x + ox * 1.15, y: E.y + oy * 1.15 + 4 }; }
    if (!beamParts) beamParts = buildBeam();
    beam.classList.add('on');
    beam.classList.toggle('fast', live);
    const from = { x: E.x + ox * 1.15, y: E.y + oy * 1.15 + 4 };
    const dx = target.x - from.x, dy = target.y - from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const rot = Math.atan2(ny, nx) * 180 / Math.PI;
    const W = 30;
    const r = (v) => Math.round(v * 10) / 10;
    const cone = (w, e) => 'M' + r(from.x + nx * e) + ' ' + r(from.y + ny * e) + ' L' + r(target.x + nx * w) + ' ' + r(target.y + ny * w)
      + ' A' + r(w) + ' ' + r(w * 0.32) + ' ' + r(rot) + ' 0 0 ' + r(target.x - nx * w) + ' ' + r(target.y - ny * w)
      + ' L' + r(from.x - nx * e) + ' ' + r(from.y - ny * e) + ' Z';
    const P = beamParts;
    [P.ax, P.ax2].forEach((g) => { g.setAttribute('x1', r(from.x)); g.setAttribute('y1', r(from.y)); g.setAttribute('x2', r(target.x)); g.setAttribute('y2', r(target.y)); });
    P.cones[0].setAttribute('d', cone(W * 1.3, 8));
    P.cones[1].setAttribute('d', cone(W, 5));
    P.cones[2].setAttribute('d', cone(W * 0.72, 3));
    P.cones[3].setAttribute('d', cone(W * 0.34, 1.5));
    [-0.62, -0.1, 0.38, 0.8].forEach((k, i) => {
      const tx = target.x + nx * W * k, ty = target.y + ny * W * k;
      P.rays[i].setAttribute('points', r(from.x) + ',' + r(from.y) + ' ' + r(tx + nx * 2.5) + ',' + r(ty + ny * 2.5) + ' ' + r(tx - nx * 2.5) + ',' + r(ty - ny * 2.5));
    });
    P.pools.forEach((el, i) => {
      const w = [W * 1.45, W * 0.6, W][i];
      el.setAttribute('cx', r(target.x)); el.setAttribute('cy', r(target.y));
      el.setAttribute('rx', r(w)); el.setAttribute('ry', r(w * 0.32));
      el.setAttribute('transform', 'rotate(' + r(rot) + ' ' + r(target.x) + ' ' + r(target.y) + ')');
    });
    P.flare.setAttribute('cx', r(from.x)); P.flare.setAttribute('cy', r(from.y));
    P.dust.setAttribute('transform', 'translate(' + r(from.x) + ' ' + r(from.y) + ') rotate(' + r(Math.atan2(dy, dx) * 180 / Math.PI) + ')');
    P.dust.style.setProperty('--len', r(len) + 'px');
  }
  let beamParts = null;
  function buildBeam() {
    const defs = sv('defs', {});
    const lin = (id, stops) => {
      const g = sv('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse' });
      stops.forEach((q) => g.appendChild(sv('stop', { offset: q[0], 'stop-color': q[1], 'stop-opacity': q[2] })));
      defs.appendChild(g);
      return g;
    };
    const rad = (id, stops) => {
      const g = sv('radialGradient', { id: id });
      stops.forEach((q) => g.appendChild(sv('stop', { offset: q[0], 'stop-color': q[1], 'stop-opacity': q[2] })));
      defs.appendChild(g);
    };
    const ax = lin('bm-ax', [[0, '#FFF6D2', 0.95], [0.55, '#FFD27A', 0.45], [1, '#FFB040', 0.2]]);
    const ax2 = lin('bm-ax2', [[0, '#FFE9A8', 0.55], [1, '#FF9A2E', 0.12]]);
    rad('bm-pool', [[0, '#FFF8DC', 0.95], [0.4, '#FFD27A', 0.5], [1, '#FF9A2E', 0]]);
    rad('bm-flare', [[0, '#FFFFFF', 1], [0.3, '#FFF1B8', 0.8], [1, '#FFB040', 0]]);
    const blur = (id, d) => { const f = sv('filter', { id: id, x: '-50%', y: '-50%', width: '200%', height: '200%' }); f.appendChild(sv('feGaussianBlur', { stdDeviation: d })); defs.appendChild(f); };
    blur('bm-soft', 9); blur('bm-soft2', 3);
    beam.replaceChildren(defs);
    const cones = [
      sv('path', { fill: 'url(#bm-ax2)', filter: 'url(#bm-soft)', opacity: 0.8, class: 'soft' }),
      sv('path', { fill: 'url(#bm-ax2)', filter: 'url(#bm-soft2)', opacity: 0.75, class: 'soft' }),
      sv('path', { fill: 'url(#bm-ax)', opacity: 0.65 }),
      sv('path', { fill: 'url(#bm-ax)', opacity: 0.9 })
    ];
    cones.forEach((c) => beam.appendChild(c));
    const rays = [0.14, 0.18, 0.12, 0.08].map((o) => { const p = sv('polygon', { fill: '#FFF3C4', opacity: o }); beam.appendChild(p); return p; });
    const pools = [sv('ellipse', { fill: 'url(#bm-pool)', opacity: 0.75 }), sv('ellipse', { fill: 'url(#bm-pool)' }), sv('ellipse', { fill: 'none', stroke: '#FFF1C2', 'stroke-width': 1.2, opacity: 0.75 })];
    pools.forEach((p) => beam.appendChild(p));
    const dust = sv('g', { class: 'dust' });
    for (let i = 0; i < 9; i++) {
      const c = sv('circle', { cx: 0, cy: ((i * 37) % 15) - 7, r: i % 3 ? 1.1 : 1.6, fill: '#FFF6D6' });
      c.style.animationDelay = (-i * 0.37).toFixed(2) + 's';
      c.style.animationDuration = (2.6 + (i % 4) * 0.45).toFixed(2) + 's';
      dust.appendChild(c);
    }
    beam.appendChild(dust);
    const flare = sv('ellipse', { rx: 15, ry: 11, fill: 'url(#bm-flare)' });
    beam.appendChild(flare);
    return { ax: ax, ax2: ax2, cones: cones, rays: rays, pools: pools, dust: dust, flare: flare };
  }

  /* ---------- карточка выбранной темы и нижние кнопки ---------- */
  function drawInfo() {
    const t = sel ? S.topics.get(sel) : null;
    const x = !t && focusX ? S.topics.get(focusX) : null;
    info.hidden = !t && !x;
    info.replaceChildren();
    bars();
    if (x) {
      const list = Array.from(hot || []).map((id) => S.topics.get(id)).filter(Boolean);
      const qs = examQs(x), got = qs.filter((q) => q.learned === true).length;
      add(info, [
        h('em', null, exWord(x) + ' · ' + SEC[x.section].name),
        h('h2', null, x.title),
        h('p', null, list.length ? 'Горят темы, нужные для его вопросов: ' + topicsWord(list.length) + '. Чем ярче звезда, тем больше по ней выучено.' : 'У вопросов пока не указаны темы, поэтому путь не построить.'),
        h('p', null, 'Выучено вопросов: ' + got + ' из ' + qs.length),
        h('a', { class: 'btn yellow small', href: '#topic-' + x.id }, 'Открыть ' + exWord(x).toLowerCase()),
        h('button', { class: 'close', 'aria-label': 'Убрать путь', onclick: () => {
          unfocus(); drawInfo();
          if (back) { const v = back; back = null; setView(v.x, v.y, v.s, true); } else paint();
        } }, '×')
      ]);
      return;
    }
    if (!t) return;
    const near = linksOf(t.id);
    add(info, [
      h('em', null, SEC[t.section].name),
      h('h2', null, t.title),
      t.about ? h('p', null, t.about) : null,
      near.length ? near.slice(0, 4).map((l) => h('p', null, '↔ ' + S.topics.get(l.id).title + (l.why ? ': ' + l.why : ''))) : h('p', null, 'Связей пока нет. Добавить их можно внизу страницы темы.'),
      near.length > 4 ? h('p', null, 'и ещё ' + (near.length - 4)) : null,
      h('a', { class: 'btn yellow small', href: '#topic-' + t.id }, 'Открыть тему'),
      h('button', { class: 'close', 'aria-label': 'Закрыть подсказку', onclick: () => {
        sel = null; drawInfo();
        if (focusX) { paint(); return; }
        if (back) { const v = back; back = null; setView(v.x, v.y, v.s, true); } else paint();
      } }, '×')
    ]);
  }
  function bars() {
    const showBar = !carry && !sel && !focusX && (moving || (quick && trail.length > 0));
    bar.hidden = !showBar;
    barText.textContent = moving ? 'Тяни тему на новое место. Пустое место двигает саму карту.' : 'Тема переехала. Место сохраняется.';
    undoBtn.textContent = moving ? 'Отменить' : 'Вернуть назад';
    undoBtn.disabled = !trail.length;
    relayBtn.hidden = !moving;
    if (!moving) disarmRelay();
    const plain = !showBar && !sel && !carry && !focusX;
    addBtn.hidden = !plain;
    moveBtn.hidden = !plain || !S.topics.size;
  }

  /* ---------- передвижение тем ---------- */
  function refresh() {
    if (carry || press) { stale = true; return; }
    stale = false;
    if ($('map').hidden) return;
    draw();
    drawInfo();
    paint();
  }
  /* пока палец на теме, карту не перерисовываем: иначе тема «выскочит из руки» */
  function dropPress() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
    if (stale) setTimeout(() => { if (stale) refresh(); }, 80);
  }
  function startPress(id, p, pointerId) {
    press = { id: id, p: p, pointerId: pointerId, timer: moving ? 0 : setTimeout(pickUp, HOLD) };
  }
  function pickUp() {
    const pr = press;
    if (!pr) return;
    clearTimeout(pr.timer);
    press = null;
    const t = S.topics.get(pr.id), at = pos.get(pr.id);
    if (!t || !at) return;
    const w = toWorld(pr.p);
    carry = { id: pr.id, pointerId: pr.pointerId, sec: t.section, from: { x: at.x, y: at.y }, grab: { x: at.x - w.x, y: at.y - w.y }, at: pr.p, first: pr.p, hit: false, frame: 0 };
    sel = null; back = null; look = null; quick = false; touched = true;
    noClick = true; dragged = true;
    try { stage.setPointerCapture(pr.pointerId); } catch (e) { /* палец уже отпущен */ }
    try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) { /* без вибрации */ }
    stage.classList.add('carrying');
    world.classList.remove('smooth');
    drawInfo();
    paint();
    carry.frame = requestAnimationFrame(edgeScroll);
  }
  function follow() {
    const w = toWorld(carry.at);
    const raw = { x: w.x + carry.grab.x, y: w.y + carry.grab.y };
    const to = clampPos(carry.sec, raw);
    carry.hit = Math.abs(to.x - raw.x) > 24 || Math.abs(to.y - raw.y) > 24;
    pos.set(carry.id, to);
    const n = nodeOf(carry.id);
    if (n) { n.style.left = to.x + 'px'; n.style.top = to.y + 'px'; }
    movePortals(carry.id);
    moveWhy(carry.id);
    svg.querySelectorAll('path[data-a="' + carry.id + '"],path[data-b="' + carry.id + '"]').forEach((l) => {
      const a = l.dataset.a, b = l.dataset.b;
      if (S.topics.has(a) && S.topics.has(b) && pos.has(a) && pos.has(b)) l.setAttribute('d', linkPath(endOf(a), endOf(b)));
    });
    status();
  }
  /* поднёс тему к краю экрана — карта едет сама */
  function edgeScroll() {
    if (!carry) return;
    const sz = size(), p = carry.at;
    if (Math.hypot(p.x - carry.first.x, p.y - carry.first.y) > 30) {
      const vx = p.x < 34 ? 7 : p.x > sz.w - 34 ? -7 : 0;
      const vy = p.y < 86 ? 7 : p.y > sz.h - 104 ? -7 : 0;
      if (vx || vy) { view = { x: view.x + vx, y: view.y + vy, s: view.s }; paint(); follow(); }
    }
    carry.frame = requestAnimationFrame(edgeScroll);
  }
  function release(keep) {
    const c = carry;
    if (!c) return;
    carry = null;
    cancelAnimationFrame(c.frame);
    stage.classList.remove('carrying');
    const to = pos.get(c.id);
    if (keep && to && S.topics.has(c.id) && Math.hypot(to.x - c.from.x, to.y - c.from.y) > 6) {
      trail.push({ id: c.id, back: c.from });
      if (!moving) showQuick();
      save(c.id, to);
    } else refresh();
  }
  function save(id, to) {
    moveTopic(id, to).then((ok) => {
      if (!ok) { trail = trail.filter((x) => x.id !== id); }
      refresh();
    });
    refresh();
  }
  function hideQuick() {
    clearTimeout(quickTimer);
    quick = false;
    if (!moving) trail = [];
  }
  function showQuick() {
    clearTimeout(quickTimer);
    quick = true;
    quickTimer = setTimeout(() => { hideQuick(); bars(); }, 8000);
  }
  /* «Разложить заново»: первое нажатие спрашивает, второе раскладывает математику и химию; физика остаётся как есть */
  let relayTimer = 0;
  function disarmRelay() {
    clearTimeout(relayTimer);
    if (relayBtn.classList.contains('armed') && moving) barText.textContent = 'Тяни тему на новое место. Пустое место двигает саму карту.';
    relayBtn.classList.remove('armed');
    relayBtn.textContent = 'Разложить';
  }
  async function doRelay() {
    if (!relayBtn.classList.contains('armed')) {
      relayBtn.classList.add('armed');
      relayBtn.textContent = 'Точно?';
      barText.textContent = 'Нажми «Точно?» ещё раз: звёзды матана и химии встанут по-новому, физика останется как есть.';
      relayTimer = setTimeout(disarmRelay, 4500);
      return;
    }
    disarmRelay();
    relayBtn.disabled = true;
    const before = await relayout(sem());
    relayBtn.disabled = false;
    if (before.length) { trail.push({ bulk: before }); toast('Созвездия разложены заново. «Отменить» вернёт как было.'); }
    else toast('Всё уже стоит по правилу.');
    refresh();
  }
  function undo() {
    const last = trail.pop();
    if (!last) return;
    if (last.bulk) {
      Promise.all(last.bulk.filter((b) => S.topics.has(b.id) && b.back).map((b) => moveTopic(b.id, b.back))).then(() => refresh());
      refresh();
      return;
    }
    if (!moving) hideQuick();
    if (S.topics.has(last.id)) save(last.id, last.back); else bars();
  }
  function setMoving(on) {
    dropPress();
    if (carry) release(false);
    hideQuick();
    moving = on; trail = [];
    if (on) { sel = null; back = null; look = null; }
    drawInfo();
    paint();
  }

  /* ---------- 3D: башня семестров ---------- */
  const api3d = {
    state: () => ({ sel: sel, focusX: focusX, hot: hot, sem: sem() }),
    pick: (id) => { sel = id; look = null; touched = true; quick = false; tipFor = null; styled.nodeSel = undefined; drawInfo(); status(); },
    exam: (id) => {
      if (focusX === id) { go('topic-' + id); return; }
      focusX = id; hot = hotOf(id); sel = null; tipFor = null; styled.sel = undefined; styled.nodeSel = undefined;
      drawInfo(); status();
    },
    clear: () => { sel = null; if (focusX) unfocus(); styled.nodeSel = undefined; drawInfo(); status(); },
    jumpSem: (n) => jumpSem(n),
    /* долетел до другого этажа клавишами */
    setSem: (n) => {
      S.ui.mapSem = n; lsSet('mapSem', String(n));
      sel = null; focusX = null; hot = null; tipFor = null; back = null; fitted = false;
      draw(); semUi(); drawInfo(); status();
    },
    eye: (pt) => drawEye(pt)
  };
  const btn3d = $('z3d');
  function mark3d(on) {
    $('map').classList.toggle('in3d', on);
    btn3d.textContent = on ? '2D' : '3D';
    btn3d.setAttribute('aria-label', on ? 'Плоская карта' : 'Объёмная карта');
    semLabel.querySelector('small').textContent = 'все курсы';
  }
  function start3d() {
    if (Map3D.isOn()) { Map3D.resume(); return; }
    if (Map3D.loading()) return;
    mark3d(true);
    btn3d.disabled = true;
    Map3D.show(api3d, scene3d()).then((ok) => {
      btn3d.disabled = false;
      if (ok || !is3d) return;
      is3d = false; lsSet('map3d', '0'); mark3d(false); paint();
      toast('Не получилось включить 3D. Показываю обычную карту.');
    });
  }
  function set3d(on, instant) {
    if (on === is3d) return;
    is3d = on; lsSet('map3d', on ? '1' : '0');
    if (on) {
      if (moving) setMoving(false);
      look = null; if (tipFor) { tipFor = null; drawWhy(); }
      start3d(); status();
      return;
    }
    btn3d.textContent = '3D'; btn3d.setAttribute('aria-label', 'Объёмная карта');
    semLabel.querySelector('small').textContent = 'все курсы';
    Map3D.hide(() => { mark3d(false); paint(); }, instant);
  }
  btn3d.addEventListener('click', () => set3d(!is3d));

  /* ---------- пальцы и мышь ---------- */
  const point = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) { pointers = new Map(); dragged = false; noClick = false; dropPress(); if (carry) release(false); }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = point(e);
    pointers.set(e.pointerId, p);
    start = p;
    if (pointers.size > 1) { dropPress(); if (carry) release(false); } /* два пальца — это масштаб */
    else {
      const b = e.target.closest && e.target.closest('.node,.exnode');
      if (b && S.topics.has(b.dataset.id)) startPress(b.dataset.id, p, e.pointerId);
    }
    if (!sel) { look = p; drawEye(null); }
  });
  stage.addEventListener('pointermove', (e) => {
    const p = point(e);
    const released = e.pointerType === 'mouse' && e.buttons === 0;
    if (carry && e.pointerId === carry.pointerId) {
      if (released) { pointers.delete(e.pointerId); release(true); return; }
      pointers.set(e.pointerId, p);
      carry.at = p;
      follow();
      return;
    }
    if (press && e.pointerId === press.pointerId) {
      const far = Math.hypot(p.x - press.p.x, p.y - press.p.y);
      if (released) dropPress();
      else if (moving) {
        if (far < 5) return;
        pickUp();
        if (carry) { pointers.set(e.pointerId, p); carry.at = p; follow(); return; }
      } else if (far <= 9) return; /* ждём, пока палец полежит на месте */
      else dropPress();            /* палец поехал: двигают саму карту */
    }
    if (!sel && !carry) look = p;
    if (!pointers.has(e.pointerId)) { if (!sel && !carry) drawEye(null); return; }
    if (released) { pointers.delete(e.pointerId); return; }
    const old = pointers.get(e.pointerId);
    let other = null;
    pointers.forEach((v, id) => { if (id !== e.pointerId && !other) other = v; });
    if (!other) {
      if (!dragged && Math.hypot(p.x - start.x, p.y - start.y) < 6) return;
      if (!dragged && stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
      dragged = true; touched = true; back = null;
      startLive();
      setView(view.x + p.x - old.x, view.y + p.y - old.y, view.s, false, true);
    } else {
      const d0 = Math.hypot(old.x - other.x, old.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y);
      const s = clamp(view.s * (d0 > 0 ? d1 / d0 : 1));
      const m0 = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 }, m1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      dragged = true; touched = true; back = null;
      startLive();
      setView(m1.x - (m0.x - view.x) * s / view.s, m1.y - (m0.y - view.y) * s / view.s, s, false, true);
    }
    pointers.set(e.pointerId, p);
  });
  const lift = (e) => {
    pointers.delete(e.pointerId);
    if (carry && e.pointerId === carry.pointerId) release(e.type === 'pointerup');
    else if (press && e.pointerId === press.pointerId) dropPress();
    if (!pointers.size && live) endLive();
    setTimeout(() => { if (!pointers.size) dragged = false; }, 0);
  };
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  /* пояснение на линии закрывается нажатием мимо него */
  stage.addEventListener('click', (e) => {
    if (!tipFor || dragged || (e.target.closest && e.target.closest('.why'))) return;
    tipFor = null; drawWhy();
  });
  stage.addEventListener('contextmenu', (e) => e.preventDefault()); /* долгое нажатие не должно открывать меню */
  window.addEventListener('blur', () => { dropPress(); if (carry) release(false); });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = point(e);
    if (!carry) { startLive(); endLive(180); }
    zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y, false, !carry);
    if (carry) follow();
  }, { passive: false });
  /* переход по карте с клавиатуры: узел в фокусе должен быть виден */
  nodes.addEventListener('focusin', (e) => {
    const b = e.target.closest('.node');
    if (!b || moving || carry || !b.matches(':focus-visible')) return;
    stage.scrollTop = 0; stage.scrollLeft = 0;
    pick(b.dataset.id);
  });
  stage.addEventListener('scroll', () => { stage.scrollTop = 0; stage.scrollLeft = 0; });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || S.route.view !== 'map' || $('layers').childElementCount) return;
    if (carry) release(false); else if (moving) setMoving(false);
  });

  $('zin').addEventListener('click', () => { if (is3d) { Map3D.zoomBy(1 / 1.4); return; } const z = size(); zoomAt(1.4, z.w / 2, z.h * 0.55, true); });
  $('zout').addEventListener('click', () => { if (is3d) { Map3D.zoomBy(1.4); return; } const z = size(); zoomAt(1 / 1.4, z.w / 2, z.h * 0.55, true); });
  $('zfit').addEventListener('click', () => {
    sel = null; look = null; back = null; touched = false;
    if (is3d) { if (focusX) unfocus(); Map3D.reset(); semLabel.querySelector('small').textContent = 'все курсы'; }
    const v = fitView(); setView(v.x, v.y, v.s, true); drawInfo();
  });
  moveBtn.addEventListener('click', () => {
    if (!ready()) { toast('Записи ещё не загрузились.'); return; }
    if (is3d) set3d(false, true); /* двигать темы — только на плоской карте */
    setMoving(true);
  });
  $('movedone').addEventListener('click', () => setMoving(false));
  undoBtn.addEventListener('click', undo);
  relayBtn.addEventListener('click', doRelay);
  addBtn.addEventListener('click', () => {
    if (!ready()) { toast('Записи ещё не загрузились.'); return; }
    const sz = size();
    openTopicForm(null, here || 'chem', here ? toWorld({ x: sz.w / 2, y: sz.h * 0.55 }) : null);
  });
  window.addEventListener('resize', () => {
    if ($('map').hidden) return;
    eyeTop = null;
    if (!touched) { const v = fitView(); setView(v.x, v.y, v.s, false); } else paint();
  });

  return {
    update: function () {
      if (carry || press) { stale = true; return; }
      stale = false;
      eyeTop = null;
      draw();
      if (sel && !S.topics.has(sel)) sel = null;
      drawInfo();
      if (is3d) start3d();
      if (wanted && ready()) {
        const k = wanted; wanted = null; fitted = true;
        if (typeof k === 'object') toTopic(k.id); else toZone(k, false);
        if (is3d) Map3D.focusOn(typeof k === 'object' ? k.id : null);
        return;
      }
      if (!fitted || !touched) { const v = fitView(); fitted = ready(); setView(v.x, v.y, v.s, false); } else paint();
    },
    focusZone: function (sec) { wanted = sec; sel = null; back = null; },
    focusTopic: function (id) {
      const t = S.topics.get(id);
      if (!t) return;
      if ((t.sem || 1) !== sem()) { S.ui.mapSem = t.sem || 1; lsSet('mapSem', String(S.ui.mapSem)); fitted = false; }
      wanted = { id: id }; sel = null; back = null;
    },
    /* уходим с карты: всё незаконченное отменяется, режим выключается */
    leave: function () {
      if (press) { clearTimeout(press.timer); press = null; }
      if (carry) { cancelAnimationFrame(carry.frame); stage.classList.remove('carrying'); carry = null; }
      hideQuick();
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      clearTimeout(settleTimer);
      if (live) { live = false; world.classList.remove('live'); document.body.classList.remove('panning'); }
      moving = false; trail = []; pointers = new Map();
    }
  };
})();
