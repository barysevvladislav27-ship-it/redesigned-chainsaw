# План подготовки, слабые места, шпаргалка, тренажёр реакций с таблицей Менделеева.
import datetime, json, pathlib, re, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
srv = root / 'check/srv'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
(srv / 'index.html').write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))

TODAY = datetime.date.today()
D = lambda n: (TODAY + datetime.timedelta(days=n)).isoformat()
T = lambda title, sec, **kw: dict({'section': sec, 'title': title, 'about': '', 'slot': 0, 'links': {}, 'steps': {}, 'example': False, 'created': 1, 'updated': 1, 'sem': 1}, **kw)
MAIN = '- ΔG = ΔH − TΔS; ΔG < 0 — процесс идёт сам\n- Функции состояния зависят только от начала и конца\n- Константа равновесия: ΔG° = −RT ln K'
seed = {
  'topics/t1': T('Химическая термодинамика', 'chem'),
  'content/t1': {'items': {
    'main': {'kind': 'note', 'title': 'Главное', 'text': MAIN, 'created': 1},
    'fixed': {'kind': 'note', 'title': 'Исправлено по учебнику', 'text': '- Стр. 2: «ΔS в Дж/моль» → «Дж/K».\n- Стр. 3: опечатка бурундук → энтальпия.', 'created': 0},
    'd1': {'kind': 'def', 'term': 'Энтальпия', 'text': 'Функция состояния, равная сумме внутренней энергии и произведения давления на объём.', 'exact': True, 'learned': False,
           'rep': {'step': 0, 'last': D(-1), 'due': D(-1), 'miss': [[D(-5), 'r'], [D(-3), 'q'], [D(-1), 'r']], 'ok': 0}, 'created': 2},
    'd2': {'kind': 'def', 'term': 'Энтропия', 'text': 'Мера неупорядоченности системы.', 'learned': True, 'rep': {'step': 1, 'last': D(-20), 'due': D(5), 'miss': [[D(-20), 'r']], 'ok': 1}, 'created': 3},
    'd3': {'kind': 'def', 'term': 'Изобарный процесс', 'text': 'Процесс при постоянном давлении.', 'learned': True, 'rep': {'step': 3, 'last': D(-1), 'due': D(9), 'miss': [[D(-4), 'r'], [D(-3), 'r']], 'ok': 3}, 'created': 4},
    'd5': {'kind': 'def', 'term': 'Теплота образования', 'text': 'Тепловой эффект образования одного моля вещества из простых веществ.', 'created': 5}}},
  'topics/t2': T('Коррозия металлов', 'chem', about='Ржавление железа и защита'),
  'content/t2': {'items': {'n1': {'kind': 'note', 'title': 'Лекция', 'text': 'Коррозия железа во влажном воздухе: 4Fe + 3O₂ + 6H₂O → 4Fe(OH)₃.', 'created': 1}}},
  'topics/x1': T('Экзамен по химии', 'chem', kind='exam', date=D(20)),
  'content/x1': {'items': {('q%d' % i): {'kind': 'question', 'n': i, 'text': 'Вопрос %d по термодинамике' % i, 'answer': 'Ответ %d' % i, 'topics': ['t1'], 'created': 10 + i} for i in range(1, 31)}},
  'topics/m1': T('Пределы', 'math'),
  'content/m1': {'items': {'a1': {'kind': 'def', 'term': 'Предел последовательности', 'text': 'Число a, к которому сколь угодно близко подходят члены.', 'sym': '∀ε>0 ∃N : ∀n>N ⇒ |aₙ − a| < ε', 'learned': False,
                                  'rep': {'step': 0, 'last': D(-2), 'due': D(-2), 'miss': [[D(-2), 't']], 'ok': 0}, 'created': 1}}},
  'topics/p1': T('Электростатика', 'phys'),
  'content/p1': {'items': {'z1': {'kind': 'breakdown', 'title': 'Поле двух зарядов', 'task': 'Найти E посередине.', 'answer': '2400 В/м', 'text': 'E = E₁ + E₂.', 'level': 'hard', 'created': 2}}},
  'topics/x2': T('Коллоквиум «Электричество»', 'phys', kind='exam', etype='colloq', date=D(5)),
  'content/x2': {'items': {'c1': {'kind': 'question', 'n': 1, 'text': 'Теорема Гаусса', 'answer': 'Поток E.', 'topics': ['p1'], 'created': 1}}},
}

# ожидаемый план x1: учебные дни с сегодня до экзамена − 4 дня, без воскресений
def plan(sun=True, skip=False):
    until = TODAY + datetime.timedelta(days=20 - 4)
    days, d = [], TODAY
    while d <= until:
        if not (skip and d == TODAY) and not (sun and d.weekday() == 6): days.append(d)
        d += datetime.timedelta(days=1)
    base, extra = divmod(30, len(days))
    load = {day: base + (1 if i < extra else 0) for i, day in enumerate(days)}
    vals = [v for v in load.values() if v]
    return load, min(vals), max(vals)

port = 8786
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)[:400]))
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
        goto = lambda h, ms=900: (pg.evaluate("location.hash = %s" % json.dumps(h)), wait(ms))

        pg.goto('http://127.0.0.1:%d/' % port); wait(2500)
        load, lo, hi = plan()
        q0 = load.get(TODAY, 0)
        # ---------- главная ----------
        card = pg.locator('.hx', has_text='Экзамен по химии')
        want = ('Сегодня по плану: %d' % q0) if q0 else 'Сегодня отдых по плану'
        check('home: plan line on the exam card', want in card.inner_text(), card.inner_text())
        wl = pg.locator('a.wklink')
        check('home: weak spots entry with count', wl.count() == 1 and '2 пункта' in wl.inner_text(), wl.all_inner_texts())
        check('home: no sideways scroll', noscroll())

        # ---------- план ----------
        goto('topic-x1', 1400)
        tabs = pg.locator('.ttop .seg button').all_inner_texts()
        check('exam: tabs Вопросы / План / Проверка', tabs == ['Вопросы', 'План', 'Проверка'], tabs)
        check('exam glass: link to the cheat sheet', pg.locator('a.tg-link', has_text='Шпаргалка').count() == 1)
        pg.locator('.ttop .seg button', has_text='План').click(); wait()
        lead = pg.locator('#ex-plan .lead').inner_text()
        per = str(hi) if lo == hi else '%d–%d' % (lo, hi)
        check('plan: sentence with days, per day and reserve', ('по %s в день' % per) in lead and 'последние 3 дня' in lead and '30 вопросов' in lead, lead)
        check('plan: 3 repeat days before the exam', pg.locator('.pcell.rep').count() == 3)
        check('plan: exam day is a winter/summer star', pg.locator('.pcell.exam').count() == 1)
        suns = sum(1 for i in range(0, 17) if (TODAY + datetime.timedelta(days=i)).weekday() == 6)
        check('plan: Sundays are rest days', pg.locator('.pcell.off').count() == suns, (pg.locator('.pcell.off').count(), suns))
        check('plan: today outlined', pg.locator('.pcell.today').count() == 1)
        check('plan: calendar numbers match', sum(int(t) for t in pg.locator('.pcell.n').all_inner_texts() if t.strip().isdigit()) == 30, pg.locator('.pcell.n').all_inner_texts())
        if q0:
            check('plan: today list', pg.locator('.pq').count() == q0 and 'Вопрос 1 по термодинамике' in pg.locator('.pq').first.inner_text())
        pg.screenshot(path=str(root / 'check/tools-plan.png'), full_page=True)
        pg.locator('.pswitch input').click(); wait()
        load2, lo2, hi2 = plan(sun=False)
        check('plan: Sunday switch off — no rest days', pg.locator('.pcell.off').count() == 0)
        check('plan: setting kept in this browser', json.loads(pg.evaluate("localStorage.getItem('study:plan:x1')"))['sun'] is False)
        pg.locator('.pswitch input').click(); wait()
        pg.get_by_role('button', name='Сегодня пропускаю').click(); wait()
        load3, lo3, hi3 = plan(skip=True)
        check('plan: skip today', pg.locator('.pcell.today.miss').count() == 1 and 'Сегодня пропускаешь' in text())
        check('plan: skipped day moved to others', sum(int(t) for t in pg.locator('.pcell.n').all_inner_texts() if t.strip().isdigit()) == 30)
        pg.get_by_role('button', name='Нет, сегодня учу').click(); wait()
        if q0:
            pg.get_by_role('button', name='Учить сегодняшние').click(); wait()
            check('plan: learn today opens a session', ('Карточка 1 из %d' % q0) in text(), text()[:300])
            for i in range(q0):
                pg.get_by_role('button', name='Показать ответ').click(); wait(200)
                pg.locator('.rbtn.r2').click(); wait(300)
            check('plan: session finished', 'ГОТОВО' in text().upper())
            goto('topic-x1', 1200)
            pg.locator('.ttop .seg button', has_text='План').click(); wait()
            check('plan: today done', 'План на сегодня выполнен' in text(), pg.locator('#ex-plan').inner_text()[:500])
            check('plan: learned today keeps today quota', 'Выучено сегодня: %d' % q0 in text())

        # ---------- слабые места ----------
        goto('weak', 900)
        rows = pg.locator('.wrow')
        check('weak: recent misses only, not after 3 good answers', rows.count() == 2, rows.all_inner_texts())
        check('weak: most forgotten first', 'Энтальпия' in rows.first.inner_text() and rows.first.locator('.wdots i.f').count() == 3)
        check('weak: says where it came from', 'не помню в повторе' in rows.first.inner_text() and 'не смог в пробном билете' in rows.nth(1).inner_text(), rows.all_inner_texts())
        check('weak: topics with gaps', pg.locator('.wbar').count() == 2 and 'Химическая термодинамика' in pg.locator('.wbar').first.inner_text())
        check('weak: no sideways scroll', noscroll())
        pg.screenshot(path=str(root / 'check/tools-weak.png'), full_page=True)
        pg.locator('.ttop .seg button', has_text='Матем.').click(); wait()
        check('weak: subject filter', pg.locator('.wrow').count() == 1)
        pg.get_by_role('button', name='Повторить все').click(); wait()
        check('weak: repeat all starts a session', 'Карточка 1 из 1' in text(), text()[:200])
        pg.get_by_role('button', name='Показать ответ').click(); wait(200)
        pg.locator('.rbtn.r0').click(); wait(500)
        m = item('m1', 'a1')['rep']['miss']
        check('misses: «Не помню» in repeat is logged', len(m) == 2 and m[-1] == [D(0), 'r'], m)
        goto('ticket-x1', 900)
        pg.get_by_role('button', name='Тянуть билет').click(); wait()
        pg.get_by_role('button', name='Начать отвечать').click(); wait()
        pg.get_by_role('button', name='Готово, проверить').click(); wait()
        for i in range(pg.locator('.chips3').count()): pg.locator('.chips3').nth(i).get_by_role('button', name='Не смог').click(); wait(150)
        pg.get_by_role('button', name='Записать итог').click(); wait(1200)
        st = store()
        srcs = [it['rep']['miss'][-1][1] for k in ('content/x1', 'content/t1') for it in st[k]['items'].values() if isinstance(it.get('rep'), dict) and it['rep'].get('miss') and it['rep']['miss'][-1][0] == D(0)]
        check('misses: «Не смог» in the ticket is logged as ticket', srcs.count('t') >= 4, srcs)
        goto('weak', 700)
        pg.locator('.ttop .seg button', has_text='Все').click(); wait()
        check('weak: ticket misses show up', 'не смог в пробном билете' in text())

        # ---------- шпаргалка ----------
        goto('topic-x1', 1200)
        pg.locator('a.tg-link').click(); wait(900)
        sh = pg.locator('.crib')
        check('sheet: opens from the exam', 'ШПАРГАЛКА' in text().upper() and sh.count() == 1)
        check('sheet: formula lines', 'ΔG = ΔH − TΔS' in sh.inner_text() and 'ΔG° = −RT ln K' in sh.inner_text(), sh.inner_text())
        check('sheet: main points without formulas', 'Функции состояния зависят' in sh.inner_text())
        check('sheet: only verbatim definitions', 'Энтальпия' in sh.inner_text() and 'Энтропия' not in sh.inner_text())
        check('sheet: pages estimate', re.search(r'Примерно \d+ лист', text()) is not None)
        pg.locator('.pswitch', has_text='Формулы').locator('input').click(); wait()
        check('sheet: formulas switch', 'ΔG = ΔH' not in pg.locator('.crib').inner_text() and 'Функции состояния' in pg.locator('.crib').inner_text())
        pg.locator('.pswitch', has_text='Формулы').locator('input').click(); wait()
        pg.locator('.pswitch', has_text='Светлый').locator('input').click(); wait()
        check('sheet: dark paper for the phone', pg.locator('.crib.dark').count() == 1)
        pg.locator('.pswitch', has_text='Светлый').locator('input').click(); wait()
        pg.screenshot(path=str(root / 'check/tools-sheet.png'), full_page=True)
        pg.emulate_media(media='print'); wait(200)
        check('sheet: print shows only the paper', pg.locator('.crib').is_visible() and not pg.locator('.pswitch').first.is_visible() and not pg.locator('nav.nav').is_visible())
        pg.emulate_media(media='screen'); wait(200)

        # ---------- свёрнутые правки по учебнику ----------
        goto('topic-t1', 1200)
        fl = pg.locator('.fixline')
        check('fixes: one quiet line with count, list hidden', fl.count() == 1 and 'Исправлено по учебнику: 2' in fl.inner_text() and 'бурундук' not in text(), fl.all_inner_texts())
        notes = pg.locator('#m-notes article.note').all_inner_texts()
        check('fixes: not among the notes, line at the bottom', not any('Исправлено' in n for n in notes) and pg.evaluate("(() => { const a = [...document.querySelectorAll('#m-notes > *')]; return a.indexOf(document.querySelector('#m-notes .fixnote')) > a.indexOf([...document.querySelectorAll('#m-notes article.note')].pop()); })()"))
        fl.click(); wait()
        check('fixes: opens on tap', 'бурундук' in pg.locator('.fixbox').inner_text())
        pg.get_by_role('button', name='Поиск').count()
        goto('', 900)
        pg.get_by_role('button', name='Поиск').click(); wait()
        pg.locator('#search-q').fill('бурундук'); wait()
        dlg = pg.locator('[role=dialog]').last
        check('fixes: not found by search', 'Химическая термодинамика' not in dlg.inner_text(), dlg.inner_text()[:200])
        check('dialogs keep the dark style', pg.evaluate("(() => { const d = [...document.querySelectorAll('[role=dialog]')].pop(); const c = getComputedStyle(d); return c.backgroundColor !== 'rgb(251, 246, 236)' && parseFloat(c.fontSize) >= 14; })()"))
        pg.keyboard.press('Escape'); wait()

        # ---------- реакции ----------
        goto('section-chem', 1000)
        pg.locator('.ttop .seg button', has_text='Реакции').click(); wait(900)
        check('reactions: tab in chemistry opens the trainer', pg.evaluate('location.hash') == '#reactions' and 'РЕАКЦИИ' in text().upper())
        check('reactions: 30 reactions', 'Реакция 1 из 30' in text() and pg.locator('.rx-list .rrow').count() == 30)
        check('reactions: products hidden at first', '→ ?' in pg.locator('.rx-eq').inner_text())
        chip = lambda f: pg.locator('.rx-chip').filter(has_text=re.compile('^' + re.escape(f) + '$'))
        chip('MnO2').click(); pg.get_by_role('button', name='Проверить').click(); wait()
        check('reactions: wrong products cost a star', 'Не так' in text() and pg.locator('.rx-stars').inner_text().count('★') == 3 and pg.locator('.rx-stars i').inner_text() == '★')
        chip('MnO2').click()
        for f in ('KCl', 'MnCl2', 'Cl2', 'H2O'): chip(f).click()
        pg.get_by_role('button', name='Проверить').click(); wait()
        check('reactions: step 2 after right products', '2. СТЕПЕНИ' in pg.locator('.rx-step').inner_text().upper())
        chip('Mn').click(); chip('Cl').click(); wait(200)
        def press(label, n):
            for i in range(abs(n)): pg.get_by_role('button', name=label + (': больше' if n > 0 else ': меньше'), exact=True).click()
        press('Mn, было', 7); press('Mn, стало', 2); press('Cl, было', -1)
        pg.get_by_role('button', name='Проверить').click(); wait()
        check('reactions: step 3 electron balance', '3. ЭЛЕКТРОННЫЙ' in pg.locator('.rx-step').inner_text().upper())
        pg.get_by_role('button', name='Подсказка').click(); wait()
        check('reactions: hint always there and costs a star', 'Подсказка (−★)' in text() and pg.locator('.rx-stars i').inner_text() == '★★')
        halves = pg.locator('.rx-half')
        halves.nth(0).get_by_role('button', name='окислитель', exact=True).click()
        halves.nth(1).get_by_role('button', name='восстановитель', exact=True).click()
        press('Mn, электронов', 5); press('Mn, множитель', 1); press('Cl, электронов', 2); press('Cl, множитель', 4)
        pg.get_by_role('button', name='Проверить').click(); wait()
        check('reactions: step 4 coefficients, no scale yet', '4. КОЭФФИЦИЕНТЫ' in pg.locator('.rx-step').inner_text().upper() and pg.locator('.rx-scale').count() == 0)
        pg.screenshot(path=str(root / 'check/tools-rx.png'), full_page=True)
        for i, (f, n) in enumerate(zip(['KMnO4', 'HCl', 'KCl', 'MnCl2', 'Cl2', 'H2O'], [2, 16, 2, 2, 5, 8])): press(f, n - 1)
        pg.get_by_role('button', name='Проверить').click(); wait()
        check('reactions: solved with one star left', 'Решено на ★' in text() and json.loads(pg.evaluate("localStorage.getItem('study:rx')")) == {'kmno4hcl': 1}, text()[:600])
        check('reactions: balance with electrons shown at the end', '+ 5e⁻' in pg.locator('.rx-sum').inner_text() and 'окислитель KMnO₄' in pg.locator('.rx-sum').inner_text())
        check('periodic table: 118 elements, reaction elements bright', pg.locator('.pt-el').count() == 118 and pg.locator('.pt-el.rx').count() == 5)
        pg.locator('.pt-el', has_text=re.compile('^Fe$')).click(); wait()
        info = pg.locator('.pt-info').inner_text()
        check('periodic table: element card with topics', 'Железо' in info and '26' in info and 'Коррозия металлов' in info, info)
        pg.locator('.pt-el', has_text=re.compile('^Cs$')).click(); wait()
        check('periodic table: element not in topics', 'не встречается' in pg.locator('.pt-info').inner_text())
        pg.get_by_role('button', name='Следующая').click(); wait()
        check('reactions: next unsolved', 'Реакция 2 из 30' in text())
        check('reactions: no sideways scroll', noscroll())

        # ---------- узкие экраны: четыре вкладки у коллоквиума с задачами ----------
        for w in (390, 375, 360):
            pg.set_viewport_size({'width': w, 'height': 800}); goto('topic-x2', 1200)
            tabs = pg.locator('.ttop .seg button').all_inner_texts()
            ok = pg.evaluate("(() => { const t = document.querySelector('.ttop'), s = t.querySelector('.seg'); return t.scrollWidth <= t.clientWidth + 1 && s.scrollWidth <= s.clientWidth + 1; })()")
            check('exam %d: four tabs fit' % w, tabs == ['Вопросы', 'Задачи', 'План', 'Проверка'] and ok and noscroll(), tabs)
            goto('section-chem', 800)
            check('section %d: three tabs fit' % w, pg.evaluate("(() => { const s = document.querySelector('.ttop .seg'); return s.scrollWidth <= s.clientWidth + 1; })()") and noscroll())
        pg.set_viewport_size({'width': 1280, 'height': 900}); goto('reactions', 900)
        pg.screenshot(path=str(root / 'check/tools-rx-wide.png'), full_page=True)
        check('wide: no sideways scroll', noscroll())
        check('no page errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('\n%d passed, %d failed' % (sum(res), len(res) - sum(res)))
sys.exit(0 if all(res) else 1)
