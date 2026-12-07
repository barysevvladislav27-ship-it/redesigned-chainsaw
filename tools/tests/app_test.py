import json, pathlib, sys, base64
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
page_src = (root / 'app/dist/moya-ucheba.html').read_text()

MOCK = """
<script>
(function(){
  const store = new Map(), subs = [], files = new Map(), saved = [];
  window.__store = store; window.__files = files; window.__saved = saved;
  for (const k in (window.__seed || {})) store.set(k, window.__seed[k]);
  const copy = v => JSON.parse(JSON.stringify(v));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : copy(b[k]); return o; };
  const snapOf = name => { const docs = [...store.keys()].filter(p => p.startsWith(name + '/')).sort().map(p => { const d = copy(store.get(p)); return { id: p.split('/')[1], exists: true, data: () => d }; }); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } }; };
  const emit = name => subs.filter(s => s.name === name).forEach(s => setTimeout(() => s.fn(snapOf(name)), 5));
  const flying = {}; window.__overlap = 0;
  const busy = async (path, fn) => { if (flying[path]) window.__overlap++; flying[path] = 1; await new Promise(r => setTimeout(r, 40)); try { fn(); } finally { flying[path] = 0; } };
  const db = {
    doc: path => ({
      set: async v => busy(path, () => { store.set(path, copy(v)); emit(path.split('/')[0]); }),
      update: async v => busy(path, () => { if (window.__fail) throw { code: 'invalid_argument' }; if (!store.has(path)) throw { code: 'invalid_argument' }; store.set(path, merge(store.get(path), v)); emit(path.split('/')[0]); }),
      delete: async () => { store.delete(path); emit(path.split('/')[0]); },
      get: async () => ({ exists: store.has(path), data: () => copy(store.get(path)) })
    }),
    collection: name => { const q = { limit: () => q, onSnapshot: fn => { if (window.__hang) return () => {}; subs.push({ name, fn }); setTimeout(() => fn(snapOf(name)), 20); return () => {}; } }; return q; }
  };
  window.__emit = emit; window.__db = db;
  let n = 0;
  const PIX = 'data:image/gif;base64,R0lGODlhAQABAIAAAP+KCgAAACwAAAAAAQABAAACAkQBADs=';
  const assets = { upload: async (b) => { const id = 'asset' + (++n); files.set(id, { size: b.size, type: b.type }); return { id, url: PIX }; }, delete: async id => { files.delete(id); return { deleted: true }; } };
  const downloads = { save: async r => { saved.push(r); return { status: 'saved' }; } };
  window.claude = { use: async name => window.__off ? null : ({ db, assets, downloads })[name] || null };
})();
</script>
"""

def wrap(body):
    return ('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            '<style>:root{color-scheme:light;padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>'
            + body + '</body></html>')

import os
GH = os.environ.get('MODE') == 'github'
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
def gh_page(config_js):
    src = (root / 'app/dist-github/index.html').read_text()
    assert TAG in src
    inject = ('<script>' + (root / 'check/fake_supabase.js').read_text() + '</script>\n<script>' + config_js + '</script>\n<script>'
              + (root / 'app/dist-github/cloud.js').read_text() + '</script>')
    return src.replace(TAG, inject)
TEST_CONFIG = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
if GH:
    test_file = root / 'check/test_page_gh.html'
    test_file.write_text(gh_page(TEST_CONFIG))
else:
    test_file = root / 'check/test_page.html'
    test_file.write_text(wrap(MOCK + page_src))
results, errors = [], []

def check(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('ok   ' if cond else 'FAIL ') + name + ('' if cond else '  ' + str(extra)))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    pg = ctx.new_page()
    pg.set_default_timeout(6000)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
    pg.goto(test_file.as_uri(), wait_until='domcontentloaded')
    wait = lambda ms=250: pg.wait_for_timeout(ms)
    text = lambda: pg.inner_text('body')
    store = lambda: pg.evaluate('Object.fromEntries(window.__store)')
    noscroll = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    btn = lambda name, **k: pg.get_by_role('button', name=name, **k)
    wait(600)
    if GH:
        check('github: login screen first', pg.locator('#cloud-email').is_visible())
        pg.fill('#cloud-email', 'me@test.ru'); pg.fill('#cloud-password', 'верный-пароль')
        btn('Войти').click(); wait(800)
        check('github: login opens the site', not pg.locator('#cloud').is_visible())
    check('home: empty state', 'Начни с первой темы' in text() and text().count('пока нет тем') == 3, text()[:300])
    check('home: no sideways scroll', noscroll())

    def new_topic(sec, title, about=''):
        pg.click('a.sec-card.' + sec) if pg.locator('a.sec-card.' + sec).count() else None
        wait()
        btn('+ Новая тема').click(); wait()
        pg.fill('#f-title', title)
        if about: pg.fill('#f-about', about)
        btn('Создать тему').click(); wait(500)
        return pg.evaluate('location.hash').split('-', 1)[1]

    a = new_topic('chem', 'ОВР', 'Окислительно-восстановительные реакции')
    check('topic created and opened', pg.locator('.hero-title').inner_text() == 'ОВР' and ('topics/' + a) in store() and ('content/' + a) in store())

    btn('+ Определение').click(); wait()
    btn('Сохранить', exact=True).last.click(); wait(150)
    check('required field is enforced', pg.locator('.sheet .error').is_visible())
    pg.fill('#f-term', '<img src=x onerror=window.__xss=1>')
    pg.fill('#f-text', 'Первая строка\nвторая строка')
    pg.fill('#f-source', 'Лекция 1')
    pg.locator('.sheet-foot .btn').last.click(); wait(500)
    check('definition saved and shown', 'Первая строка' in text() and pg.locator('.sheet').count() == 0)
    check('user text is not treated as markup', pg.evaluate('window.__xss === undefined') and '<img src=x' in text())
    btn('Проверить себя').click(); wait()
    check('self-check hides text', 'Первая строка' not in pg.locator('#m-defs').inner_text() and pg.locator('#m-defs .bars').count() == 1)
    btn('Показать', exact=True).click(); wait()

    btn('Вставить списком').click(); wait()
    pg.fill('#f-list', '1. Что такое степень окисления?\n2) Метод полуреакций\n\n- 1.5 моль: пример\nЧетвёртый')
    check('bulk counter', 'Получится вопросов: 4' in text())
    btn('Добавить вопросы').click(); wait(500)
    items = store()['content/' + a]['items']
    qs = sorted([v for v in items.values() if v and v['kind'] == 'question'], key=lambda v: v['created'])
    check('bulk questions cleaned and ordered', [q['text'] for q in qs] == ['Что такое степень окисления?', 'Метод полуреакций', '1.5 моль: пример', 'Четвёртый'], qs)

    pg.locator('.ttop .seg button', has_text='Итоги').click(); wait()
    check('summary: topic results block and knowledge check', 'Итоги темы' in text() and 'Знаю: 0 из 5' in text() and pg.locator('.qcard .bars').count() == 1)
    check('summary: definition comes first, answer hidden', 'Определение' in pg.locator('.qcard').inner_text() and 'дословно' not in pg.locator('.qcard').inner_text() and 'Первая строка' not in pg.locator('.qcard').inner_text())
    btn('Показать ответ').click(); wait()
    check('summary: answer shown', 'Первая строка' in pg.locator('.qcard').inner_text())
    pg.locator('.rbtn.r0').click(); wait()
    check('summary: skipped card goes to the end', 'Что такое степень окисления?' in pg.locator('.qcard').inner_text())
    btn('Показать ответ').click(); wait(); pg.locator('.rbtn.r2').click(); wait(500)
    check('summary: known answer counted and saved with next review date', 'Знаю: 1 из 5' in text() and any(v and v.get('text') == 'Что такое степень окисления?' and v.get('learned') is True and (v.get('rep') or {}).get('due') for v in store()['content/' + a]['items'].values()))
    check('summary: no sideways scroll', noscroll())
    pg.locator('.ttop .seg button', has_text='Тема').click(); wait()
    btn('Конспект: отметить пройденным или снять отметку').click(); wait(400)
    check('topic route advances', 'Пройдено 1 из 5' in text() and store()['topics/' + a]['steps']['notes'] is True)

    btn('+ Конспект').click(); wait()
    pg.fill('#f-title', 'Пара 1'); pg.fill('#f-text', 'строка\n' * 12)
    pg.locator('.sheet-foot .btn').last.click(); wait(500)
    check('long note is collapsed', pg.get_by_role('button', name='Читать целиком').count() == 1)

    btn('+ Видео').click(); wait()
    pg.fill('#f-title', 'Ролик'); pg.fill('#f-url', 'javascript:alert(1)')
    pg.locator('.sheet-foot .btn').last.click(); wait(200)
    check('bad link rejected', pg.locator('.sheet .error').is_visible())
    pg.fill('#f-url', 'youtu.be/abc123')
    pg.locator('.sheet-foot .btn').last.click(); wait(500)
    check('video link is a real https link', pg.locator('.mcard a.open').get_attribute('href') == 'https://youtu.be/abc123')

    btn('+ Разбор').click(); wait()
    pg.fill('#f-title', 'Разбор №1'); pg.fill('#f-task', 'Условие'); pg.fill('#f-text', 'Шаг 1')
    pg.locator('.sheet-foot .btn').last.click(); wait(500)
    pg.locator('.mcard button.open').click(); wait()
    check('breakdown opens in reader', 'Шаг 1' in pg.locator('.sheet').inner_text())
    pg.keyboard.press('Escape'); wait()

    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwQZYAwAR8oH+Rq28akAAAAASUVORK5CYII=')
    pg.set_input_files('#hw-file', files=[{'name': 'photo.png', 'mimeType': 'image/png', 'buffer': png}]); wait(900)
    check('photo uploaded as jpeg', pg.evaluate('[...window.__files.values()].map(f=>f.type)') == ['image/jpeg'])
    pg.fill('#hw-title', '№ 25'); pg.fill('#hw-unclear', 'коэффициенты')
    pg.evaluate("document.activeElement.blur()")
    pg.locator('#m-hw .btn', has_text='Сохранить').click(); wait(600)
    items = store()['content/' + a]['items']
    hw = [v for v in items.values() if v and v['kind'] == 'hw']
    first_photo = 'asset1' if not GH else pg.evaluate('[...window.__files.keys()][0]')
    check('homework saved with photo', len(hw) == 1 and hw[0]['photos'] == [first_photo] and hw[0]['unclear'] == 'коэффициенты', hw)
    if GH:
        check('github: photo shown through a signed link', pg.locator('#m-hw img').first.get_attribute('src').startswith('data:image/gif'))
    check('homework form cleared', pg.input_value('#hw-title') == '')
    pg.locator('#m-hw .tick').click(); wait(400)
    check('homework can be ticked', pg.locator('#m-hw .item.isdone').count() == 1)

    # черновик не теряется и не пропадает без вопроса
    btn('+ Конспект').click(); wait()
    pg.fill('#f-title', 'черновик')
    pg.locator('.sheet-head .round').click(); wait()
    check('closing dirty form asks first', pg.locator('.sheet .ask').is_visible())
    pg.evaluate("location.hash='home'"); wait(300)
    pg.evaluate("location.hash='topic-%s'" % a); wait(300)
    btn('+ Конспект').click(); wait()
    check('draft restored after leaving', pg.input_value('#f-title') == 'черновик')
    pg.locator('.sheet-head .round').click(); wait(150)
    pg.locator('.sheet .ask .danger').click(); wait()
    check('topic page: no sideways scroll', noscroll())
    pg.screenshot(path=str(root / 'check/topic.png'), full_page=True)

    pg.locator('#nav-home').click(); wait()
    c = new_topic('phys', 'Постоянный ток')
    btn('+ Связать с темой').click(); wait()
    pg.fill('#f-why', 'электролиз')
    btn('Связать', exact=True).click(); wait(500)
    check('cross-section link saved', store()['topics/' + c]['links'] == {a: {'why': 'электролиз'}} and 'ОВР' in pg.locator('#m-links').inner_text())
    pg.locator('#nav-home').click(); wait()
    m = new_topic('math', 'Производные')

    pg.locator('#nav-map').click(); wait(700)
    check('map shows nodes and zone titles', pg.locator('.node').count() == 3 and pg.locator('.ztitle').count() == 3)
    pg.screenshot(path=str(root / 'check/map.png'))
    pg.locator('.node[data-id="%s"]' % c).click(); wait(700)
    check('selecting node shows card and beam', pg.locator('#info').is_visible() and 'электролиз' in pg.inner_text('#info') and pg.locator('#beam.on path').count() == 4)
    pg.screenshot(path=str(root / 'check/map-sel.png'))
    pg.locator('.info .close').click(); wait(300)
    pg.locator('#zfit').click(); wait(700)
    before = pg.evaluate("document.getElementById('world').style.transform")
    pg.mouse.move(200, 500); pg.mouse.down(); pg.mouse.move(260, 560, steps=6); pg.mouse.up(); wait(200)
    check('map pans by dragging', before != pg.evaluate("document.getElementById('world').style.transform"))
    pg.locator('#zfit').click(); wait(700)
    pg.locator('.ztitle', has_text='Физика').click(); wait(700)
    check('tap section title flies there', 'Ты здесь: Физика' in pg.inner_text('#map'), pg.inner_text('.place'))
    pg.locator('#zfit').click(); wait(700)


    # ---------- передвижение тем ----------
    P = lambda i: store()['topics/' + i]['pos']
    scale = lambda: float(pg.evaluate("document.getElementById('world').style.transform").split('scale(')[1].rstrip(')'))
    tf = lambda: pg.evaluate("document.getElementById('world').style.transform")
    node = lambda i: pg.locator('.node[data-id="%s"]' % i)
    def centre(i):
        bb = node(i).bounding_box(); return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
    def fly(name):
        pg.locator('#zfit').click(); wait(700); pg.locator('.ztitle', has_text=name).click(); wait(800)
    check('new topics get a saved place inside their section', P(a)['y'] <= -130 and P(m)['x'] <= -150 and P(m)['y'] >= 130 and P(c)['x'] >= 150 and P(c)['y'] >= 130, (P(a), P(m), P(c)))
    check('sections are nebulae on the sky canvas, no borders drawn', pg.locator('#map canvas.skycv').count() == 1 and pg.locator('#mapsvg path[data-zone]').count() == 0 and pg.locator('#mapsvg path[data-band]').count() == 0)

    fly('Физика')
    check('current section is highlighted', pg.locator('.ztitle.here').get_attribute('data-sec') == 'phys')
    pg.screenshot(path=str(root / 'check/map-zone.png'))
    p0 = dict(P(c)); k = scale(); x, y = centre(c)
    link_d = lambda: pg.evaluate("[...document.querySelectorAll('#mapsvg path[data-a]')].map(e => e.getAttribute('d')).join('|')")
    d0 = link_d()
    pg.mouse.move(x, y); pg.mouse.down(); wait(650)
    check('long press picks the topic up', pg.locator('.node.lifted').count() == 1 and 'Двигаю' in pg.inner_text('.place'), pg.inner_text('.place'))
    pg.mouse.move(x + 50, y + 40, steps=8); wait(100)
    check('links and beam follow while dragging', link_d() != d0 and pg.locator('#beam.on path').count() == 4)
    pg.screenshot(path=str(root / 'check/map-carry.png'))
    pg.mouse.up(); wait(600)
    p1 = P(c)
    check('dropped place is saved', abs(p1['x'] - p0['x'] - 50 / k) < 12 and abs(p1['y'] - p0['y'] - 40 / k) < 12, (p0, p1, k))
    check('drop does not open the card', not pg.locator('#info').is_visible())
    check('undo bar offered after a quick move', pg.locator('#movebar').is_visible() and pg.inner_text('#moveundo') == 'Вернуть назад' and not pg.locator('#mapadd').is_visible())
    pg.locator('#moveundo').click(); wait(600)
    check('undo returns the topic', P(c) == p0 and not pg.locator('#movebar').is_visible() and pg.locator('#mapadd').is_visible(), (P(c), p0))

    x, y = centre(c); t0 = tf()
    pg.mouse.move(x, y); pg.mouse.down(); wait(700); pg.mouse.up(); wait(400)
    check('holding without moving changes nothing', P(c) == p0 and not pg.locator('#info').is_visible() and tf() == t0)
    x, y = centre(c)
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x - 40, y + 30, steps=5); pg.mouse.up(); wait(300)
    check('quick swipe over a topic pans the map', P(c) == p0 and tf() != t0)
    node(c).click(); wait(700)
    check('short tap still opens the card', pg.locator('#info').is_visible())
    pg.locator('.info .close').click(); wait(500)

    fly('Физика')
    btn('Двигать темы').click(); wait(300)
    check('move mode: bar shown, nothing to undo yet', pg.locator('#movebar').is_visible() and pg.locator('#moveundo').is_disabled() and pg.locator('#world.moving').count() == 1)
    node(c).click(); wait(300)
    check('move mode: tap does not open the card', not pg.locator('#info').is_visible())
    x, y = centre(c); k = scale()
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 30, y - 30, steps=5); pg.mouse.up(); wait(600)
    p2 = P(c)
    check('move mode: drag moves at once', abs(p2['x'] - p0['x'] - 30 / k) < 12 and abs(p2['y'] - p0['y'] + 30 / k) < 12, (p0, p2))
    pg.screenshot(path=str(root / 'check/map-moving.png'))
    t0 = tf(); pg.mouse.move(60, 330); pg.mouse.down(); pg.mouse.move(90, 350, steps=4); pg.mouse.up(); wait(200)
    check('move mode: empty space pans', tf() != t0 and P(c) == p2)
    x, y = centre(c); pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(40, y, steps=8); wait(120)
    hint = pg.inner_text('.place')
    pg.mouse.up(); wait(600)
    p3 = P(c)
    x, y = centre(c)
    check('move mode: second move saved', p3 != p2 and p3['x'] >= 150, (p2, p3))
    # увести в соседний раздел нельзя
    pg.locator('#zfit').click(); wait(700)
    x, y = centre(c); pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(60, y, steps=10); wait(120)
    hint = pg.inner_text('.place')
    pg.mouse.up(); wait(600)
    check('topic cannot leave its section', P(c)['x'] == 260 and 'Граница' in hint, (P(c), hint))
    n_before = 0
    while pg.locator('#moveundo').is_enabled() and n_before < 12:
        pg.locator('#moveundo').click(); wait(500); n_before += 1
    check('undo walks back every step', P(c) == p0, (P(c), p0, n_before))
    pg.keyboard.press('Escape'); wait(300)
    check('Escape leaves move mode', not pg.locator('#movebar').is_visible() and pg.locator('#world.moving').count() == 0)
    btn('Двигать темы').click(); wait(200)
    btn('Готово').click(); wait(300)
    check('"Готово" leaves move mode', not pg.locator('#movebar').is_visible() and pg.locator('#mapadd').is_visible())

    # настоящие касания пальцем (события touch через протокол браузера)
    cdp = ctx.new_cdp_session(pg)
    def touch(kind, *pts):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': q[0], 'y': q[1], 'id': i} for i, q in enumerate(pts)]})
    fly('Физика'); k = scale(); x, y = centre(c)
    touch('touchStart', (x, y)); wait(800)
    held = pg.locator('.node.lifted').count()
    for i in range(1, 7):
        touch('touchMove', (x + 8 * i, y + 6 * i)); wait(30)
    # пока палец держит тему, с другого устройства приходит изменение
    pg.evaluate("window.__db.doc('topics/%s').update({ about: 'пришло во время переноса' })" % m); wait(200)
    still = pg.locator('.node.lifted').count()
    for i in range(7, 9):
        touch('touchMove', (x + 8 * i, y + 6 * i)); wait(30)
    touch('touchEnd'); wait(700)
    p4 = P(c)
    check('finger: hold, drag, drop', held == 1 and still == 1 and abs(p4['x'] - p0['x'] - 64 / k) < 14 and abs(p4['y'] - p0['y'] - 48 / k) < 14, (held, still, p0, p4))
    check('change that arrived mid-drag is shown afterwards', pg.evaluate("document.querySelectorAll('.node').length") == 3 and store()['topics/' + m]['about'] == 'пришло во время переноса')
    x, y = centre(c)
    touch('touchStart', (x, y)); wait(60); touch('touchEnd'); wait(800)
    check('finger: tap opens the card', pg.locator('#info').is_visible())
    pg.locator('.info .close').click(); wait(600)
    fly('Физика'); x, y = centre(c); s0 = scale()
    touch('touchStart', (x, y)); wait(80)
    touch('touchStart', (x, y), (x - 90, y + 90)); wait(60)
    for i in range(1, 6):
        touch('touchMove', (x + 10 * i, y - 10 * i), (x - 90 - 10 * i, y + 90 + 10 * i)); wait(30)
    touch('touchEnd'); wait(700)
    check('finger: two fingers zoom, topic stays', scale() > s0 * 1.2 and P(c) == p4, (s0, scale(), P(c), p4))

    # сбой сохранения: тема возвращается на место
    fly('Физика'); wait(700); x, y = centre(c)
    pg.evaluate('window.__fail = true')
    tf_before = tf()
    pg.mouse.move(x, y); pg.mouse.down(); wait(650); pg.mouse.move(x - 40, y - 30, steps=5); pg.mouse.up(); wait(900)
    x2, y2 = centre(c)
    check('failed save puts the topic back and says so', P(c) == p4 and abs(x2 - x) < 3 and abs(y2 - y) < 3 and pg.locator('#toast').is_visible(), (x, y, x2, y2, P(c), p4, pg.locator('#toast').is_visible(), tf_before, tf(), pg.inner_text('#toast')))
    pg.evaluate('window.__fail = false')

    # уход с карты посреди режима
    btn('Двигать темы').click(); wait(200)
    pg.locator('#nav-home').click(); wait(300); pg.locator('#nav-map').click(); wait(600)
    x3, y3 = centre(c)
    check('mode is off after leaving, place kept', pg.locator('#world.moving').count() == 0 and abs(x3 - x2) < 3 and abs(y3 - y2) < 3, (x2, y2, x3, y3, pg.locator('#world.moving').count()))

    # новая тема появляется там, куда смотришь
    fly('Математика')
    pg.mouse.move(100, 400); pg.mouse.down(); pg.mouse.move(330, 400, steps=8); pg.mouse.up(); wait(300)
    k = scale()
    tx, ty = [float(v) for v in tf().split('translate(')[1].split('px) scale')[0].split('px, ' if 'px, ' in tf() else 'px,')]
    look_x, look_y = (195 - tx) / k, (844 * 0.55 - ty) / k
    check('still in maths after panning', 'Ты здесь: Математика' in pg.inner_text('.place'), pg.inner_text('.place'))
    btn('+ Тема').click(); wait(300)
    pg.fill('#f-title', 'Интегралы'); btn('Создать тему').click(); wait(700)
    extra = pg.evaluate('location.hash').split('-', 1)[1]
    q = P(extra)
    check('new topic lands near where you look', abs(q['x'] - look_x) < 420 and abs(q['y'] - look_y) < 300, (q, look_x, look_y))
    btn('Изменить тему').click(); wait(300)
    pg.select_option('#f-section', 'chem'); btn('Сохранить', exact=True).last.click(); wait(700)
    check('changing section moves the place too', store()['topics/' + extra]['section'] == 'chem' and P(extra)['y'] <= -130, store()['topics/' + extra])
    btn('Удалить тему').click(); wait(150); btn('Удалить вместе с записями?').click(); wait(700)
    place_c = dict(P(c))
    pg.evaluate("location.hash='map'"); wait(600)
    pg.locator('#zfit').click(); wait(700)

    pg.locator('#nav-exam').click(); wait(400)
    check('exam page: definition hidden', pg.locator('.xdef .bars').count() == 1 and 'Первая строка' not in text())
    btn('Показать', exact=True).click(); wait()
    pg.locator('.rbtn.r2').click(); wait(500)
    check('exam page: marked as remembered', 'Помню 1 из 1' in text() and 'На сегодня всё повторено' in text())
    pg.locator('.seg button', has_text='Вопросы').click(); wait()
    check('exam page: all questions', 'Выучено 1 из 4' in text())
    check('exam page: no sideways scroll', noscroll())

    pg.locator('#nav-home').click(); wait(400)
    pg.screenshot(path=str(root / 'check/home.png'))
    btn('Поиск').click(); wait()
    pg.fill('#search-q', 'вторая строка'); wait(150)
    check('search finds inside definitions', pg.locator('.hit').count() == 1)
    pg.locator('.hit').click(); wait(400)
    check('search result opens topic', pg.evaluate('location.hash') == '#topic-' + a and pg.locator('.sheet').count() == 0)

    pg.locator('#nav-home').click(); wait()
    btn('Копия записей').click(); wait()
    btn('Скачать всё текстом (.md)').click(); wait()
    btn('Копия для восстановления (.json)').click(); wait()
    saved = pg.evaluate('window.__saved')
    check('exports produced', len(saved) == 2 and 'вторая строка' in saved[0]['data'] and json.loads(saved[1]['data'])['app'] == 'moya-ucheba')
    backup = saved[1]['data']
    pg.keyboard.press('Escape'); wait()

    # удаление темы убирает связи и фото
    pg.evaluate("location.hash='topic-%s'" % a); wait(400)
    btn('Удалить тему').click(); wait(150)
    check('delete needs second tap', ('topics/' + a) in store())
    btn('Удалить вместе с записями?').click(); wait(700)
    s = store()
    check('topic deleted with links and photos', ('topics/' + a) not in s and ('content/' + a) not in s and not s['topics/' + c]['links'].get(a) and pg.evaluate('window.__files.size') == 0, s)

    pg.locator('#nav-home').click(); wait()
    btn('Копия записей').click(); wait()
    pg.set_input_files('#backup-file', files=[{'name': 'k.json', 'mimeType': 'application/json', 'buffer': backup.encode()}]); wait(300)
    pg.locator('.sheet .ask .btn').click(); wait(1500)
    s = store()
    check('restore keeps the place on the map', s['topics/' + a]['pos'] == next(t for t in json.loads(backup)['topics'] if t['id'] == a)['pos'])
    check('restore brings topic back', ('topics/' + a) in s and s['topics/' + c]['links'][a]['why'] == 'электролиз' and len([v for v in s['content/' + a]['items'].values() if v]) == 9, s.get('content/' + a))
    pg.keyboard.press('Escape'); wait()

    pg.evaluate("location.hash='topic-%s'" % a); wait(500)
    pg.evaluate("document.querySelectorAll('#m-q .tick').forEach(b => b.click())"); wait(900)
    qs = [v for v in store()['content/' + a]['items'].values() if v and v['kind'] == 'question']
    check('quick taps are written one at a time', pg.evaluate('window.__overlap') == 0 and sorted(q['learned'] for q in qs) == [False, True, True, True], (pg.evaluate('window.__overlap'), [q['learned'] for q in qs]))
    for w, hgt in ((360, 740), (1280, 800)):
        pg.set_viewport_size({'width': w, 'height': hgt}); wait(300)
        for hsh in ('home', 'section-chem', 'topic-' + a, 'exam'):
            pg.evaluate("location.hash='%s'" % hsh); wait(300)
            check('width %d %s: no sideways scroll' % (w, hsh.split('-')[0]), noscroll(), pg.evaluate('document.documentElement.scrollWidth'))
    pg.evaluate("location.hash='map'"); wait(700)
    pg.screenshot(path=str(root / 'check/map-pc.png'))
    for w, hgt in ((390, 844), (390, 690), (360, 640), (430, 932), (1280, 800)):
        pg.set_viewport_size({'width': w, 'height': hgt}); wait(300)
        pg.locator('#zfit').click(); wait(700)
        seen = pg.evaluate("[...document.querySelectorAll('.ztitle')].filter(n => { const r = n.getBoundingClientRect(); return getComputedStyle(n).visibility !== 'hidden' && r.left >= 0 && r.right <= innerWidth && r.top > 205 && r.bottom < innerHeight - 100 }).length")
        free = pg.evaluate("(() => { const a = document.getElementById('movebtn').getBoundingClientRect(), b = document.getElementById('mapadd').getBoundingClientRect(); return a.right <= b.left; })()")
        check('overview %dx%d: three titles in view, buttons apart' % (w, hgt), seen == 3 and free, (seen, free))

    seed = {'topics/old1': {'about': '', 'section': 'chem', 'slot': 0, 'links': {}, 'steps': {}, 'title': 'Старая тема', 'example': False, 'created': 1, 'updated': 1}, 'content/old1': {'items': {}}}
    old = ctx.new_page()
    old.set_default_timeout(6000)
    old.on('pageerror', lambda e: errors.append(str(e)))
    old.add_init_script('window.__seed = %s' % json.dumps(seed))
    old.goto(test_file.as_uri() + '#map', wait_until='domcontentloaded'); old.wait_for_timeout(800)
    spot = old.evaluate("(() => { const n = document.querySelector('.node'); return [parseFloat(n.style.left), parseFloat(n.style.top)]; })()")
    untouched = old.evaluate("window.__store.get('topics/old1')")
    check('old topic is shown in its section without rewriting it', abs(spot[0]) <= 320 and abs(spot[1] + 1300) <= 320 and untouched == seed['topics/old1'], (spot, untouched))
    old.close()

    if not GH:
        off = ctx.new_page()
        off.add_init_script('window.__off = true')
        off.goto(test_file.as_uri(), wait_until='domcontentloaded'); off.wait_for_timeout(500)
        check('without storage the page says so', 'Здесь ничего не сохранится' in off.inner_text('body'))
    slow = ctx.new_page()
    slow.add_init_script('window.__hang = true')
    slow.goto(test_file.as_uri(), wait_until='domcontentloaded'); slow.wait_for_timeout(800)
    first = slow.inner_text('body'); slow.wait_for_timeout(10200)
    check('slow storage is explained after 10 s', 'Загружаю твои записи' in first and 'Проверь интернет' in slow.inner_text('body'))
    b.close()

check('no script errors', not errors, errors)
print('\n%d passed, %d failed' % (sum(r[1] for r in results), sum(not r[1] for r in results)))
