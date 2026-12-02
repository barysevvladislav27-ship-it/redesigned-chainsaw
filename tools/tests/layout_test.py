# Живые созвездия: матан — рукав на каждую главу, химия — «паутина» по связям, физика не двигается; «Разложить заново» и отмена.
import base64, json, math, pathlib, subprocess, sys, time
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
def dec(name, k):
    raw = (root / 'check/srv3/imports' / (name + '.bin')).read_bytes()
    return json.loads(AESGCM(base64.urlsafe_b64decode(k + '=' * (-len(k) % 4))).decrypt(raw[:12], raw[12:], None))
CK = 'H5UZrdQb9m1kEVymcIyfoNelHmmITdEZY7nNc2PLB8E'; MK = 'Weq0MnXgcqWdFS9wwf1vZq7LEG0sYOeLZgcDunSUeo0'
PK = [l.split()[1] for l in (root / 'lec3/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
M2 = [l.split()[1] for l in (root / 'lec4/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
GRID = {'m1func': (-1065, 1334), 'm1limit': (-1073, 1612), 'm1seq': (-1496, 1775), 'm1cont': (-1885, 1650), 'm1small': (-1902, 1428), 'm1lims': (-1824, 1089), 'm1disc': (-1433, 1083), 'm1seg': (-1072, 1067)}
seed = {}
for name, k in (('l1', CK), ('m1', MK), ('p1', PK), ('m2', M2)):
    pk = dec(name, k)
    for t in pk['topics']:
        d = dict(t); tid = d.pop('id'); d.update({'example': False, 'updated': 1})
        if tid in GRID: d['pos'] = {'x': GRID[tid][0], 'y': GRID[tid][1]}; d['chapter'] = 'Глава V. Введение в математический анализ'
        seed['topics/' + tid] = d; seed['content/' + tid] = {'items': {}}
port = 8785
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root / 'check/srv3', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:400]))
def spread(ps):
    ps = list(ps); return min(math.hypot(a[0] - b[0], a[1] - b[1]) for i, a in enumerate(ps) for b in ps[i + 1:])
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#map' % port); pg.wait_for_timeout(3000)
        P = lambda: pg.evaluate("Object.fromEntries([...document.querySelectorAll('.node')].map(n => [n.dataset.id, [parseFloat(n.style.left), parseFloat(n.style.top)]]))")
        before = P()
        check('new chapter VI topics already stand along an arm (not on the grid)', all(k in before for k in ('m2deriv', 'm2asym')) and spread(v for k, v in before.items() if k.startswith('m2')) > 180, spread(v for k, v in before.items() if k.startswith('m2')))
        check('chapter labels on the map', pg.locator('.chlabel').count() == 2, pg.locator('.chlabel').all_inner_texts())
        pg.screenshot(path=str(root / 'check/lay-before.png'))
        pg.locator('#movebtn').click(); pg.wait_for_timeout(300)
        check('relayout button in move mode, bar stays compact', pg.locator('#moverelay').is_visible() and pg.locator('#movebar').bounding_box()['height'] < 130, pg.locator('#movebar').bounding_box())
        pg.locator('#moverelay').click(); pg.wait_for_timeout(200)
        check('first tap asks', 'Точно' in pg.locator('#moverelay').inner_text())
        pg.locator('#moverelay').click(); pg.wait_for_timeout(2500)
        after = P()
        st = pg.evaluate('Object.fromEntries(window.__store)')
        phys = [k for k, v in st.items() if k.startswith('topics/') and v.get('section') == 'phys' and v.get('kind') != 'exam']
        check('physics did not move', all(tuple(after[k[7:]]) == tuple(before[k[7:]]) for k in phys))
        math_ids = [k for k in after if k.startswith('m1') or k.startswith('m2')]
        chem_ids = [k for k in after if k not in math_ids and st['topics/' + k]['section'] == 'chem']
        check('old math grid replaced', any(abs(after[k][0] - GRID[k][0]) > 30 for k in GRID))
        check('math stars do not crowd', spread(after[k] for k in math_ids) > 170, spread(after[k] for k in math_ids))
        check('chem stars do not crowd', spread(after[k] for k in chem_ids) > 170, spread(after[k] for k in chem_ids))
        check('positions saved', all(st['topics/' + k].get('pos') for k in math_ids + chem_ids))
        xs = sorted(round(after[k][0] / 60) for k in chem_ids)
        check('chem no longer on a grid (many different columns)', len(set(xs)) > len(chem_ids) * 0.6, xs)
        pg.locator('#moveundo').click(); pg.wait_for_timeout(2000)
        back = P()
        check('undo returns everything', all(abs(back[k][0] - before[k][0]) < 2 and abs(back[k][1] - before[k][1]) < 2 for k in GRID), [(k, back[k], before[k]) for k in GRID][:2])
        pg.locator('#moverelay').click(); pg.locator('#moverelay').click(); pg.wait_for_timeout(2500)
        pg.locator('#movedone').click(); pg.wait_for_timeout(500)
        pg.evaluate("document.getElementById('zfit').click()"); pg.wait_for_timeout(900)
        pg.screenshot(path=str(root / 'check/lay-all.png'))
        pg.evaluate("[...document.querySelectorAll('.ztitle')].find(n => n.textContent === 'Математика').click()"); pg.wait_for_timeout(1200)
        pg.evaluate("document.getElementById('zout').click()"); pg.wait_for_timeout(900)
        check('dotted lecture path inside chapters', pg.locator('#mapsvg path.trailpath').count() >= 5, pg.locator('#mapsvg path.trailpath').count())
        pg.screenshot(path=str(root / 'check/lay-math.png'))
        pg.evaluate("[...document.querySelectorAll('.ztitle')].find(n => n.textContent === 'Химия').click()"); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(root / 'check/lay-chem.png'))
        check('no page errors', not errs, errs)
        b.close()
finally:
    proc.kill()
print('\n%d passed, %d failed' % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
