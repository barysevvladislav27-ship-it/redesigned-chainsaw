
/* ---------- карта тем ---------- */
const MapView = (function () {
  const NS = 'http://www.w3.org/2000/svg';
  const NEAR = 0.42;   /* с этого масштаба видны названия тем */
  const HOLD = 450;    /* сколько держать палец на теме, чтобы взять её */
  const TINT = { chem: '#3B0A1C', math: '#2D2305', phys: '#3F1702' };
  const FILL = [[0, 0.94], [0.5, 0.9], [0.74, 0.64], [1, 0]];
  const EDGE = [[0, 1], [0.62, 0.95], [1, 0]];
  const stage = $('stage'), world = $('world'), svg = $('mapsvg'), nodes = $('mapnodes'), beam = $('beam'), eye = $('eye'), iris = $('iris'), info = $('info');
  const bar = $('movebar'), barText = $('movetext'), undoBtn = $('moveundo'), moveBtn = $('movebtn'), addBtn = $('mapadd');
  let view = { x: 0, y: 0, s: 0.3 };
  let pos = new Map();
  let links = [];
  let sel = null, look = null, wanted = null, here = null, touched = false, fitted = false, smoothTimer = 0;
  let exams = [];          /* экзамены на карте: { x, p } */
  let pointers = new Map(), start = null, dragged = false;
  let back = null; /* куда вернуться после подсказки, открытой на общем плане */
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
  const nodeOf = (id) => nodes.querySelector('.node[data-id="' + id + '"]');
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
  /* граффити без слов: пятна, стрелки, росчерки */
  const DOODLE = {
    arrow: 'M0 0 C90 -140 260 -150 330 -10 M330 -10 L262 -42 M330 -10 L348 -84',
    zig: 'M0 0 L70 -90 L110 10 L180 -80 L215 20 L290 -60',
    cross: 'M-55 -55 L55 55 M55 -60 L-50 55',
    loops: 'M0 0 c60 -90 150 -40 90 20 c-60 60 -150 -30 -40 -80 c130 -60 230 60 120 120'
  };
  const DECOR = [
    ['chem', 'splat', -880, -420, 54], ['chem', 'arrow', 520, -1290, 1], ['chem', 'zig', -1250, -1180, 1], ['chem', 'loops', 880, -520, 1], ['ink', 'splat', 1500, -1180, 70], ['chem', 'cross', -1700, -520, 1],
    ['math', 'splat', -1230, 340, 42], ['math', 'cross', -1280, 1120, 1], ['math', 'loops', -420, 1420, 1.2], ['math', 'arrow', -1850, 760, 1], ['ink', 'splat', -900, 1750, 56],
    ['phys', 'zig', 960, 400, 1], ['phys', 'splat', 260, 1380, 46], ['phys', 'arrow', 1180, 1290, 1], ['phys', 'cross', 1720, 600, 1], ['ink', 'splat', 880, 1780, 50],
    /* мелкие вблизи тем: видно, что карта движется, даже когда приблизился */
    ['chem', 'zig', -560, -740, 0.6], ['chem', 'splat', 420, -320, 24], ['chem', 'cross', 310, -880, 0.55],
    ['math', 'splat', -300, 330, 22], ['math', 'zig', -1080, 900, 0.6], ['math', 'cross', -390, 880, 0.55],
    ['phys', 'loops', 350, 870, 0.65], ['phys', 'splat', 1030, 820, 24], ['phys', 'arrow', 420, 300, 0.55]
  ];
  function drawDecor() {
    const g = sv('g', {});
    DECOR.forEach((d) => {
      const color = d[0] === 'ink' ? '#140802' : SEC[d[0]].color;
      if (d[1] === 'splat') {
        const x = d[2], y = d[3], r = d[4], dots = sv('g', { fill: color, opacity: d[0] === 'ink' ? 0.5 : 0.2 });
        [[0, 0, 1], [1.4, -0.95, 0.38], [-1.3, 1.15, 0.26], [1.65, 0.7, 0.16], [-0.25, -1.7, 0.14], [2.15, -1.55, 0.1]].forEach((q) => dots.appendChild(sv('circle', { cx: x + q[0] * r, cy: y + q[1] * r, r: q[2] * r })));
        g.appendChild(dots);
      } else {
        g.appendChild(sv('path', { d: DOODLE[d[1]], transform: 'translate(' + d[2] + ' ' + d[3] + ') scale(' + d[4] + ')', fill: 'none', stroke: color, 'stroke-width': 17, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.22 }));
      }
    });
    svg.appendChild(g);
  }
  function drawGround() {
    let far = 2500;
    pos.forEach((p) => { far = Math.max(far, Math.hypot(p.x, p.y) + 900); });
    const R = Math.round(far);
    const defs = sv('defs', {});
    SEC_IDS.forEach((k) => { defs.appendChild(fade('mf-' + k, TINT[k], R, FILL)); defs.appendChild(fade('ms-' + k, SEC[k].color, R, EDGE)); });
    defs.appendChild(fade('ms-dark', '#140802', R, EDGE));
    defs.appendChild(fade('ms-cream', '#FFF4E0', R, EDGE));
    svg.appendChild(defs);

    const across = (a, b, dy) => sample(a, b, (x) => [x, edgeY(x) + dy]);
    const down = (a, b, dx) => sample(a, b, (y) => [edgeX(y) + dx, y]);
    const stem = down(joint.y, R, 0);
    const shape = {
      chem: pathOf(across(-R, R, 0)) + ' L' + R + ' ' + -R + ' L' + -R + ' ' + -R + ' Z',
      math: pathOf(across(-R, joint.x, 0).concat(stem)) + ' L' + -R + ' ' + R + ' Z',
      phys: pathOf(stem.slice().reverse().concat(across(joint.x, R, 0))) + ' L' + R + ' ' + R + ' Z'
    };
    SEC_IDS.forEach((k) => svg.appendChild(sv('path', { d: shape[k], fill: 'url(#mf-' + k + ')' })));
    drawDecor();
    /* у каждого раздела своя цветная полоса вдоль границы */
    const band = {
      chem: pathOf(across(-R, R, -34)),
      math: pathOf(across(-R, joint.x - 34, 34).concat(down(joint.y + 34, R, -34))),
      phys: pathOf(across(R, joint.x + 34, 34).concat(down(joint.y + 34, R, 34)))
    };
    SEC_IDS.forEach((k) => svg.appendChild(sv('path', { d: band[k], fill: 'none', stroke: 'url(#ms-' + k + ')', 'stroke-linejoin': 'round', 'data-band': k })));
    [pathOf(across(-R, R, 0)), pathOf(stem)].forEach((d) => {
      svg.appendChild(sv('path', { d: d, fill: 'none', stroke: 'url(#ms-dark)', 'stroke-linejoin': 'round', 'data-w': 15 }));
      svg.appendChild(sv('path', { d: d, fill: 'none', stroke: 'url(#ms-cream)', 'stroke-linecap': 'round', 'data-w': 5.5, 'data-dash': '20 15' }));
    });
  }

  /* ---------- связи и темы ---------- */
  const endOf = (id) => ({ x: pos.get(id).x, y: pos.get(id).y, sec: S.topics.get(id).section });
  function linkPath(A, B) {
    if (A.sec === B.sec) {
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, dx = B.x - A.x, dy = B.y - A.y;
      return 'M' + A.x + ' ' + A.y + ' Q' + (mx - dy * 0.16) + ' ' + (my + dx * 0.16) + ' ' + B.x + ' ' + B.y;
    }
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
    inner.forEach((l) => put(l, { stroke: '#E8A23C', 'data-w': 2.2 }));
    cross.forEach((l) => put(l, { stroke: '#140802', 'data-w': 7 }));
    cross.forEach((l) => put(l, { stroke: '#FFD23B', 'data-w': 3.4, 'data-dash': '6 9' }));
  }
  /* перерисовка при изменении тем и связей */
  function draw() {
    pos = placeTopics();
    links = allLinks();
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
      if (!topicList(sec).length) nodes.appendChild(h('span', { class: 'zempty', style: 'left:' + HOME[sec].x + 'px;top:' + HOME[sec].y + 'px' }, ready() ? 'пока пусто' : 'загружаю…'));
    });
    topicList().forEach((t) => {
      const p = pos.get(t.id);
      const b = h('button', { class: 'node', 'aria-label': SEC[t.section].name + ': ' + t.title, style: 'left:' + p.x + 'px;top:' + p.y + 'px;--c:' + SEC[t.section].color, onclick: () => { if (!dragged && !noClick && !moving) pick(t.id); } }, h('i'), h('span', null, t.title));
      b.dataset.id = t.id;
      nodes.appendChild(b);
    });
    /* экзамен: яркая плашка над разделом, открывается сразу */
    exams = examList().map((x) => ({ x: x, p: examPos(x) }));
    exams.forEach((e) => {
      const c = examStats(e.x);
      nodes.appendChild(h('button', { class: 'exnode', style: 'left:' + e.p.x + 'px;top:' + e.p.y + 'px', 'aria-label': e.x.title + '. Открыть экзамен',
        onclick: () => { if (!dragged && !noClick && !moving) go('topic-' + e.x.id); } },
        h('b', null, '★ ЭКЗАМЕН ★'), h('span', null, e.x.title), c.q ? h('small', null, 'конспект есть: ' + c.full + ' из ' + c.q) : null));
    });
  }

  /* ---------- положение и масштаб ---------- */
  function boxOf(points) {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    return { l: Math.min.apply(null, xs), r: Math.max.apply(null, xs), t: Math.min.apply(null, ys), b: Math.max.apply(null, ys) };
  }
  /* общий план: названия разделов и все темы */
  function fitView(under) {
    const sz = size(), top = 218, bottom = under || 142;
    const availH = Math.max(160, sz.h - top - bottom), availW = Math.max(200, sz.w - 20);
    const c = { l: -900, r: 900, t: -1140, b: 1140 };
    pos.forEach((p) => { c.l = Math.min(c.l, p.x - 150); c.r = Math.max(c.r, p.x + 150); c.t = Math.min(c.t, p.y - 110); c.b = Math.max(c.b, p.y + 110); });
    exams.forEach((e) => { c.t = Math.min(c.t, e.p.y - 150); c.b = Math.max(c.b, e.p.y + 150); });
    const s = Math.min(1, availW / (c.r - c.l), availH / (c.b - c.t));
    return { s: s, x: sz.w / 2 - (c.l + c.r) / 2 * s, y: top + availH / 2 - (c.t + c.b) / 2 * s };
  }
  const clamp = (s) => Math.min(1.6, Math.max(Math.min(0.14, fitView().s * 0.8), s));
  function setView(x, y, s, smooth, later) {
    view = { x: x, y: y, s: s };
    clearTimeout(smoothTimer);
    world.classList.toggle('smooth', !!smooth);
    /* движения пальца собираются в один кадр экрана */
    if (later) { if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); }
    else paint();
    if (smooth) smoothTimer = setTimeout(() => world.classList.remove('smooth'), 550);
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
    const list = topicList(sec).map((t) => pos.get(t.id));
    const box = boxOf(list.length ? list : [HOME[sec]]);
    const sz = size();
    const s = Math.max(0.5, Math.min(0.8, (sz.w - 40) / (box.r - box.l + 260), (sz.h - 330) / (box.b - box.t + 200)));
    sel = null; look = null; back = null; touched = true;
    setView(sz.w / 2 - (box.l + box.r) / 2 * s, sz.h * 0.55 - (box.t + box.b) / 2 * s, s, smooth);
    drawInfo();
  }
  function pick(id) {
    const p = pos.get(id);
    if (!p) return;
    sel = id; look = null; touched = true; quick = false;
    const sz = size();
    const px = view.x + p.x * view.s, py = view.y + p.y * view.s;
    drawInfo();
    /* на общем плане уменьшаем карту так, чтобы темы помещались над подсказкой */
    if (view.s < NEAR) {
      if (!back) back = view;
      const v = fitView(info.offsetHeight + 98);
      setView(v.x, v.y, v.s, true);
      return;
    }
    const low = sz.h - 86 - info.offsetHeight - 40;
    if (py > low || py < 226 || px < 48 || px > sz.w - 48) {
      const nx = Math.min(sz.w - 70, Math.max(70, px)), ny = Math.max(244, Math.min(low, (226 + low) / 2));
      setView(view.x + nx - px, view.y + ny - py, view.s, true);
    } else paint();
  }

  /* всё, что зависит от масштаба и выбора */
  function paint() {
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    const s = view.s, sz = size();
    world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + s + ')';
    const near = s >= NEAR;
    world.classList.toggle('labels', near || (moving && s >= 0.28));
    world.classList.toggle('moving', moving);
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
        if (p.dataset.a) p.style.opacity = !sel || p.dataset.a === sel || p.dataset.b === sel ? 1 : 0.2;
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
      nodes.querySelectorAll('.node').forEach((n) => {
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
      : here ? 'Ты здесь: ' + SEC[here].name
      : near ? 'Между разделами'
      : moving ? 'Режим передвижения'
      : S.topics.size ? 'Вся карта · приблизь, чтобы видеть названия' : 'Вся карта';
    if ($('place').textContent !== say) $('place').textContent = say;
    const p = id ? pos.get(id) : null;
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
    if (!target) { if (beam.firstChild) beam.replaceChildren(); return; }
    beam.replaceChildren();
    const from = { x: E.x + ox, y: E.y + oy };
    const dx = target.x - from.x, dy = target.y - from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const quad = (w, e) => [[from.x + nx * e, from.y + ny * e], [target.x + nx * w, target.y + ny * w], [target.x - nx * w, target.y - ny * w], [from.x - nx * e, from.y - ny * e]].map((q) => Math.round(q[0]) + ',' + Math.round(q[1])).join(' ');
    beam.appendChild(sv('polygon', { points: quad(29, 8), fill: '#FFF08A', opacity: 0.2 }));
    beam.appendChild(sv('polygon', { points: quad(13, 3), fill: '#FFF8C4', opacity: 0.28 }));
    beam.appendChild(sv('circle', { cx: target.x, cy: target.y, r: 27, fill: 'none', stroke: '#FFF08A', 'stroke-width': 3, 'stroke-dasharray': '14 6 3 6' }));
    beam.appendChild(sv('circle', { cx: target.x, cy: target.y, r: 34, fill: 'none', stroke: '#FFF08A', 'stroke-width': 1.5, 'stroke-dasharray': '3 9', opacity: 0.8 }));
  }

  /* ---------- карточка выбранной темы и нижние кнопки ---------- */
  function drawInfo() {
    const t = sel ? S.topics.get(sel) : null;
    info.hidden = !t;
    info.replaceChildren();
    bars();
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
        if (back) { const v = back; back = null; setView(v.x, v.y, v.s, true); } else paint();
      } }, '×')
    ]);
  }
  function bars() {
    const showBar = !carry && !sel && (moving || (quick && trail.length > 0));
    bar.hidden = !showBar;
    barText.textContent = moving ? 'Тяни тему на новое место. Пустое место двигает саму карту.' : 'Тема переехала. Место сохраняется.';
    undoBtn.textContent = moving ? 'Отменить' : 'Вернуть назад';
    undoBtn.disabled = !trail.length;
    const plain = !showBar && !sel && !carry;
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
  function undo() {
    const last = trail.pop();
    if (!last) return;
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
      const b = e.target.closest && e.target.closest('.node');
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

  $('zin').addEventListener('click', () => { const z = size(); zoomAt(1.4, z.w / 2, z.h * 0.55, true); });
  $('zout').addEventListener('click', () => { const z = size(); zoomAt(1 / 1.4, z.w / 2, z.h * 0.55, true); });
  $('zfit').addEventListener('click', () => { sel = null; look = null; back = null; touched = false; const v = fitView(); setView(v.x, v.y, v.s, true); drawInfo(); });
  moveBtn.addEventListener('click', () => {
    if (!ready()) { toast('Записи ещё не загрузились.'); return; }
    setMoving(true);
  });
  $('movedone').addEventListener('click', () => setMoving(false));
  undoBtn.addEventListener('click', undo);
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
      if (wanted && ready()) { const k = wanted; wanted = null; fitted = true; toZone(k, false); return; }
      if (!fitted || !touched) { const v = fitView(); fitted = ready(); setView(v.x, v.y, v.s, false); } else paint();
    },
    focusZone: function (sec) { wanted = sec; sel = null; back = null; },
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
