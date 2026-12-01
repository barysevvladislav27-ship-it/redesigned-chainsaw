# Собирает пакет тем для сайта: imports/m1.bin (зашифрованный JSON в формате копии) и figs/l1-*.bin (зашифрованные вырезки).
# Ключ один на пакет; он попадает в ссылку для пользователя и в записи (figkey). Запуск: python3 build_import.py <папка-репозитория>
import base64, io, json, os, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from mandatory import DEFS as MAND
# номера кандидатов из meta.defs, которые уже стали обязательными определениями
COVERED = {'m1func': range(14), 'm1limit': range(5), 'm1seq': (0, 1, 4, 5), 'm1cont': (0, 1, 2), 'm1small': (0, 5, 7, 8, 9, 10, 11, 12, 15), 'm1disc': (0, 1, 5, 6)}
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

base = pathlib.Path(__file__).resolve().parent
repo = pathlib.Path(sys.argv[1])
keyfile = base / 'key.bin'
if not keyfile.exists(): keyfile.write_bytes(os.urandom(32))
key = keyfile.read_bytes()
aes = AESGCM(key)
def seal(data):
    iv = os.urandom(12)
    return iv + aes.encrypt(iv, data, None)

index = json.load(open(base / 'topics/index.json'))
OVR = {'id': None}
LINKS = {
 'm1func':  {'m1limit': 'Предел определяется через окрестности точек числовой прямой'},
 'm1limit': {'m1seq': 'Предел последовательности — частный случай предела функции (x → +∞)', 'm1cont': 'Непрерывность определяется через предел функции в точке', 'm1small': 'Бесконечно малая — функция с пределом 0'},
 'm1small': {'m1lims': 'Связь функции, имеющей предел, с бесконечно малой и эквивалентности'},
 'm1seq':   {'m1lims': 'Число e: второй замечательный предел'},
 'm1cont':  {'m1disc': 'Точки разрыва — там, где нарушена непрерывность'},
 'm1disc':  {'m1seg': 'Непрерывность на отрезке опирается на одностороннюю непрерывность в концах'},
}
ART = {p.stem: p.read_text() for p in (base / 'art').glob('*.svg')} if (base / 'art').exists() else {}
ART_OK = set(json.load(open(base / 'art/approved.json'))) if (base / 'art/approved.json').exists() else set()

def lecture_title(dates):
    if not dates: return 'Лекция'
    return 'Лекция ' + dates[0] if len(dates) == 1 else 'Лекции ' + ', '.join(dates)

topics, content = [], {}
last_date = None
t0 = 1796400000000
figs_used = set()
for slot, (tid, info) in enumerate(index.items()):
    text = (base / 'topics' / (tid + '.md')).read_text()
    meta = json.load(open(base / 'topics' / (tid + '.meta.json')))
    dates = info['dates'] or ([last_date] if last_date else [])
    if info['dates']: last_date = info['dates'][-1]
    art = {}
    def add_art(m):
        fid = m.group(1)
        raw = fid[3:]
        out = m.group(0)
        if raw in ART_OK and raw in ART:
            aid = fid
            art[aid] = ART[raw]
            out += '\n[[art %s | Та же схема, перерисованная начисто]]' % aid
        return out
    text = re.sub(r'\[\[fig (m1-p\d\d-f\d+).*?\]\](?!\])', add_art, text)
    figs_used.update(re.findall(r'\[\[fig (m1-p\d\d-f\d+)', text))
    items = {}
    items['main'] = {'kind': 'note', 'title': 'Главное', 'text': meta['main'].strip(), 'created': t0 + slot * 10 + 1}
    lec = {'kind': 'note', 'title': lecture_title(dates), 'text': text.strip(), 'created': t0 + slot * 10 + 2}
    if info['figs']: lec['figkey'] = base64.b64encode(key).decode()
    if art: lec['art'] = art
    items['lec1'] = lec
    for k, dd in enumerate(MAND.get(tid, [])):
        items['d%02d' % k] = dict(dd, kind='def', learned=False, created=t0 + 5000000 + slot * 100 + k)
    rest = [d for i, d in enumerate(meta.get('defs', [])) if i not in COVERED.get(tid, ())]
    if rest:
        items['defs'] = {'kind': 'note', 'title': 'Остальное, похожее на определения и теоремы (выбери сам, что учить)', 'text': '\n'.join('- **%s** — %s (%s)' % (d['term'], d['text'], d.get('where', '')) for d in rest), 'created': t0 + slot * 10 + 4}
    if meta.get('check'):
        items['check'] = {'kind': 'note', 'title': 'Сверить с тетрадью', 'text': '\n'.join('- ' + c for c in meta['check']), 'created': t0 + slot * 10 + 3}
    links = {k: {'why': v} for k, v in LINKS.get(tid, {}).items()}
    if tid == OVR['id']:
        topics.append({'id': tid, 'section': 'math', 'title': OVR['title'], 'about': meta['about'], 'slot': 0, 'pos': OVR['pos'], 'links': links, 'steps': OVR['steps'], 'created': OVR['created']})
    else:
        topics.append({'id': tid, 'section': 'math', 'title': info['title'], 'about': meta['about'], 'slot': slot + 1, 'links': links, 'steps': {}, 'created': t0 + slot * 10})
    content[tid] = items

pack = {'app': 'moya-ucheba', 'version': 1, 'saved': '2026-12-01', 'topics': topics, 'content': content}
raw = json.dumps(pack, ensure_ascii=False).encode()
(repo / 'imports').mkdir(exist_ok=True); (repo / 'figs').mkdir(exist_ok=True)
(repo / 'imports/m1.bin').write_bytes(seal(raw))
total = 0
for fid in sorted(figs_used):
    im = Image.open(base / 'figs' / (fid[3:] + '.jpg')).convert('RGB')
    if im.width > 1100: im = im.resize((1100, round(im.height * 1100 / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=82, optimize=True)
    data = seal(buf.getvalue()); total += len(data)
    (repo / 'figs' / (fid + '.bin')).write_bytes(data)
json.dump(pack, open(base / 'pack-preview.json', 'w'), ensure_ascii=False, indent=1)
print('topics', len(topics), 'figs', len(figs_used), 'figs MB %.1f' % (total / 1e6), 'pack KB %.0f' % (len(raw) / 1e3), 'art', sum(len(c['lec1'].get('art', {})) for c in content.values()))
print('LINK_KEY', base64.urlsafe_b64encode(key).decode().rstrip('='))
