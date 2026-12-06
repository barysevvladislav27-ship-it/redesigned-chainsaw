
/* ---------- карта в 3D: башня курсов ----------
   Каждый курс — прозрачный этаж с той же раскладкой, что на плоской карте. Подписи — картинки внутри сцены,
   поэтому крутятся вместе с картой и не отстают. На компьютере можно летать: W A S D, пробел и Shift, стрелки.
   three.js грузится только при первом входе в 3D. Выбор темы, путь экзамена, глаз и карточка остаются у MapView. */
const THREE_URLS = ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', 'https://unpkg.com/three@0.160.0/build/three.min.js'];
let threeLoading = null;
function loadThree() {
  if (window.THREE) return Promise.resolve(true);
  if (threeLoading) return threeLoading;
  threeLoading = new Promise((res) => {
    const next = (i) => {
      if (i >= THREE_URLS.length) { threeLoading = null; res(false); return; }
      const s = document.createElement('script');
      s.src = THREE_URLS[i]; s.async = true;
      s.onload = () => res(!!window.THREE);
      s.onerror = () => { s.remove(); next(i + 1); };
      document.head.appendChild(s);
    };
    next(0);
  });
  return threeLoading;
}

const Map3D = (function () {
  const LAYER = 17, S = 0.01, UI_TOP = 240, UI_BOTTOM = 142;
  const NEB = { chem: ['#FF8A0A', '#FF4A12'], math: ['#A98BFF', '#6C46FF'], phys: ['#2ED3B7', '#14907E'] };
  const FONT_BODY = '"Golos Text", system-ui, sans-serif', FONT_MAP = '"Dela Gothic One", "Golos Text", sans-serif';
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let T = null, renderer = null, scene = null, camera = null, cv = null, api = null;
  let on = false, loopOn = false, ready = false, failed = false;
  let data = null, dataKey = '', cur = 1;
  let topics = [], exams = [], links = [], labels = [], dyn = [], byId = new Map();
  let floors = [], pillars = null, ring = null, beam = null, beamCore = null, beamMat = null, linkLines = null, pathLines = null, examLines = null;
  let TX = null, tipEl = null;
  const st = { theta: 0.55, phi: 1.12, r: 100, tx: 0, ty: 0, tz: 0.5 };
  let fitRadius = 100, fitBase = 100, floorK = 1, anim = null, after = null;
  let tipFor = null, pend = null;

  /* ---------- холсты для картинок ---------- */
  function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
  function radial(g, s, stops) { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); stops.forEach((q) => gr.addColorStop(q[0], q[1])); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
  function starShape(g, s, Rr, r) { g.save(); g.translate(s / 2, s / 2); g.beginPath(); g.moveTo(0, -Rr); g.lineTo(r, -r); g.lineTo(Rr, 0); g.lineTo(r, r); g.lineTo(0, Rr); g.lineTo(-r, r); g.lineTo(-Rr, 0); g.lineTo(-r, -r); g.closePath(); g.restore(); }
  /* снежинка: 6 лучей с веточками */
  function flake(g, x, y, r, w, a) {
    g.save(); g.translate(x, y); g.strokeStyle = 'rgba(240,250,255,' + a + ')'; g.lineWidth = w; g.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.moveTo(0, -r * 0.6); g.lineTo(-r * 0.26, -r * 0.82); g.moveTo(0, -r * 0.6); g.lineTo(r * 0.26, -r * 0.82); g.stroke();
      g.rotate(Math.PI / 3);
    }
    g.restore();
  }
  function starTex(glow, body, frost) {
    return tex(256, (g, s) => {
      radial(g, s, [[0, glow[0]], [0.21, glow[1]], [0.35, glow[2]], [1, glow[2]]]);
      const R = s * 0.22, r = s * 0.044, c = s / 2;
      starShape(g, s, R, r);
      const gr = g.createRadialGradient(c, c, 0, c, c, R);
      body.forEach((q, i) => gr.addColorStop([0, 0.22, 0.5, 1][i], q));
      g.fillStyle = gr; g.fill();
      if (!frost) return;
      /* зимняя: светлые грани как у льдинки, инеевая кромка, снежинка в центре и снег вокруг */
      g.save(); g.translate(c, c); g.fillStyle = 'rgba(255,255,255,.36)';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R); g.lineTo(r, -r); g.closePath(); g.fill(); g.rotate(Math.PI / 2); }
      g.restore();
      starShape(g, s, R, r); g.strokeStyle = 'rgba(242,251,255,.9)'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; flake(g, c + Math.sin(a) * R * 0.68, c - Math.cos(a) * R * 0.68, 4.5, 1.3, 0.95); }
      flake(g, c, c, 9, 2, 1);
      [[0.18, 0.3, 6], [0.8, 0.22, 5], [0.12, 0.7, 5], [0.86, 0.66, 6], [0.33, 0.12, 4], [0.66, 0.88, 4.5], [0.27, 0.86, 3.5], [0.72, 0.1, 3.5]]
        .forEach((q, i) => flake(g, q[0] * s, q[1] * s, q[2], 1.2, 0.45 + 0.1 * (i % 4)));
    });
  }
  function textures() {
    return {
      glow: tex(128, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,1)'], [0.16, 'rgba(255,255,255,.7)'], [0.42, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']])),
      core: tex(64, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,243,224,.95)'], [0.6, 'rgba(255,240,210,.25)'], [1, 'rgba(255,240,210,0)']])),
      star: starTex(['rgba(255,226,130,.7)', 'rgba(255,170,40,.22)', 'rgba(255,150,30,0)'], ['#FFFFFF', '#FFF6C8', '#FFD23B', '#FF9A1F']),
      /* летняя — чисто жёлтая, зимняя — синяя */
      starSummer: starTex(['rgba(255,236,120,.75)', 'rgba(255,205,40,.24)', 'rgba(255,200,30,0)'], ['#FFFFFF', '#FFF8C4', '#FFE03A', '#FFC21A']),
      starWinter: starTex(['rgba(140,200,255,.75)', 'rgba(60,130,255,.26)', 'rgba(60,130,255,0)'], ['#FFFFFF', '#E4F5FF', '#6CBEFF', '#2A6CFF'], true),
      spark: tex(128, (g, s) => { starShape(g, s, s * 0.5, s * 0.03); const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, 'rgba(255,250,235,.9)'); gr.addColorStop(0.6, 'rgba(255,240,210,0)'); g.fillStyle = gr; g.fill(); }),
      ring: tex(128, (g, s) => { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(s / 2, s / 2, s * 0.4, 0, 7); g.stroke(); }),
      neb: tex(128, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]))
    };
  }
  function sprite(tx, color, order, list) {
    const m = new T.SpriteMaterial({ map: tx, color: new T.Color(color), transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending });
    const s = new T.Sprite(m); s.renderOrder = order || 2; scene.add(s); if (list) list.push(s); return s;
  }
  function wrapText(g, text, maxW) {
    const words = String(text).split(/\s+/), lines = []; let line = '';
    words.forEach((w) => { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    return lines;
  }
  /* подпись картинкой: строки разными шрифтами, при желании на тёмной плашке.
     Сначала только меряем (размер нужен для раскладки и нажатий), рисуем — когда подпись впервые видна.
     Так на телефоне в памяти лежат картинки лишь тех подписей, что на экране: иначе Safari перезагружает страницу. */
  const LK = 1.6; /* чёткость подписей: холст в 1,6 раза крупнее (экран рисуется не больше чем в 1,75) */
  let MG = null;
  function textTex(rows, o) {
    if (!MG) MG = document.createElement('canvas').getContext('2d');
    const lines = [];
    rows.forEach((r) => {
      MG.font = r.font.replace('PX', r.px + 'px');
      (r.wrap ? wrapText(MG, r.text, r.wrap) : [r.text]).forEach((t) => lines.push({ t: t, r: r, w: MG.measureText(t).width, lh: r.px * (r.lh || 1.3) }));
    });
    const pad = o.pad || 0, glow = o.glow || 0, py = o.padY || 0.5;
    const W = Math.ceil(Math.max.apply(null, lines.map((l) => l.w)) + pad * 2 + glow * 2), H = Math.ceil(lines.reduce((a, l) => a + l.lh, 0) + pad * 2 * py + glow * 2);
    const paint = () => {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.ceil(W * LK); c.height = Math.ceil(H * LK); g.scale(LK, LK);
      if (o.bg) {
        g.fillStyle = o.bg; g.beginPath();
        if (g.roundRect) g.roundRect(glow, glow, W - glow * 2, H - glow * 2, o.radius || 8); else g.rect(glow, glow, W - glow * 2, H - glow * 2);
        g.fill();
      }
      let y = glow + pad * py;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((l) => {
        g.font = l.r.font.replace('PX', l.r.px + 'px'); g.fillStyle = l.r.color;
        if (l.r.glow) { g.shadowColor = l.r.glow; g.shadowBlur = l.r.px * 0.45; g.fillText(l.t, W / 2, y + l.lh / 2); }
        g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = l.r.glow ? 2 : 0; g.shadowOffsetY = l.r.glow ? 1.5 : 0;
        g.fillText(l.t, W / 2, y + l.lh / 2); g.shadowBlur = 0; g.shadowOffsetY = 0;
        y += l.lh;
      });
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      t.generateMipmaps = false; t.minFilter = T.LinearFilter;
      /* картинка ушла в видеокарту — холст больше не нужен */
      t.onUpdate = () => { c.width = c.height = 1; };
      return t;
    };
    return { tex: null, w: W, h: H, paint: paint };
  }
  const texOf = (r) => r.tex || (r.tex = r.paint());
  const freeTex = (r) => { if (r && r.tex) { r.tex.dispose(); r.tex = null; } };
  function makeLabel(it, build, unit, center, list) {
    const m = new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, opacity: 0 });
    const s = new T.Sprite(m); s.renderOrder = 8; s.center.set(center[0], center[1]); s.visible = false; scene.add(s);
    const L = { it: it, s: s, build: build, unit: unit, a: 0, hasAlt: build.length > 0, alt: null, hid: 0 };
    L.main = build(false); L.curR = L.main;
    labels.push(L); if (list) list.push(L); it.lab = L;
    return L;
  }
  function dropLabel(L) { freeTex(L.main); freeTex(L.alt); L.s.material.dispose(); scene.remove(L.s); }
  /* вторая картинка (выбранная тема, свой этаж) строится, только когда нужна; у тем — одна на всю карту */
  function useAlt(L, yes) {
    if (yes && L.hasAlt && !L.alt) L.alt = L.build(true);
    if (!yes && L.alt && L.it.kind === 'topic') { if (L.s.material.map === L.alt.tex) { L.s.material.map = null; L.s.material.needsUpdate = true; } freeTex(L.alt); L.alt = null; }
    L.curR = yes && L.alt ? L.alt : L.main;
  }
  /* показать картинку подписи на спрайте; давно спрятанные подписи отдают память */
  function showTex(L, now) {
    if (L.s.visible) {
      L.hid = 0;
      const t = texOf(L.curR);
      if (L.s.material.map !== t) { L.s.material.map = t; L.s.material.needsUpdate = true; }
    } else if (L.main.tex || L.alt && L.alt.tex) {
      if (!L.hid) L.hid = now;
      else if (now - L.hid > 6000) { L.s.material.map = null; L.s.material.needsUpdate = true; freeTex(L.main); freeTex(L.alt); L.hid = 0; }
    }
  }
  /* вблизи подпись растёт медленнее, издали не тает в точку */
  function sizeLabel(L, d) {
    const topic = L.it.kind === 'topic';
    const f = topic ? Math.max(0.8, Math.min(1.9, Math.pow(d / 24, 0.7))) : Math.max(0.3, Math.min(1.3, Math.pow(d / 110, 0.6)));
    const r = L.curR, hw = r.h / 28 * L.unit * f;
    L.s.scale.set(hw * r.w / r.h, hw, 1);
    if (L.gap != null) L.s.center.y = 1 + L.gap * f / hw;
  }
  const topicTex = (t, sel) => textTex([{ text: t.title, px: 28, font: '600 PX ' + FONT_BODY, color: sel ? '#1F0C00' : '#FFF4E0', wrap: 330 }], { bg: sel ? '#FFD23B' : 'rgba(6,3,2,.8)', pad: 10, padY: 0.6, radius: 9 });

  /* ---------- сцена: то, что не зависит от записей ---------- */
  function init() {
    T = window.THREE;
    cv = document.createElement('canvas');
    cv.className = 'map3d'; cv.setAttribute('aria-label', 'Карта тем в 3D');
    const stage = $('stage'); stage.parentNode.insertBefore(cv, stage.nextSibling);
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true }); } catch (e) { renderer = null; }
    if (!renderer) { cv.remove(); return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x060302, 1);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(42, 1, 0.1, 1200);
    TX = textures();
    (function sky() {
      const n = 1600, p = new Float32Array(n * 3), c = new Float32Array(n * 3), col = new T.Color();
      let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < n; i++) {
        const u = rnd() * 2 - 1, a = rnd() * 6.283, rr = 220 + rnd() * 200, q = Math.sqrt(1 - u * u);
        p.set([Math.cos(a) * q * rr, u * rr + 50, Math.sin(a) * q * rr], i * 3);
        col.set(rnd() < 0.75 ? '#FFF2E2' : '#FFC88A').multiplyScalar(0.3 + rnd() * 0.7);
        c.set([col.r, col.g, col.b], i * 3);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3));
      const pts = new T.Points(g, new T.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
      pts.renderOrder = 0; scene.add(pts);
    })();
    const pp = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.2; pp.push(Math.cos(a) * 31, 0, Math.sin(a) * 31, Math.cos(a) * 31, (SEMS - 1) * LAYER, Math.sin(a) * 31); }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(pp), 3));
    pillars = new T.LineSegments(pg, new T.LineBasicMaterial({ color: '#FFB25C', transparent: true, opacity: 0.12, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }));
    pillars.renderOrder = 0; scene.add(pillars);
    for (let s = 1; s <= SEMS; s++) {
      const disk = new T.Mesh(new T.CircleGeometry(31, 72), new T.MeshBasicMaterial({ color: '#FF8A0A', transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      disk.rotation.x = -Math.PI / 2; disk.position.y = (s - 1) * LAYER; disk.userData = { op: 0.03, sem: s }; disk.renderOrder = 0;
      const edge = new T.Mesh(new T.RingGeometry(30.8, 31.1, 96), new T.MeshBasicMaterial({ color: '#FFB25C', transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      edge.rotation.x = -Math.PI / 2; edge.position.y = (s - 1) * LAYER; edge.userData = { op: 0.5, sem: s }; edge.renderOrder = 0;
      scene.add(disk, edge); floors.push(disk, edge);
    }
    ring = sprite(TX.ring, '#FFF1C2', 7);
    beamMat = new T.ShaderMaterial({
      uniforms: { uOp: { value: 0 }, uCol: { value: new T.Color('#FFC46B') } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vec3 n=normalize(normalMatrix*normal); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float uOp; uniform vec3 uCol; varying vec2 vUv; varying float vF; void main(){ float a=(0.5*(1.0-vUv.y)+0.12)*pow(vF,1.2)*uOp; gl_FragColor=vec4(uCol,a); }',
      transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending
    });
    beam = new T.Mesh(new T.CylinderGeometry(1.1, 0.05, 1, 32, 1, true), beamMat); beam.renderOrder = 2; beam.frustumCulled = false; scene.add(beam);
    beamCore = new T.Mesh(new T.CylinderGeometry(0.35, 0.02, 1, 16, 1, true), beamMat); beamCore.renderOrder = 2; beamCore.frustumCulled = false; scene.add(beamCore);
    tipEl = h('div', { class: 'tip3d', role: 'status', hidden: true });
    cv.parentNode.insertBefore(tipEl, cv.nextSibling);
    bindInput();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(cv);
    resize();
    /* шрифты сайта догрузились — перерисовываем подписи */
    if (document.fonts && document.fonts.load) {
      Promise.race([Promise.all(['600 28px "Golos Text"', '28px "Dela Gothic One"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 4000))])
        .then(() => { if (data) { dataKey = ''; setData(data); } });
    }
    return true;
  }
  function resize() {
    if (!cv) return;
    const w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return;
    renderer.setSize(w, hh, false); camera.aspect = w / hh;
    camera.setViewOffset(w, hh, 0, -Math.round((UI_TOP - UI_BOTTOM) / 2), w, hh);
    camera.updateProjectionMatrix();
    const tn = Math.tan(21 * Math.PI / 180), upp = Math.max(56 / w, 52 / Math.max(180, hh - UI_TOP - UI_BOTTOM));
    fitBase = Math.max(45, Math.min(190, upp * hh / (2 * tn)));
    fitRadius = fitBase * floorK;
  }
  /* круг этажа растёт, если темы разошлись дальше (кольца матана), и камера отходит так же */
  function sizeFloors(layers) {
    let far = 0;
    layers.forEach((L) => L.topics.concat(L.exams).concat(L.chapters).forEach((q) => { far = Math.max(far, Math.hypot(q.x, q.y) * S + 4.5); }));
    floorK = Math.max(1, far / 31);
    floors.forEach((m) => m.scale.setScalar(floorK));
    if (pillars) pillars.scale.set(floorK, 1, floorK);
    fitRadius = fitBase * floorK;
  }

  /* ---------- записи: темы, экзамены, связи всех семестров ---------- */
  function clearDyn() {
    dyn.forEach((o) => { scene.remove(o); if (o.material) o.material.dispose(); });
    dyn = []; labels.forEach(dropLabel); labels = [];
    [linkLines, pathLines, examLines].forEach((l) => { if (l) { scene.remove(l); l.geometry.dispose(); l.material.dispose(); } });
    topics = []; exams = []; links = []; byId = new Map();
  }
  function segLines(count, o) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(Math.max(1, count) * 6), 3));
    if (o.colors) g.setAttribute('color', new T.BufferAttribute(new Float32Array(Math.max(1, count) * 6), 3));
    const m = o.dashed ? new T.LineDashedMaterial({ color: o.color, dashSize: 0.1, gapSize: 0.9, transparent: true, depthWrite: false, depthTest: false })
      : new T.LineBasicMaterial({ color: o.color || 0xffffff, vertexColors: !!o.colors, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending });
    const l = new T.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 1; scene.add(l); return l;
  }
  function setData(d) {
    data = d;
    if (!ready) return;
    const key = JSON.stringify(d.layers);
    cur = d.sem;
    if (key === dataKey) return;
    dataKey = key;
    clearDyn();
    sizeFloors(d.layers);
    const V = () => new T.Vector3();
    d.layers.forEach((L) => {
      const y0 = (L.n - 1) * LAYER;
      L.topics.forEach((t0) => {
        const t = Object.assign({ kind: 'topic', sem: L.n, ph: (idHash(t0.id) % 628) / 100 }, t0);
        t.p = new T.Vector3(t.x * S, y0 + 0.3 + t.g * 1.6, t.y * S);
        t.halo = sprite(TX.glow, SEC[t.sec].color, 3, dyn); t.core = sprite(TX.core, '#FFF3E0', 4, dyn); t.spark = sprite(TX.spark, '#FFFFFF', 5, dyn);
        const sz = 0.78 + 0.4 * t.g, hs = 2.6 * sz * (1.2 + 0.9 * t.g), cs = 0.95 * sz;
        [t.halo, t.core, t.spark].forEach((s) => s.position.copy(t.p));
        t.halo.scale.set(hs, hs, 1); t.core.scale.set(cs, cs, 1); t.spark.scale.set(2.4, 2.4, 1);
        topics.push(t); byId.set(t.id, t);
        const lab = makeLabel(t, (sel) => topicTex(t, sel), 0.36, [0.5, 1]); lab.gap = 0.32; lab.cull = true;
      });
      L.exams.forEach((x0) => {
        const x = Object.assign({ kind: 'exam', sem: L.n }, x0);
        x.p = new T.Vector3(x.x * S, y0 + 2.6, x.y * S);
        /* зимой звезда синяя, летом жёлтая */
        x.star = sprite(x.season === 'winter' ? TX.starWinter : x.season === 'summer' ? TX.starSummer : TX.star, '#FFFFFF', 5, dyn); x.star.position.copy(x.p);
        exams.push(x); byId.set(x.id, x);
        const wint = x.season === 'winter';
        makeLabel(x, () => textTex([{ text: x.word, px: 30, font: 'PX ' + FONT_MAP, color: wint ? '#E2F5FF' : '#FFE7A0', glow: wint ? 'rgba(150,210,255,.95)' : 'rgba(255,190,60,.95)', lh: 1.25 }]
          .concat(x.small ? [{ text: x.small, px: 17, font: '600 PX ' + FONT_BODY, color: '#FFE2B0', lh: 1.4 }] : []), { glow: 14 }), 1.15, [0.5, 1]).gap = 1.4;
      });
      L.chapters.forEach((c) => {
        const q = { kind: 'chap', sem: L.n, p: new T.Vector3(c.x * S, y0, c.y * S) };
        makeLabel(q, (full) => textTex([{ text: c.name.toUpperCase(), px: 40, font: 'PX ' + FONT_MAP, color: c.color, glow: c.color, lh: 1.2 }]
          .concat(full && c.sub ? [{ text: c.sub, px: 18, font: '600 PX ' + FONT_BODY, color: c.color, lh: 1.4, wrap: 300 }] : []), { glow: 18 }), 0.95, [0.5, 0.5]);
      });
      // туманности раздела — как на плоской карте
      SEC_IDS.forEach((k) => {
        const pts = L.topics.filter((t) => t.sec === k).concat(L.exams.filter((x) => x.sec === k), [CLUSTER[k]]);
        const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
        let r = 900; pts.forEach((p) => { r = Math.max(r, Math.hypot(p.x - cx, p.y - cy) + 650); });
        [[0, 0, 1, 1, 0, 0.5], [0.32, -0.22, 0.62, 0.52, 1, 0.42], [-0.3, 0.26, 0.55, 0.48, 0, 0.36], [0.05, 0.05, 0.3, 0.26, 1, 0.3]].forEach((q) => {
          const m = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ map: TX.neb, color: new T.Color(NEB[k][q[4]]), transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }));
          m.rotation.x = -Math.PI / 2; m.renderOrder = 0;
          m.position.set((cx + q[0] * r) * S, y0 - 0.05, (cy + q[1] * r) * S); m.scale.set(r * q[2] * 1.15 * S, r * q[3] * 0.9 * S, 1);
          m.userData = { neb: q[5] * (L.topics.length || L.exams.length ? 0.55 : 0.18), sem: L.n };
          scene.add(m); dyn.push(m);
        });
      });
      // названия разделов на каждом этаже, на пустом — «пока пусто»
      SEC_IDS.forEach((k) => {
        const q = { kind: 'title', sem: L.n, p: new T.Vector3(TITLE_AT[k].x * S, y0, TITLE_AT[k].y * S) };
        makeLabel(q, () => textTex([{ text: SEC[k].name, px: 56, font: 'PX ' + FONT_MAP, color: SEC[k].color, glow: SEC[k].color, lh: 1.25 }], { glow: 24 }), 1.05, [0.5, 0.5]);
        if (!L.topics.some((t) => t.sec === k) && !L.exams.some((x) => x.sec === k)) {
          const e = { kind: 'empty', sem: L.n, p: new T.Vector3(CLUSTER[k].x * S, y0, CLUSTER[k].y * S) };
          makeLabel(e, () => textTex([{ text: 'пока пусто', px: 28, font: '500 PX ' + FONT_BODY, color: 'rgba(255,240,220,.7)' }], {}), 0.9, [0.5, 0.5]);
        }
      });
      const fl = { kind: 'layer', sem: L.n, p: new T.Vector3(Math.sin(0.55) * 32, y0, Math.cos(0.55) * 32) }; // край этажа, ближний к камере
      makeLabel(fl, (here) => textTex([{ text: semName(L.n), px: 26, font: '600 PX ' + FONT_BODY, color: here ? '#1F0C00' : '#CDB6A0' }], { bg: here ? '#FFD23B' : 'rgba(6,3,2,.7)', pad: 18, padY: 0.7, radius: 22 }), 1.3, [0.5, 0.5]);
      L.links.forEach((l) => { if (byId.has(l.a) && byId.has(l.b)) links.push(Object.assign({ kind: 'why' }, l)); });
    });
    const main = links.filter((l) => !l.trail), trails = links.filter((l) => l.trail);
    linkLines = segLines(main.length, { colors: true });
    const pa = linkLines.geometry.attributes.position.array, ca = linkLines.geometry.attributes.color.array, col = new T.Color();
    main.forEach((l, i) => { const a = byId.get(l.a).p, b = byId.get(l.b).p; pa.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); col.set(SEC[byId.get(l.a).sec].color); ca.set([col.r, col.g, col.b, col.r, col.g, col.b], i * 6); });
    pathLines = segLines(trails.length, { dashed: true, color: SEC.math.color });
    const ta = pathLines.geometry.attributes.position.array;
    trails.forEach((l, i) => { const a = byId.get(l.a).p, b = byId.get(l.b).p; ta.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); });
    pathLines.computeLineDistances();
    examLines = segLines(40, { color: '#FFD23B' });
    links.forEach((l, i) => {
      const A = byId.get(l.a), B = byId.get(l.b);
      l.p = new T.Vector3().lerpVectors(A.p, B.p, 0.5); l.sem = A.sem;
      if (!l.why) return;
      const m = new T.Mesh(new T.OctahedronGeometry(0.3), new T.MeshBasicMaterial({ color: '#2A1A0E', transparent: true, depthWrite: false, depthTest: false }));
      m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: '#FFE296', transparent: true, depthTest: false })));
      m.position.copy(l.p); m.rotation.set(0.35, i, 0); m.renderOrder = 4; scene.add(m); dyn.push(m); l.mesh = m;
    });
    shown = new Set(); cullDirty = true;
    if (tipFor && !links.includes(tipFor)) closeTip();
  }

  /* ---------- камера ---------- */
  const goal = (n) => ({ ty: (n - 1) * LAYER, r: fitRadius, phi: 1.12, tx: 0, tz: 0.5 });
  function lerpTo(a, b, f) { return a + (b - a) * f; }
  function toSem(n) { cur = n; closeTip(); anim = goal(n); all = false; }
  let all = false;
  function toggleAll() {
    all = !all; closeTip();
    anim = all ? { ty: (SEMS - 1) * LAYER / 2, r: fitRadius * 2.1, phi: 1.42, tx: 0, tz: 0 } : goal(cur);
    return all;
  }
  function focusOn(id) {
    const it = byId.get(id);
    if (!it) { anim = goal(cur); return; }
    anim = { tx: it.p.x, tz: it.p.z + 1.5, ty: (it.sem - 1) * LAYER, r: Math.min(fitRadius, it.kind === 'exam' ? 48 : 30), phi: 0.95 };
  }
  function zoomBy(f) { anim = null; st.r = Math.max(6, Math.min(260 * floorK, st.r * f)); }

  /* ---------- нажатия, пальцы, мышь, клавиши ---------- */
  const tmp = { v: null };
  function screenOf(p, out) {
    tmp.v.copy(p).project(camera);
    out.x = (tmp.v.x + 1) / 2 * cv.clientWidth; out.y = (1 - tmp.v.y) / 2 * cv.clientHeight; out.z = tmp.v.z;
    return out;
  }
  function pickAt(x, y) {
    let best = null, bd = 1e9; const sp = {};
    const test = (it, rad) => { if (it.sem !== cur) return; screenOf(it.p, sp); if (sp.z > 1 || sp.z < -1) return; const d = Math.hypot(sp.x - x, sp.y - y); if (d < rad && d < bd) { bd = d; best = it; } };
    topics.forEach((t) => test(t, 24));
    exams.forEach((q) => test(q, 32));
    links.forEach((l) => { if (l.mesh && l.mesh.visible) test(l, 18); });
    if (best) return best;
    for (const L of labels) {
      if (L.a < 0.5 || !L.rect || !(L.it.kind === 'topic' || L.it.kind === 'layer')) continue;
      const r = L.rect; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return L.it;
    }
    return null;
  }
  function choose(it) {
    cullDirty = true;
    if (!it) { closeTip(); api.clear(); return; }
    if (it.kind === 'layer') { if (it.sem !== cur) api.jumpSem(it.sem); return; }
    if (it.kind === 'why') { openTip(it); return; }
    closeTip();
    if (it.kind === 'exam') api.exam(it.id); else api.pick(it.id);
  }
  function openTip(l) {
    tipFor = l;
    tipEl.replaceChildren(h('b', null, byId.get(l.a).title + ' ↔ ' + byId.get(l.b).title), h('span', null, l.why),
      h('button', { class: 'close', 'aria-label': 'Закрыть пояснение', onclick: closeTip }, '×'));
    tipEl.hidden = false;
  }
  function closeTip() { tipFor = null; if (tipEl) tipEl.hidden = true; }

  const ptrs = new Map(); let down = null, moved = 0, pinch = null;
  const keys = new Set(), vel = { x: 0, y: 0, z: 0 };
  function rotate(dx, dy) { anim = null; st.theta -= dx * 0.006; st.phi = Math.max(0.15, Math.min(1.5, st.phi - dy * 0.005)); }
  function pan(dx, dy) {
    anim = null;
    const kk = 2 * st.r * Math.tan(21 * Math.PI / 180) / cv.clientHeight;
    const rx = Math.cos(st.theta), rz = -Math.sin(st.theta), fx = Math.sin(st.theta), fz = Math.cos(st.theta);
    const fy = 1 / Math.max(0.35, Math.cos(st.phi) + 0.3);
    st.tx = Math.max(-45, Math.min(45, st.tx - (rx * dx + fx * dy * fy) * kk)); st.tz = Math.max(-45, Math.min(45, st.tz - (rz * dx + fz * dy * fy) * kk));
  }
  let ray = null, plane = null, hit = null;
  function zoomAt(f, x, y) {
    anim = null;
    const nr = Math.max(6, Math.min(260 * floorK, st.r * f)), ff = nr / st.r;
    ray.setFromCamera({ x: x / cv.clientWidth * 2 - 1, y: -(y / cv.clientHeight) * 2 + 1 }, camera);
    plane.constant = -(cur - 1) * LAYER;
    if (ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < 34) {
      st.tx = Math.max(-45, Math.min(45, st.tx + (hit.x - st.tx) * (1 - ff))); st.tz = Math.max(-45, Math.min(45, st.tz + (hit.z - st.tz) * (1 - ff)));
    }
    st.r = nr;
  }
  const FLY = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
  function bindInput() {
    ray = new T.Raycaster(); plane = new T.Plane(new T.Vector3(0, 1, 0), 0); hit = new T.Vector3(); tmp.v = new T.Vector3();
    const local = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const info = () => { const a = Array.from(ptrs.values()); return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ничего */ }
      ptrs.set(e.pointerId, local(e));
      if (ptrs.size === 1) { down = local(e); moved = 0; } else { pinch = info(); moved = 99; }
    });
    cv.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const q = local(e), dx = q.x - p.x, dy = q.y - p.y; p.x = q.x; p.y = q.y;
      if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) rotate(dx, dy); }
      else if (ptrs.size === 2 && pinch) { const n = info(); zoomAt(pinch.d / n.d, n.x, n.y); pan(n.x - pinch.x, n.y - pinch.y); pinch = n; }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      const q = local(e);
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!ptrs.size && down && moved <= 6 && e.type === 'pointerup') choose(pickAt(q.x, q.y));
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const q = local(e); zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), q.x, q.y); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!on || !FLY.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      if ($('map').hidden || $('layers').childElementCount || !$('courses').hidden) return;
      const t = e.target, tag = (t && t.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if ((tag === 'BUTTON' || tag === 'A') && (e.code === 'Space' || e.code === 'Enter')) return;
      keys.add(e.code); e.preventDefault();
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());
  }
  const kd = (a) => (keys.has(a) ? 1 : 0);
  function fly(dt) {
    const mv = kd('KeyW') - kd('KeyS'), side = kd('KeyD') - kd('KeyA');
    const upd = Math.max(kd('Space'), kd('KeyE')) - Math.max(kd('ShiftLeft'), kd('ShiftRight'), kd('KeyQ'));
    const turn = kd('ArrowRight') - kd('ArrowLeft'), tilt = kd('ArrowUp') - kd('ArrowDown');
    if (mv || side || upd || turn || tilt) anim = null;
    st.theta += turn * dt * 1.5; st.phi = Math.max(0.15, Math.min(1.5, st.phi + tilt * dt * 1.1));
    const speed = Math.max(5, Math.min(45, st.r * 0.55)), f = Math.min(1, dt * 7);
    const fx = -Math.sin(st.phi) * Math.sin(st.theta), fy = -Math.cos(st.phi), fz = -Math.sin(st.phi) * Math.cos(st.theta); // куда смотрит камера
    const rx = Math.cos(st.theta), rz = -Math.sin(st.theta);
    vel.x = lerpTo(vel.x, (fx * mv + rx * side) * speed, f);
    vel.y = lerpTo(vel.y, fy * mv * speed + upd * speed * 0.8, f);
    vel.z = lerpTo(vel.z, (fz * mv + rz * side) * speed, f);
    if (Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.z) < 1e-3) return;
    st.tx = Math.max(-45, Math.min(45, st.tx + vel.x * dt)); st.tz = Math.max(-45, Math.min(45, st.tz + vel.z * dt));
    st.ty = Math.max(-6, Math.min((SEMS - 1) * LAYER + 8, st.ty + vel.y * dt));
    /* долетел до другого этажа — переключатель курсов показывает его */
    if (Math.abs(vel.y) > 0.3) { const n = Math.max(1, Math.min(SEMS, Math.round(st.ty / LAYER) + 1)); if (n !== cur) { cur = n; closeTip(); api.setSem(n); } }
  }

  /* ---------- кадр ---------- */
  let lastT = 0, time = 0, still = 0, cullDirty = true, shown = new Set();
  const lastCam = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
  function loop(now) {
    if (!on || $('map').hidden) {
      loopOn = false;
      /* ушли с карты (например, на страницу темы со своей 3D-моделью) — подписи освобождают память, вернёмся — нарисуются снова */
      labels.forEach((L) => { L.s.visible = false; L.a = 0; if (L.s.material.map) { L.s.material.map = null; L.s.material.needsUpdate = true; } freeTex(L.main); freeTex(L.alt); });
      return;
    }
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, ((now || 0) - lastT) / 1000 || 0.016); lastT = now || 0; time += reduce() ? 0 : dt;
    fly(dt);
    if (anim) {
      const f = reduce() ? 1 : Math.min(1, dt * 4); let done = true;
      Object.keys(anim).forEach((k) => { st[k] = lerpTo(st[k], anim[k], f); if (Math.abs(st[k] - anim[k]) > 0.01) done = false; });
      if (done) { anim = null; if (after) { const cb = after; after = null; cb(); return; } }
    }
    frame(dt);
  }
  function frame(dt) {
    const s = api.state(); cur = s.sem;
    const hot = s.hot || new Set(), focus = !!s.focusX, selT = s.sel ? byId.get(s.sel) : null, selX = s.focusX ? byId.get(s.focusX) : null;
    camera.position.set(st.tx + st.r * Math.sin(st.phi) * Math.sin(st.theta), st.ty + st.r * Math.cos(st.phi), st.tz + st.r * Math.sin(st.phi) * Math.cos(st.theta));
    camera.lookAt(st.tx, st.ty, st.tz);
    const mvd = Math.abs(camera.position.x - lastCam.x) + Math.abs(camera.position.y - lastCam.y) + Math.abs(camera.position.z - lastCam.z) + Math.abs(st.tx - lastCam.tx) + Math.abs(st.ty - lastCam.ty) + Math.abs(st.tz - lastCam.tz);
    lastCam.x = camera.position.x; lastCam.y = camera.position.y; lastCam.z = camera.position.z; lastCam.tx = st.tx; lastCam.ty = st.ty; lastCam.tz = st.tz;
    if (mvd > 0.004) { still = 0; cullDirty = true; } else still += dt;
    const wOf = (sem) => (sem === cur ? 1 : 0.22);

    topics.forEach((t) => {
      const w = wOf(t.sem);
      let o = 0.78 + 0.22 * t.g;
      if (t.due) o = (0.58 + 0.2 * t.g) + (0.2 + 0.02 * t.g) * (0.5 + 0.5 * Math.sin(time * 2.4 + t.ph));
      if (focus && !hot.has(t.id)) o *= 0.22;
      if (selT === t || hot.has(t.id)) o = 1;
      o *= w;
      t.halo.material.opacity = o * 0.75; t.core.material.opacity = o; t.spark.material.opacity = o;
      t.spark.visible = t.g >= 0.8;
    });
    exams.forEach((x, i) => {
      const pulse = 1 + 0.09 * Math.sin(time * 2 + i);
      x.star.scale.set(7.5 * pulse, 7.5 * pulse, 1); x.star.material.opacity = (focus && selX !== x ? 0.35 : 1) * wOf(x.sem);
    });
    dyn.forEach((m) => { if (m.userData && m.userData.neb != null) m.material.opacity = m.userData.neb * (m.userData.sem === cur ? 1 : 0.3) * (focus ? 0.7 : 1); });
    floors.forEach((m) => { m.material.opacity = m.userData.op * (m.userData.sem === cur ? 1 : 0.35); });
    linkLines.material.opacity = 0.5 * (focus ? 0.3 : 1);
    pathLines.material.opacity = 0.6 * (focus ? 0.3 : 1);
    links.forEach((l) => {
      if (!l.mesh) return;
      const near = l.sem === cur && camera.position.distanceTo(l.p) < 40;
      const o = (near || tipFor === l ? 1 : 0) * (focus && !(hot.has(l.a) && hot.has(l.b)) ? 0.15 : 0.95);
      l.mesh.rotation.y += reduce() ? 0 : dt * 0.9;
      const k = tipFor === l ? 1.6 : 1; l.mesh.scale.set(k, k, k);
      l.mesh.material.opacity = o; l.mesh.children[0].material.opacity = o * 0.8; l.mesh.visible = o > 0.01;
    });
    const ea = examLines.geometry.attributes.position.array; ea.fill(0);
    if (selX) { let i = 0; (selX.hot || []).slice(0, 40).forEach((id) => { const t = byId.get(id); if (t) { ea.set([selX.p.x, selX.p.y, selX.p.z, t.p.x, t.p.y, t.p.z], i); i += 6; } }); }
    examLines.geometry.attributes.position.needsUpdate = true;
    examLines.material.opacity = 0.5 * (0.75 + 0.25 * Math.sin(time * 3));

    const target = selT || selX;
    ring.visible = !!target;
    if (target) { ring.position.copy(target.p); const rs = target.kind === 'exam' ? 5.5 : 2.6 + target.g * 0.9; ring.scale.set(rs, rs, 1); ring.material.opacity = 0.9; }
    /* глаз смотрит на выбранную звезду; луч — объёмный конус из зрачка */
    const sp = {}, w = cv.clientWidth, hh = cv.clientHeight;
    let from = null;
    if (target) { screenOf(target.p, sp); from = api.eye(sp.z <= 1 ? { x: sp.x, y: sp.y } : null); } else api.eye(null);
    const bo = selT && from ? 1 : 0;
    beamMat.uniforms.uOp.value += (bo - beamMat.uniforms.uOp.value) * Math.min(1, dt * 6);
    beam.visible = beamCore.visible = beamMat.uniforms.uOp.value > 0.01 && !!selT && !!from;
    if (beam.visible) {
      const v = new T.Vector3(from.x / w * 2 - 1, -(from.y / hh) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
      const a = camera.position.clone().addScaledVector(v, 6), b = selT.p.clone().sub(a), len = b.length(); b.normalize();
      [beam, beamCore].forEach((m) => { m.position.copy(a).addScaledVector(b, len / 2); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b); m.scale.set(1, len, 1); });
    }

    /* подписи */
    const tanH = Math.tan(camera.fov * Math.PI / 360);
    labels.forEach((L) => {
      const it = L.it, d = camera.position.distanceTo(it.p); let wt = 0;
      if (it.kind === 'topic') {
        const near = Math.max(0, Math.min(1, (46 - d) / 10));
        wt = wOf(it.sem) * (it.sem !== cur ? 0 : 1) * (selT === it || hot.has(it.id) ? 1 : near) * (focus && !hot.has(it.id) && selT !== it ? 0.25 : 1);
        useAlt(L, selT === it);
      } else if (it.kind === 'exam') wt = wOf(it.sem) * (focus && selX !== it ? 0.35 : 1);
      else if (it.kind === 'title') wt = (it.sem === cur ? 1 : all ? 0.4 : 0.1) * (focus ? 0.5 : 1);
      else if (it.kind === 'chap') { wt = (it.sem === cur ? 0.6 : 0.12) * (focus ? 0.5 : 1); useAlt(L, d < 40); }
      else if (it.kind === 'layer') { wt = 1; useAlt(L, it.sem === cur); }
      else wt = it.sem === cur ? 1 : 0;
      L.want = wt;
      L.s.position.copy(it.p);
      sizeLabel(L, d);
      screenOf(it.p, sp);
      const ppu = hh / (2 * d * tanH), hp = L.s.scale.y * ppu, wp = L.s.scale.x * ppu;
      L.rect = sp.z > 1 ? null : { x: sp.x - wp * L.s.center.x, y: sp.y - hp * (1 - L.s.center.y), w: wp, h: hp, d: d };
    });
    /* тесные подписи тем прячутся; набор меняется, только когда камера остановилась, поэтому ничего не мигает */
    const prio = (L) => (L.it === selT ? -2 : hot.has(L.it.id) ? -1 : 0);
    const cand = labels.filter((L) => L.cull && L.want > 0.05 && L.rect).sort((a, b) => prio(a) - prio(b) || a.rect.d - b.rect.d);
    const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    if (cullDirty && still > 0.18) { shown = new Set(); cullDirty = false; }
    const placed = cand.filter((L) => shown.has(L)).map((L) => L.rect)
      .concat(labels.filter((L) => (L.it.kind === 'exam' || L.it.kind === 'title') && L.want > 0.3 && L.rect).map((L) => L.rect));
    cand.forEach((L) => { if (!shown.has(L) && (L.it === selT || !placed.some((r) => ov(r, L.rect)))) { shown.add(L); placed.push(L.rect); } });
    const nowT = performance.now();
    labels.forEach((L) => {
      const goalA = L.cull && !shown.has(L) ? 0 : L.want;
      L.a += (goalA - L.a) * Math.min(1, dt * 9);
      L.s.material.opacity = L.a; L.s.visible = L.a > 0.01;
      L.s.renderOrder = L.it === selT ? 9 : 8;
      showTex(L, nowT);
    });
    shown.forEach((L) => { if (!(L.want > 0.05)) shown.delete(L); });
    renderer.render(scene, camera);
  }
  function start() {
    if (loopOn) return;
    loopOn = true; lastT = performance.now();
    requestAnimationFrame(loop);
  }

  return {
    /* включить: грузим three.js (если ещё нет), карта плавно наклоняется */
    show: async function (a, d) {
      api = a; on = true;
      if (failed) return false;
      if (!ready) {
        const ok = await loadThree();
        if (!on) return false;
        if (!ok || !init()) { failed = !ok ? false : true; on = false; return false; }
        ready = true;
      }
      cv.hidden = false;
      resize();
      setData(d || data);
      st.ty = (cur - 1) * LAYER; st.tx = 0; st.tz = 0.5; st.theta = 0.55; st.r = fitRadius; st.phi = 0.03;
      anim = goal(cur); after = null;
      if (pend !== null) { const id = pend; pend = null; focusOn(id); }
      start();
      return true;
    },
    /* выключить: камера опускается сверху, потом показывается плоская карта */
    hide: function (done, instant) {
      closeTip(); keys.clear(); pend = null;
      if (!ready || !on) { on = false; if (cv) cv.hidden = true; if (done) done(); return; }
      after = () => { on = false; cv.hidden = true; if (done) done(); };
      anim = { phi: 0.03, theta: 0, r: fitRadius, tx: 0, tz: 0, ty: (cur - 1) * LAYER };
      const finish = () => { if (!after) return; anim = null; const cb = after; after = null; cb(); };
      if (instant || reduce() || !loopOn) finish();
      else setTimeout(finish, 900); /* на медленном телефоне не ждём, пока камера доедет до конца */
    },
    setData: setData,
    resume: function () { if (on && ready) { resize(); start(); } },
    toSem: function (n) { if (ready) toSem(n); },
    toggleAll: function () { return ready ? toggleAll() : false; },
    focusOn: function (id) { if (ready && on) focusOn(id); else pend = id; },
    zoomBy: function (f) { if (ready) zoomBy(f); },
    reset: function () { if (ready) { closeTip(); all = false; anim = goal(cur); } },
    /* где на экране звезда (для проверок) */
    where: function (id) { const it = ready && byId.get(id); if (!it) return null; const sp = {}; screenOf(it.p, sp); return sp; },
    isOn: () => on && ready,
    loading: () => on && !ready
  };
})();
/* для проверок: где на экране звезда темы в 3D */
window.__map3dWhere = (id) => Map3D.where(id);
