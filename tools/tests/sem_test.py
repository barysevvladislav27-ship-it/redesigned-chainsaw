import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
MK = 'Weq0MnXgcqWdFS9wwf1vZq7LEG0sYOeLZgcDunSUeo0'; CK = 'H5UZrdQb9m1kEVymcIyfoNelHmmITdEZY7nNc2PLB8E'
seed = {'topics/c1examchem': {'kind': 'exam', 'section': 'chem', 'title': 'Экзамен по химии', 'links': {}, 'steps': {}, 'created': 1}, 'content/c1examchem': {'items': {}},
        'topics/mx28kgauzo7xot': {'about': '', 'section': 'chem', 'slot': 0, 'links': {}, 'pos': {'x': -75, 'y': -646}, 'steps': {'notes': True, 'video': True}, 'title': 'ОВР', 'created': 1795980750726}, 'content/mx28kgauzo7xot': {'items': {}}}
port = 8769
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root / 'check/srv3', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); if (!window.__seeded) { window.__seed = %s; }" % json.dumps(seed, ensure_ascii=False))
        for name, key in [('l1', CK), ('m1', MK)]:
            pg.goto('http://127.0.0.1:%d/#import=%s:%s' % (port, name, key)); pg.wait_for_timeout(3000)
            pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(9000)
            pg.evaluate("document.querySelectorAll('.shade').forEach(x=>x.remove())")
            st = pg.evaluate('Array.from(window.__store.entries())')
            pg.add_init_script("window.__seed = Object.fromEntries(%s);" % json.dumps(st, ensure_ascii=False))
        res = []
        def check(n, c, e=''):
            res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
        store = lambda k: pg.evaluate("window.__store.get('%s')" % k)
        pg.evaluate("location.hash='map'"); pg.wait_for_timeout(1500)
        check('semester bar shows 1 course 1 semester', '1 курс · 1 семестр' in pg.inner_text('#semname'), pg.inner_text('#semname'))
        check('all 26 topics of semester 1 on the map', pg.locator('.node').count() == 26, pg.locator('.node').count())
        pg.locator('.ztitle', has_text='Химия').click(); pg.wait_for_timeout(1200)
        before = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.style.left + ',' + n.style.top]))")
        pg.get_by_role('button', name='Двигать темы').click(); pg.wait_for_timeout(300)
        ex = pg.locator('.exnode').bounding_box()
        pg.mouse.move(ex['x'] + ex['width'] / 2, ex['y'] + 20); pg.mouse.down(); pg.wait_for_timeout(300)
        pg.mouse.move(ex['x'] + ex['width'] / 2 + 70, ex['y'] + 80, steps=10); pg.mouse.up(); pg.wait_for_timeout(1500)
        xp = (store('topics/c1examchem') or {}).get('pos')
        after = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.style.left + ',' + n.style.top]))")
        check('exam star can be dragged and its place is saved', xp and before == after, (xp, [k for k in before if before[k] != after.get(k)]))
        pg.get_by_role('button', name='Готово').click(); pg.wait_for_timeout(300)
        pg.evaluate("location.hash='topic-c1kin'"); pg.wait_for_timeout(1500)
        pg.get_by_role('button', name='Изменить тему').click(); pg.wait_for_timeout(400)
        pg.locator('#f-sem').select_option('2'); pg.locator('.sheet').get_by_role('button', name='Сохранить', exact=True).click(); pg.wait_for_timeout(1200)
        check('topic moved to semester 2', (store('topics/c1kin') or {}).get('sem') == 2, store('topics/c1kin'))
        pg.evaluate("location.hash='map'"); pg.wait_for_timeout(1500)
        check('semester 1 map no longer shows it, a portal appears instead', pg.locator('.node[data-id="c1kin"]').count() == 0 and pg.locator('.portal').count() >= 1, (pg.locator('.node[data-id="c1kin"]').count(), pg.locator('.portal').count()))
        pg.locator('#zfit').click(); pg.wait_for_timeout(900)
        pg.locator('.ztitle', has_text='Химия').click(); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(root / 'check/sem-portal.png'))
        pg.evaluate("document.querySelector('.portal').click()"); pg.wait_for_timeout(450)
        pg.screenshot(path=str(root / 'check/sem-warp.png'))
        pg.wait_for_timeout(1200)
        check('portal jumps to semester 2 and shows the linked topic', '1 курс · 2 семестр' in pg.inner_text('#semname') and pg.locator('.node[data-id="c1kin"]').count() == 1 and pg.locator('#info').is_visible(), (pg.inner_text('#semname'), pg.locator('#info').is_visible()))
        pg.screenshot(path=str(root / 'check/sem-2.png'))
        pg.locator('#semname').click(); pg.wait_for_timeout(500)
        check('all courses screen: 8 semesters', pg.locator('#courses').is_visible() and pg.locator('.cstop').count() == 8)
        pg.screenshot(path=str(root / 'check/sem-courses.png'))
        pg.locator('.cstop').first.click(); pg.wait_for_timeout(200)
        pg.locator('#ccard').get_by_role('button').click(); pg.wait_for_timeout(1500)
        check('jump back to semester 1 from the courses screen', '1 курс · 1 семестр' in pg.inner_text('#semname') and pg.locator('#courses').is_hidden() and pg.locator('.node').count() == 25)
        pg.locator('#semnext').click(); pg.wait_for_timeout(1500)
        check('arrow goes to the next semester', '1 курс · 2 семестр' in pg.inner_text('#semname'))
        print(sum(res), 'passed,', len(res) - sum(res), 'failed')
        print('errors', errs, pg.locator('.node').count())
finally:
    proc.terminate()
