# замер плавности карты: выдуманные темы живут только в тестовой заглушке
import json, pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'check/app_test.py').read_text()
mock = src.split('MOCK = """')[1].split('"""')[0]
page = (root / (sys.argv[1] if len(sys.argv) > 1 else 'app/dist/moya-ucheba.html')).read_text()
seed, n = {}, 0
names = {'chem': ['ОВР', 'Электролиз', 'Растворы', 'Кинетика', 'Равновесие', 'Гидролиз', 'Строение атома', 'Комплексы', 'Термохимия', 'Коррозия', 'Буферы', 'ПР', 'pH', 'Газы'] * 3,
         'math': ['Пределы', 'Производные', 'Интегралы', 'Ряды', 'Матрицы', 'Векторы'] * 3,
         'phys': ['Кинематика', 'Динамика', 'Постоянный ток', 'Колебания', 'Волны', 'Термодинамика', 'Оптика'] * 3}
for sec, items in names.items():
    for i, t in enumerate(items):
        n += 1
        seed['topics/t%d' % n] = {'about': '', 'section': sec, 'slot': i, 'links': {}, 'steps': {}, 'title': t, 'example': False, 'created': n, 'updated': n}
        seed['content/t%d' % n] = {'items': {}}
for a in range(1, n, 3):
    seed['topics/t%d' % a]['links']['t%d' % (a + 1 if a + 1 <= n else 1)] = {'why': ''}
    seed['topics/t%d' % a]['links']['t%d' % ((a * 7) % n + 1)] = {'why': ''}
html = ('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>'
        + '<script>window.__seed=%s</script>' % json.dumps(seed, ensure_ascii=False) + mock + page + '</body></html>')
f = root / 'check/perf_page.html'; f.write_text(html)

def metrics(cdp):
    return {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3, has_touch=True)
    pg.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
    pg.goto(f.as_uri() + '#map'); pg.wait_for_timeout(1500)
    cdp = pg.context.new_cdp_session(pg)
    cdp.send('Performance.enable')
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    out = {}
    for label, prep in (('overview', "document.getElementById('zfit').click()"), ('zoomed', "document.querySelector('.ztitle[data-sec=chem]').click()")):
        pg.evaluate(prep); pg.wait_for_timeout(1500)
        pg.evaluate("window.__frames = []; (function f(t){ window.__frames.push(t); if (window.__frames.length < 100000) requestAnimationFrame(f); })(performance.now())")
        for kind in ('pan', 'pinch'):
            m0 = metrics(cdp)
            pg.evaluate("window.__frames = []")
            x, y = 195, 500
            if kind == 'pan':
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
                for i in range(1, 91):
                    dx = 120 * __import__('math').sin(i / 9)
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx, 'y': y + i % 30, 'id': 1}]})
                    pg.wait_for_timeout(8)
            else:
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}, {'x': x + 60, 'y': y + 60, 'id': 2}]})
                for i in range(1, 61):
                    d = 60 + 50 * __import__('math').sin(i / 8)
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y, 'id': 1}, {'x': x + d, 'y': y + d, 'id': 2}]})
                    pg.wait_for_timeout(8)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            pg.wait_for_timeout(300)
            m1 = metrics(cdp)
            fr = pg.evaluate('window.__frames')
            gaps = sorted(b2 - a2 for a2, b2 in zip(fr, fr[1:]))
            o = out[label + '/' + kind] = {k[:6]: round((m1[k] - m0[k]) * 1000) for k in ('ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'TaskDuration')}
            o['frames'] = len(fr); o['p90'] = round(gaps[int(len(gaps) * 0.9)]) if gaps else None; o['worst'] = round(gaps[-1]) if gaps else None
        pg.evaluate("window.__frames.length = 100000")
    print(json.dumps(out, ensure_ascii=False))
    b.close()
