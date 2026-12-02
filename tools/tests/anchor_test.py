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
        for name, key in [('l1', CK)]:
            pg.goto('http://127.0.0.1:%d/#import=%s:%s' % (port, name, key)); pg.wait_for_timeout(3000)
            pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(9000)
            pg.evaluate("document.querySelectorAll('.shade').forEach(x=>x.remove())")
            st = pg.evaluate('Array.from(window.__store.entries())')
            pg.add_init_script("window.__seed = Object.fromEntries(%s);" % json.dumps(st, ensure_ascii=False))
        res = []
        def check(n, c, e=''):
            res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
        for tid in ['c1atom', 'c1compl']:
            pg.evaluate("location.hash='topic-%s'" % tid); pg.wait_for_timeout(1800)
            art = pg.locator('article.note', has_text='Похоже на определения')
            more = art.get_by_role('button', name='Читать целиком')
            more.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
            top0 = art.bounding_box()['y']
            more.click(); pg.wait_for_timeout(1000)
            art = pg.locator('article.note', has_text='Похоже на определения')
            top1 = art.bounding_box()['y']
            check(tid + ': opening the definitions list keeps it in place', abs(top1 - top0) < 30, (top0, top1))
            less = art.get_by_role('button', name='Свернуть')
            less.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
            less.click(); pg.wait_for_timeout(1000)
            top2 = pg.locator('article.note', has_text='Похоже на определения').bounding_box()['y']
            check(tid + ': folding brings the note back into view', 0 <= top2 <= 300, top2)
        print(sum(res), 'passed,', len(res) - sum(res), 'failed')
        print('errors', errs, pg.locator('.node').count())
finally:
    proc.terminate()
