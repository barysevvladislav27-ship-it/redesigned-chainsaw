import json, os, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
dist = root / 'app/dist-github'
fake = (root / 'check/fake_supabase.js').read_text()
cloud = (dist / 'cloud.js').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
src = (dist / 'index.html').read_text()
results, errors = [], []

def check(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('ok   ' if cond else 'FAIL ') + name + ('' if cond else '  ' + str(extra)))

def page_with(config_js, with_fake=True, name='p'):
    inject = (('<script>' + fake + '</script>\n') if with_fake else '') + '<script>' + config_js + '</script>\n<script>' + cloud + '</script>'
    f = root / ('check/gh_%s.html' % name)
    f.write_text(src.replace(TAG, inject))
    return f.as_uri()

TEST = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
real_config = (dist / 'config.js').read_text()

# файлы для GitHub
check('index.html loads config.js and cloud.js before the site', TAG in src and src.index(TAG) < src.index('connect();'))
check('index.html is a full page in Russian', src.startswith('<!doctype html>') and '<html lang="ru">' in src and 'noindex' in src)
m = re.search(r"url:\s*'([^']*)'[\s\S]*key:\s*'([^']*)'", real_config)
check('config.js has the project address and a publishable key', m and m.group(1) == 'https://obtbqlkbywtkkcdnjbvh.supabase.co' and m.group(2).startswith('sb_publishable_'), real_config)
check('no secret key anywhere in the files', not any(re.search(r'sb_secret_[A-Za-z0-9]|service_role"', (dist / n).read_text()) for n in ('index.html', 'config.js', 'cloud.js')))
check('library pinned to an exact version', '@supabase/supabase-js@2.97.0/' in cloud)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    ctx.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())

    def open_page(uri, init=None):
        pg = ctx.new_page(); pg.set_default_timeout(6000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        if init: pg.add_init_script(init)
        pg.goto(uri, wait_until='domcontentloaded'); pg.wait_for_timeout(600)
        return pg
    btn = lambda pg, name: pg.get_by_role('button', name=name, exact=True)

    pg = open_page(page_with((dist / 'config.js').read_text().replace("https://obtbqlkbywtkkcdnjbvh.supabase.co", 'ВСТАВЬ_АДРЕС_ПРОЕКТА'), name='placeholder'))
    check('placeholder config: says the site is not connected yet', 'Сайт ещё не подключён к базе' in pg.inner_text('body') and pg.evaluate('window.__clientArgs') is None)
    pg.close()
    pg = open_page(page_with("window.STUDY_CONFIG = { url: 'https://x.supabase.co', key: 'sb_secret_abc123' };", name='secret'))
    check('secret key: refuses to start', 'Стоп: в config.js секретный ключ' in pg.inner_text('body') and pg.evaluate('window.__clientArgs') is None)
    pg.close()
    import base64
    jwt = 'eyJhbGciOiJIUzI1NiJ9.' + base64.urlsafe_b64encode(json.dumps({'role': 'service_role'}).encode()).decode().rstrip('=') + '.sig'
    pg = open_page(page_with("window.STUDY_CONFIG = { url: 'https://x.supabase.co', key: '%s' };" % jwt, name='secret2'))
    check('old-style service_role key: refuses to start', 'Стоп: в config.js секретный ключ' in pg.inner_text('body'))
    pg.close()
    pg = open_page(page_with(TEST, with_fake=False, name='nolib'))
    pg.wait_for_timeout(800)
    check('library blocked: says so', 'Не загрузилась библиотека Supabase' in pg.inner_text('body') and btn(pg, 'Обновить страницу').is_visible())
    pg.close()

    # настоящий config.js: доходит до входа
    pg = open_page(page_with(real_config, name='real'))
    args = pg.evaluate('window.__clientArgs')
    check('real config: client made with the project address', args and args[0] == 'https://obtbqlkbywtkkcdnjbvh.supabase.co' and args[2]['auth']['storageKey'] == 'study:auth')
    check('real config: login screen', pg.locator('#cloud-email').is_visible() and pg.locator('#cloud-password').get_attribute('type') == 'password')
    check('login screen: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    pg.screenshot(path=str(root / 'check/gh-login.png'))
    say = lambda: pg.inner_text('#cloud .say')
    btn(pg, 'Войти').click(); pg.wait_for_timeout(200)
    check('empty login: asks for both fields', 'Впиши почту и пароль' in say())
    pg.fill('#cloud-email', 'me@test.ru'); pg.fill('#cloud-password', 'не-тот'); btn(pg, 'Войти').click(); pg.wait_for_timeout(400)
    check('wrong password: clear message', 'Неверная почта или пароль' in say())
    btn(pg, 'Проверить связь').click(); pg.wait_for_timeout(500)
    check('connection test: reports size and time', re.search(r'\d\d:\d\d\. Связь есть: 96 КБ получены за \d+,\d с', say()), say())
    probes = pg.evaluate('window.__probes')
    check('connection test: key sent only as apikey', probes and all(p['headers'].get('apikey', '').startswith('sb_publishable_') and 'Authorization' not in p['headers'] for p in probes), probes)
    pg.evaluate('window.__short = true'); btn(pg, 'Проверить связь').click(); pg.wait_for_timeout(500)
    check('connection test: cut-off answer shows how much came', 'Шаг 1 из 2 прошёл' in say() and 'из 96 КБ пришло 2 КБ' in say(), say())
    pg.evaluate('window.__short = false; window.__stall = true'); btn(pg, 'Проверить связь').click(); pg.wait_for_timeout(16000)
    check('connection test: stalled answer after a few KB', 'из 96 КБ пришло 14 КБ, дальше 15 с тишина' in say() and 'первых килобайт' in say(), say())
    pg.evaluate('window.__stall = false; window.__noTable = true'); btn(pg, 'Проверить связь').click(); pg.wait_for_timeout(500)
    check('connection test: setup.sql not run', 'setup.sql ещё не запускали' in say(), say())
    pg.evaluate('window.__noTable = false; window.__down = true'); btn(pg, 'Проверить связь').click(); pg.wait_for_timeout(500)
    check('connection test: nothing gets through', 'Шаг 1 из 2: даже маленький запрос до Supabase не дошёл' in say(), say())
    pg.fill('#cloud-password', 'верный-пароль'); btn(pg, 'Войти').click(); pg.wait_for_timeout(400)
    check('login while offline: says there is no link', 'Нет связи с Supabase' in say(), say())
    pg.evaluate('window.__down = false'); btn(pg, 'Войти').click(); pg.wait_for_timeout(900)
    check('login: site opens, password field cleared', not pg.locator('#cloud').is_visible() and 'Начни с первой темы' in pg.inner_text('body'))
    check('login stays: no password kept in page storage', 'верный-пароль' not in json.dumps(pg.evaluate('Object.assign({}, localStorage)')))

    # запись и чтение с «другого устройства»
    pg.click('a.sec-card.chem'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='+ Новая тема').click(); pg.wait_for_timeout(300)
    pg.fill('#f-title', 'Тест'); pg.get_by_role('button', name='Создать тему').click(); pg.wait_for_timeout(700)
    tid = pg.evaluate('location.hash').split('-', 1)[1]
    st = pg.evaluate('Object.fromEntries(window.__store)')
    check('new topic is written to the table', st['topics/' + tid]['title'] == 'Тест' and st['content/' + tid] == {'items': {}})
    pg.evaluate("window.__db.doc('topics/%s').update({ title: 'С телефона' })" % tid); pg.wait_for_timeout(600)
    check('change from another device shows up', pg.locator('.hero-title').text_content() == 'С телефона')
    pg.evaluate("window.__db.doc('topics/zzz9').set({ section: 'math', title: 'Новая с ПК', about: '', slot: 0, links: {}, steps: {}, example: false, created: 5, updated: 5 }); window.__db.doc('content/zzz9').set({ items: {} })")
    pg.wait_for_timeout(5000); pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(600)
    pg.evaluate("location.hash = 'section-math'"); pg.wait_for_timeout(400)
    check('topic added on another device appears after coming back', 'Новая с ПК' in pg.inner_text('body'))

    # перезагрузка: вход сохраняется
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_timeout(900)
    check('reload keeps you signed in', not pg.locator('#cloud').is_visible() and pg.locator('#cloud-email').count() == 0)

    # выход
    pg.evaluate("localStorage.setItem('study:draft:x', 'черновик')")
    pg.evaluate("location.hash = 'home'"); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Копия записей').click(); pg.wait_for_timeout(300)
    check('backup sheet mentions Supabase, not Claude', 'в твоей базе Supabase' in pg.inner_text('.sheet') and 'Claude' not in pg.inner_text('.sheet'))
    pg.get_by_role('button', name='Выйти из аккаунта').click(); pg.wait_for_timeout(1200)
    check('sign out: back to the login screen, drafts wiped', pg.locator('#cloud-email').is_visible() and pg.evaluate("localStorage.getItem('study:draft:x')") is None)
    pg.close()

    # таблицу не создали, а вход есть
    pg = open_page(page_with(TEST, name='notable'), init="localStorage.setItem('fake:session','1'); window.__noTable = true")
    pg.wait_for_timeout(600)
    check('missing table after login: tells to run setup.sql', 'Запусти setup.sql' in pg.inner_text('body'))
    pg.close()

    # широкий экран
    pg = open_page(page_with(TEST, name='wide'), init="localStorage.removeItem('fake:session')")
    pg.set_viewport_size({'width': 1280, 'height': 800}); pg.wait_for_timeout(300)
    box = pg.locator('#cloud form').bounding_box()
    check('login card centred on a computer', abs(box['x'] + box['width'] / 2 - 640) < 4 and box['width'] <= 380)
    pg.close()
    b.close()

check('no script errors', not errors, errors)
print('\n%d passed, %d failed' % (sum(r[1] for r in results), sum(not r[1] for r in results)))
