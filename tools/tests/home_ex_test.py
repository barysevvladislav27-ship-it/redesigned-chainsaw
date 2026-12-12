import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
q = lambda n: {'kind': 'question', 'n': n, 'text': 'Вопрос %d' % n, 'topics': [], 'cover': 'full', 'answer': 'ответ', 'created': 1796000000000 + n}
seed = {}
# даты всегда впереди и зимние: ближайшее 20 декабря и 21 января после него
import datetime
_t = datetime.date.today(); _y = _t.year if datetime.date(_t.year, 12, 20) > _t else _t.year + 1
COLLOQ, EXAM = '%d-12-20' % _y, '%d-01-21' % (_y + 1)
for i, (id_, sec, et, date, title) in enumerate([('xchem', 'chem', '', EXAM, 'Экзамен по химии'), ('xmech', 'phys', 'colloq', COLLOQ, 'Коллоквиум «Механика»'), ('xzach', 'math', 'zachet', '', 'Зачёт по математике')]):
    seed['topics/' + id_] = {'kind': 'exam', 'etype': et, 'date': date, 'section': sec, 'sem': 1, 'title': title, 'about': '', 'slot': 0, 'links': {}, 'steps': {}, 'created': 1796000000000 + i}
    seed['content/' + id_] = {'items': {'q1': q(1), 'q2': q(2)}}
port = 8769
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root / 'check/srv3', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8); res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vw in (390, 1280):
            pg = b.new_page(viewport={'width': vw, 'height': 844}, device_scale_factor=2); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
            pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s;" % json.dumps(seed, ensure_ascii=False))
            pg.goto('http://127.0.0.1:%d/#home' % port); pg.wait_for_timeout(2500)
            cards = pg.locator('.hxtrack .hx')
            check('%d: 3 cards' % vw, cards.count() == 3, cards.count())
            names = [cards.nth(i).locator('.exbadge').inner_text() for i in range(cards.count())]
            check('%d: nearest first, then later, then undated' % vw, names == ['Коллоквиум', 'Экзамен', 'Зачёт'], names)
            chips = [cards.nth(i).locator('.ssn').inner_text() for i in range(cards.count())]
            check('%d: season chips name the kind' % vw, chips[:2] == ['зимний коллоквиум', 'зимний экзамен'] and chips[2] in ('зимний зачёт', 'летний зачёт'), chips)
            bad = pg.evaluate("[...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).filter(t => /data:image\\/svg\\+xml,[^\"]*#/.test(t)).length")
            check('%d: no raw # inside svg pictures in css (Safari cuts them)' % vw, bad == 0, bad)
            check('%d: no page horizontal scroll' % vw, pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            pg.screenshot(path=str(root / ('check/hx-%d-a.png' % vw)))
            pg.locator('.hxdot').nth(2).click(); pg.wait_for_timeout(900)
            check('%d: dot click moves to 3rd, dot active' % vw, pg.locator('.hxdot').nth(2).get_attribute('aria-current') == 'true' and pg.evaluate("document.querySelector('.hxtrack').scrollLeft") > 50, pg.evaluate("document.querySelector('.hxtrack').scrollLeft"))
            pg.screenshot(path=str(root / ('check/hx-%d-b.png' % vw)))
            pg.locator('.hxtrack .hx').nth(2).click(); pg.wait_for_timeout(1200)
            check('%d: card opens zachet page with label' % vw, 'Дата зачёта' in pg.inner_text('body'), pg.inner_text('body')[:200])
            check('%d: no errors' % vw, not errs, errs)
            pg.close()
        b.close()
finally:
    proc.terminate()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
