/* ---------- витрина темы: лёгкая 3D-модель по теме ----------
   Модель выбирается по названию темы (atom, flask, field…), материал — светлая «керамика» в пупырышках,
   край подсвечен цветом предмета. Библиотека three.js грузится только при первом открытии темы.
   Холст один на весь сайт: при переходе между темами меняется только сцена. */
const STAGE_KINDS = {
  chem: [[/гальванич|электродн|нернст|ряд напряжен/, 'galvanic'], [/электролиз|рафинирован/, 'electrolysis'],
    [/источник\S* тока|аккумулятор|батаре|топливн\S* элемент/, 'battery'],
    [/атом|электрон|орбитал|квантов|изотоп|периодическ|ядр/, 'atom'], [/кристалл|решётк|решетк|металл|тв[её]рд/, 'lattice'],
    [/связ|молекул|гибридиз|полярн|изомер|органич/, 'molecule'],
    [/раствор|концентрац|кислот|основани|сол[иья]|электролит|гидролиз|равновеси|реакци|скорост|окисл|восстанов|овр|термохим|энтальпи|энерги/, 'flask']],
  /* темы алгебры и ФНП проверяются раньше общих слов (иначе «ряд Тейлора» уйдёт в «предел», а «матрица» — в «векторы») */
  math: [[/нескольких переменн|частн\S* производн|фнп/, 'surface'], [/тейлор|маклорен/, 'taylor'],
    [/определител/, 'det'], [/обратн\S* матриц/, 'inverse'], [/ранг|базисн\S* минор|элементарн\S* преобраз/, 'stairs'],
    [/однородн\S* слау|фундаментальн/, 'planesline'], [/слау|систем\S* линейн|крамер|кронекер/, 'planes'],
    [/линейн\S* пространств/, 'span'], [/линейн\S* зависим/, 'lindep'], [/базис|координат|проекци/, 'basis'],
    [/скалярн/, 'dot'], [/векторн\S* произвед/, 'cross'], [/смешанн/, 'mixed'], [/матриц/, 'matrix'],
    [/кривы\S* втор|эллипс|гипербол|парабол/, 'conics'], [/тригонометрическ|показательн|муавр|эйлер/, 'euler'],
    [/комплексн/, 'complex'], [/многочлен|безу|основн\S* теорем\S* алгебр/, 'poly'], [/вектор/, 'vecsum'],
    [/интеграл|первообразн|площад/, 'integral'], [/(^|[^а-яё])предел|последовательн|бесконечно мал|непрерывн|асимптот|(^|[^а-яё])ряд/, 'limit'],
    [/матриц|определител|вектор|линейн|систем|пространств|комплексн/, 'vectors'],
    [/производн|касательн|дифференц|лопитал|экстремум|монотонн|выпукл|тейлор|о среднем|ролл|лагранж|коши|функци/, 'derivative']],
  phys: [[/вращ|момент|инерци|гироскоп/, 'spinner'], [/работ|энерги|мощност/, 'energy'], [/импульс|столкнов|центр масс|ньютон|(^|[^а-яё])сил[аыуе]?([^а-яё]|$)|динамик/, 'cradle'],
    [/(^|[^а-яё])ток|сопротивлен|магнит|индукц|проводник|катушк|закон ома/, 'coil'], [/поле|заряд|кулон|гаусс|потенциал|диэлектр|конденсатор|диполь|электр/, 'field'],
    [/кинематик|скорост|ускорен|перемещен|вектор|движени/, 'arrows']]
};
const STAGE_DEFAULT = { chem: 'atom', math: 'derivative', phys: 'field' };
function stageKind(t) {
  if (t.kind === 'exam') return 'star';
  const list = STAGE_KINDS[t.section] || [];
  for (const src of [str(t.title), str(t.about)]) {
    const s = src.toLowerCase();
    for (const [re, k] of list) if (re.test(s)) return k;
  }
  return STAGE_DEFAULT[t.section] || 'atom';
}

const Stage3D = (() => {
  let renderer = null, scene = null, camera = null, root = null, tick = null, want = null, shown = '', canvas = null;
  let beadsNow = null, shares = [];
  let visible = true, active = false, t = 0, clock = null, obs = null, lights = {}, PEB = null;
  const drag = { on: false, x: 0, y: 0, vy: 0, ry: 0, rx: 0 };
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const load = () => loadThree(); /* общий загрузчик three.js — в 42-map3d.js */
  function pebble() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 7) for (let x = (y / 7 % 2) * 3.5; x < 256; x += 7) {
      const r = 2.1 + Math.random() * 0.6, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(1, '#808080'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 2);
    return tx;
  }
  function init(cv) {
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { renderer = null; return false; }
    canvas = cv;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50); camera.position.set(0, 0, 9);
    scene.add(new THREE.HemisphereLight(0xFFF1E0, 0x1A0C05, 0.9));
    const key = new THREE.DirectionalLight(0xFFF6EC, 2.6); key.position.set(-4, 5, 6); scene.add(key);
    lights.rim = new THREE.DirectionalLight(0xffffff, 5); lights.rim.position.set(4, 1.5, -5); scene.add(lights.rim);
    lights.low = new THREE.PointLight(0xffffff, 16, 12); lights.low.position.set(2.5, -3, 2); scene.add(lights.low);
    PEB = pebble();
    clock = new THREE.Clock();
    const resize = () => {
      const w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return;
      renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.fov = w / hh < 0.9 ? 36 : 30; camera.updateProjectionMatrix();
    };
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(cv);
    resize();
    cv.addEventListener('pointerdown', (e) => { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ничего */ } });
    cv.addEventListener('pointermove', (e) => {
      if (!drag.on) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      drag.vy = dx * 0.008; drag.ry += dx * 0.008; drag.rx = Math.max(-0.5, Math.min(0.5, drag.rx + dy * 0.004));
    });
    const up = () => { drag.on = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    if ('IntersectionObserver' in window) { obs = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; }); obs.observe(cv); }
    renderer.setAnimationLoop(frame);
    return true;
  }
  function frame() {
    if (!active || !visible || document.hidden || !root) { if (clock) clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!reduce()) t += dt;
    if (!drag.on) { drag.vy *= 0.94; drag.ry += drag.vy + (reduce() ? 0 : dt * 0.12); drag.rx *= 0.97; }
    root.rotation.y = drag.ry; root.rotation.x = drag.rx;
    if (tick) tick(t);
    renderer.render(scene, camera);
  }

  /* ----- материалы ----- */
  let COL = null;
  const BONE = () => new THREE.Color(0xE6D9C6);
  const bone = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ color: BONE(), roughness: 0.6, sheen: 1, sheenRoughness: 0.45, sheenColor: COL.clone(), clearcoat: 0.15, clearcoatRoughness: 0.6 }, o || {}));
  const tinted = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ color: COL.clone().lerp(BONE(), 0.35), roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5 }, o || {}));
  const glow = (k) => new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: k, roughness: 0.3 });
  const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0xF4EEE6, roughness: 0.15, transparent: true, opacity: 0.28, side: THREE.DoubleSide, sheen: 1, sheenColor: COL.clone(), depthWrite: false });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tube = (pts, r, m, seg) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg || 160, r, 12), m);
  function arrow(from, to, r, m) {
    const g = new THREE.Group(), d = to.clone().sub(from), len = d.length();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(0.01, len - r * 5), 14), m);
    body.position.y = (len - r * 5) / 2; g.add(body);
    const head = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, r * 6, 18), m); head.position.y = len - r * 3; g.add(head);
    g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return g;
  }
  function axes(len, m) {
    const g = new THREE.Group();
    g.add(arrow(V(-len, 0, 0), V(len + 0.2, 0, 0), 0.028, m));
    g.add(arrow(V(0, -len * 0.55, 0), V(0, len * 0.8, 0), 0.028, m));
    return g;
  }

  /* стрелка, которую можно двигать каждый кадр: set(откуда, куда) */
  function darrow(m, r) {
    const g = new THREE.Group(), bg = new THREE.CylinderGeometry(r, r, 1, 12); bg.translate(0, 0.5, 0);
    const body = new THREE.Mesh(bg, m), head = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, r * 6, 16), m); g.add(body, head);
    g.set = (from, to) => {
      const d = to.clone().sub(from), len = Math.max(1e-3, d.length()), hl = Math.min(r * 6, len * 0.5);
      g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(len));
      body.scale.y = Math.max(0.001, len - hl); head.scale.setScalar(hl / (r * 6)); head.position.y = len - hl / 2;
    };
    return g;
  }
  /* пунктир между двумя точками, тоже двигается: set(a, b) */
  function dline(op) {
    const geo = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]);
    const l = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: BONE(), dashSize: 0.07, gapSize: 0.06, transparent: true, opacity: op || 0.75 }));
    l.set = (a, b) => { const p = geo.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; geo.computeBoundingSphere(); l.computeLineDistances(); };
    return l;
  }
  /* плитки матрицы n×m: [строка][столбец], центр в (cx, cy) */
  function tiles(g, n, m, cx, cy, sp, geo, mat) {
    const out = [];
    for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j < m; j++) { const t = new THREE.Mesh(geo, mat); t.position.set(cx + (j - (m - 1) / 2) * sp, cy - (i - (n - 1) / 2) * sp, 0); g.add(t); row.push(t); } out.push(row); }
    return out;
  }
  function plane(w, h, m) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); }
  const sheet = (k, op) => new THREE.MeshStandardMaterial({ color: COL.clone().lerp(BONE(), k), emissive: COL.clone(), emissiveIntensity: 0.25, transparent: true, opacity: op || 0.3, side: THREE.DoubleSide, depthWrite: false, roughness: 0.4 });
  const smooth = (x) => x * x * (3 - 2 * x);
  /* заливка многоугольника, который меняется каждый кадр (без нормалей, поэтому без освещения) */
  const fillMat = (k, op) => new THREE.MeshBasicMaterial({ color: COL.clone().lerp(BONE(), k), transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });

  /* ----- модели: каждая возвращает [группа, анимация(t), положение, масштаб, наклон] ----- */
  const B = {
    atom() {
      const g = new THREE.Group(), nuc = new THREE.Group(), sg = new THREE.SphereGeometry(0.23, 36, 24);
      const mb = bone({ bumpMap: PEB, bumpScale: 1.2 }), mt = tinted({ bumpMap: PEB, bumpScale: 1.2 });
      const pts = [[0, 0, 0]];
      for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 14 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; pts.push([Math.cos(a) * r * 0.3, y * 0.3, Math.sin(a) * r * 0.3]); }
      pts.forEach((p, i) => { const m = new THREE.Mesh(sg, i % 2 ? mt : mb); m.position.set(p[0], p[1], p[2]); nuc.add(m); });
      g.add(nuc);
      const R = 1.55, ring = new THREE.TorusGeometry(R, 0.016, 10, 200), eg = new THREE.SphereGeometry(0.085, 20, 14), els = [];
      [[Math.PI / 2, 0, 0], [Math.PI / 2 + 0.2, 0, Math.PI / 3], [Math.PI / 2 - 0.2, 0, -Math.PI / 3]].forEach((r, i) => {
        const piv = new THREE.Group(); piv.rotation.set(r[0], r[1], r[2]);
        piv.add(new THREE.Mesh(ring, bone({ roughness: 0.4 })));
        const e = new THREE.Mesh(eg, glow(2)); piv.add(e); els.push([e, i * 2.1, 0.9 + i * 0.25]); g.add(piv);
      });
      return [g, (tt) => { els.forEach(([e, ph, sp]) => { const a = ph + tt * sp; e.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); }); nuc.rotation.y = tt * 0.15; }, [0.3, -0.75], 1.4, [0.35, 0, 0.12]];
    },
    molecule() {
      const g = new THREE.Group(), c = new THREE.Mesh(new THREE.SphereGeometry(0.46, 40, 28), tinted({ bumpMap: PEB, bumpScale: 1.1 }));
      g.add(c);
      const dirs = [V(1, 1, 1), V(-1, -1, 1), V(-1, 1, -1), V(1, -1, -1)].map((v) => v.normalize());
      const hs = new THREE.SphereGeometry(0.3, 32, 22), bm = bone({ bumpMap: PEB, bumpScale: 1.1 }), stick = bone({ roughness: 0.35 });
      dirs.forEach((d) => {
        const p = d.clone().multiplyScalar(1.25), s = new THREE.Mesh(hs, bm); s.position.copy(p); g.add(s);
        const bond = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.25, 16), stick);
        bond.position.copy(d.clone().multiplyScalar(0.62)); bond.quaternion.setFromUnitVectors(V(0, 1, 0), d); g.add(bond);
      });
      const e = new THREE.Group(), eg = new THREE.SphereGeometry(0.06, 14, 10);
      for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(eg, glow(2)); e.add(m); }
      g.add(e);
      return [g, (tt) => { e.children.forEach((m, i) => { const a = tt * 1.4 + i * Math.PI, d = dirs[0]; const p = d.clone().multiplyScalar(0.62 + 0.4 * Math.sin(a)); m.position.set(p.x + 0.12 * Math.cos(a * 2), p.y, p.z + 0.12 * Math.sin(a * 2)); }); g.rotation.z = Math.sin(tt * 0.3) * 0.1; }, [0.2, -0.7], 1.25, [0.2, 0.4, 0]];
    },
    lattice() {
      const g = new THREE.Group(), sg = new THREE.SphereGeometry(0.17, 28, 20), st = 0.72;
      const ma = tinted({ bumpMap: PEB, bumpScale: 1 }), mb = bone({ bumpMap: PEB, bumpScale: 1 }), rod = bone({ roughness: 0.35 });
      const rg = new THREE.CylinderGeometry(0.025, 0.025, st, 8), balls = [];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const m = new THREE.Mesh(sg, (x + y + z) % 2 ? ma : mb); m.position.set(x * st, y * st, z * st); g.add(m); balls.push(m);
        [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d) => {
          if (x + d[0] > 1 || y + d[1] > 1 || z + d[2] > 1) return;
          const r = new THREE.Mesh(rg, rod); r.position.set((x + d[0] / 2) * st, (y + d[1] / 2) * st, (z + d[2] / 2) * st);
          if (d[0]) r.rotation.z = Math.PI / 2; if (d[2]) r.rotation.x = Math.PI / 2; g.add(r);
        });
      }
      return [g, (tt) => { balls.forEach((b, i) => { b.scale.setScalar(1 + 0.06 * Math.sin(tt * 2 + i * 0.7)); }); }, [0.2, -0.75], 1.2, [0.5, 0.6, 0]];
    },
    flask() {
      const g = new THREE.Group(), prof = [[0, 0], [0.95, 0], [1.05, 0.12], [1.0, 0.3], [0.32, 1.45], [0.28, 1.6], [0.28, 2.2], [0.34, 2.3]];
      const glass = new THREE.MeshPhysicalMaterial({ color: 0xF4EEE6, roughness: 0.15, transparent: true, opacity: 0.28, side: THREE.DoubleSide, sheen: 1, sheenColor: COL.clone(), depthWrite: false });
      g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), 64), glass));
      const liq = [[0, 0.04], [0.9, 0.04], [0.97, 0.15], [0.93, 0.3], [0.62, 0.8], [0, 0.8]];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(liq.map((p) => new THREE.Vector2(p[0], p[1])), 64), new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.2 })));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 10, 40), bone({ roughness: 0.3 })); rim.rotation.x = Math.PI / 2; rim.position.y = 2.3; g.add(rim);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.12, 64), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); base.position.y = -0.07; g.add(base);
      const bub = [], bg = new THREE.SphereGeometry(0.06, 12, 8), bm = glow(1.2);
      for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(bg, bm); b.userData = { a: Math.random() * 6.28, r: Math.random() * 0.55, o: Math.random(), s: 0.25 + Math.random() * 0.3 }; g.add(b); bub.push(b); }
      return [g, (tt) => {
        bub.forEach((b) => { const u = b.userData, k = (u.o + tt * u.s) % 1, y = 0.1 + k * 2.3, w = y < 0.8 ? 0.9 - y * 0.4 : 0.22;
          b.position.set(Math.cos(u.a + tt * 0.5) * u.r * w, y, Math.sin(u.a + tt * 0.5) * u.r * w); b.scale.setScalar(y > 2.25 ? 0.01 : 0.6 + k * 0.6); });
      }, [0.3, -1.95], 1.05, [0.25, 0, 0]];
    },
    /* гальванический элемент: два стакана с пластинами, солевой мостик, провод с вольтметром; электроны бегут от цинка к меди */
    galvanic() {
      const g = new THREE.Group(), glass = glassMat(), X = 1.25, R = 0.62, H = 1.35;
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 1.7), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); base.position.y = -0.05; g.add(base);
      const liq = (k) => new THREE.MeshStandardMaterial({ color: COL.clone().lerp(BONE(), k), emissive: COL.clone(), emissiveIntensity: 0.45 - k * 0.3, transparent: true, opacity: 0.75, roughness: 0.2 });
      [[-X, 0.55], [X, 0.1]].forEach(([x, k]) => {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.94, H, 48, 1, true), glass); cup.position.set(x, H / 2, 0); g.add(cup);
        const bot = new THREE.Mesh(new THREE.CircleGeometry(R * 0.94, 48), glass); bot.rotation.x = -Math.PI / 2; bot.position.set(x, 0.01, 0); g.add(bot);
        const l = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.93, R * 0.9, 0.95, 48), liq(k)); l.position.set(x, 0.5, 0); g.add(l);
      });
      const pg = new THREE.BoxGeometry(0.42, 1.5, 0.07);
      const zn = new THREE.Mesh(pg, bone({ bumpMap: PEB, bumpScale: 1 })); zn.position.set(-X - 0.12, 0.95, 0); g.add(zn);
      const cu = new THREE.Mesh(pg, tinted({ bumpMap: PEB, bumpScale: 1 })); cu.position.set(X + 0.12, 0.95, 0); g.add(cu);
      const bridge = [V(-X + 0.28, 0.45, 0), V(-X + 0.28, 1.35, 0), V(-X + 0.6, 1.7, 0), V(0, 1.78, 0), V(X - 0.6, 1.7, 0), V(X - 0.28, 1.35, 0), V(X - 0.28, 0.45, 0)];
      const bc = new THREE.CatmullRomCurve3(bridge);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(bc, 120, 0.11, 16), new THREE.MeshPhysicalMaterial({ color: 0xF4EEE6, roughness: 0.25, transparent: true, opacity: 0.5, sheen: 1, sheenColor: COL.clone(), depthWrite: false })));
      const wire = new THREE.CatmullRomCurve3([V(-X - 0.12, 1.7, 0), V(-X - 0.12, 2.1, 0), V(-0.35, 2.16, 0), V(0.35, 2.16, 0), V(X + 0.12, 2.1, 0), V(X + 0.12, 1.7, 0)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(wire, 120, 0.028, 8), bone({ roughness: 0.35 })));
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 40), bone({ bumpMap: PEB, bumpScale: 0.6 })); dial.rotation.x = Math.PI / 2; dial.position.set(0, 2.18, 0.02); g.add(dial);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.02), glow(1.6)); needle.geometry.translate(0, 0.12, 0); needle.position.set(0, 2.1, 0.1); g.add(needle);
      const els = [], ions = [], eg = new THREE.SphereGeometry(0.055, 12, 8), ig = new THREE.SphereGeometry(0.06, 12, 8), im = tinted();
      for (let i = 0; i < 9; i++) { const e = new THREE.Mesh(eg, glow(2)); g.add(e); els.push([e, i / 9]); }
      for (let i = 0; i < 5; i++) { const e = new THREE.Mesh(ig, im); g.add(e); ions.push([e, i / 5]); }
      return [g, (tt) => {
        els.forEach(([e, o]) => e.position.copy(wire.getPointAt((o + tt * 0.09) % 1)));
        ions.forEach(([e, o]) => e.position.copy(bc.getPointAt(1 - (o + tt * 0.05) % 1)));
        needle.rotation.z = -0.55 + Math.sin(tt * 1.3) * 0.05;
      }, [0.15, -2.1], 0.86, [0.22, -0.4, 0]];
    },
    /* электролиз: ванна с перегородкой, ионы идут к электродам, у анода пузырьки газа */
    electrolysis() {
      const g = new THREE.Group(), glass = glassMat(), W = 3.0, D = 1.35, H = 1.5, X = 1.0;
      const tank = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), glass); tank.position.y = H / 2; g.add(tank);
      const liq = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 1.1, D - 0.06), new THREE.MeshStandardMaterial({ color: COL.clone().lerp(BONE(), 0.35), emissive: COL.clone(), emissiveIntensity: 0.3, transparent: true, opacity: 0.6, roughness: 0.2, depthWrite: false }));
      liq.position.y = 0.58; g.add(liq);
      const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.1, D + 0.4), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); base.position.y = -0.05; g.add(base);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.1, D - 0.08), new THREE.MeshStandardMaterial({ color: BONE(), transparent: true, opacity: 0.35, depthWrite: false })); wall.position.y = 0.58; g.add(wall);
      const pg = new THREE.BoxGeometry(0.1, 1.9, 0.75);
      const cat = new THREE.Mesh(pg, bone({ bumpMap: PEB, bumpScale: 1 })); cat.position.set(-X, 1.05, 0); g.add(cat);
      const an = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x2A1A10, roughness: 0.7, bumpMap: PEB, bumpScale: 0.6 })); an.position.set(X, 1.05, 0); g.add(an);
      const wire = (x) => tube([V(x, 2.0, 0), V(x, 2.55, 0), V(Math.sign(x) * 0.22, 2.55, 0)], 0.028, bone({ roughness: 0.35 }), 20);
      g.add(wire(-X), wire(X));
      const long = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.3), glow(1)); long.position.set(-0.2, 2.55, 0); g.add(long);
      const short = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.3), bone({ roughness: 0.4 })); short.position.set(0.2, 2.55, 0); g.add(short);
      const cats = [], ans = [], bub = [], sg = new THREE.SphereGeometry(0.075, 14, 10), cm = tinted({ bumpMap: PEB, bumpScale: 0.6 }), am = bone({ bumpMap: PEB, bumpScale: 0.6 }), bm = glow(1.2);
      const rnd = () => Math.random();
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(sg, cm); m.userData = { y: 0.2 + rnd() * 0.75, z: (rnd() - 0.5) * 0.9, o: rnd(), s: 0.18 + rnd() * 0.1 }; g.add(m); cats.push(m); }
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(sg, am); m.userData = { y: 0.2 + rnd() * 0.75, z: (rnd() - 0.5) * 0.9, o: rnd(), s: 0.18 + rnd() * 0.1 }; g.add(m); ans.push(m); }
      for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035 + rnd() * 0.03, 10, 8), bm); m.userData = { z: (rnd() - 0.5) * 0.6, o: rnd(), s: 0.4 + rnd() * 0.3 }; g.add(m); bub.push(m); }
      return [g, (tt) => {
        cats.forEach((m) => { const u = m.userData, k = (u.o + tt * u.s) % 1; m.position.set(-0.08 - k * (X - 0.2), u.y, u.z); m.scale.setScalar(k > 0.92 ? (1 - k) * 12 : 1); });
        ans.forEach((m) => { const u = m.userData, k = (u.o + tt * u.s) % 1; m.position.set(0.08 + k * (X - 0.2), u.y, u.z); m.scale.setScalar(k > 0.92 ? (1 - k) * 12 : 1); });
        bub.forEach((m) => { const u = m.userData, k = (u.o + tt * u.s) % 1; m.position.set(X - 0.1 - Math.sin(k * 9 + u.o * 6) * 0.04, 0.15 + k * 1.0, u.z); m.scale.setScalar(k > 0.95 ? 0.01 : 0.7 + k * 0.6); });
      }, [0.15, -1.75], 0.95, [0.28, -0.45, 0]];
    },
    /* аккумулятор: заряд то набирается, то уходит, по проводу к лампочке бегут электроны */
    battery() {
      const g = new THREE.Group(), R = 0.7, H = 2.3;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 56), bone({ bumpMap: PEB, bumpScale: 1 })); body.position.y = H / 2; g.add(body);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.01, R + 0.01, 0.42, 56), tinted({ bumpMap: PEB, bumpScale: 0.8 })); band.position.y = H - 0.21; g.add(band);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.2, 32), tinted({ roughness: 0.35 })); cap.position.y = H + 0.1; g.add(cap);
      const pm = glow(1.2), plus = new THREE.Group();
      plus.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.07), pm), new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.26), pm)); plus.position.y = H + 0.22; g.add(plus);
      const segs = [], sgeo = new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.26, 56, 1, true, -0.9, 1.8);
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(sgeo, new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: 0, roughness: 0.3, side: THREE.DoubleSide }));
        m.position.y = 0.25 + i * 0.33; g.add(m); segs.push(m);
      }
      const wire = new THREE.CatmullRomCurve3([V(0, H + 0.2, 0), V(0, H + 0.6, 0), V(0.9, H + 0.75, 0), V(1.75, H + 0.2, 0), V(1.95, 1.45, 0), V(1.85, 0.4, 0), V(1.2, 0.05, 0), V(R, 0.05, 0)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(wire, 160, 0.03, 8), bone({ roughness: 0.35 })));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 22), new THREE.MeshStandardMaterial({ color: BONE(), emissive: COL.clone(), emissiveIntensity: 1, roughness: 0.2, transparent: true, opacity: 0.9 }));
      bulb.position.copy(wire.getPointAt(0.55)); g.add(bulb);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.08, 56), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); foot.position.set(0.5, -0.04, 0); g.add(foot);
      const els = [], eg = new THREE.SphereGeometry(0.055, 12, 8);
      for (let i = 0; i < 10; i++) { const e = new THREE.Mesh(eg, glow(2)); g.add(e); els.push([e, i / 10]); }
      return [g, (tt) => {
        const lvl = (Math.sin(tt * 0.6) * 0.5 + 0.5) * 5;
        segs.forEach((m, i) => { m.material.emissiveIntensity = Math.max(0, Math.min(1, lvl - i)) * 1.3; });
        els.forEach(([e, o]) => e.position.copy(wire.getPointAt(1 - (o + tt * 0.08) % 1)));
        bulb.material.emissiveIntensity = 0.6 + lvl * 0.25;
      }, [-0.3, -2.0], 0.78, [0.2, -0.35, 0]];
    },
    derivative() {
      const g = new THREE.Group(), f = (x) => 0.16 * x * x * x - 0.62 * x, df = (x) => 0.48 * x * x - 0.62;
      g.add(axes(2.2, bone({ roughness: 0.35 })));
      const pts = []; for (let x = -2.05; x <= 2.05; x += 0.05) pts.push(V(x, f(x), 0));
      g.add(tube(pts, 0.075, tinted({ roughness: 0.35, bumpMap: PEB, bumpScale: 0.6 }), 220));
      const piv = new THREE.Group(), rm = bone({ roughness: 0.3, sheenColor: new THREE.Color(0xffffff) });
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.4, 12), rm); rod.rotation.z = Math.PI / 2; piv.add(rod); g.add(piv);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 18), glow(1.6)); g.add(dot);
      return [g, (tt) => { const x = Math.sin(tt * 0.45) * 1.7, y = f(x); dot.position.set(x, y, 0); piv.position.set(x, y, 0); piv.rotation.z = Math.atan(df(x)); }, [0.15, -0.55], 1, [0.12, -0.55, 0]];
    },
    limit() {
      const g = new THREE.Group(), L = 0.6;
      g.add(axes(2.2, bone({ roughness: 0.35 })));
      g.add(tube([V(-2.1, L, 0), V(2.3, L, 0)], 0.02, glow(0.9), 4));
      const pts = [], beads = [], bg = new THREE.SphereGeometry(0.1, 22, 16), bm = tinted({ bumpMap: PEB, bumpScale: 0.8 });
      for (let x = -2; x <= 2.2; x += 0.04) { const k = (x + 2) * 2.2; pts.push(V(x, L + 1.1 * Math.cos(k) * Math.exp(-k * 0.35), 0)); }
      g.add(tube(pts, 0.04, bone({ roughness: 0.4 }), 200));
      for (let n = 1; n <= 9; n++) { const x = -2 + n * 0.45, k = (x + 2) * 2.2, b = new THREE.Mesh(bg, bm); b.position.set(x, L + 1.1 * Math.cos(k) * Math.exp(-k * 0.35), 0); g.add(b); beads.push(b); }
      return [g, (tt) => { beads.forEach((b, i) => { const p = Math.max(0, Math.sin(tt * 1.6 - i * 0.5)); b.scale.setScalar(1 + p * 0.5); }); }, [0.15, -0.6], 0.95, [0.1, -0.5, 0]];
    },
    integral() {
      const g = new THREE.Group(), f = (x) => 0.9 + 0.55 * Math.sin(x * 1.3) + 0.12 * x;
      g.add(axes(2.2, bone({ roughness: 0.35 })));
      const pts = []; for (let x = -1.9; x <= 2.0; x += 0.05) pts.push(V(x, f(x), 0));
      g.add(tube(pts, 0.06, glow(0.9), 200));
      const bars = [], n = 10, w = 3.6 / n, bm = bone({ bumpMap: PEB, bumpScale: 0.8 }), tm = tinted({ bumpMap: PEB, bumpScale: 0.8 });
      for (let i = 0; i < n; i++) { const x = -1.8 + w * (i + 0.5), b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 1, 0.5), i % 2 ? bm : tm); b.userData.h = f(x); b.position.x = x; g.add(b); bars.push(b); }
      return [g, (tt) => { bars.forEach((b, i) => { const k = Math.min(1, Math.max(0.02, Math.sin(tt * 0.8 - i * 0.18) * 0.5 + 0.6)), hh = b.userData.h * k; b.scale.y = hh; b.position.y = hh / 2; }); }, [0.15, -0.95], 0.95, [0.2, -0.55, 0]];
    },
    vectors() {
      const g = new THREE.Group(), a = V(1.6, 0.2, 0.3), b = V(0.4, 1.4, -0.2), c = V(0.3, 0.3, 1.5);
      const bm = bone({ roughness: 0.35 });
      [a, b, c].forEach((v) => g.add(arrow(V(0, 0, 0), v, 0.045, bm)));
      const box = new THREE.BufferGeometry(), P = [V(0, 0, 0), a, b, c, a.clone().add(b), a.clone().add(c), b.clone().add(c), a.clone().add(b).add(c)];
      const F = [[0, 1, 4, 2], [0, 1, 5, 3], [0, 2, 6, 3], [7, 4, 1, 5], [7, 4, 2, 6], [7, 5, 3, 6]], pos = [];
      F.forEach((q) => { [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].forEach((tr) => tr.forEach((i) => pos.push(P[i].x, P[i].y, P[i].z))); });
      box.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); box.computeVertexNormals();
      g.add(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: 0.35, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: COL.clone() })); g.add(edges);
      const sum = arrow(V(0, 0, 0), P[7], 0.05, glow(1.2)); g.add(sum);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), tinted({ bumpMap: PEB, bumpScale: 1 })); g.add(dot);
      return [g, (tt) => { dot.scale.setScalar(1 + 0.12 * Math.sin(tt * 2)); }, [-0.75, -1.15], 0.95, [0.3, 0.6, 0]];
    },
    field() {
      const g = new THREE.Group(), a = 1.15, rq = 0.42, qs = [[-a, 1], [a, -1]];
      const E = (x, y) => { let ex = 0, ey = 0; qs.forEach(([qx, q]) => { const dx = x - qx, r3 = Math.pow(dx * dx + y * y, 1.5); ex += q * dx / r3; ey += q * y / r3; }); return [ex, ey]; };
      const tm = glow(0.7), bg = new THREE.SphereGeometry(0.045, 12, 8), beads = [];
      [0.42, 0.85, 1.3, 1.78].forEach((th, li) => {
        let x = -a + Math.cos(th) * (rq + 0.02), y = Math.sin(th) * (rq + 0.02); const p = [[x, y]];
        for (let i = 0; i < 900; i++) { const [ex, ey] = E(x, y), n = Math.hypot(ex, ey); x += ex / n * 0.025; y += ey / n * 0.025; p.push([x, y]); if (Math.hypot(x - a, y) < rq + 0.02 || Math.abs(x) > 5 || y > 4) break; }
        for (let k = 0; k < 6; k++) {
          const ph = k / 6 * Math.PI * 2 + li * 0.3;
          const c = new THREE.CatmullRomCurve3(p.filter((_, i) => i % 3 === 0).map(([px, r]) => V(px, r * Math.cos(ph), r * Math.sin(ph))));
          g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 100, 0.011, 6), tm));
          const b = new THREE.Mesh(bg, glow(2)); g.add(b); beads.push([b, c, (k * 0.37 + li * 0.21) % 1]);
        }
      });
      const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 2 * a - 2 * rq, 6), tm); ax.rotation.z = Math.PI / 2; g.add(ax);
      const sg = new THREE.SphereGeometry(rq, 48, 32);
      const p = new THREE.Mesh(sg, tinted({ bumpMap: PEB, bumpScale: 1.1 })); p.position.x = -a; g.add(p);
      const m = new THREE.Mesh(sg, bone({ bumpMap: PEB, bumpScale: 1.1 })); m.position.x = a; g.add(m);
      const sm = new THREE.MeshStandardMaterial({ color: 0x2A1A10, roughness: 0.6 }), bar = new THREE.BoxGeometry(0.26, 0.06, 0.06);
      const h1 = new THREE.Mesh(bar, sm); h1.position.set(-a, 0, rq); g.add(h1);
      const v1 = new THREE.Mesh(bar, sm); v1.rotation.z = Math.PI / 2; v1.position.set(-a, 0, rq); g.add(v1);
      const h2 = new THREE.Mesh(bar, sm); h2.position.set(a, 0, rq); g.add(h2);
      return [g, (tt) => { beads.forEach(([b, c, o]) => b.position.copy(c.getPointAt((o + tt * 0.12) % 1))); }, [0.1, -0.8], 1, [0.3, -0.35, -0.08]];
    },
    energy() {
      const g = new THREE.Group(), f = (x) => 0.42 * x * x, df = (x) => 0.84 * x, A = 1.85, X0 = 2.05, W = 0.3, FLOOR = -0.55;
      const rail = bone({ roughness: 0.35 }), tie = bone({ bumpMap: PEB, bumpScale: 0.8 });
      [-W, W].forEach((z) => { const pts = []; for (let x = -X0; x <= X0 + 1e-6; x += 0.05) pts.push(V(x, f(x), z)); g.add(tube(pts, 0.04, rail, 200)); });
      const tg = new THREE.BoxGeometry(0.07, 0.05, 2 * W + 0.12);
      for (let x = -X0 + 0.05; x <= X0; x += 0.2) { const m = new THREE.Mesh(tg, tie); m.position.set(x, f(x) - 0.05, 0); m.rotation.z = Math.atan(df(x)); g.add(m); }
      const pg = new THREE.CylinderGeometry(0.055, 0.055, 1, 14), fg = new THREE.CylinderGeometry(0.13, 0.15, 0.06, 24);
      [-1.7, -1.05, 1.05, 1.7].forEach((x) => { const hh = f(x) - 0.08 - FLOOR, m = new THREE.Mesh(pg, rail); m.scale.y = hh; m.position.set(x, FLOOR + hh / 2, 0); g.add(m); const ft = new THREE.Mesh(fg, tie); ft.position.set(x, FLOOR - 0.03, 0); g.add(ft); });
      const H = 1.9, cg = new THREE.CylinderGeometry(0.1, 0.1, 1, 28), ep = new THREE.Mesh(cg, bone({ bumpMap: PEB, bumpScale: 0.8 })), ek = new THREE.Mesh(cg, glow(0.8));
      ep.position.z = ek.position.z = -0.75; g.add(ep, ek);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 28), rail); cap.position.set(0, FLOOR + H + 0.02, -0.75); g.add(cap);
      const ft = new THREE.Mesh(fg, tie); ft.position.set(0, FLOOR - 0.03, -0.75); ft.scale.set(1.5, 1, 1.5); g.add(ft);
      const R = 0.2, ball = new THREE.Mesh(new THREE.SphereGeometry(R, 36, 24), glow(0.9)); g.add(ball);
      return [g, (tt) => {
        const x = A * Math.cos(tt * 1.25), n = Math.hypot(df(x), 1);
        ball.position.set(x - df(x) / n * (R + 0.04), f(x) + (R + 0.04) / n, 0); ball.rotation.z = -x / R;
        const hp = Math.max(0.001, H * f(x) / f(A)), hk = Math.max(0.001, H - hp);
        ep.scale.y = hp; ep.position.y = FLOOR + hp / 2; ek.scale.y = hk; ek.position.y = FLOOR + hp + hk / 2;
      }, [0.1, -1.0], 0.92, [0.3, -0.5, 0]];
    },
    cradle() {
      const g = new THREE.Group(), rod = bone({ roughness: 0.35 }), top = 1.5, L = 1.5, R = 0.22, n = 5;
      const pg = new THREE.CylinderGeometry(0.04, 0.04, 2.2, 12);
      [[-1.4, 0.45], [1.4, 0.45], [-1.4, -0.45], [1.4, -0.45]].forEach(([x, z]) => { const p = new THREE.Mesh(pg, rod); p.position.set(x, top - 1.1, z); g.add(p); });
      [0.45, -0.45].forEach((z) => g.add(tube([V(-1.4, top, z), V(1.4, top, z)], 0.04, rod, 4)));
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.2), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); base.position.y = top - 2.25; g.add(base);
      const balls = [], sm = new THREE.LineBasicMaterial({ color: 0xE6D9C6 });
      for (let i = 0; i < n; i++) {
        const piv = new THREE.Group(), x = (i - 2) * R * 2.02; piv.position.set(x, top, 0); g.add(piv);
        const b = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 22), i === 0 || i === n - 1 ? glow(0.8) : tinted({ bumpMap: PEB, bumpScale: 1 })); b.position.y = -L; piv.add(b);
        const sg = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0.45), V(0, -L + R, 0), V(0, 0, -0.45)]); piv.add(new THREE.Line(sg, sm));
        balls.push(piv);
      }
      return [g, (tt) => {
        const ph = tt * 2.2, s = Math.sin(ph), amp = 0.6;
        balls[0].rotation.z = s < 0 ? s * amp : 0; balls[n - 1].rotation.z = s > 0 ? s * amp : 0;
      }, [0.1, -0.4], 1.05, [0.25, -0.45, 0]];
    },
    spinner() {
      const g = new THREE.Group(), top = new THREE.Group();
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.22, 64), bone({ bumpMap: PEB, bumpScale: 1 })); top.add(disk);
      const rimm = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 14, 80), tinted({ roughness: 0.4 })); rimm.rotation.x = Math.PI / 2; top.add(rimm);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 16), bone({ roughness: 0.3 })); top.add(axle);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 20), bone({ roughness: 0.3 })); tip.rotation.x = Math.PI; tip.position.y = -1.1; top.add(tip);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, d = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), glow(1.4)); d.position.set(Math.cos(a) * 0.75, 0.12, Math.sin(a) * 0.75); top.add(d); }
      top.add(arrow(V(0, 1.0, 0), V(0, 2.0, 0), 0.05, glow(1.1)));
      const prec = new THREE.Group(); prec.add(top); top.position.y = 1.25; top.rotation.z = 0.32; g.add(prec);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.08, 64), bone({ bumpMap: PEB, bumpScale: 0.8, sheen: 0.4 })); base.position.y = -0.04; g.add(base);
      top.position.set(Math.sin(0.32) * 1.25, Math.cos(0.32) * 1.1, 0);
      return [g, (tt) => { top.rotation.y = tt * 5; prec.rotation.y = tt * 0.5; }, [0.1, -1.45], 0.9, [0.25, 0, 0]];
    },
    arrows() {
      const g = new THREE.Group(), v0 = 2.4, ang = 0.95, gr = 2.2, T = 2 * v0 * Math.sin(ang) / gr, x0 = -2;
      const P = (t) => V(x0 + v0 * Math.cos(ang) * t * 1.15, v0 * Math.sin(ang) * t - gr * t * t / 2, 0);
      g.add(axes(2.2, bone({ roughness: 0.35 })));
      const pts = []; for (let i = 0; i <= 60; i++) pts.push(P(T * i / 60));
      g.add(tube(pts, 0.025, bone({ roughness: 0.4 }), 120));
      const ghosts = new THREE.Group(), gg = new THREE.SphereGeometry(0.07, 14, 10), gm = tinted({ transparent: true, opacity: 0.6 });
      for (let i = 1; i < 8; i++) { const m = new THREE.Mesh(gg, gm); m.position.copy(P(T * i / 8)); ghosts.add(m); }
      g.add(ghosts);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 18), glow(1.4)); g.add(ball);
      // вектор скорости: стержень высотой 1 растягивается, наконечник едет следом
      const vm = glow(1), vArr = new THREE.Group(), bodyG = new THREE.CylinderGeometry(0.03, 0.03, 1, 12); bodyG.translate(0, 0.5, 0);
      const body = new THREE.Mesh(bodyG, vm), head = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 16), vm);
      vArr.add(body, head); g.add(vArr);
      return [g, (tt) => {
        const k = (tt * 0.35) % 1, tc = T * k, p = P(tc); ball.position.copy(p);
        const v = V(v0 * Math.cos(ang) * 1.15, v0 * Math.sin(ang) - gr * tc, 0).multiplyScalar(0.38), len = v.length();
        vArr.position.copy(p); vArr.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
        body.scale.y = Math.max(0.01, len - 0.18); head.position.y = len - 0.09;
      }, [0.2, -0.95], 1.1, [0.1, -0.5, 0]];
    },
    coil() {
      const g = new THREE.Group(), pts = [], turns = 7, len = 3, R = 0.75;
      for (let i = 0; i <= turns * 40; i++) { const a = i / 40 * Math.PI * 2, x = -len / 2 + len * i / (turns * 40); pts.push(V(x, Math.cos(a) * R, Math.sin(a) * R)); }
      const curve = new THREE.CatmullRomCurve3(pts);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.06, 10), bone({ bumpMap: PEB, bumpScale: 0.6, roughness: 0.4 })));
      g.add(arrow(V(-2.3, 0, 0), V(2.4, 0, 0), 0.05, glow(1)));
      const beads = [], bg = new THREE.SphereGeometry(0.07, 12, 8), bm = glow(2);
      for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(bg, bm); g.add(b); beads.push([b, i / 16]); }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, len * 0.9, 32), tinted({ bumpMap: PEB, bumpScale: 0.8, transparent: true, opacity: 0.45 })); core.rotation.z = Math.PI / 2; g.add(core);
      return [g, (tt) => { beads.forEach(([b, o]) => b.position.copy(curve.getPointAt((o + tt * 0.05) % 1))); }, [0.1, -0.85], 1, [0.35, -0.55, 0]];
    },
    /* ===== линейная алгебра, векторы, комплексные числа ===== */
    /* A · B = C: строка A и столбец B поднимаются, нужная клетка C загорается */
    matrix() {
      const g = new THREE.Group(), tg = new THREE.BoxGeometry(0.3, 0.3, 0.12), sp = 0.38;
      const mb = bone({ bumpMap: PEB, bumpScale: 0.8 }), mt = tinted({ bumpMap: PEB, bumpScale: 0.8 }), mg = glow(1.4);
      const A = tiles(g, 3, 3, -1.75, 0, sp, tg, mb), Bm = tiles(g, 3, 3, 0, 0, sp, tg, mb), C = tiles(g, 3, 3, 1.75, 0, sp, tg, mb);
      const dotm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), bone()); dotm.position.x = -0.87; g.add(dotm);
      const eq = new THREE.BoxGeometry(0.26, 0.05, 0.05), e1 = new THREE.Mesh(eq, bone()), e2 = new THREE.Mesh(eq, bone()); e1.position.set(0.87, 0.07, 0); e2.position.set(0.87, -0.07, 0); g.add(e1, e2);
      const all = [].concat(...A, ...Bm, ...C);
      return [g, (tt) => {
        const k = Math.floor(tt * 0.9) % 9, i = Math.floor(k / 3), j = k % 3, f = smooth(Math.min(1, (tt * 0.9 % 1) * 3));
        all.forEach((m) => { m.material = mb; m.position.z = 0; });
        for (let q = 0; q < 3; q++) { A[i][q].material = mt; A[i][q].position.z = 0.18 * f; Bm[q][j].material = mt; Bm[q][j].position.z = 0.18 * f; }
        for (let a = 0; a < 3; a++) for (let b = 0; b <= 2; b++) if (a * 3 + b < k) C[a][b].material = mt;
        C[i][j].material = mg; C[i][j].position.z = 0.22 * f;
      }, [0.05, -0.95], 0.92, [0.2, -0.5, 0]];
    },
    /* определитель: вычёркиваем строку и столбец, оставшийся минор поднимается */
    det() {
      const g = new THREE.Group(), tg = new THREE.BoxGeometry(0.46, 0.46, 0.16), sp = 0.6;
      const mb = bone({ bumpMap: PEB, bumpScale: 0.9 }), mt = tinted({ bumpMap: PEB, bumpScale: 0.9 }), mg = glow(1.5), md = new THREE.MeshStandardMaterial({ color: 0x3A2618, roughness: 0.8 });
      const T = tiles(g, 3, 3, 0, 0, sp, tg, mb), bar = bone({ roughness: 0.35 });
      [-1, 1].forEach((s) => g.add(tube([V(s * 1.0, -0.95, 0), V(s * 1.0, 0.95, 0)], 0.04, bar, 4)));
      return [g, (tt) => {
        const j = Math.floor(tt * 0.5) % 3, f = smooth(Math.min(1, (tt * 0.5 % 1) * 2.5));
        T.forEach((row, a) => row.forEach((m, b) => {
          if (a === 0 && b === j) { m.material = mg; m.position.z = 0.25 * f; }
          else if (a === 0 || b === j) { m.material = md; m.position.z = -0.12 * f; }
          else { m.material = mt; m.position.z = 0.35 * f; }
        }));
      }, [0.05, -0.8], 1.12, [0.2, -0.55, 0]];
    },
    /* A и A⁻¹ съезжаются — остаётся единичная матрица E */
    inverse() {
      const g = new THREE.Group(), tg = new THREE.BoxGeometry(0.32, 0.32, 0.12), sp = 0.4;
      const A = new THREE.Group(), Bi = new THREE.Group(), E = new THREE.Group(); g.add(A, Bi, E);
      tiles(A, 3, 3, 0, 0, sp, tg, bone({ bumpMap: PEB, bumpScale: 0.8 })); tiles(Bi, 3, 3, 0, 0, sp, tg, tinted({ bumpMap: PEB, bumpScale: 0.8 }));
      const et = tiles(E, 3, 3, 0, 0, sp, tg, bone({ roughness: 0.4 })); for (let i = 0; i < 3; i++) et[i][i].material = glow(1.6);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) et[i][j].scale.set(0.5, 0.5, 0.4);
      return [g, (tt) => {
        const ph = (tt * 0.28) % 1, s = smooth(Math.min(1, ph * 2.2)), back = ph > 0.8 ? smooth((ph - 0.8) / 0.2) : 0, k = s * (1 - back);
        A.position.x = -1.15 * (1 - k); Bi.position.x = 1.15 * (1 - k); Bi.position.z = 0.02;
        const fade = Math.max(0.001, 1 - Math.max(0, k - 0.75) * 4); A.scale.setScalar(fade); Bi.scale.setScalar(fade);
        E.scale.setScalar(Math.max(0.001, (k - 0.75) * 4 > 0 ? Math.min(1, (k - 0.75) * 4) : 0.001));
      }, [0.05, -0.75], 1.15, [0.2, -0.5, 0]];
    },
    /* ранг: матрица раскладывается в ступеньки, нули опускаются, ведущие элементы горят */
    stairs() {
      const g = new THREE.Group(), tg = new THREE.BoxGeometry(0.38, 0.38, 1), sp = 0.46, R = 4, Cn = 5;
      const nz = [[1, 1, 1, 1, 1], [0, 1, 1, 1, 1], [0, 0, 0, 1, 1], [0, 0, 0, 0, 0]], piv = [[0, 0], [1, 1], [2, 3]];
      const mb = bone({ bumpMap: PEB, bumpScale: 0.8 }), mt = tinted({ bumpMap: PEB, bumpScale: 0.8 }), mz = new THREE.MeshStandardMaterial({ color: 0x4A3424, roughness: 0.8 });
      const T = tiles(g, R, Cn, 0, 0, sp, tg, mb), h0 = T.map((r) => r.map(() => 0.15 + Math.random() * 0.25));
      T.forEach((row, i) => row.forEach((m, j) => { if (piv.some(([a, b]) => a === i && b === j)) m.material = glow(1.2); }));
      return [g, (tt) => {
        const ph = (tt * 0.25) % 1, s = ph < 0.5 ? smooth(Math.min(1, ph * 3)) : 1 - smooth(Math.max(0, (ph - 0.8) * 5));
        T.forEach((row, i) => row.forEach((m, j) => {
          const target = nz[i][j] ? 0.42 - j * 0.03 : 0.03, hh = h0[i][j] + (target - h0[i][j]) * s;
          m.scale.z = hh; m.position.z = hh / 2;
          if (!piv.some(([a, b]) => a === i && b === j)) m.material = nz[i][j] ? (s > 0.5 ? mt : mb) : (s > 0.5 ? mz : mb);
        }));
      }, [0.05, -0.9], 1.0, [-0.8, 0, 0.12]];
    },
    /* СЛАУ: три плоскости пересекаются в одной точке — единственное решение */
    planes() {
      const g = new THREE.Group(), N = [V(0.15, 1, 0.2), V(1, 0.25, -0.3), V(-0.25, 0.3, 1)].map((v) => v.normalize()), P = [];
      [sheet(0.1, 0.32), sheet(0.5, 0.3), sheet(0.85, 0.3)].forEach((m, i) => {
        const p = plane(2.6, 2.6, m), piv = new THREE.Group(); p.quaternion.setFromUnitVectors(V(0, 0, 1), N[i]); piv.add(p);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry), new THREE.LineBasicMaterial({ color: COL.clone(), transparent: true, opacity: 0.6 })); e.quaternion.copy(p.quaternion); piv.add(e);
        g.add(piv); P.push(piv);
      });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 28, 18), glow(2)); g.add(dot);
      return [g, (tt) => {
        P.forEach((p, i) => { p.rotation.set(Math.sin(tt * 0.5 + i * 2) * 0.12, Math.cos(tt * 0.4 + i) * 0.12, 0); });
        dot.scale.setScalar(1 + 0.25 * Math.sin(tt * 2.4));
      }, [0.05, -0.75], 1.0, [0.35, 0.5, 0]];
    },
    /* однородная СЛАУ: плоскости проходят через общую прямую — решений бесконечно много, ФСР вдоль прямой */
    planesline() {
      const g = new THREE.Group(), pages = [];
      [sheet(0.1, 0.3), sheet(0.5, 0.28), sheet(0.85, 0.28)].forEach((m) => {
        const piv = new THREE.Group(), p = plane(1.7, 3, m); p.position.x = 0.85; piv.add(p);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry), new THREE.LineBasicMaterial({ color: COL.clone(), transparent: true, opacity: 0.6 })); e.position.x = 0.85; piv.add(e);
        g.add(piv); pages.push(piv);
      });
      g.add(tube([V(0, -1.7, 0), V(0, 1.7, 0)], 0.035, glow(1.2), 4));
      g.add(arrow(V(0, 0, 0), V(0, 1.0, 0), 0.06, tinted({ roughness: 0.35 })));
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), bone()); g.add(o);
      const run = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 12), glow(2)); g.add(run);
      return [g, (tt) => {
        const fan = 1.0 + 0.3 * Math.sin(tt * 0.6);
        pages.forEach((p, i) => { p.rotation.y = (i - 1) * fan * 1.5; });
        run.position.y = Math.sin(tt * 0.9) * 1.5;
      }, [-0.1, -0.85], 0.72, [0.6, -0.4, 0]];
    },
    /* линейное пространство: сетка всех комбинаций λa + μb, точка бегает по ней */
    span() {
      const g = new THREE.Group(), a = V(0.9, 0, 0.2), b = V(0.25, 0, 0.85), bm = tinted({ bumpMap: PEB, bumpScale: 0.6 }), gm = bone({ roughness: 0.4 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sheet(0.6, 0.18));
      const bg = new THREE.SphereGeometry(0.055, 12, 8);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const m = new THREE.Mesh(bg, i === 0 && j === 0 ? glow(1) : bm); m.position.copy(a.clone().multiplyScalar(i).add(b.clone().multiplyScalar(j))); g.add(m); }
      for (let i = -2; i <= 2; i++) {
        g.add(tube([a.clone().multiplyScalar(i).add(b.clone().multiplyScalar(-2.3)), a.clone().multiplyScalar(i).add(b.clone().multiplyScalar(2.3))], 0.008, gm, 2));
        g.add(tube([b.clone().multiplyScalar(i).add(a.clone().multiplyScalar(-2.3)), b.clone().multiplyScalar(i).add(a.clone().multiplyScalar(2.3))], 0.008, gm, 2));
      }
      const M = new THREE.Matrix4().makeBasis(a.clone().multiplyScalar(4.6), V(0, 1, 0), b.clone().multiplyScalar(4.6)); pl.geometry.rotateX(-Math.PI / 2); pl.geometry.applyMatrix4(M); g.add(pl);
      g.add(arrow(V(0, 0, 0), a, 0.04, bone({ roughness: 0.3 })), arrow(V(0, 0, 0), b, 0.04, bone({ roughness: 0.3 })));
      const la = darrow(tinted({ roughness: 0.35 }), 0.03), mb2 = darrow(tinted({ roughness: 0.35 }), 0.03), x = darrow(glow(1.3), 0.045); g.add(la, mb2, x);
      return [g, (tt) => {
        const l = 1.6 * Math.cos(tt * 0.5), m = 1.6 * Math.sin(tt * 0.7), A = a.clone().multiplyScalar(l), P = A.clone().add(b.clone().multiplyScalar(m));
        la.set(V(0, 0, 0), A); mb2.set(A, P); x.set(V(0, 0, 0), P);
      }, [0.05, -0.8], 0.72, [0.45, 0.35, 0]];
    },
    /* линейная зависимость: третий вектор выходит из плоскости первых двух и возвращается в неё (тогда загорается) */
    lindep() {
      const g = new THREE.Group(), a = V(1.5, 0, 0.3), b = V(0.4, 0, 1.3), n = V(0, 1, 0), base = a.clone().multiplyScalar(0.55).add(b.clone().multiplyScalar(0.65));
      const pl = plane(3.0, 2.5, sheet(0.6, 0.22)); pl.rotation.x = -Math.PI / 2; pl.position.set(0.55, 0, 0.45); g.add(pl);
      const pe = new THREE.LineSegments(new THREE.EdgesGeometry(pl.geometry), new THREE.LineBasicMaterial({ color: COL.clone(), transparent: true, opacity: 0.5 })); pe.rotation.x = -Math.PI / 2; pe.position.copy(pl.position); g.add(pe);
      const bm = bone({ roughness: 0.3 }); g.add(arrow(V(0, 0, 0), a, 0.07, bm), arrow(V(0, 0, 0), b, 0.07, bm));
      const mt = tinted({ roughness: 0.35 }), mg = glow(1.4), c = darrow(mt, 0.075), drop = dline(0.8); g.add(c, drop);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), bone()); foot.position.copy(base); g.add(foot);
      return [g, (tt) => {
        const hgt = Math.max(0, Math.sin(tt * 0.7)) * 1.5, tip = base.clone().add(n.clone().multiplyScalar(hgt));
        c.set(V(0, 0, 0), tip); drop.set(tip, base); drop.visible = hgt > 0.05;
        const on = hgt < 0.06; c.children.forEach((m) => { m.material = on ? mg : mt; });
      }, [-0.35, -1.0], 1.15, [0.4, 0.55, 0]];
    },
    /* базис и координаты: i, j, k и вектор, его проекции на оси */
    basis() {
      const g = new THREE.Group(), ax = bone({ roughness: 0.35 }), ug = glow(1.4);
      [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].forEach((d) => { g.add(arrow(d.clone().multiplyScalar(-0.3), d.clone().multiplyScalar(2.0), 0.022, ax)); g.add(arrow(V(0, 0, 0), d.clone().multiplyScalar(0.7), 0.05, ug)); });
      const a = darrow(tinted({ roughness: 0.3 }), 0.075); g.add(a);
      const L = [0, 1, 2, 3, 4, 5].map(() => { const l = dline(0.7); g.add(l); return l; });
      const pb = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), tinted()); g.add(m); return m; });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: COL.clone(), transparent: true, opacity: 0.08, depthWrite: false })); g.add(box);
      return [g, (tt) => {
        const P = V(1.2 + 0.35 * Math.sin(tt * 0.6), 1.0 + 0.3 * Math.sin(tt * 0.8 + 1), 1.1 + 0.35 * Math.cos(tt * 0.5));
        a.set(V(0, 0, 0), P);
        const fx = V(P.x, 0, P.z); L[0].set(P, fx); L[1].set(fx, V(P.x, 0, 0)); L[2].set(fx, V(0, 0, P.z)); L[3].set(P, V(0, P.y, 0)); L[4].set(P, V(P.x, P.y, 0)); L[5].set(V(P.x, P.y, 0), V(P.x, 0, 0));
        pb[0].position.set(P.x, 0, 0); pb[1].position.set(0, P.y, 0); pb[2].position.set(0, 0, P.z);
        box.scale.set(P.x, P.y, P.z); box.position.set(P.x / 2, P.y / 2, P.z / 2);
      }, [-0.55, -1.2], 1.25, [0.35, 0.65, 0]];
    },
    /* сумма векторов по правилу параллелограмма, вектор a то растягивается, то сжимается (λa) */
    vecsum() {
      const g = new THREE.Group(), ma = bone({ roughness: 0.3 }), mb = tinted({ roughness: 0.35 });
      const A = darrow(ma, 0.065), Bv = darrow(mb, 0.065), S2 = darrow(glow(1.3), 0.075), ga = dline(0.6), gb = dline(0.6); g.add(A, Bv, S2, ga, gb);
      const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat(0.5, 0.25)); fill.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3)); g.add(fill);
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), bone()); g.add(o);
      return [g, (tt) => {
        const l = 1 + 0.35 * Math.sin(tt * 0.9), a = V(1.5 * l, 0, 0), an = 1.0 + 0.35 * Math.sin(tt * 0.5), b = V(Math.cos(an) * 1.3, Math.sin(an) * 1.3, 0), s = a.clone().add(b);
        A.set(V(0, 0, 0), a); Bv.set(V(0, 0, 0), b); S2.set(V(0, 0, 0), s); ga.set(b, s); gb.set(a, s);
        const p = fill.geometry.attributes.position, q = [V(0, 0, 0), a, s, V(0, 0, 0), s, b];
        q.forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); p.needsUpdate = true; fill.geometry.computeBoundingSphere();
      }, [-0.95, -1.15], 1.3, [0.25, -0.45, 0]];
    },
    /* скалярное произведение: проекция b на a (светится), угол между ними меняется */
    dot() {
      const g = new THREE.Group(), a = V(2.2, 0, 0);
      g.add(arrow(V(-0.2, 0, 0), a, 0.05, bone({ roughness: 0.3 })));
      const Bv = darrow(tinted({ roughness: 0.35 }), 0.06), pr = darrow(glow(1.4), 0.08), drop = dline(0.8); g.add(Bv, pr, drop);
      const arc = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), glow(1)); g.add(m); arc.push(m); }
      return [g, (tt) => {
        const f = 1.55 + 1.15 * Math.sin(tt * 0.45), b = V(Math.cos(f) * 1.6, Math.sin(f) * 1.6, 0), px = b.x;
        Bv.set(V(0, 0, 0), b); pr.set(V(0, 0.001, 0), V(Math.abs(px) < 0.02 ? 0.02 * Math.sign(px || 1) : px, 0.001, 0)); drop.set(b, V(px, 0, 0));
        arc.forEach((m, i) => { const u = f * (i + 0.5) / arc.length; m.position.set(Math.cos(u) * 0.45, Math.sin(u) * 0.45, 0); });
      }, [-0.3, -1.05], 1.2, [0.2, -0.35, 0]];
    },
    /* векторное произведение: площадь параллелограмма = длина c, c перпендикулярен a и b */
    cross() {
      const g = new THREE.Group(), a = V(1.7, 0, 0.2);
      g.add(arrow(V(0, 0, 0), a, 0.05, bone({ roughness: 0.3 })));
      const Bv = darrow(tinted({ roughness: 0.35 }), 0.065), Cv = darrow(glow(1.4), 0.075), ga = dline(0.6), gb = dline(0.6); g.add(Bv, Cv, ga, gb);
      const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat(0.4, 0.3)); fill.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3)); g.add(fill);
      return [g, (tt) => {
        const f = 1.2 + 0.95 * Math.sin(tt * 0.5), b = V(Math.cos(f) * 1.4, 0, -Math.sin(f) * 1.4), c = a.clone().cross(b).multiplyScalar(0.45), s = a.clone().add(b);
        Bv.set(V(0, 0, 0), b); Cv.set(V(0, 0, 0), c); ga.set(b, s); gb.set(a, s);
        const p = fill.geometry.attributes.position; [V(0, 0, 0), a, s, V(0, 0, 0), s, b].forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); p.needsUpdate = true; fill.geometry.computeBoundingSphere();
      }, [-0.4, -1.35], 1.25, [0.45, 0.5, 0]];
    },
    /* смешанное произведение: параллелепипед на a, b, c; c наклоняется к плоскости a, b — объём тает до нуля (компланарны) */
    mixed() {
      const g = new THREE.Group(), a = V(1.6, 0, 0.15), b = V(0.45, 0, 1.25), bm = bone({ roughness: 0.3 });
      g.add(arrow(V(0, 0, 0), a, 0.06, bm), arrow(V(0, 0, 0), b, 0.06, bm));
      const cm = tinted({ roughness: 0.35, emissive: COL.clone(), emissiveIntensity: 0 }), Cv = darrow(cm, 0.065), hl = dline(0.8); g.add(Cv, hl);
      const fm = fillMat(0.45, 0.22), box = new THREE.Mesh(new THREE.BufferGeometry(), fm); box.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(108), 3)); g.add(box);
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(72), 3));
      g.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: COL.clone() })));
      const base = new THREE.Mesh(new THREE.BufferGeometry(), fillMat(0.2, 0.4)); base.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array([0, 0, 0, a.x, a.y, a.z, a.x + b.x, 0, a.z + b.z, 0, 0, 0, a.x + b.x, 0, a.z + b.z, b.x, b.y, b.z]), 3)); g.add(base);
      const F = [[0, 1, 4, 2], [0, 1, 5, 3], [0, 2, 6, 3], [7, 4, 1, 5], [7, 4, 2, 6], [7, 5, 3, 6]], E = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 4], [2, 6], [3, 5], [3, 6], [4, 7], [5, 7], [6, 7]];
      return [g, (tt) => {
        const tilt = Math.pow(Math.max(0, Math.sin(tt * 0.55)), 2), up = (1 - tilt) * 1.6, c = V(0.35 + tilt * 1.0, up, 0.4 - tilt * 0.2);
        const P = [V(0, 0, 0), a, b, c, a.clone().add(b), a.clone().add(c), b.clone().add(c), a.clone().add(b).add(c)];
        const p = box.geometry.attributes.position; let k = 0;
        F.forEach((q) => [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].forEach((tr) => tr.forEach((i) => p.setXYZ(k++, P[i].x, P[i].y, P[i].z)))); p.needsUpdate = true; box.geometry.computeBoundingSphere();
        const ep = eg.attributes.position; k = 0; E.forEach(([i, j]) => { ep.setXYZ(k++, P[i].x, P[i].y, P[i].z); ep.setXYZ(k++, P[j].x, P[j].y, P[j].z); }); ep.needsUpdate = true; eg.computeBoundingSphere();
        Cv.set(V(0, 0, 0), c); hl.set(c, V(c.x, 0, c.z)); hl.visible = up > 0.05;
        fm.opacity = 0.06 + 0.2 * Math.min(1, up); cm.emissiveIntensity = up < 0.08 ? 1.4 : 0;
      }, [-1.25, -1.25], 1.15, [0.4, 0.55, 0]];
    },
    /* кривые второго порядка: плоскость режет двойной конус — окружность, эллипс, парабола, гипербола */
    conics() {
      const g = new THREE.Group(), Hc = 1.8, prof = [];
      for (let i = 0; i <= 24; i++) { const y = -Hc + 2 * Hc * i / 24; prof.push(new THREE.Vector2(Math.max(0.001, Math.abs(y)), y)); }
      g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 64), glassMat()));
      g.add(tube([V(0, -Hc - 0.2, 0), V(0, Hc + 0.2, 0)], 0.012, bone({ roughness: 0.4 }), 2));
      const pl = plane(3.2, 3.2, sheet(0.6, 0.25)); g.add(pl);
      const N = 150, beads = [], bg = new THREE.SphereGeometry(0.045, 10, 8), bm = glow(1.8);
      for (let i = 0; i < N; i++) { const m = new THREE.Mesh(bg, bm); g.add(m); beads.push(m); }
      const h = 0.75;
      return [g, (tt) => {
        const al = 0.72 + 0.66 * Math.sin(tt * 0.3), m = Math.tan(al);
        pl.position.set(0, h, 0); pl.quaternion.setFromUnitVectors(V(0, 0, 1), V(-m, 1, 0).normalize());
        beads.forEach((b, i) => {
          const th = i / N * Math.PI * 2, den = 1 - m * Math.cos(th), t = Math.abs(den) < 1e-4 ? 1e9 : h / den;
          if (Math.abs(t) > Hc) { b.visible = false; return; }
          b.visible = true; b.position.set(t * Math.cos(th), t, t * Math.sin(th));
        });
      }, [0.05, -0.85], 0.66, [0.12, 0.3, 0]];
    },
    /* комплексная плоскость: z и сопряжённое z̄ — зеркально относительно вещественной оси */
    complex() {
      const g = new THREE.Group(), ax = bone({ roughness: 0.35 });
      g.add(axes(2.1, ax));
      const grid = new THREE.Group(), gm = new THREE.LineBasicMaterial({ color: BONE(), transparent: true, opacity: 0.15 });
      for (let i = -4; i <= 4; i++) { if (!i) continue; grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(i * 0.45, -1.6, -0.01), V(i * 0.45, 1.6, -0.01)]), gm)); grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(-2, i * 0.4, -0.01), V(2, i * 0.4, -0.01)]), gm)); }
      g.add(grid);
      const Z = darrow(glow(1.3), 0.07), Zc = darrow(tinted({ roughness: 0.35 }), 0.065), mir = dline(0.8), ha = dline(0.6); g.add(Z, Zc, mir, ha);
      const pa = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), bone()), pz = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 12), glow(2)), pc = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 12), tinted()); g.add(pa, pz, pc);
      return [g, (tt) => {
        const f = 0.35 + 0.95 * (0.5 + 0.5 * Math.sin(tt * 0.45)), r = 1.45 + 0.2 * Math.sin(tt * 0.9), z = V(Math.cos(f) * r, Math.sin(f) * r, 0), zc = V(z.x, -z.y, 0);
        Z.set(V(0, 0, 0), z); Zc.set(V(0, 0, 0), zc); mir.set(z, zc); ha.set(V(0, z.y, 0), z);
        pa.position.set(z.x, 0, 0); pz.position.copy(z); pc.position.copy(zc);
      }, [0.05, -0.75], 1.0, [0.25, -0.5, 0]];
    },
    /* формула Эйлера: e^(iφ) — спираль вдоль оси φ, её тень — окружность с корнями из единицы */
    euler() {
      const g = new THREE.Group(), R = 0.95, X0 = -1.9, K = 0.16, s0 = -3.5 * Math.PI, s1 = 3.5 * Math.PI, ax = bone({ roughness: 0.35 });
      const H = (s) => V(X0 + 0.6 + (s - s0) * K, Math.sin(s) * R, Math.cos(s) * R);
      const pts = []; for (let s = s0; s <= s1; s += 0.08) pts.push(H(s));
      g.add(tube(pts, 0.035, tinted({ roughness: 0.35, bumpMap: PEB, bumpScale: 0.5 }), 600));
      g.add(arrow(V(X0 - 0.2, 0, 0), V(X0 + 0.9 + (s1 - s0) * K, 0, 0), 0.025, ax));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.02, 10, 120), ax); ring.rotation.y = Math.PI / 2; ring.position.x = X0; g.add(ring);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), glow(1.2)); m.position.set(X0, Math.sin(a) * R, Math.cos(a) * R); g.add(m); }
      const pt = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), glow(2)), sh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), tinted()), rad = darrow(tinted({ roughness: 0.35 }), 0.035), link = dline(0.6);
      g.add(pt, sh, rad, link);
      return [g, (tt) => {
        const s = s0 + ((tt * 1.2) % (s1 - s0)), p = H(s), q = V(X0, p.y, p.z);
        pt.position.copy(p); sh.position.copy(q); rad.set(V(X0, 0, 0), q); link.set(p, q);
      }, [0.15, -0.9], 0.85, [0.25, -0.95, 0]];
    },
    /* многочлен: рельеф |P(z)| над комплексной плоскостью, в корнях — воронки до нуля */
    poly() {
      const g = new THREE.Group(), n = 72, S = 4.2, roots = [[-1.1, 0], [0.7, 0.95], [0.7, -0.95]];
      const geo = new THREE.PlaneGeometry(S, S, n, n); geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getZ(i); let re = 1, im = 0;
        roots.forEach(([a, b]) => { const u = x - a, v = y - b, r2 = re * u - im * v; im = re * v + im * u; re = r2; });
        p.setY(i, 1.5 * (1 - Math.exp(-0.32 * Math.hypot(re, im))));
      }
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, bone({ bumpMap: PEB, bumpScale: 0.5, side: THREE.DoubleSide })));
      const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.PlaneGeometry(S, S, 18, 18).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: COL.clone(), transparent: true, opacity: 0.25 })); wire.position.y = -0.01; g.add(wire);
      g.add(tube([V(-S / 2, 0.005, 0), V(S / 2, 0.005, 0)], 0.015, glow(0.8), 2));
      const beads = roots.map(([a, b]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), glow(2)); m.position.set(a, 0.04, b); g.add(m); return m; });
      return [g, (tt) => { beads.forEach((m, i) => m.scale.setScalar(1 + 0.35 * Math.max(0, Math.sin(tt * 1.8 - i * 1.2)))); }, [0.05, -1.05], 0.7, [0.65, 0.4, 0]];
    },
    /* ряд Тейлора: многочлены всё большей степени обнимают sin x всё дальше от нуля */
    taylor() {
      const g = new THREE.Group(), kx = 0.42, lim = 1.6;
      g.add(axes(2.2, bone({ roughness: 0.35 })));
      const sp = []; for (let x = -5; x <= 5; x += 0.05) sp.push(V(x * kx, Math.sin(x), 0));
      g.add(tube(sp, 0.05, bone({ roughness: 0.35, bumpMap: PEB, bumpScale: 0.6 }), 300));
      const tm = glow(1.2); let cur = null, deg = -1;
      const T = (x, n) => { let s = 0, term = x; for (let k = 1; k <= n; k += 2) { s += term; term *= -x * x / ((k + 1) * (k + 2)); } return s; };
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), tinted()); g.add(o);
      return [g, (tt) => {
        const n = [1, 3, 5, 7, 9, 11][Math.floor(tt / 1.6) % 6];
        if (n === deg) return;
        deg = n; if (cur) { g.remove(cur); cur.geometry.dispose(); }
        const pts = []; let started = false;
        for (let x = -5; x <= 5.001; x += 0.04) { const y = T(x, n); if (Math.abs(y) <= lim) { pts.push(V(x * kx, y, 0.06)); started = true; } else if (started && x > 0) break; else if (!started) continue; }
        cur = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.04, 8), tm); g.add(cur);
      }, [0.1, -0.8], 1, [0.1, -0.45, 0]];
    },
    /* функция двух переменных: поверхность z = f(x, y), сечения и касательные по x и по y — частные производные */
    surface() {
      const g = new THREE.Group(), f = (x, y) => 1.25 * Math.exp(-(x * x + y * y) / 1.5) - 0.15, n = 56, S = 4;
      const fx = (x, y) => (f(x + 1e-3, y) - f(x - 1e-3, y)) / 2e-3, fy = (x, y) => (f(x, y + 1e-3) - f(x, y - 1e-3)) / 2e-3;
      const geo = new THREE.PlaneGeometry(S, S, n, n); geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i), p.getZ(i)));
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, bone({ bumpMap: PEB, bumpScale: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })));
      const wg = new THREE.PlaneGeometry(S, S, 16, 16); wg.rotateX(-Math.PI / 2); const wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) wp.setY(i, f(wp.getX(i), wp.getZ(i)) + 0.01);
      g.add(new THREE.LineSegments(new THREE.WireframeGeometry(wg), new THREE.LineBasicMaterial({ color: COL.clone(), transparent: true, opacity: 0.3 })));
      const secX = [], secY = [], bg = new THREE.SphereGeometry(0.03, 8, 6), mx = glow(1.3), my = tinted();
      for (let i = 0; i < 40; i++) { const a = new THREE.Mesh(bg, mx), b = new THREE.Mesh(bg, my); g.add(a, b); secX.push(a); secY.push(b); }
      const pt = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), glow(2)); g.add(pt);
      const rx = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 10), glow(1)), ry = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 10), tinted({ roughness: 0.3 })); g.add(rx, ry);
      return [g, (tt) => {
        const x0 = Math.cos(tt * 0.4) * 0.9, y0 = Math.sin(tt * 0.55) * 0.9, z0 = f(x0, y0);
        pt.position.set(x0, z0, y0);
        secX.forEach((m, i) => { const x = -S / 2 + S * i / 39; m.position.set(x, f(x, y0) + 0.02, y0); });
        secY.forEach((m, i) => { const y = -S / 2 + S * i / 39; m.position.set(x0, f(x0, y) + 0.02, y); });
        rx.position.set(x0, z0, y0); rx.quaternion.setFromUnitVectors(V(0, 1, 0), V(1, fx(x0, y0), 0).normalize());
        ry.position.set(x0, z0, y0); ry.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, fy(x0, y0), 1).normalize());
      }, [0.05, -1.0], 0.72, [0.5, 0.5, 0]];
    },
    star(o) {
      const g = new THREE.Group(), N = Math.max(3, Math.min(14, (o && o.n) || 8)), season = o && o.season;
      /* в середине — звезда сессии: зимой ледяная снежинка, летом тёплая звезда в венке из листьев; без сессии — звезда цвета предмета */
      let star;
      if (season === 'winter') {
        star = new THREE.Group();
        const ice = new THREE.MeshStandardMaterial({ color: 0xE4F6FF, emissive: 0x9FD8FF, emissiveIntensity: 0.9, roughness: 0.2 });
        for (let i = 0; i < 6; i++) {
          const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 3;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.07), ice); bar.position.y = 0.47; arm.add(bar);
          [0.55, 0.3].forEach((y, k) => [-1, 1].forEach((sd) => { const tw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32 - k * 0.08, 0.05), ice); tw.position.set(sd * 0.1, y + 0.08, 0); tw.rotation.z = -sd * 0.75; arm.add(tw); }));
          star.add(arm);
        }
        star.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), ice));
      } else if (season === 'summer') {
        star = new THREE.Group();
        const gold = new THREE.MeshStandardMaterial({ color: 0xFFD27A, emissive: 0xFFB43A, emissiveIntensity: 1.1, roughness: 0.3, flatShading: true });
        star.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), gold));
        const lg = new THREE.SphereGeometry(0.2, 16, 10); lg.scale(1, 0.45, 0.25);
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2, lf = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: i % 2 ? 0x9BE37A : 0x6CC04A, roughness: 0.55 }));
          lf.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0); lf.rotation.z = a + Math.PI / 2; star.add(lf);
        }
      } else star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: 1.4, roughness: 0.25, flatShading: true }));
      g.add(star);
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshBasicMaterial({ color: season === 'winter' ? 0xDFF4FF : BONE(), wireframe: true, transparent: true, opacity: season ? 0.18 : 0.35 })); g.add(shell);
      /* снег падает или светлячки поднимаются */
      const dust = [];
      if (season) {
        const dg = new THREE.SphereGeometry(season === 'winter' ? 0.035 : 0.04, 8, 6), dm = new THREE.MeshBasicMaterial({ color: season === 'winter' ? 0xF2FBFF : 0xFFF0B0, transparent: true, opacity: 0.85 });
        for (let i = 0; i < (season === 'winter' ? 70 : 26); i++) { const m = new THREE.Mesh(dg, dm); m.userData = { x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 3, o: Math.random(), s: 0.08 + Math.random() * 0.1, w: Math.random() * 6 }; g.add(m); dust.push(m); }
      }
      const ring = new THREE.Group(); ring.rotation.set(1.15, 0, 0.18); g.add(ring);
      ring.add(new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.012, 8, 200), bone({ roughness: 0.4 })));
      const beads = [];
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 20), bone({ bumpMap: PEB, bumpScale: 1, emissive: COL.clone(), emissiveIntensity: 0 }));
        b.position.set(Math.cos(a) * 2, Math.sin(a) * 2, 0); ring.add(b); beads.push(b);
      }
      beadsNow = beads;
      return [g, (tt) => {
        if (season) star.rotation.set(Math.sin(tt * 0.4) * 0.3, tt * 0.5, tt * 0.1); else star.rotation.set(tt * 0.3, tt * 0.45, 0);
        shell.rotation.set(-tt * 0.12, -tt * 0.2, 0); ring.rotation.z = 0.18 + tt * 0.08;
        dust.forEach((m) => {
          const u = m.userData, k = (u.o + tt * u.s) % 1;
          if (season === 'winter') m.position.set(u.x + Math.sin(tt * 0.6 + u.w) * 0.15, 2.6 - k * 5.2, u.z);
          else { m.position.set(u.x + Math.sin(tt + u.w) * 0.2, -2.2 + k * 4.4, u.z); m.scale.setScalar(0.4 + Math.sin(k * Math.PI)); }
        });
      }, [0.25, -1.05], 1, [0, 0, 0]];
    }
  };

  function build(kind, color, o) {
    COL = new THREE.Color(color);
    lights.rim.color.copy(COL); lights.low.color.copy(COL);
    if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    beadsNow = null;
    const [g, tk, pos, scale, tilt] = (B[kind] || B.atom)(o);
    const tiltG = new THREE.Group(); tiltG.rotation.set(tilt[0], tilt[1], tilt[2]); tiltG.add(g);
    root = new THREE.Group(); root.position.set(pos[0], pos[1], 0); root.scale.setScalar(scale); root.add(tiltG);
    scene.add(root);
    tick = tk; drag.ry = 0; drag.rx = 0; drag.vy = 0;
    applyGlow();
  }
  /* звезда экзамена: бусина-тема светится тем ярче, чем больше по ней выучено */
  function applyGlow() {
    if (!beadsNow) return;
    beadsNow.forEach((b, i) => { const s = shares[i] || 0; b.material.emissiveIntensity = s * 1.3; b.material.color.copy(BONE()).lerp(COL, s * 0.7); });
  }
  function setGlow(list) { shares = list || []; if (window.THREE && renderer) applyGlow(); }
  /* показать модель на холсте; можно вызывать на каждой перерисовке — сцена меняется, только если сменилась тема */
  function show(cv, kind, color, sig, o) {
    want = { cv: cv, kind: kind, color: color, sig: sig, o: o };
    active = true;
    load().then((ok) => {
      if (!ok || !want || want.cv !== cv) return;
      if (!renderer && !init(cv)) return;
      if (shown !== want.sig) { build(want.kind, want.color, want.o); shown = want.sig; t = 0; }
    });
  }
  function leave() { active = false; want = null; }
  return { show: show, leave: leave, glow: setGlow };
})();
