import json, pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
f = root / 'check/exam_page.html'
f.write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))
pack = json.load(open(root / 'lec1/pack-preview.json'))
seed = {}
for tp in pack['topics']:
    d = dict(tp); tid = d.pop('id'); d.update({'example': False, 'updated': 1})
    seed['topics/' + tid] = d
    seed['content/' + tid] = {'items': {k: v for k, v in pack['content'][tid].items() if k == 'main'}}
seed['content/c1atom']['items']['d1'] = {'kind': 'def', 'term': 'Атомная орбиталь', 'text': 'Область пространства, где вероятность обнаружения электрона 95%.', 'created': 5}
seed['topics/c1examchem'] = {'section': 'chem', 'kind': 'exam', 'title': 'Экзамен по химии', 'about': '', 'slot': 0, 'pos': {'x': 0, 'y': -1250}, 'links': {}, 'steps': {}, 'example': False, 'created': 9, 'updated': 9}
seed['content/c1examchem'] = {'items': {
  'q01': {'kind': 'question', 'n': 1, 'text': 'Планетарная модель атома Резерфорда. Модель Бора.', 'answer': '', 'cover': 'part', 'gap': 'Резерфорда нет.', 'topics': ['c1atom'], 'learned': False, 'created': 11},
  'q03': {'kind': 'question', 'n': 3, 'text': 'Атомные орбитали. Квантовые числа.', 'answer': '', 'cover': 'full', 'gap': '', 'topics': ['c1atom'], 'learned': False, 'created': 13},
  'q02': {'kind': 'question', 'n': 2, 'text': 'Уравнение де Бройля. Волновая функция.', 'answer': '', 'cover': 'full', 'gap': '', 'topics': ['c1atom', 'c1bond'], 'learned': False, 'created': 12},
  'q40': {'kind': 'question', 'n': 40, 'text': 'Электролиз растворов и расплавов. Законы Фарадея.', 'answer': '', 'cover': 'none', 'gap': 'Электролиза в лекциях нет.', 'topics': [], 'learned': False, 'created': 14}}}
res, errs = [], []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, hgt in ((390, 844), (360, 740), (1280, 800)):
        pg = b.new_page(viewport={'width': w, 'height': hgt}, device_scale_factor=2 if w == 390 else 1)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
        pg.goto(f.as_uri() + '#map'); pg.wait_for_timeout(1800)
        ex = pg.locator('.exnode')
        check('%d: exam badge on the map, visible on overview' % w, ex.count() == 1 and ex.is_visible() and 'ЭКЗАМЕН' in ex.inner_text())
        box = ex.bounding_box()
        check('%d: badge readable size and inside screen' % w, box and box['height'] >= 28 and box['x'] >= 0 and box['x'] + box['width'] <= w, box)
        check('%d: exam is not counted as a topic node' % w, pg.locator('.node').count() == 18)
        if w == 390: pg.screenshot(path=str(root / 'check/exam-map.png'))
        ex.click(); pg.wait_for_timeout(1200)
        check('%d: first tap shows path card' % w, 'Открыть экзамен' in pg.locator('#info').inner_text(), pg.locator('#info').inner_text()[:100])
        pg.locator('#info a').click(); pg.wait_for_timeout(1200)
        check('%d: badge opens the exam page' % w, pg.evaluate('location.hash') == '#topic-c1examchem' and 'ЧТО УЖЕ ЕСТЬ' in pg.inner_text('body'))
        rows = pg.locator('.exq')
        check('%d: questions in number order with coverage' % w, rows.count() == 4 and rows.nth(0).inner_text().startswith('1.') and rows.nth(3).inner_text().startswith('40.') and 'конспекта нет' in rows.nth(3).inner_text())
        check('%d: no sideways scroll on exam page' % w, pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        if w == 390:
            pg.screenshot(path=str(root / 'check/exam-page.png'), full_page=True)
            pg.locator('.seg button', has_text='Нет').click(); pg.wait_for_timeout(300)
            check('filter: only missing', pg.locator('.exq').count() == 1)
            pg.locator('.seg button', has_text='Все').first.click(); pg.wait_for_timeout(300)
            pg.locator('.exq .tick').first.click(); pg.wait_for_timeout(500)
            st = pg.evaluate('Object.fromEntries(window.__store)')
            check('tick marks exam question learned', st['content/c1examchem']['items']['q01']['learned'] is True)
            pg.locator('.exq a.chip').first.click(); pg.wait_for_timeout(1500)
            check('topic chip opens topic', pg.evaluate('location.hash') == '#topic-c1atom')
            pg.locator('.seg button', has_text='Итоги и проверка').click(); pg.wait_for_timeout(500)
            t = pg.inner_text('#sec-route')
            check('topic summary shows Главное and exam questions in check', 'Итоги темы' in t and 'Знаю: 1 из 4' in t, t[:300])
            pg.locator('#sec-route').screenshot(path=str(root / 'check/exam-summary.png'))
            pg.evaluate("location.hash='section-chem'"); pg.wait_for_timeout(800)
            check('section page shows exam card', pg.locator('.excard').count() == 1)
            pg.evaluate("location.hash='exam'"); pg.wait_for_timeout(800)
            check('exam tab shows exam card and review', pg.locator('.excard').count() == 1 and 'ПОВТОРЕНИЕ ПО ВСЕМ ТЕМАМ' in pg.inner_text('body') and pg.locator('#nav-exam').inner_text() == 'Экзамен')
        pg.close()
    b.close()
check('no script errors', not errs, errs)
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
