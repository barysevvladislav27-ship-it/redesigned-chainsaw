import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
MK = 'Weq0MnXgcqWdFS9wwf1vZq7LEG0sYOeLZgcDunSUeo0'; CK = 'H5UZrdQb9m1kEVymcIyfoNelHmmITdEZY7nNc2PLB8E'
seed = {'topics/c1examchem': {'kind': 'exam', 'section': 'chem', 'title': 'Экзамен по химии', 'pos': {'x': 0, 'y': -1250}, 'links': {}, 'steps': {}, 'created': 1}, 'content/c1examchem': {'items': {}},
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
        pg.evaluate("location.hash='map'"); pg.wait_for_timeout(1500)
        res = []
        def check(n, c, e=''):
            res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
        pg.locator('.ztitle', has_text='Химия').click(); pg.wait_for_timeout(1200)
        before = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.style.left + ',' + n.style.top]))")
        pg.get_by_role('button', name='Двигать темы').click(); pg.wait_for_timeout(300)
        vis = pg.evaluate("[...document.querySelectorAll('.node')].filter(n => { const r = n.getBoundingClientRect(); return r.top > 260 && r.bottom < 640 && r.left > 30 && r.right < 360; }).map(n => n.dataset.id)")
        A, T = vis[0], vis[1]
        a = pg.locator('.node[data-id="%s"]' % A).bounding_box(); t = pg.locator('.node[data-id="%s"]' % T).bounding_box()
        pg.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(650)
        pg.mouse.move(t['x'] + t['width'] / 2 + 6, t['y'] + t['height'] / 2 + 4, steps=12); pg.mouse.up(); pg.wait_for_timeout(1500)
        after = pg.evaluate("Object.fromEntries([...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.style.left + ',' + n.style.top]))")
        moved = [k for k in before if k != A and before[k] != after.get(k)]
        check('dropping a topic on another spot moves nothing else', not moved and before[A] != after[A], (moved, A))
        st = pg.evaluate("Array.from(window.__store.entries()).filter(e => e[0].startsWith('topics/') && e[1].kind !== 'exam' && !e[1].pos).map(e => e[0])")
        check('all topic places are saved after the first move', not st, st)
        pg.get_by_role('button', name='Готово').click(); pg.wait_for_timeout(300)
        pg.mouse.move(195, 420)
        for i in range(80):
            pg.mouse.wheel(0, -600 if (i // 10) % 2 == 0 else 600); pg.wait_for_timeout(8)
        pg.wait_for_timeout(800)
        cv = pg.evaluate("(() => { const c = document.querySelector('.skycv'); return [c.width, c.height]; })()")
        tf = pg.evaluate("document.getElementById('world').style.transform")
        check('fast zoom in and out: no errors, view valid, sky stays screen-sized', not errs and 'NaN' not in tf and cv[0] <= 390 * 2 and cv[1] <= 844 * 2, (errs, tf, cv))
        pg.screenshot(path=str(root / 'check/mp-zoom.png'))
        pg.locator('#zfit').click(); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(root / 'check/mp-all.png'))
        pg.locator('.ztitle', has_text='Химия').click(); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(root / 'check/mp-chem.png'))
        print(sum(res), 'passed,', len(res) - sum(res), 'failed')
        print('errors', errs, pg.locator('.node').count())
finally:
    proc.terminate()
