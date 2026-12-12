# Словарь значков математики: вкладка «Символы», экран #symbols, подсказка «Что значат значки» у определений.
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
srv = root / 'check/srv'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
(srv / 'index.html').write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))

T = lambda title, sec, **kw: dict({'section': sec, 'title': title, 'about': '', 'slot': 0, 'links': {}, 'steps': {}, 'example': False, 'created': 1, 'updated': 1, 'course': 1}, **kw)
D = lambda term, sym, text='', n=1: {'kind': 'def', 'term': term, 'text': text, 'sym': sym, 'created': n}
LIM = '∀ ε > 0 ∃ δ > 0: ∀ x, 0 < |x − x₀| < δ ⇒ |f(x) − A| < ε'
seed = {
  'topics/m1limit': T('Предел функции в точке', 'math', chapter='Глава I. Введение в анализ'),
  'content/m1limit': {'items': {
    'd1': D('Предел функции по Коши', LIM, 'Число A называется пределом функции f(x) в точке x₀, если …', 1),
    'd2': D('Точка сгущения', '∀ O̊(δ, x₀) ∩ X ≠ ∅ ⇒ x₀ — точка сгущения множества X', '', 2),
    'd3': D('Предел слева', '∀ ε > 0 ∃ δ(ε) > 0: ∀ x, x ∈ (x₀ − δ; x₀) ⇒ |f(x) − A| < ε\nОбозначение: lim (x→x₀−0) f(x) = A или A = f(x₀ − 0)', '', 3),
    'd4': D('Б.м. высшего порядка', 'lim (x→x₀) α₁(x)/α₂(x) = 0\nОбозначение: α₁(x) = o(α₂(x)) в точке x₀', '', 4)}},
  'topics/m3slau': T('СЛАУ: Крамер и Кронекер–Капелли', 'math', chapter='Глава II. Системы'),
  'content/m3slau': {'items': {
    'k1': D('Теорема Кронекера–Капелли', 'AX = B совместна ⇔ rang A = rang Ā\nrang A ≠ rang Ā ⇒ несовместна\nrang A = rang Ā = n ⇒ ∃! решение\nrang A = rang Ā = r < n ⇒ ∞ решений', '', 1),
    'k2': D('Теорема Крамера', 'det A ≠ 0 ⇒ xᵢ = Δᵢ/Δ, i = 1, …, n', '', 2)}},
  'topics/m3cross': T('Векторное произведение векторов', 'math', chapter='Глава III. Векторы'),
  'content/m3cross': {'items': {
    'v1': D('Векторное произведение', 'ā × b̄ = c̄:\n1) |c̄| = |ā|·|b̄|·sin(ā, b̄)\n2) c̄ ⊥ ā, c̄ ⊥ b̄\n3) ā, b̄, c̄ — правая тройка', '', 1),
    'v2': D('Условие коллинеарности', 'ā ∥ b̄ ⇔ ā × b̄ = 0̄', '', 2)}},
  'topics/m3cplx': T('Комплексные числа: алгебраическая форма', 'math', chapter='Глава IV. Комплексные числа'),
  'content/m3cplx': {'items': {
    'c1': D('Сопряжённое комплексное число', 'z = a + bi ⇒ z̄ = a − bi', '', 1),
    'c2': D('Модуль комплексного числа', '|z| = √(a² + b²);  z·z̄ = |z|²', '', 2)}},
  'topics/c1': T('Химическая термодинамика', 'chem'),
  'content/c1': {'items': {'e1': D('Энергия Гиббса', 'ΔG = ΔH − TΔS', 'Функция состояния …', 1)}},
}

port = 8765
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
fails = []
def check(n, c, e=''):
    print(('OK   ' if c else 'FAIL ') + n + (('  ' + str(e)) if e and not c else ''))
    if not c: fails.append(n)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in (390, 1280):
            pg = b.new_page(viewport={'width': w, 'height': 860})
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
            pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
            wait = pg.wait_for_timeout
            goto = lambda h, ms=900: (pg.evaluate("location.hash = %s" % json.dumps(h)), wait(ms))
            pg.goto('http://127.0.0.1:%d/' % port); wait(2500)
            sfx = ' @%d' % w

            # раздел математики: вкладка «Символы»
            goto('section-math')
            seg = pg.locator('.ttop .seg button')
            check('вкладки раздела математики' + sfx, seg.all_inner_texts() == ['Темы', 'Экзамен', 'Символы'], seg.all_inner_texts())
            goto('section-chem')
            check('у химии по-прежнему «Реакции»' + sfx, pg.locator('.ttop .seg button').all_inner_texts() == ['Темы', 'Экзамен', 'Реакции'])
            goto('section-math')
            pg.locator('.ttop .seg button', has_text='Символы').click(); wait(900)
            check('вкладка ведёт на #symbols' + sfx, pg.evaluate('location.hash') == '#symbols')

            # экран словаря
            check('заголовок «Символы»' + sfx, pg.locator('h1.ptitle').inner_text().strip().lower() == 'символы')
            check('вкладка «Символы» нажата' + sfx, pg.locator('.ttop .seg button[aria-pressed=true]').inner_text() == 'Символы')
            n_rows = pg.locator('.sg-row').count()
            check('в словаре больше 100 значков' + sfx, n_rows > 100, n_rows)
            check('9 групп' + sfx, pg.locator('.sg-grp').count() == 9, pg.locator('.sg-grp').count())
            over = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            check('нет прокрутки вбок' + sfx, over <= 0, over)
            if w == 390:
                pg.screenshot(path=str(root / 'check/signs-390.png'), full_page=False)
            else:
                pg.screenshot(path=str(root / 'check/signs-1280.png'), full_page=False)

            # поиск наверху: выше карточки примеров и выше списка
            ys = pg.evaluate("['.sg-page .nsearch', '.sg-card', '.sg-list'].map((q) => document.querySelector(q).getBoundingClientRect().top)")
            check('поиск выше карточки (на телефоне и выше списка)' + sfx, ys[0] < ys[1] and (w > 999 or ys[1] < ys[2]), ys)
            if w == 390:
                check('на телефоне поиск на первом экране' + sfx, ys[0] < 500, ys)
                check('на телефоне карточка примеров свёрнута' + sfx, pg.locator('.sg-card-shut').count() == 1 and pg.locator('.sg-read').count() == 0)
                check('на телефоне список начинается на первом экране' + sfx, ys[2] < 860, ys)
                pg.locator('.sg-card-shut').click(); wait(300)
                check('карточка раскрывается' + sfx, pg.locator('.sg-read').count() == 1)
            else:
                check('на компьютере карточка открыта сразу' + sfx, pg.locator('.sg-read').count() == 1)

            # «Как прочитать вслух»: листается
            r0 = pg.locator('.sg-read').inner_text()
            pg.locator('.sg-card .btn', has_text='Следующий').click(); wait(300)
            r1 = pg.locator('.sg-read').inner_text()
            check('пример чтения листается' + sfx, r0 != r1 and len(r1) > 20)
            pg.locator('.sg-card .btn', has_text='Назад').click(); wait(300)
            check('и обратно' + sfx, pg.locator('.sg-read').inner_text() == r0)
            check('ссылка на тему у примера' + sfx, pg.locator('.sg-card a[href="#topic-m1limit"]').count() == 1)

            # поиск
            inp = pg.locator('.sg-page .nsearch input')
            inp.fill('∀'); wait(300)
            heads = pg.locator('.sg-row .sg-s').all_inner_texts()
            check('поиск по значку ∀' + sfx, '∀' in heads and len(heads) < 10, heads)
            inp.fill('предел'); wait(300)
            heads = pg.locator('.sg-row .sg-s').all_inner_texts()
            check('поиск по слову «предел»' + sfx, 'lim' in heads, heads)
            check('группы прячутся при поиске' + sfx, not pg.locator('.sg-nav').is_visible())
            inp.fill('вектор'); wait(300)
            heads = pg.locator('.sg-row .sg-s').all_inner_texts()
            check('«вектор»: сначала то, где слово в названии' + sfx, heads[:2] == ['ā, ĀB̄', '|ā|'] and heads.index('↔') > heads.index('ā × b̄'), heads)
            check('найдено: N' + sfx, pg.locator('.sg-grp').first.inner_text().startswith('Найдено: '))
            inp.fill('ъъъ'); wait(300)
            check('ничего не найдено — подсказка' + sfx, pg.locator('.sg-list .sub').count() == 1 and pg.locator('.sg-row').count() == 0)
            inp.fill(''); wait(300)
            check('без поиска снова 9 групп' + sfx, pg.locator('.sg-grp').count() == 9 and pg.locator('.sg-nav').is_visible())

            # строка раскрывается: пример и темы
            row = pg.locator('.sg-row').filter(has=pg.locator('.sg-s', has_text='∀')).first
            row.locator('.sg-head').click(); wait(400)
            row = pg.locator('.sg-row.open').first
            chips = row.locator('.chip').all_inner_texts()
            check('∀ встречается в теме о пределе' + sfx, 'Предел функции в точке' in chips, chips)
            check('у ∀ есть пример' + sfx, row.locator('.sg-ex').count() == 1)
            row.locator('.chip', has_text='Предел функции в точке').click(); wait(1200)
            check('чип ведёт на тему' + sfx, pg.evaluate('location.hash') == '#topic-m1limit')

            # подсказка у определения
            legend = lambda k: pg.locator('[data-k="d:%s"] .sg-legend' % k)
            check('у определения есть «Что значат значки»' + sfx, legend('d1').locator('button').inner_text() == 'Что значат значки')
            legend('d1').locator('button').click(); wait(400)
            dts = legend('d1').locator('dt').all_inner_texts()
            check('значки предела' + sfx, all(s in dts for s in ['∀', '∃', ':', '⇒', 'ε, δ', '|x|']), dts)
            check('у предела нет векторов и матриц' + sfx, not any(s in dts for s in ['ā, ĀB̄', 'E', 'rang Ā', 'z̄']), dts)
            check('простые значки не показываются' + sfx, '·' not in dts and '≠, ≤, ≥' not in dts, dts)
            check('ссылка «Все символы»' + sfx, legend('d1').locator('a[href="#symbols"]').count() == 1)
            legend('d2').locator('button').click(); wait(300)
            dts = legend('d2').locator('dt').all_inner_texts()
            check('проколотая окрестность, ∩, ∅' + sfx, all(s in dts for s in ['O̊(δ, x₀)', '∩', '∅']), dts)
            legend('d3').locator('button').click(); wait(300)
            dts = legend('d3').locator('dt').all_inner_texts()
            check('односторонний предел' + sfx, 'x → x₀ − 0, x → x₀ + 0' in dts and 'lim' in dts and '(a; b), [a; b]' in dts, dts)
            legend('d4').locator('button').click(); wait(300)
            dts = legend('d4').locator('dt').all_inner_texts()
            check('о малое и α(x)' + sfx, 'o(…)' in dts and 'α(x), β(x)' in dts, dts)
            over = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
            check('страница темы без прокрутки вбок' + sfx, over <= 0, over)
            if w == 390:
                legend('d1').scroll_into_view_if_needed(); wait(300)
                pg.screenshot(path=str(root / 'check/signs-legend-390.png'))

            goto('topic-m3slau', 1400)
            legend('k1').locator('button').click(); wait(300)
            dts = legend('k1').locator('dt').all_inner_texts()
            check('Кронекер–Капелли: ранг расширенной, а не вектор' + sfx, 'rang Ā' in dts and 'rang A, rg A' in dts and 'ā, ĀB̄' not in dts, dts)
            check('∃! и ∞' + sfx, '∃!' in dts and '∞, ±∞' in dts, dts)
            legend('k2').locator('button').click(); wait(300)
            dts = legend('k2').locator('dt').all_inner_texts()
            check('Крамер: Δ, det' + sfx, 'Δ, Δᵢ (Крамер)' in dts and 'det A, |A|, Δ' in dts, dts)

            goto('topic-m3cross', 1400)
            legend('v1').locator('button').click(); wait(300)
            dts = legend('v1').locator('dt').all_inner_texts()
            check('векторное произведение' + sfx, all(s in dts for s in ['ā, ĀB̄', 'ā × b̄', '⊥', '|ā|', 'cos(ā, b̄)']), dts)
            legend('v2').locator('button').click(); wait(300)
            dts = legend('v2').locator('dt').all_inner_texts()
            check('коллинеарность и нулевой вектор' + sfx, all(s in dts for s in ['∥', '⇔', '0̄']), dts)

            goto('topic-m3cplx', 1400)
            legend('c1').locator('button').click(); wait(300)
            dts = legend('c1').locator('dt').all_inner_texts()
            check('сопряжённое: z̄, а не вектор' + sfx, 'z̄' in dts and 'ā, ĀB̄' not in dts and 'z = a + ib' in dts, dts)

            goto('topic-c1', 1400)
            check('у химии подсказки нет' + sfx, pg.locator('.sg-legend').count() == 0)

            check('без ошибок в консоли' + sfx, not errs, errs[:3])
            pg.close()
        b.close()
finally:
    proc.terminate()
print('FAILS:', fails if fails else 'нет')
