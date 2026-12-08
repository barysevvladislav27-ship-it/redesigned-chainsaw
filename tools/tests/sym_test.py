# «Символы»: у определений в разных темах одинаковые номера (d01…) — правильный ответ всё равно из своей темы,
# лишние варианты сначала из этой темы и главы.
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
srv = root / 'check/srv'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
(srv / 'index.html').write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))

T = lambda title, **kw: dict({'section': 'math', 'title': title, 'about': '', 'slot': 0, 'links': {}, 'steps': {}, 'example': False, 'created': 1, 'updated': 1, 'course': 1}, **kw)
D = lambda term, sym, n: {'kind': 'def', 'term': term, 'text': term + ' — это то, что записано символами.', 'sym': sym, 'created': n}
seed = {
  # другая глава, создана раньше: её d01, d02 стоят в списке первыми
  'topics/a': T('Окрестности', chapter='Глава I. Множества', created=1),
  'content/a': {'items': {'d01': D('δ-окрестность точки', 'Uδ(a) = (a − δ; a + δ)', 1), 'd02': D('Окрестность точки', 'U(a) ∋ a', 2), 'd03': D('Числовая функция', 'f : X → ℝ', 3)}},
  'topics/b': T('Матрицы', chapter='Глава II. Матрицы', created=2),
  'content/b': {'items': {'d01': D('Матрица', 'A[m×n] = (aᵢⱼ)', 1), 'd02': D('Единичная матрица', 'E = diag(1, …, 1)', 2), 'd03': D('Нулевая матрица', 'O = (0)', 3)}},
  'topics/c': T('Определители', chapter='Глава II. Матрицы', created=3),
  'content/c': {'items': {'d01': D('Определитель', 'det A = Σ (−1)ᵗ a₁…aₙ', 1), 'd02': D('Минор', 'Mᵢⱼ', 2)}},
}
mine = {'A[m×n] = (aᵢⱼ)': 'Матрица', 'E = diag(1, …, 1)': 'Единичная матрица', 'O = (0)': 'Нулевая матрица'}
chap = {'Матрица', 'Единичная матрица', 'Нулевая матрица', 'Определитель', 'Минор'}

port = 8782
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#topic-b' % port); pg.wait_for_timeout(2500)
        pg.locator('.qmodes button', has_text='Символы').click(); pg.wait_for_timeout(300)
        ok_right, ok_opts, ok_near = True, True, True
        for i in range(12):
            sym = pg.locator('.symq').inner_text().strip()
            opts = [x.strip() for x in pg.locator('.opts button').all_inner_texts()]
            want = next((v for k, v in mine.items() if k.replace(' ', '') in sym.replace(' ', '').replace('\n', '')), None)
            if want not in opts: ok_opts = False; print('   нет верного', sym, opts); break
            if any(o not in chap for o in opts): ok_near = False; print('   чужая глава', opts)
            pg.locator('.opts').get_by_role('button', name=want, exact=True).click(); pg.wait_for_timeout(200)
            if 'Верно' not in pg.locator('#app').inner_text(): ok_right = False; print('   не засчитано', sym, want); break
            pg.locator('.quiz button.wide', has_text='Дальше').click(); pg.wait_for_timeout(200)
        check('symbols: right answer is always among options', ok_opts)
        check('symbols: right answer is counted as right', ok_right)
        check('symbols: wrong options come from the same chapter first', ok_near)
        # неверный вариант не засчитывается
        opts = [x.strip() for x in pg.locator('.opts button').all_inner_texts()]
        sym = pg.locator('.symq').inner_text().strip()
        want = next((v for k, v in mine.items() if k.replace(' ', '') in sym.replace(' ', '').replace('\n', '')), None)
        wrong = next(o for o in opts if o != want)
        pg.locator('.opts').get_by_role('button', name=wrong, exact=True).click(); pg.wait_for_timeout(200)
        check('symbols: wrong option is not counted', 'Не то' in pg.locator('#app').inner_text())
        check('no page errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('ALL OK' if all(res) else 'SOME FAILED')
sys.exit(0 if all(res) else 1)
