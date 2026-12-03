import json, pathlib
from playwright.sync_api import sync_playwright
# 3D-режим карты: башня семестров, выбор темы и экзамена, полёт клавишами, выход в 2D; полные названия на плоской карте.
# three.js в проверке берётся из check/three.min.js (npm-пакет three@0.160.0, build/three.min.js), в сеть не ходим.
root = pathlib.Path(__file__).resolve().parent.parent
three = root / 'check/three.min.js'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
f = root / 'check/map3d_page.html'
f.write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))
LONG = 'Комплексные соединения и координационная химия переходных металлов'
def topic(sec, title, slot, **kw):
    d = {'section': sec, 'sem': 1, 'title': title, 'about': '', 'slot': slot, 'links': {}, 'steps': {}, 'example': False, 'created': 10 + slot, 'updated': 10 + slot}
    d.update(kw); return d
seed = {
    'topics/t1': topic('chem', 'Строение атома', 0, links={'t2': {'why': 'Связь образуют внешние электроны'}}),
    'topics/t2': topic('chem', 'Химическая связь', 1),
    'topics/t3': topic('chem', LONG, 2),
    'topics/t4': topic('chem', 'Органическая химия', 3, sem=2),
    'topics/m1': topic('math', 'Предел функции', 4, chapter='Глава V. Введение в анализ'),
    'topics/m2': topic('math', 'Производная', 5, chapter='Глава V. Введение в анализ'),
    'topics/x1': topic('chem', 'Экзамен по химии', 6, kind='exam', pos={'x': 0, 'y': -1250}),
    'content/x1': {'items': {'q1': {'kind': 'question', 'n': 1, 'text': 'Строение атома и связь', 'answer': '', 'cover': 'full', 'gap': '', 'topics': ['t1', 't2'], 'learned': False, 'created': 1}}},
}
res, errs = [], []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
if not three.exists():
    print('нет check/three.min.js — положи туда build/three.min.js из npm-пакета three@0.160.0'); raise SystemExit(1)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    def route(r):
        u = r.request.url
        if 'three' in u and u.startswith('https://cdn.jsdelivr.net/'): r.fulfill(path=str(three), content_type='application/javascript')
        elif u.startswith('http'): r.abort()
        else: r.continue_()
    pg.route('**/*', route)
    pg.add_init_script("localStorage.setItem('fake:session','1'); localStorage.setItem('study:mapSem','1'); window.__seed = %s;" % json.dumps(seed, ensure_ascii=False))
    pg.goto(f.as_uri() + '#map'); pg.wait_for_timeout(2000)
    check('map opens flat by default', pg.locator('#map.in3d').count() == 0 and pg.locator('#z3d').inner_text() == '3D')
    for _ in range(4): pg.click('#zin'); pg.wait_for_timeout(250)
    pg.evaluate("document.querySelector('.node[data-id=\"t3\"] span').scrollIntoView()")
    lab = pg.evaluate("""() => { const s = document.querySelector('.node[data-id="t3"] span'), cs = getComputedStyle(s);
      return { over: cs.textOverflow, fits: s.scrollWidth <= s.clientWidth + 1, lines: s.offsetHeight / parseFloat(cs.lineHeight), text: s.textContent }; }""")
    check('2D: long topic name shown in full, wrapped, no ellipsis', lab['over'] != 'ellipsis' and lab['fits'] and lab['lines'] > 1.5 and lab['text'] == LONG, lab)
    pg.click('#zfit'); pg.wait_for_timeout(400)

    pg.click('#z3d'); pg.wait_for_timeout(3000)
    check('3D on: tower canvas shown, flat map hidden', pg.locator('#map.in3d').count() == 1 and pg.locator('canvas.map3d:visible').count() == 1)
    check('3D button turns into 2D and choice is remembered', pg.locator('#z3d').inner_text() == '2D' and pg.evaluate("localStorage.getItem('study:map3d')") == '1')
    pg.screenshot(path=str(root / 'check/m3-tower.png'))
    def tap(id_):
        pt = pg.evaluate("id => window.__map3dWhere(id)", id_)
        pg.mouse.click(pt['x'], pt['y']); pg.wait_for_timeout(700)
        return pt
    tap('t1')
    check('tap a star opens its card', not pg.locator('#info').is_hidden() and 'Строение атома' in pg.locator('#info').inner_text(), pg.locator('#info').inner_text()[:100])
    check('eye looks at the chosen star', 'Смотрю на: Строение атома' in pg.inner_text('#place'))
    pg.screenshot(path=str(root / 'check/m3-topic.png'))
    pg.mouse.click(30, 300); pg.wait_for_timeout(500)
    check('tap on empty space closes the card', pg.locator('#info').is_hidden())
    tap('x1')
    check('first tap on exam shows its path', 'Экзамен по химии' in pg.locator('#info').inner_text() and 'Путь к' in pg.inner_text('#place'), pg.inner_text('#place'))
    tap('x1')
    check('second tap opens the exam page', pg.evaluate('location.hash') == '#topic-x1', pg.evaluate('location.hash'))
    pg.evaluate("location.hash = 'map'"); pg.wait_for_timeout(2500)
    check('back on the map it is still 3D', pg.locator('#map.in3d').count() == 1 and pg.locator('canvas.map3d:visible').count() == 1)

    pg.mouse.click(30, 300); pg.wait_for_timeout(300)
    pg.keyboard.down('Space'); pg.wait_for_timeout(1700); pg.keyboard.up('Space'); pg.wait_for_timeout(500)
    up = pg.inner_text('#semname b')
    check('Space flies up to the next floor', '1 курс · 1 семестр' not in up, up)
    pg.keyboard.down('ShiftLeft'); pg.wait_for_timeout(2200); pg.keyboard.up('ShiftLeft'); pg.wait_for_timeout(500)
    check('Shift flies back down', pg.inner_text('#semname b') == '1 курс · 1 семестр', pg.inner_text('#semname b'))
    pg.click('#semnext'); pg.wait_for_timeout(1200)
    check('arrow moves to the next floor without the warp screen', pg.inner_text('#semname b') == '1 курс · 2 семестр' and pg.locator('#warp').is_hidden())
    pg.click('#semprev'); pg.wait_for_timeout(1200)
    pg.click('#semname'); pg.wait_for_timeout(300)
    check('«все курсы» shows the whole tower', pg.inner_text('#semname small') == 'мой этаж' and pg.locator('#courses').is_hidden())
    pg.click('#semname'); pg.wait_for_timeout(1200)

    pg.click('#movebtn'); pg.wait_for_timeout(600)
    check('«Двигать темы» returns to the flat map', pg.locator('#map.in3d').count() == 0 and not pg.locator('#movebar').is_hidden())
    pg.click('#movedone'); pg.wait_for_timeout(300)
    pg.click('#z3d'); pg.wait_for_timeout(2500)
    pg.click('#z3d'); pg.wait_for_timeout(2000)
    check('2D button brings back the flat map', pg.locator('#map.in3d').count() == 0 and pg.locator('canvas.map3d:visible').count() == 0 and pg.evaluate("localStorage.getItem('study:map3d')") == '0')
    check('no script errors', not errs, errs)
    b.close()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
