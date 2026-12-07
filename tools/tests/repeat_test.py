# Повтор по расписанию, пробный билет и новые виды проверки (пары, пропуск, символы).
import datetime, json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
srv = root / 'check/srv'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
(srv / 'index.html').write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))

D = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
T = lambda title, sec, **kw: dict({'section': sec, 'title': title, 'about': '', 'slot': 0, 'links': {}, 'steps': {}, 'example': False, 'created': 1, 'updated': 1, 'sem': 1}, **kw)
seed = {
  'topics/t1': T('Строение атома', 'chem'),
  'content/t1': {'items': {
    'd1': {'kind': 'def', 'term': 'Атомная орбиталь', 'text': 'Область пространства вокруг ядра, где вероятность обнаружения электрона составляет девяносто пять процентов.', 'exact': True, 'created': 1},
    'd2': {'kind': 'def', 'term': 'Изотопы', 'text': 'Атомы одного химического элемента, имеющие разное количество нейтронов в ядре.', 'learned': True, 'rep': {'step': 1, 'last': D(-4), 'due': D(-1)}, 'created': 2},
    'd3': {'kind': 'def', 'term': 'Энергия ионизации', 'text': 'Минимальная энергия, необходимая для отрыва электрона от нейтрального атома.', 'learned': True, 'rep': {'step': 2, 'last': D(-1), 'due': D(6)}, 'created': 3},
    'd4': {'kind': 'def', 'term': 'Электроотрицательность', 'text': 'Электроотрицательность — способность атома в молекуле притягивать к себе общие электронные пары.', 'exact': True, 'learned': False, 'rep': {'step': 0, 'last': D(-1), 'due': D(-1)}, 'created': 4},
    'd5': {'kind': 'def', 'term': 'Нуклид', 'text': 'Вид атомов с определённым числом протонов и нейтронов.', 'red': True, 'created': 5}}},
  'topics/x1': T('Экзамен по химии', 'chem', kind='exam', date=D(12)),
  'content/x1': {'items': {('q%d' % i): {'kind': 'question', 'n': i, 'text': 'Вопрос номер %d про атом' % i, 'answer': 'Ответ %d' % i, 'topics': ['t1'], 'created': 10 + i} for i in range(1, 7)}},
  'topics/m1': T('Пределы', 'math'),
  'content/m1': {'items': {
    'a1': {'kind': 'def', 'term': 'Предел последовательности', 'text': 'Число a, если для любого эпсилон найдётся номер N.', 'sym': '∀ε>0 ∃N : ∀n>N ⇒ |aₙ − a| < ε', 'red': True, 'created': 1},
    'a2': {'kind': 'def', 'term': 'Ограниченная последовательность', 'text': 'Существует число M, что все члены по модулю не больше M.', 'sym': '∃M>0 : ∀n ⇒ |aₙ| ≤ M', 'created': 2},
    'a3': {'kind': 'def', 'term': 'Фундаментальная последовательность', 'text': 'Члены последовательности сколь угодно близки друг к другу.', 'sym': '∀ε>0 ∃N : ∀n,m>N ⇒ |aₙ − aₘ| < ε', 'created': 3},
    'n1': {'kind': 'note', 'title': 'Матрицы', 'created': 4, 'text': 'Пример: A[2×2]·B[2×3] = C[2×3] = ⎛ 2·5+1·0  2·1+1·(−2)  2·(−3)+1·4 ⎞ = ⎛ 10 0 −2 ⎞\n                                  ⎝ −3·5+0·0  −3·1+0·(−2)  (−3)(−3)+0·4 ⎠   ⎝ −15 −3 9 ⎠\nM₂₁ = | 2 3 | = −8\n      | 2 −1 |\n⎧ x = ρcos φ\n⎩ y = ρsin φ\nОбратная: A⁻¹ = ⎛ 3 −1 ; −5 2 ⎞.\n\n| x | (−∞; 0) | 0 | (0; +∞) |\n|---|---|---|---|\n| y′ | − | 0 | + |'}}},
  'topics/p1': T('Электростатика', 'phys'),
  'content/p1': {'items': {'e1': {'kind': 'def', 'term': 'Напряжённость поля', 'text': 'Векторная величина **E**, равная отношению силы к заряду.', 'learned': True, 'rep': {'step': 3, 'last': D(-6), 'due': D(8)}, 'created': 1},
    'z1': {'kind': 'breakdown', 'title': 'Поле двух зарядов', 'task': 'Заряды 2 нКл и −4 нКл на расстоянии 0,3 м. Найти E посередине.', 'hint': 'Поля сонаправлены.', 'answer': '2400 В/м', 'text': '1) E₁ = 800 В/м.\n2) E₂ = 1600 В/м.', 'level': 'hard', 'created': 2},
    'z2': {'kind': 'breakdown', 'title': 'Поток через сферу', 'task': 'Внутри сферы заряд 8,85 нКл. Найти поток.', 'answer': '1000 В·м', 'text': 'Φ = q/ε₀.', 'level': 'base', 'created': 3}}},
  'topics/x2': T('Коллоквиум «Электричество»', 'phys', kind='exam', etype='colloq', date=D(2)),
  'content/x2': {'items': {'c1': {'kind': 'question', 'n': 1, 'text': 'Теорема Гаусса', 'answer': 'Поток **E** через замкнутую поверхность.', 'topics': ['p1'], 'learned': True, 'rep': {'step': 2, 'last': D(-3), 'due': D(5)}, 'created': 1}}},
}
# x1: 6 вопросов, один на 4–5
seed['content/x1']['items']['q6']['lvl'] = '45'

port = 8781
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:300]))
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
        wait = lambda ms=350: pg.wait_for_timeout(ms)
        text = lambda: pg.locator('#app').inner_text()
        store = lambda: pg.evaluate("Object.fromEntries(window.__store)")
        item = lambda tid, iid: store()['content/' + tid]['items'][iid]
        noscroll = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')

        pg.goto('http://127.0.0.1:%d/' % port); wait(2500)
        # что пора: d1, d5, 3 определения математики и 6 вопросов x1 новые; d2 срок пришёл; d4 забыл; e1 и c1 — коллоквиум через 2 дня, давно не повторялись
        rl = pg.locator('a.replink')
        check('home: short repeat block with arrow, no start button', rl.count() == 1 and rl.locator('.rep-go').count() == 1 and pg.get_by_role('button', name='Начать повтор').count() == 0)
        check('home: count of cards for today', rl.locator('.rep-n').inner_text() == '15', rl.inner_text())
        check('home: kinds of cards', 'пора вспомнить 3' in rl.inner_text() and 'новых 11' in rl.inner_text() and 'Забыл 1' in rl.inner_text(), rl.inner_text())
        check('home: ticket entry', pg.locator('a.tkcta').count() == 1)
        check('home: exam card shows learned count', 'Выучено 0 из 6' in pg.locator('.hx').first.inner_text() or 'Выучено 1 из 1' in pg.locator('.hx').first.inner_text(), pg.locator('.hx').first.inner_text())
        rd = pg.locator('.rd', has_text='Химия')
        check('readiness: pale part for what is due', rd.locator('.hbar i.due').count() == 1 and 'пора повторить 1' in rd.inner_text(), rd.inner_text())
        check('home: no sideways scroll', noscroll())
        pg.screenshot(path=str(root / 'check/rep-home.png'), full_page=True)

        pg.evaluate("location.hash = 'map'"); wait(1800)
        check('map: topics to repeat twinkle, others do not', pg.locator('.node.due[data-id="p1"]').count() == 1 and pg.locator('.node.due[data-id="t1"]').count() == 1 and pg.locator('.node.due[data-id="m1"]').count() == 0)
        pg.evaluate("location.hash = 'topic-p1'"); wait(1200)
        pg.locator('.ttop .btn', has_text='На карте').click(); wait(1500)
        check('«На карте» from a topic selects that topic', pg.locator('.node.sel[data-id="p1"]').count() == 1 and 'Электростатика' in pg.locator('#info').inner_text())
        pg.evaluate("location.hash = 'topic-x1'"); wait(1200)
        pg.locator('.ttop .btn', has_text='На карте').click(); wait(1500)
        check('«На карте» from an exam shows its path', 'Горят темы' in pg.locator('#info').inner_text())
        pg.evaluate("location.hash = ''"); wait(800)
        rl = pg.locator('a.replink')
        rl.click(); wait(700)
        check('repeat screen opens', 'СЕГОДНЯ' in text().upper() and pg.locator('.rep-list').count() == 1)
        check('repeat screen: forgotten first', 'Электроотрицательность' in pg.locator('.rrow').first.inner_text(), pg.locator('.rrow').first.inner_text())
        pg.locator('.seg button', has_text='Физика').click(); wait()
        check('repeat screen: subject filter', pg.locator('.rrow').count() == 2 and 'коллоквиум через 2 дня' in text(), text()[:400])
        pg.locator('.seg button', has_text='Все').click(); wait()
        pg.screenshot(path=str(root / 'check/rep-list.png'), full_page=True)
        pg.get_by_role('button', name='Начать повторять').click(); wait()
        check('session: first card, answer hidden', 'Карточка 1 из 15' in text() and pg.locator('.qcard .bars').count() == 1)
        pg.get_by_role('button', name='Показать ответ').click(); wait()
        check('session: three rating buttons with intervals', pg.locator('.rbtn').count() == 3 and 'через 1 день' in pg.locator('.rbtn.r1').inner_text() and 'через 3 дня' in pg.locator('.rbtn.r2').inner_text(), pg.locator('.rate').inner_text())
        pg.screenshot(path=str(root / 'check/rep-card.png'), full_page=True)
        pg.locator('.rbtn.r2').click(); wait(600)
        it = item('t1', 'd4')
        check('session: remembered card saved with next date', it.get('learned') is True and it['rep']['due'] == D(3) and it['rep']['last'] == D(0), it)
        check('session: next card', 'Карточка 2 из 15' in text())
        pg.get_by_role('button', name='Показать ответ').click(); wait()
        pg.locator('.rbtn.r0').click(); wait(600)
        check('session: forgotten card comes back at the end', 'из 16' in text(), text()[:200])
        pg.get_by_role('button', name='Закончить на сегодня').click(); wait()
        check('session: back to list', pg.locator('.rep-list').count() == 1)

        # билет
        pg.evaluate("location.hash = 'ticket-x1'"); wait(800)
        check('ticket: time choice and draw button', pg.get_by_role('button', name='Тянуть билет').count() == 1 and '30 мин' in text())
        # пришёл со страницы экзамена (#ticket-x1) — другой экзамен всё равно выбирается нажатием
        pg.locator('.tk-pick button', has_text='Электричество').click(); wait()
        check('ticket: pick another exam from #ticket-<id>', pg.locator('.tk-pick button[aria-pressed=true]').inner_text().find('Электричество') >= 0 and pg.evaluate('location.hash') == '#ticket-x2', pg.evaluate('location.hash'))
        pg.locator('.tk-pick button', has_text='химии').click(); wait()
        check('ticket: pick back', 'химии' in pg.locator('.tk-pick button[aria-pressed=true]').inner_text() and pg.evaluate('location.hash') == '#ticket-x1')
        pg.get_by_role('button', name='Тянуть билет').click(); wait()
        lis = pg.locator('.tk li')
        subs = [lis.nth(i).inner_text() for i in range(lis.count())]
        check('ticket: 5 questions', lis.count() == 5, subs)
        check('ticket: one question for 4–5 and one definition', sum('на 4–5' in s for s in subs) == 1 and sum('определение' in s for s in subs) == 1, subs)
        pg.screenshot(path=str(root / 'check/tk-paper.png'), full_page=True)
        pg.get_by_role('button', name='Начать отвечать').click(); wait(1400)
        clock = pg.locator('#tk-clock').inner_text()
        check('ticket: timer runs', clock.startswith('29:') or clock == '30:00', clock)
        pg.screenshot(path=str(root / 'check/tk-run.png'), full_page=True)
        pg.reload(); wait(2500)
        check('ticket: survives reload', pg.locator('#tk-clock').count() == 1 and pg.locator('.tk li').count() == 5)
        pg.get_by_role('button', name='Готово, проверить').click(); wait()
        check('ticket: grade waits for all marks', 'Отметь все 5' in text())
        groups = pg.locator('.selfq')
        for i in range(5):
            groups.nth(i).locator('button[data-v="%d"]' % (0 if i == 0 else 2)).click(); wait(150)
        g = pg.locator('.grade strong').inner_text()
        check('ticket: grade shown', g in ('3', '4'), g)
        first = subs[0]
        pg.screenshot(path=str(root / 'check/tk-check.png'), full_page=True)
        pg.get_by_role('button', name='Записать итог').click(); wait(900)
        x1 = store()['content/x1']['items']
        failed = [v for v in x1.values() if v.get('rep') and v['rep'].get('step') == 0 and v.get('learned') is False]
        check('ticket: not answered goes to repeat', len(failed) == 1 and failed[0]['text'] in first, (failed, first))
        check('ticket: last result shown', 'Прошлый билет' in text())

        # виды проверки на странице темы
        pg.evaluate("location.hash = 'topic-t1'"); wait(1200)
        pg.locator('.ttop .seg button', has_text='Итоги').click(); wait()
        modes = pg.locator('.qmodes .seg button').all_inner_texts()
        check('topic check: modes for chemistry (no symbols)', modes == ['Карточки', 'Пары', 'Пропуск'], modes)
        pg.locator('.qmodes .seg button', has_text='Пары').click(); wait()
        terms = pg.locator('.pairs .pr.term')
        check('pairs: four terms and four definitions', terms.count() == 4 and pg.locator('.pairs .pr.what').count() == 4)
        leak = pg.evaluate("Array.from(document.querySelectorAll('.pairs .pr.term')).filter((t) => { const d = document.querySelector('.pairs .pr.what[data-id=\"' + t.dataset.id + '\"]'); return d && t.textContent.trim().length > 3 && d.textContent.toLowerCase().indexOf(t.textContent.trim().toLowerCase()) >= 0; }).map((t) => t.textContent)")
        check('pairs: term is hidden inside its definition', not leak, leak)
        pg.evaluate("window.scrollBy(0, document.querySelector('.qmodes').getBoundingClientRect().top - 90)"); wait(200); pg.screenshot(path=str(root / 'check/q-pairs.png'))
        # одна ошибка, потом все верно
        t0 = terms.nth(0); wrong = pg.locator('.pairs .pr.what:not([data-id="%s"])' % t0.get_attribute('data-id')).first
        t0.click(); wrong.click(); wait(100)
        check('pairs: wrong pair shakes', pg.locator('.pr.bad').count() == 2)
        missed = t0.get_attribute('data-id')
        wait(500)
        for i in range(4):
            tid = terms.nth(i).get_attribute('data-id')
            terms.nth(i).click(); pg.locator('.pairs .pr.what[data-id="%s"]' % tid).click(); wait(120)
        wait(800)
        check('pairs: all matched', 'Все пары собраны' in text() and pg.locator('.pr.done').count() == 8)
        check('pairs: mistake sends definition back to repeat', item('t1', missed).get('learned') is False, item('t1', missed))
        pg.get_by_role('button', name='Ещё раз').click(); wait()
        pg.locator('.qmodes .seg button', has_text='Пропуск').click(); wait()
        check('cloze: gap and five choices', pg.locator('.cloze .gap').count() == 1 and pg.locator('.opts button').count() == 5, pg.locator('.opts').inner_text())
        pg.evaluate("window.scrollBy(0, document.querySelector('.qmodes').getBoundingClientRect().top - 90)"); wait(200); pg.screenshot(path=str(root / 'check/q-cloze.png'))
        ok = False
        for i in range(5):
            pg.locator('.opts button').nth(i).click(); wait(500)
            if pg.locator('.cloze .gap.ok').count(): ok = True; break
        check('cloze: right word fills the gap', ok and 'Верно' in text())
        gw, ttl = pg.locator('.cloze .gap.ok').inner_text().lower(), pg.locator('.qcard h3').inner_text().lower()
        check('cloze: hidden word is not from the term itself', not any(len(w) >= 4 and gw.startswith(w[:max(4, len(w) - 2)]) for w in ttl.split()), (gw, ttl))
        pg.locator('.ttop .seg button', has_text='Тема').click(); wait()
        known = pg.locator('.def', has=pg.get_by_role('button', name='Помню ✓'))
        check('topic: next review date under remembered definitions', known.count() > 0 and all(('Повтор ' in t or 'Пора повторить' in t) for t in known.all_inner_texts()), known.all_inner_texts())
        check('topic: no sideways scroll', noscroll())
        check('chem: «дословно» only on definitions marked «!»', pg.locator('.def .exacttag').count() == 2, pg.locator('.def .exacttag').count())

        pg.evaluate("location.hash = 'topic-m1'"); wait(1200)
        pg.locator('.ttop .seg button', has_text='Итоги').click(); wait()
        pg.locator('.qmodes .seg button', has_text='Символы').click(); wait()
        check('symbols: formula and three names', pg.locator('.symq').count() == 1 and pg.locator('.opts button').count() == 3)
        sym = pg.locator('.symq').inner_text()
        names = {'∀ε>0 ∃N : ∀n>N ⇒ |aₙ − a| < ε': 'Предел последовательности', '∃M>0 : ∀n ⇒ |aₙ| ≤ M': 'Ограниченная последовательность', '∀ε>0 ∃N : ∀n,m>N ⇒ |aₙ − aₘ| < ε': 'Фундаментальная последовательность'}
        pg.locator('.opts button', has_text=names.get(sym, '???')).click(); wait(500)
        check('symbols: right answer', 'Верно' in text(), sym)
        pg.evaluate("window.scrollBy(0, document.querySelector('.qmodes').getBoundingClientRect().top - 90)"); wait(200); pg.screenshot(path=str(root / 'check/q-sym.png'))
        pg.locator('button', has_text='символы → слова').click(); wait()
        check('symbols: reverse direction shows a name', pg.locator('.symq.words').count() == 1)
        # матрицы, определители, системы и таблицы из конспекта — настоящей сеткой, без прокрутки страницы вбок
        pg.locator('.ttop .seg button', has_text='Тема').click(); wait()
        pg.locator('.note', has_text='Матрицы').get_by_role('button', name='Читать целиком').click(); wait()
        nb = pg.locator('.note', has_text='Матрицы')
        check('notes: matrices drawn as grids', nb.locator('.mxl .mx.par').count() == 2 and nb.locator('.mxl .mx.det').count() == 1 and nb.locator('.mx.sys').count() == 1, nb.inner_html()[:300])
        check('notes: one-line matrix inside text', nb.locator('p .mx.in').count() == 1)
        check('notes: table instead of pipes', nb.locator('.mxtab td').count() == 4 and '|' not in nb.locator('.nbody').inner_text())
        check('notes: matrix row cells', nb.locator('.mx.par .mxg > span').first.inner_text() == '2·5+1·0')
        check('notes: no sideways scroll with matrices', noscroll())

        # задачи к коллоквиуму: вкладка, фильтр, окно задачи (ответ и решение спрятаны), «Решил», задача в билете
        pg.evaluate("location.hash = 'topic-x2'"); wait(1200)
        check('problems: tab on colloquium page', pg.locator('.ttop .seg button', has_text='Задачи').count() == 1)
        check('problems: count on glass card', 'Задачи: 0 из 2' in text(), text()[:400])
        pg.locator('.ttop .seg button', has_text='Задачи').click(); wait()
        check('problems: two rows by topic', pg.locator('.exq.prob').count() == 2 and 'Электростатика' in pg.locator('#ex-probs').inner_text())
        pg.locator('#ex-probs .qmodes .seg button', has_text='Сложные').click(); wait()
        check('problems: hard filter', pg.locator('.exq.prob').count() == 1 and 'сложная' in pg.locator('.exq.prob').inner_text())
        pg.locator('.prob-open').first.click(); wait(500)
        sheet = pg.locator('.sheet')
        check('problems: reader hides answer and solution', 'Условие' in sheet.inner_text() and sheet.locator('.rd-ans').count() == 0 and sheet.locator('.rd-sol').count() == 0)
        sheet.get_by_role('button', name='Подсказка').click(); wait(200)
        sheet.get_by_role('button', name='Ответ', exact=True).click(); wait(200)
        check('problems: hint and answer on demand', 'сонаправлены' in sheet.inner_text() and '2400 В/м' in sheet.locator('.rd-ans').inner_text())
        sheet.get_by_role('button', name='Решение', exact=True).click(); wait(200)
        check('problems: solution on demand', sheet.locator('.rd-sol .li, .rd-sol p').count() >= 1 and '1600' in sheet.locator('.rd-sol').inner_text())
        sheet.get_by_role('button', name='Решил', exact=True).click(); wait(700)
        check('problems: solved saved', item('p1', 'z1').get('solved') is True, item('p1', 'z1'))
        pg.keyboard.press('Escape'); wait(300)
        pg.evaluate("location.hash = 'ticket-x2'"); wait(800)
        check('problems: ticket says there is a task', 'и задача' in text())
        pg.get_by_role('button', name='Тянуть билет').click(); wait()
        subs = pg.locator('.tk li small').all_inner_texts()
        check('problems: ticket ends with a task', len(subs) >= 2 and subs[-1].startswith(('задача', '★ задача')), subs)
        pg.get_by_role('button', name='Начать отвечать').click(); wait()
        pg.get_by_role('button', name='Готово, проверить').click(); wait()
        n = pg.locator('.selfq').count()
        for i in range(n): pg.locator('.selfq').nth(i).locator('.chips3 button[data-v="0"]').click(); wait(150)
        pg.locator('.selfq').nth(n - 1).get_by_role('button', name='Показать ответ').click(); wait(200)
        check('problems: task answer in ticket check', 'Ответ:' in pg.locator('.selfq').nth(n - 1).inner_text())
        pg.get_by_role('button', name='Записать итог').click(); wait(900)
        it1, it2 = item('p1', 'z1'), item('p1', 'z2')
        check('problems: not solved task in ticket is marked not solved, no repeat schedule', (it1.get('solved') is False or it2.get('solved') is False) and not it1.get('rep') and not it2.get('rep'), (it1, it2))

        # не больше 30 новых в день
        many = {'topics/big': T('Много определений', 'chem'), 'content/big': {'items': {('n%02d' % i): {'kind': 'def', 'term': 'Термин %d' % i, 'text': 'Текст определения номер %d.' % i, 'created': i} for i in range(40)}}}
        pg2 = b.new_page(viewport={'width': 390, 'height': 844})
        pg2.on('pageerror', lambda e: errs.append(str(e)))
        pg2.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg2.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(many, ensure_ascii=False))
        pg2.goto('http://127.0.0.1:%d/' % port); pg2.wait_for_timeout(2500)
        check('limit: only 30 new cards a day', pg2.locator('a.replink .rep-n').inner_text() == '30', pg2.locator('a.replink').inner_text())
        pg2.locator('a.replink').click(); pg2.wait_for_timeout(700)
        check('limit: says how many wait', 'Ещё 10 ждут' in pg2.locator('#app').inner_text())
        pg2.get_by_role('button', name='Начать повторять').click(); pg2.wait_for_timeout(300)
        pg2.get_by_role('button', name='Показать ответ').click(); pg2.wait_for_timeout(300)
        pg2.locator('.rbtn.r2').click(); pg2.wait_for_timeout(700)
        first = [v for v in pg2.evaluate("Object.fromEntries(window.__store)")['content/big']['items'].values() if (v.get('rep') or {}).get('first') == D(0)]
        check('limit: started card counts toward today', len(first) == 1)
        pg2.evaluate("location.hash = ''"); pg2.wait_for_timeout(800)
        check('limit: a new card is not added in its place', pg2.locator('a.replink .rep-n').inner_text() == '29', pg2.locator('a.replink').inner_text())
        check('no page errors', not errs, errs)
        b.close()
finally:
    proc.kill()
print('\n%d passed, %d failed' % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
