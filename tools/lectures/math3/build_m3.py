# Математика m3: темы алгебры (матрицы, СЛАУ, векторы, кривые, комплексные числа, многочлены), ряд Тейлора и ФНП,
# ответы к зачёту m1zachet. Режет схемы в figs/m3-*.bin и собирает зашифрованный пакет imports/m3.bin.
# Запуск: python3 build_m3.py <папка страниц p-NN.jpg> <репозиторий> <выход.json (расшифрованный пакет, не коммитить)>
# Ссылка для сайта: #import=m3:<LINK_KEY из вывода>. Пакет заменяет темы m3*, m2taylor, m4fnp и запись зачёта m1zachet.
# Страницы: pdftoppm -r 110 -jpeg lovepdf_7.pdf <папка>/p (p-01.jpg … p-68.jpg). Страницы 24–28, 31, 32 сняты боком —
# скрипт сам их разворачивает (ROT).
# Ключ — key.bin рядом со скриптом (не коммитить); он же лежит в записях тем (figkey) и в ссылке на пакет.
import base64, io, json, math, os, pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here)); sys.path.insert(0, str(here.parent / 'math_zachet'))
from topics import TOPICS
from answers import A as ANSWERS
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

raw, repo, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
kf = here / 'key.bin'
if not kf.exists():
    kf.write_bytes(AESGCM.generate_key(bit_length=256))
key = kf.read_bytes()
aes = AESGCM(key)
def seal(data):
    iv = os.urandom(12)
    return iv + aes.encrypt(iv, data, None)

# лист тетради → (страница PDF, рамка на странице 910×1287; у боковых — после поворота и обрезки)
CROPS = {
 'p24-f1': (11, (200, 705, 470, 870)), 'p31-f1': (18, (220, 320, 640, 470)), 'p31-f2': (18, (220, 560, 640, 720)),
 'p33-f1': (20, (240, 320, 560, 510)), 'p33-f2': (20, (300, 900, 720, 1060)), 'p34-f1': (21, (140, 395, 800, 960)),
 'p38-f1': (25, (120, 100, 480, 270)), 'p57-f1': (30, (100, 810, 620, 1215)), 'p58-f1': (29, (55, 860, 620, 1170)),
 'p59-f1': (31, (140, 460, 470, 800)), 'p60-f1': (32, (35, 555, 565, 860)), 'p61-f1': (33, (160, 750, 740, 905)),
 'p62-f1': (34, (150, 215, 620, 500)), 'p62-f2': (34, (180, 790, 560, 950)), 'p64-f1': (36, (190, 480, 540, 625)),
 'p65-f1': (37, (150, 600, 700, 745)), 'p67-f1': (39, (630, 740, 790, 905)),
}
ROT = {24, 25, 26, 27, 28, 31, 32}
def page(n):
    im = Image.open(raw / ('p-%02d.jpg' % n)).convert('RGB')
    if n in ROT:   # снято боком: развернуть и отрезать стол по бокам
        im = im.rotate(90, expand=True)
        w, h = im.size
        im = im.crop((int(w * 0.24), 0, int(w * 0.77), h))
    return im
for fid, (pg, box) in CROPS.items():
    im = page(pg).crop(box)
    if im.size[0] < 500:
        im = im.resize((im.size[0] * 2, im.size[1] * 2), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=84, optimize=True)
    (repo / 'figs' / ('m3-' + fid + '.bin')).write_bytes(seal(buf.getvalue()))

# ^a → a с чертой (комбинирующий знак U+0304 есть в шрифте сайта, а готовое «ā» — нет); e^z, e^0,1 — степени, их не трогаем
def vec(s):
    s = re.sub(r'(?<!e)\^([A-Za-z]+|0)', lambda m: ''.join(c + '̄' for c in m.group(1)), s)
    return s.replace('Ā', 'Ā')
fixfig = lambda t: t.replace('[[fig p', '[[fig m3-p')

# ── простые чертежи к ответам (SVG в стиле сайта: тёплая бумага, тёмные чернила) ──
INK, SUB, ACC = '#1F0C00', '#6B4A33', '#B4501E'
def svg(w, h, body):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d"><rect width="100%%" height="100%%" fill="#FFF8EA"/>'
            '<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
            '<path d="M0 0L10 5L0 10z" fill="%s"/></marker></defs>'
            '<g font-family="Golos Text, Arial, sans-serif" font-size="22" fill="%s">%s</g></svg>') % (w, h, INK, INK, body)
def axes(w, h, ox, oy, xl='x', yl='y'):
    return ('<path d="M20 %d H%d M%d %d V20" stroke="%s" stroke-width="2" marker-end="url(#ar)" fill="none"/>'
            '<path d="M%d %d V20" stroke="%s" stroke-width="2" marker-end="url(#ar)"/>'
            '<text x="%d" y="%d">%s</text><text x="%d" y="34">%s</text>') % (oy, w - 20, ox, h - 20, INK, ox, h - 20, INK, w - 34, oy + 28, xl, ox + 10, yl)
def poly(pts, color=INK, wdt=3, dash=''):
    d = 'M' + ' L'.join('%.1f %.1f' % p for p in pts)
    return '<path d="%s" stroke="%s" stroke-width="%d" fill="none"%s/>' % (d, color, wdt, ' stroke-dasharray="%s"' % dash if dash else '')
def dot(x, y, r=5, c=INK):
    return '<circle cx="%.1f" cy="%.1f" r="%d" fill="%s"/>' % (x, y, r, c)
def txt(x, y, s, size=22, c=INK, anchor='start'):
    return '<text x="%.1f" y="%.1f" font-size="%d" fill="%s" text-anchor="%s">%s</text>' % (x, y, size, c, anchor, s)

def art_ell():
    W, H, ox, oy, a, b = 620, 420, 310, 195, 230, 140
    c = math.sqrt(a * a - b * b)
    e = [(ox + a * math.cos(t / 60 * math.pi), oy - b * math.sin(t / 60 * math.pi)) for t in range(121)]
    mx, my = ox + a * math.cos(1.0), oy - b * math.sin(1.0)
    return svg(W, H, axes(W, H, ox, oy) + poly(e) + poly([(ox - c, oy), (mx, my), (ox + c, oy)], ACC, 2) +
               dot(ox - c, oy) + dot(ox + c, oy) + dot(mx, my, 5, ACC) + txt(ox + c - 10, oy + 30, 'F₁') + txt(ox - c - 14, oy + 30, 'F₂') +
               txt(mx + 8, my - 8, 'M', c=ACC) + txt(ox + a + 6, oy - 8, 'a') + txt(ox - a - 30, oy - 8, '−a') + txt(ox - 24, oy - b - 8, 'b') +
               txt(ox - 36, oy + b + 26, '−b') + txt(20, H - 16, 'x²/a² + y²/b² = 1,  |F₁M| + |F₂M| = 2a', 20, SUB))
def art_hyp():
    W, H, ox, oy, a, b = 620, 420, 310, 210, 90, 70
    c = math.sqrt(a * a + b * b)
    br = lambda s: [(ox + s * a * math.cosh(t / 20), oy - b * math.sinh(t / 20)) for t in range(-36, 37)]
    k = b / a
    asy = poly([(ox - 280, oy + 280 * k), (ox + 280, oy - 280 * k)], SUB, 2, '8 6') + poly([(ox - 280, oy - 280 * k), (ox + 280, oy + 280 * k)], SUB, 2, '8 6')
    box = '<rect x="%d" y="%d" width="%d" height="%d" fill="none" stroke="%s" stroke-dasharray="4 5"/>' % (ox - a, oy - b, 2 * a, 2 * b, SUB)
    mt = 0.9; mx, my = ox + a * math.cosh(mt), oy - b * math.sinh(mt)
    return svg(W, H, axes(W, H, ox, oy) + box + asy + poly(br(1)) + poly(br(-1)) + poly([(ox - c, oy), (mx, my), (ox + c, oy)], ACC, 2) +
               dot(ox + c, oy) + dot(ox - c, oy) + dot(mx, my, 5, ACC) + txt(ox + c - 4, oy + 30, 'F₁') + txt(ox - c - 22, oy + 30, 'F₂') +
               txt(mx + 8, my - 6, 'M', c=ACC) + txt(ox + a - 18, oy - 8, 'a') + txt(ox + 8, oy - b - 8, 'b') + txt(W - 210, 60, 'y = (b/a)x', 20, SUB) +
               txt(20, H - 16, 'x²/a² − y²/b² = 1,  ||F₁M| − |F₂M|| = 2a', 20, SUB))
def art_par():
    W, H, ox, oy, p = 560, 420, 180, 210, 80
    pts = [(ox + (y * y) / (2 * p), oy - y) for y in range(-180, 181, 6)]
    fx = ox + p / 2; my = 120; mx = ox + my * my / (2 * p)
    return svg(W, H, axes(W, H, ox, oy) + poly(pts) + poly([(ox - p / 2, 20), (ox - p / 2, H - 20)], SUB, 2, '8 6') +
               poly([(ox - p / 2, oy - my), (mx, oy - my), (fx, oy)], ACC, 2) + dot(fx, oy) + dot(mx, oy - my, 5, ACC) +
               txt(fx - 6, oy + 30, 'F(p/2; 0)', 20) + txt(mx + 8, oy - my - 6, 'M', c=ACC) + txt(ox - p / 2 - 70, 50, 'x = −p/2', 20, SUB) +
               txt(20, H - 16, 'y² = 2px,  |FM| = ρ(M, l)', 20, SUB))
def plane(W, H, ox, oy):
    return axes(W, H, ox, oy, 'Re z', 'Im z')
def art_alg():
    W, H, ox, oy, a, b = 460, 320, 70, 260, 260, 170
    return svg(W, H, plane(W, H, ox, oy) + '<path d="M%d %d L%d %d" stroke="%s" stroke-width="3" marker-end="url(#ar)"/>' % (ox, oy, ox + a, oy - b, ACC) +
               poly([(ox + a, oy - b), (ox + a, oy)], SUB, 2, '6 5') + poly([(ox + a, oy - b), (ox, oy - b)], SUB, 2, '6 5') +
               txt(ox + a - 6, oy + 28, 'a') + txt(ox - 26, oy - b + 6, 'b') + txt(ox + a + 8, oy - b - 8, 'z = a + bi', c=ACC) +
               txt(ox + a / 2 - 40, oy - b / 2 - 14, '|z|', c=ACC) + txt(ox - 22, oy + 26, '0'))
def art_conj():
    W, H, ox, oy, a, b = 460, 360, 70, 180, 260, 120
    arr = lambda y: '<path d="M%d %d L%d %d" stroke="%s" stroke-width="3" marker-end="url(#ar)"/>' % (ox, oy, ox + a, y, ACC)
    return svg(W, H, plane(W, H, ox, oy) + arr(oy - b) + arr(oy + b) + poly([(ox + a, oy - b), (ox + a, oy + b)], SUB, 2, '6 5') +
               txt(ox + a + 8, oy - b, 'z = a + bi', c=ACC) + txt(ox + a + 8, oy + b + 8, 'z̄ = a − bi', c=ACC) +
               txt(ox - 26, oy - b + 6, 'b') + txt(ox - 36, oy + b + 6, '−b') + txt(ox + a + 6, oy - 8, 'a'))
def art_trig():
    W, H, ox, oy, r, f = 460, 340, 70, 280, 290, 0.62
    x, y = ox + r * math.cos(f), oy - r * math.sin(f)
    arc = '<path d="M%d %d A70 70 0 0 0 %.1f %.1f" stroke="%s" stroke-width="2" fill="none"/>' % (ox + 70, oy, ox + 70 * math.cos(f), oy - 70 * math.sin(f), INK)
    return svg(W, H, plane(W, H, ox, oy) + '<path d="M%d %d L%.1f %.1f" stroke="%s" stroke-width="3" marker-end="url(#ar)"/>' % (ox, oy, x, y, ACC) + arc +
               poly([(x, y), (x, oy)], SUB, 2, '6 5') + txt(ox + 80, oy - 18, 'φ') + txt((ox + x) / 2 - 40, (oy + y) / 2 - 12, '|z|', c=ACC) +
               txt(x - 60, y - 12, 'z', c=ACC) + txt(x - 6, oy + 28, 'a = |z|cos φ', 18, SUB) + txt(x + 8, (oy + y) / 2, 'b = |z|sin φ', 18, SUB))
ART = {15: {'ell': art_ell()}, 16: {'hyp': art_hyp()}, 17: {'par': art_par()}, 19: {'alg': art_alg()}, 20: {'conj': art_conj()}, 23: {'trig': art_trig()}}

figkey = base64.b64encode(key).decode()
t0, docs = 1796900000000, {}
slot = 17
for k, T in enumerate(TOPICS):
    c = 1796500000080 if T['id'] == 'm2taylor' else t0 + k * 10
    items = {
        'main': {'kind': 'note', 'title': 'Главное', 'text': vec('\n'.join('- ' + m for m in T['main'])), 'created': c + 1},
        'lec1': {'kind': 'note', 'title': T['lec'][0], 'text': vec(fixfig(T['lec'][1])), 'figkey': figkey, 'created': c + 2},
    }
    if T.get('check'):
        items['check'] = {'kind': 'note', 'title': 'Сверить с тетрадью', 'text': vec('\n'.join('- ' + m for m in T['check'])), 'created': c + 3}
    for j, D in enumerate(T['defs']):
        it = {'kind': 'def', 'term': vec(D['term']), 'text': vec(D['text']), 'source': D['source'], 'red': D['red'], 'learned': False, 'created': c + 10 + j}
        if D['sym']:
            it['sym'] = vec(D['sym'])
        items['d%02d' % j] = it
    docs['topics/' + T['id']] = {'section': 'math', 'sem': 1, 'chapter': T['chapter'], 'title': T['title'], 'about': vec(T['about']), 'slot': slot + k,
                                 'links': {o: {'why': vec(w)} for o, w in T['links'].items()},
                                 'steps': {'hw': False, 'check': False, 'notes': False, 'video': False, 'breakdown': False},
                                 'example': False, 'created': c, 'updated': c}
    docs['content/' + T['id']] = {'items': items}

from questions import Q
qs = {}
for n, (tops, cover, gap, text) in ANSWERS.items():
    q = {'n': n, 'gap': gap, 'kind': 'question', 'text': Q[n - 1], 'cover': cover, 'answer': vec(text), 'topics': tops,
         'created': 1796800000000 + n, 'learned': False, 'updated': 1796800000000 + n, 'verbatim': False}
    if n in ART:
        q['art'] = {k: vec(v) for k, v in ART[n].items()}
    qs['q%02d' % n] = q
exam = {'sem': 1, 'kind': 'exam', 'slot': 0, 'about': 'Матрицы, СЛАУ, многочлены, кривые второго порядка, комплексные числа, векторы',
        'etype': 'zachet', 'links': {}, 'steps': {}, 'title': 'Зачёт по математике', 'created': 1796800000000, 'example': False,
        'section': 'math', 'updated': 1796800000000}

# пакет imports/m3.bin: те же записи, что «Копия для восстановления»; ключ — в ссылке #import=m3:<ключ>
pack = {'app': 'moya-ucheba', 'version': 1, 'topics': [], 'content': {}}
for p, d in docs.items():
    if p.startswith('topics/'):
        tid = p[7:]
        pack['topics'].append(dict(d, id=tid))
        pack['content'][tid] = docs['content/' + tid]['items']
pack['topics'].append(dict(exam, id='m1zachet'))
pack['content']['m1zachet'] = qs
raw_pack = json.dumps(pack, ensure_ascii=False, separators=(',', ':')).encode()
(repo / 'imports' / 'm3.bin').write_bytes(seal(raw_pack))
json.dump(pack, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
for k, v in ART.items():
    for name, s in v.items():
        (out.parent / ('art-%s.svg' % name)).write_text(s)
print('figs', len(CROPS), 'topics', len(pack['topics']), 'pack KB', round(len(raw_pack) / 1000))
print('LINK_KEY', base64.urlsafe_b64encode(key).decode().rstrip('='))
