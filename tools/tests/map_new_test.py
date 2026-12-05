import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
key = [l.split()[1] for l in (root / 'lec3/build.log').read_text().splitlines() if l.startswith('LINK_KEY')][0]
seed = {}
for i, (id_, sec, title) in enumerate([('mx28kgauzo7xot', 'chem', 'ОВР'), ('c1thdyn', 'chem', 'Химическая термодинамика'), ('c1atom', 'chem', 'Строение атома'), ('c1polar', 'chem', 'Полярность молекул'), ('m1limit', 'math', 'Предел функции в точке')]):
    seed['topics/' + id_] = {'section': sec, 'sem': 1, 'title': title, 'about': '', 'slot': i + 1, 'links': {}, 'steps': {}, 'created': 1795980750726 + i}
    seed['content/' + id_] = {'items': {'d1': {'kind': 'def', 'term': 'Термин', 'text': 'текст', 'learned': i % 2 == 0, 'created': 1, **({'rep': {'step': 2, 'last': '2026-12-02', 'due': '2099-01-01'}} if i % 2 == 0 else {})}}}
port = 8770
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root / 'check/srv3', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8); res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); localStorage.setItem('mapSem','1'); if (!window.__seeded) { window.__seed = %s; }" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#import=p1:%s' % (port, key)); pg.wait_for_timeout(2500)
        pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(12000)
        pg.locator('.sheet .close, .sheet button[aria-label*="Закрыть"]').first.click() if pg.locator('.sheet .close, .sheet button[aria-label*="Закрыть"]').count() else None
        pg.evaluate("location.hash = 'map'"); pg.wait_for_timeout(2500)
        g = pg.evaluate("[...document.querySelectorAll('.node')].map(n => [n.dataset.id, n.style.getPropertyValue('--g')])")
        check('glow uses learned defs (ОВР learned = 1, термодинамика 0)', dict(g).get('mx28kgauzo7xot') == '1' and dict(g).get('c1thdyn') == '0', g[:8])
        check('learned topic gets sparkle', pg.locator('.node.lit[data-id="mx28kgauzo7xot"]').count() == 1)
        check('no comets', pg.locator('#mapsvg circle.comet').count() == 0)
        pg.screenshot(path=str(root / 'check/mn-all.png'))
        pg.locator('.exnode[data-id="p1colmech"]').click(force=True); pg.wait_for_timeout(1500)
        hot = pg.locator('.node.hot').count()
        check('exam tap lights its topics', pg.locator('.world.focus').count() == 1 and 5 <= hot <= 9, hot)
        check('info shows exam and open button', 'Открыть коллоквиум' in pg.locator('#info').inner_text(), pg.locator('#info').inner_text()[:200])
        check('elec topics dimmed', pg.locator('.node.hot[data-id="p2gauss"]').count() == 0)
        pg.screenshot(path=str(root / 'check/mn-focus.png'))
        pg.locator('.node.hot[data-id="p1kin"]').click(force=True); pg.wait_for_timeout(900)
        check('tap topic inside path keeps focus', pg.locator('.world.focus').count() == 1 and pg.locator('.node.sel[data-id="p1kin"]').count() == 1)
        pg.locator('#info .close').click(); pg.wait_for_timeout(600)
        check('closing topic returns to exam card', 'Открыть коллоквиум' in pg.locator('#info').inner_text())
        why = pg.locator('.why[data-a="p1kin"][data-b="p1rot"], .why[data-a="p1rot"][data-b="p1kin"]')
        check('why diamond on link', why.count() == 1, why.count())
        why.first.evaluate('b => b.click()'); pg.wait_for_timeout(500)
        tip = pg.locator('.whytip')
        check('why tip shows reason', tip.count() == 1 and 'ω²R' in tip.inner_text(), tip.inner_text() if tip.count() else '')
        pg.screenshot(path=str(root / 'check/mn-why.png'))
        pg.locator('#info .close').click(); pg.wait_for_timeout(800)
        check('closing exam card clears path', pg.locator('.world.focus').count() == 0)
        pg.locator('.exnode[data-id="p1colmech"]').click(force=True); pg.wait_for_timeout(800)
        pg.locator('.exnode[data-id="p1colmech"]').click(force=True); pg.wait_for_timeout(1200)
        check('second tap opens colloquium page', 'Дата коллоквиума' in pg.inner_text('body'))
        check('no script errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
