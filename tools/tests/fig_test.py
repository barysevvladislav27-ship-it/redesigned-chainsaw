import base64, json, os, pathlib, subprocess, time, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
srv = root / 'check/srv'
src = (root / 'app/dist-github/index.html').read_text()
TAG = '<script src="config.js"></script>\n<script src="cloud.js"></script>'
cfg = "window.STUDY_CONFIG = { url: 'https://test-project.supabase.co', key: 'sb_publishable_test' };"
(srv / 'index.html').write_text(src.replace(TAG, '<script>' + (root / 'check/fake_supabase.js').read_text() + '</script><script>' + cfg + '</script><script>' + (root / 'app/dist-github/cloud.js').read_text() + '</script>'))
key = os.urandom(32)
jpg = (root / 'lec1/pages/p-01.jpg').read_bytes()
iv = os.urandom(12)
(srv / 'figs/t-f1.bin').write_bytes(iv + AESGCM(key).encrypt(iv, jpg, None))
iv2 = os.urandom(12)
(srv / 'figs/t-bad.bin').write_bytes(iv2 + AESGCM(os.urandom(32)).encrypt(iv2, jpg, None))
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><text x="5" y="25" font-size="14">H₂O</text><script>window.__pwned=1</script></svg>'
text = 'Вступление **важное**\n## Заголовок\n- пункт\n[[fig t-f1 | Схема из тетради]]\nтекст между\n[[art a1 | Перерисовано]]\n[[fig t-bad | Плохой ключ]]\n[[fig t-none | Нет файла]]\nконец'
seed = {'topics/t1': {'about': '', 'section': 'chem', 'slot': 0, 'links': {}, 'steps': {}, 'title': 'Тема', 'example': False, 'created': 1, 'updated': 1},
        'content/t1': {'items': {'n1': {'kind': 'note', 'title': 'Лекция', 'text': text, 'figkey': base64.b64encode(key).decode(), 'art': {'a1': svg}, 'created': 1}}}}
pack = {'app': 'moya-ucheba', 'version': 1, 'topics': [
    {'id': 'imp1', 'section': 'chem', 'title': 'Строение атома', 'about': 'кратко', 'slot': 1, 'links': {'imp2': {'why': 'связь'}}, 'steps': {'notes': True}, 'created': 10},
    {'id': 'imp2', 'section': 'chem', 'title': 'Химическая связь', 'about': '', 'slot': 2, 'links': {}, 'steps': {}, 'created': 11}],
  'content': {'imp1': {'m1': {'kind': 'note', 'title': 'Лекция 7.09', 'text': 'Текст\n[[fig t-f1 | схема]]', 'figkey': base64.b64encode(key).decode(), 'created': 1}}, 'imp2': {}}}
iv3 = os.urandom(12)
(srv / 'imports/t1.bin').write_bytes(iv3 + AESGCM(key).encrypt(iv3, json.dumps(pack, ensure_ascii=False).encode(), None))
ukey = base64.urlsafe_b64encode(key).decode().rstrip('=')
port = 8765
proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
res = []
def check(n, c, e=''):
    res.append(bool(c)); print(('ok   ' if c else 'FAIL ') + n + ('' if c else '  ' + str(e)))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or not r.request.url.startswith('http') else r.abort())
        pg.add_init_script("localStorage.setItem('fake:session','1'); window.__seed = %s" % json.dumps(seed, ensure_ascii=False))
        pg.goto('http://127.0.0.1:%d/#topic-t1' % port); pg.wait_for_timeout(2500)
        body = pg.locator('#m-notes .nbody')
        check('note folded at first', 'fold' in body.get_attribute('class'))
        pg.get_by_role('button', name='Читать целиком').click(); pg.wait_for_timeout(1200)
        check('heading rendered', pg.locator('#m-notes h3.nh').inner_text() == 'Заголовок')
        check('bold rendered', pg.locator('#m-notes .nbody b').first.inner_text() == 'важное')
        figs = pg.locator('#m-notes figure.nfig')
        check('four figures in order', figs.count() == 4)
        src0 = figs.nth(0).locator('img').get_attribute('src') or ''
        check('encrypted figure decrypted and shown', src0.startswith('blob:') and pg.evaluate("document.querySelector('#m-notes figure img').naturalWidth") == 1240)
        check('redrawn svg shown, its script never runs', (figs.nth(1).locator('img').get_attribute('src') or '').startswith('data:image/svg+xml') and pg.evaluate('window.__pwned') is None)
        check('wrong key: says it did not load', 'не загрузилась' in figs.nth(2).inner_text())
        check('missing file: says it did not load', 'не загрузилась' in figs.nth(3).inner_text())
        check('captions shown', figs.nth(0).locator('figcaption').inner_text() == 'Схема из тетради')
        check('no raw placeholders visible', '[[' not in pg.locator('#m-notes').inner_text())
        figs.nth(0).locator('button').click(); pg.wait_for_timeout(400)
        check('tap opens figure big', pg.locator('.light-box img').is_visible())
        pg.screenshot(path=str(root / 'check/fig-big.png'))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.locator('#m-notes').scroll_into_view_if_needed(); pg.screenshot(path=str(root / 'check/fig-note.png'), full_page=False)
        pg.goto('http://127.0.0.1:%d/#import=t1:%s' % (port, ukey)); pg.wait_for_timeout(2500)
        check('import: hash with key removed at once', pg.evaluate('location.hash') == '#home')
        sheet = pg.locator('.sheet')
        check('import: asks first and lists topics', 'Тем в пакете: 2' in sheet.inner_text() and 'Строение атома' in sheet.inner_text() and pg.evaluate("[...window.__store.keys()].filter(k => k.indexOf('imp') >= 0).length") == 0)
        pg.get_by_role('button', name='Добавить').click(); pg.wait_for_timeout(1500)
        st = pg.evaluate('Object.fromEntries(window.__store)')
        check('import: topics and notes written', st['topics/imp1']['title'] == 'Строение атома' and st['topics/imp1']['links'] == {'imp2': {'why': 'связь'}} and st['content/imp1']['items']['m1']['figkey'] and 'Готово. Добавлено тем: 2' in sheet.inner_text())
        pg.get_by_role('button', name='Открыть химию').click(); pg.wait_for_timeout(500)
        pg.evaluate("location.hash = 'topic-imp1'"); pg.wait_for_timeout(1500)
        pg.get_by_role('button', name='Читать целиком').click(timeout=5000); pg.wait_for_timeout(800)
        check('import: figure in imported note shows', (pg.locator('#m-notes figure img').get_attribute('src') or '').startswith('blob:'))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.evaluate("location.hash = 'import=t1:%s'" % ('A' * 43)); pg.wait_for_timeout(2000)
        check('import: wrong key says so, writes nothing new', 'Не получилось открыть темы' in pg.locator('.sheet').inner_text())
        check('no script errors', not errs, errs)
        b.close()
finally:
    proc.terminate()
print('%d passed, %d failed' % (sum(res), len(res) - sum(res)))
