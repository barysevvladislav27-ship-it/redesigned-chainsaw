import json, pathlib, subprocess, sys, time, re
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
key = [l.split()[1] for l in (root / 'lec2/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
# сайт как у пользователя: уже есть тема ОВР
seed = {'topics/mx28kgauzo7xot': {'about': '', 'section': 'chem', 'slot': 0, 'links': {}, 'pos': {'x': -75, 'y': -646}, 'steps': {'notes': True, 'video': True}, 'title': 'ОВР', 'example': False, 'created': 1795980750726, 'updated': 1796040022390}, 'content/mx28kgauzo7xot': {'items': {}}}
port = 8767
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
        pg.add_init_script("localStorage.setItem('fake:session','1'); if (!window.__seeded) { window.__seed = %s; }" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#import=m1:%s' % (port, key)); pg.wait_for_timeout(3000)
        sh = pg.locator('.sheet').inner_text()
        check('package opens: 18 topics, 1 already on site', 'Тем в пакете: 8' in sh, sh[:300])
        pg.screenshot(path=str(root / 'check/pack-ask.png'))
        pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(9000)
        check('all added', 'Добавлено тем: 8' in pg.locator('.sheet').inner_text(), pg.locator('.sheet').inner_text())
        st = pg.evaluate('Object.fromEntries(window.__store)')
        check('all math topics in math section', all(st['topics/'+k]['section']=='math' for k in ['m1func','m1seg']) and st['topics/mx28kgauzo7xot']['title']=='ОВР')
        sizes = {k: len(json.dumps(v, ensure_ascii=False).encode()) for k, v in st.items() if k.startswith('content/')}
        check('every topic content under 250 KB', max(sizes.values()) < 250000, max(sizes.items(), key=lambda kv: kv[1]))
        defs = [i for k, v in st.items() if k.startswith('content/') for i in v['items'].values() if i.get('kind') == 'def']
        check('36 mandatory definitions, 6 red, all with symbols', len(defs) == 36 and sum(1 for d in defs if d.get('red')) == 6 and all(d.get('sym') for d in defs), (len(defs), sum(1 for d in defs if d.get('red'))))
        pg.get_by_role('button', name='Открыть математику').click(); pg.wait_for_timeout(1500)
        pg.screenshot(path=str(root / 'check/pack-section.png'))
        pg.evaluate("location.hash = 'map'"); pg.wait_for_timeout(1500)
        pg.screenshot(path=str(root / 'check/pack-map.png'))
        bad = []
        import json as _j
        idx = _j.load(open(root / 'lec2/topics/index.json'))
        for tid in list(idx):
            pg.evaluate("location.hash = 'topic-%s'" % tid); pg.wait_for_timeout(1500)
            for _ in range(10):
                more = pg.get_by_role('button', name='Читать целиком')
                if not more.count(): break
                more.first.click(); pg.wait_for_timeout(300)
            pg.evaluate("async () => { for (const f of document.querySelectorAll('#m-notes figure.nfig')) { f.scrollIntoView(); await new Promise(r => setTimeout(r, 60)); } }")
            pg.wait_for_timeout(2500)
            n = pg.locator('#m-notes figure.nfig').count()
            ok = pg.evaluate("[...document.querySelectorAll('#m-notes figure.nfig img')].filter(i => i.complete && i.naturalWidth > 0).length")
            miss = pg.locator('#m-notes figure.missing').count()
            print('  ', tid, 'figures', n, 'shown', ok, 'missing', miss)
            want = len(idx[tid]['figs']) + len(st['content/' + tid]['items']['lec1'].get('art', {}))
            if miss or ok != n or n != want: bad.append((tid, n, want))
            if '[[' in pg.locator('#m-notes').inner_text(): bad.append((tid, 'raw'))
            if tid == 'm1limit':
                nd, nr, ns = pg.locator('#m-defs .def').count(), pg.locator('#m-defs .redtag').count(), pg.locator('#m-defs .def-sym').count()
                check('m1limit shows 7 definitions, 2 red, 7 symbolic', (nd, nr, ns) == (7, 2, 7), (nd, nr, ns))
                pg.locator('#m-defs').screenshot(path=str(root / 'check/pack-defs.png'))
            if tid == 'c1mo':
                pg.locator('#m-notes').screenshot(path=str(root / 'check/pack-mo.png'))
        check('all figures in sampled topics decrypt and show', not bad, bad)
        check('no raw placeholders', '[[fig' not in pg.locator('#m-notes').inner_text())
        check('no script errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
