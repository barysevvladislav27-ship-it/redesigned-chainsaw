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
  math: [[/интеграл|первообразн|площад/, 'integral'], [/(^|[^а-яё])предел|последовательн|бесконечно мал|непрерывн|асимптот|(^|[^а-яё])ряд/, 'limit'],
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
    star(o) {
      const g = new THREE.Group(), N = Math.max(3, Math.min(14, (o && o.n) || 8));
      const star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: COL.clone(), emissive: COL.clone(), emissiveIntensity: 1.4, roughness: 0.25, flatShading: true })); g.add(star);
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshBasicMaterial({ color: BONE(), wireframe: true, transparent: true, opacity: 0.35 })); g.add(shell);
      const ring = new THREE.Group(); ring.rotation.set(1.15, 0, 0.18); g.add(ring);
      ring.add(new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.012, 8, 200), bone({ roughness: 0.4 })));
      const beads = [];
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 20), bone({ bumpMap: PEB, bumpScale: 1, emissive: COL.clone(), emissiveIntensity: 0 }));
        b.position.set(Math.cos(a) * 2, Math.sin(a) * 2, 0); ring.add(b); beads.push(b);
      }
      beadsNow = beads;
      return [g, (tt) => { star.rotation.set(tt * 0.3, tt * 0.45, 0); shell.rotation.set(-tt * 0.12, -tt * 0.2, 0); ring.rotation.z = 0.18 + tt * 0.08; }, [0.25, -1.05], 1, [0, 0, 0]];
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
