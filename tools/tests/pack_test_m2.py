# Пакет m2 (матанализ, листы 106–144): добавляется поверх уже загруженного m1, схемы расшифровываются, определения на месте.
import json, pathlib, subprocess, sys, time, base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
key = [l.split()[1] for l in (root / 'lec4/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
MK = 'Weq0MnXgcqWdFS9wwf1vZq7LEG0sYOeLZgcDunSUeo0'
raw = (root / 'check/srv3/imports/m1.bin').read_bytes()
m1 = json.loads(AESGCM(base64.urlsafe_b64decode(MK + '=')).decrypt(raw[:12], raw[12:], None))
seed = {}
for t in m1['topics']:
    d = dict(t); tid = d.pop('id'); d.update({'example': False, 'updated': 1}); seed['topics/' + tid] = d
    seed['content/' + tid] = {'items': {k: v for k, v in m1['content'][tid].items() if k == 'main'}}
port = 8783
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
        pg.goto('http://127.0.0.1:%d/#import=m2:%s' % (port, key)); pg.wait_for_timeout(3000)
        sh = pg.locator('.sheet').inner_text()
        check('package opens: 8 new topics, none replace old ones', 'Тем в пакете: 8' in sh and 'Уже есть' not in sh, sh[:300])
        pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(9000)
        check('all added', 'Добавлено тем: 8' in pg.locator('.sheet').inner_text(), pg.locator('.sheet').inner_text())
        st = pg.evaluate('Object.fromEntries(window.__store)')
        new = [k[7:] for k in st if k.startswith('topics/m2')]
        check('8 new math topics in course 1, old ones kept', len(new) == 8 and all(st['topics/' + k]['section'] == 'math' and st['topics/' + k].get('course', st['topics/' + k].get('sem')) == 1 for k in new) and 'topics/m1seg' in st, new)
        check('chapter VI kept on import', all(st['topics/' + k].get('chapter', '').startswith('Глава VI') for k in new), [st['topics/' + k].get('chapter') for k in new])
        defs = [i for k, v in st.items() if k.startswith('content/m2') for i in v['items'].values() if i.get('kind') == 'def']
        check('14 mandatory definitions, 4 red, all with symbols', len(defs) == 14 and sum(1 for d in defs if d.get('red')) == 4 and all(d.get('sym') for d in defs), (len(defs), sum(1 for d in defs if d.get('red'))))
        sizes = {k: len(json.dumps(v, ensure_ascii=False).encode()) for k, v in st.items() if k.startswith('content/')}
        check('every topic content under 250 KB', max(sizes.values()) < 250000)
        links = sum(len(st['topics/' + k]['links']) for k in new)
        check('links to each other and to old topics', links >= 10 and 'm1limit' in st['topics/m2deriv']['links'], links)
        pg.evaluate("location.hash = 'map'"); pg.wait_for_timeout(2000)
        check('map shows 16 math topics', pg.evaluate("[...document.querySelectorAll('.node')].filter(n => n.style.getPropertyValue('--c').trim().toUpperCase() === '#A98BFF').length") == 16)
        pg.screenshot(path=str(root / 'check/m2-map.png'))
        idx = json.load(open(root / 'lec4/topics/index.json'))
        bad = []
        for tid in idx:
            pg.evaluate("location.hash = 'topic-%s'" % tid); pg.wait_for_timeout(1500)
            for _ in range(10):
                more = pg.get_by_role('button', name='Читать целиком')
                if not more.count(): break
                more.first.click(); pg.wait_for_timeout(300)
            pg.evaluate("async () => { for (const f of document.querySelectorAll('#m-notes figure.nfig')) { f.scrollIntoView(); await new Promise(r => setTimeout(r, 60)); } }")
            pg.wait_for_timeout(2500)
            n = pg.locator('#m-notes figure.nfig').count()
            ok = pg.evaluate("[...document.querySelectorAll('#m-notes figure.nfig img')].filter(i => i.complete && i.naturalWidth > 0).length")
            print('  ', tid, 'figures', n, 'shown', ok)
            if ok != n or n != len(idx[tid]['figs']): bad.append((tid, n, ok))
            if '[[' in pg.locator('#m-notes').inner_text() or '{red}' in pg.locator('#app').inner_text(): bad.append((tid, 'raw'))
            if tid == 'm2extr':
                pg.locator('#m-defs').screenshot(path=str(root / 'check/m2-defs.png'))
                check('m2extr: 3 definitions, 1 red', (pg.locator('#m-defs .def').count(), pg.locator('#m-defs .redtag').count()) == (3, 1))
            if tid == 'm2asym':
                pg.locator('#m-notes').screenshot(path=str(root / 'check/m2-asym.png'))
        check('all figures decrypt and show, no raw marks', not bad, bad)
        check('no page errors', not errs, errs)
        b.close()
finally:
    proc.kill()
print('\n%d passed, %d failed' % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
