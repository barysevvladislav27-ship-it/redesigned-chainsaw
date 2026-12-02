import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
key = [l.split()[1] for l in (root / 'lec3/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
seed = {'topics/mx28kgauzo7xot': {'about': '', 'section': 'chem', 'slot': 0, 'links': {}, 'pos': {'x': 12, 'y': -646}, 'steps': {}, 'title': 'ОВР', 'created': 1795980750726}, 'content/mx28kgauzo7xot': {'items': {}}}
port = 8768
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root / 'check/srv3', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:400]))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); localStorage.setItem('mapSem','1'); if (!window.__seeded) { window.__seed = %s; }" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#import=p1:%s' % (port, key)); pg.wait_for_timeout(3000)
        sh = pg.locator('.sheet').inner_text()
        check('package opens with 19 topics', 'Тем в пакете: 19' in sh, sh[:300])
        pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(12000)
        check('all added', 'Добавлено тем: 19' in pg.locator('.sheet').inner_text(), pg.locator('.sheet').inner_text())
        check('button leads to physics', pg.get_by_role('button', name='Открыть физику').count() == 1)
        st = pg.evaluate('Object.fromEntries(window.__store)')
        tps = {k[7:]: v for k, v in st.items() if k.startswith('topics/')}
        cols = [k for k, v in tps.items() if v.get('kind') == 'exam']
        check('2 colloquiums in physics, sem 1', sorted(cols) == ['p1colelec', 'p1colmech'] and all(tps[c].get('etype') == 'colloq' and tps[c]['section'] == 'phys' for c in cols), cols)
        qs = [q for c in cols for q in st['content/' + c]['items'].values()]
        check('96 questions, all with answers', len(qs) == 96 and all(len(q.get('answer', '')) > 80 for q in qs), (len(qs), [q['text'][:40] for q in qs if len(q.get('answer', '')) <= 80]))
        check('20 questions on 4–5', sum(1 for q in qs if q.get('lvl') == '45') == 20)
        sizes = {k: len(json.dumps(v, ensure_ascii=False).encode()) for k, v in st.items() if k.startswith('content/')}
        check('every record under 250 KB', max(sizes.values()) < 250000, max(sizes.items(), key=lambda kv: kv[1]))
        check('no arrows or ⟂ left', '⃗' not in json.dumps(st, ensure_ascii=False) and '⟂' not in json.dumps(st, ensure_ascii=False))
        pg.evaluate("location.hash = 'map'"); pg.wait_for_timeout(2000)
        pg.screenshot(path=str(root / 'check/phys-map.png'))
        check('2 colloquium stars on map', pg.locator('.exnode').count() >= 2, pg.locator('.exnode').count())
        pg.evaluate("location.hash = 'topic-p1colmech'"); pg.wait_for_timeout(2000)
        txt = pg.locator('#view').inner_text() if pg.locator('#view').count() else pg.inner_text('body')
        check('colloquium page says Коллоквиум', 'оллоквиум' in txt, txt[:200])
        btn = pg.get_by_role('button', name='Ответ')
        check('answer buttons present', btn.count() >= 10, btn.count())
        btn.first.click(); pg.wait_for_timeout(600)
        check('answer opens', pg.locator('.qans').count() >= 1)
        pg.screenshot(path=str(root / 'check/phys-colloq.png'), full_page=False)
        pg.evaluate("location.hash = 'topic-p1colelec'"); pg.wait_for_timeout(2000)
        for i in range(pg.get_by_role('button', name='Ответ').count()):
            pg.get_by_role('button', name='Ответ').nth(i).click()
        pg.wait_for_timeout(2500)
        nf = pg.locator('.qans figure.nfig').count(); bad = pg.locator('.qans figure.missing').count()
        check('pictures in answers show', nf >= 5 and bad == 0, (nf, bad))
        check('no raw [[ in answers', '[[' not in pg.locator('body').inner_text())
        pg.evaluate("location.hash = 'topic-p2gauss'"); pg.wait_for_timeout(1500)
        for _ in range(6):
            m = pg.get_by_role('button', name='Читать целиком')
            if not m.count(): break
            m.first.click(); pg.wait_for_timeout(300)
        pg.wait_for_timeout(1500)
        check('gauss topic: 3 pictures, defs', pg.locator('figure.nfig').count() >= 3 and pg.locator('.def').count() == 2, (pg.locator('figure.nfig').count(), pg.locator('.def').count()))
        pg.screenshot(path=str(root / 'check/phys-topic.png'))
        check('no script errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
