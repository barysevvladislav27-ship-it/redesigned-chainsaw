# Собирает пакет m2 (матанализ, листы 106–144): imports/m2.bin и figs/m2-*.bin (всё зашифровано одним ключом).
# Запуск: python3 build_import.py <папка с topics/ и figs/> <папка-репозитория>. Ключ — key.bin рядом со скриптом (не коммитить).
import base64, io, json, os, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from content import MAND, META, LINKS, CHAPTER
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

base = pathlib.Path(__file__).resolve().parent
L, repo = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
keyfile = base / 'key.bin'
if not keyfile.exists(): keyfile.write_bytes(os.urandom(32))
key = keyfile.read_bytes()
aes = AESGCM(key)
def seal(data):
    iv = os.urandom(12)
    return iv + aes.encrypt(iv, data, None)

def sheets_title(s):
    return 'Лекция (лист %s)' % s[0] if len(s) == 1 else 'Лекция (листы %s–%s)' % (s[0], s[-1])

index = json.load(open(L / 'topics/index.json'))
topics, content, figs_used = [], {}, set()
t0 = 1796500000000
for k, (tid, info) in enumerate(index.items()):
    text = (L / 'topics' / (tid + '.md')).read_text().strip()
    meta = META[tid]
    figs_used.update(info['figs'])
    items = {'main': {'kind': 'note', 'title': 'Главное', 'text': meta['main'].strip(), 'created': t0 + k * 10 + 1}}
    lec = {'kind': 'note', 'title': sheets_title(info['sheets']), 'text': text, 'created': t0 + k * 10 + 2}
    if info['figs']: lec['figkey'] = base64.b64encode(key).decode()
    items['lec1'] = lec
    if meta.get('check'):
        items['check'] = {'kind': 'note', 'title': 'Сверить с тетрадью', 'text': '\n'.join('- ' + c for c in meta['check']), 'created': t0 + k * 10 + 3}
    if meta.get('defs'):
        items['defs'] = {'kind': 'note', 'title': 'Остальное, похожее на определения и теоремы (выбери сам, что учить)',
                         'text': '\n'.join('- **%s** — %s (%s)' % (d['term'], d['text'], d['where']) for d in meta['defs']), 'created': t0 + k * 10 + 4}
    for j, dd in enumerate(MAND.get(tid, [])):
        items['d%02d' % j] = dict(dd, kind='def', learned=False, created=t0 + 5000000 + k * 100 + j)
    links = {o: {'why': w} for o, w in LINKS.get(tid, {}).items()}
    topics.append({'id': tid, 'section': 'math', 'sem': 1, 'title': info['title'], 'about': meta['about'], 'slot': 9 + k, 'links': links, 'steps': {}, 'created': t0 + k * 10, 'chapter': CHAPTER})
    content[tid] = items

pack = {'app': 'moya-ucheba', 'version': 1, 'saved': '2026-12-02', 'topics': topics, 'content': content}
raw = json.dumps(pack, ensure_ascii=False).encode()
(repo / 'imports').mkdir(exist_ok=True); (repo / 'figs').mkdir(exist_ok=True)
(repo / 'imports/m2.bin').write_bytes(seal(raw))
total = 0
for fid in sorted(figs_used):
    im = Image.open(L / 'figs' / (fid[3:] + '.jpg')).convert('RGB')
    if im.width > 1100: im = im.resize((1100, round(im.height * 1100 / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=82, optimize=True)
    data = seal(buf.getvalue()); total += len(data)
    (repo / 'figs' / (fid + '.bin')).write_bytes(data)
json.dump(pack, open(L / 'pack-preview.json', 'w'), ensure_ascii=False, indent=1)
print('topics', len(topics), 'defs', sum(len(v) for v in MAND.values()), 'figs', len(figs_used), 'figs MB %.2f' % (total / 1e6), 'pack KB %.0f' % (len(raw) / 1e3))
print('LINK_KEY', base64.urlsafe_b64encode(key).decode().rstrip('='))
