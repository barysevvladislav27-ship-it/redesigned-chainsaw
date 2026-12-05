# Темы химии c2 (электрохимия, лекции 23.11–02.12.26): вырезки схем figs/c2-*.bin и записи для базы.
# Запуск: python3 build_c2.py <папка с фото страниц p-NNN.jpg> <репозиторий> <выход.json>
# Фото страниц достают из PDF так: pdfimages -j lovepdf_4.pdf p  (p-000.jpg = страница 1).
# Ключ — key.bin рядом со скриптом (не коммитить). Он же лежит в записях тем (figkey),
# им же зашифрован drafts/hydrogen.bin (страницы 46–51 про водород — на будущее).
import base64, io, json, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from topics import TOPICS, COMPL_ADD
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

base = pathlib.Path(__file__).resolve().parent
raw, repo, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
key = (base / 'key.bin').read_bytes()
aes = AESGCM(key)
def seal(data):
    iv = os.urandom(12)
    return iv + aes.encrypt(iv, data, None)

# страница тетради → рамка схемы на фото 960×1280
CROPS = {
    'p21-f1': (21, (360, 800, 720, 995)), 'p22-f1': (22, (90, 165, 670, 500)), 'p22-f2': (22, (170, 785, 790, 1115)),
    'p23-f1': (23, (50, 330, 840, 710)), 'p25-f1': (25, (100, 265, 660, 575)), 'p26-f1': (26, (0, 95, 960, 340)),
    'p38-f1': (38, (190, 215, 560, 745)), 'p39-f1': (39, (320, 180, 560, 435)), 'p41-f1': (41, (140, 240, 850, 575)),
    'p42-f1': (42, (100, 195, 850, 670)), 'p43-f1': (43, (150, 170, 895, 480)), 'p44-f1': (44, (305, 740, 555, 1075)),
    'p44-f2': (44, (530, 785, 930, 1120)), 'p46-f1': (46, (205, 620, 830, 890)),
}
for fid, (pg, box) in CROPS.items():
    im = Image.open(raw / ('p-%03d.jpg' % (pg - 1))).convert('RGB').crop(box)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=84, optimize=True)
    (repo / 'figs' / ('c2-' + fid + '.bin')).write_bytes(seal(buf.getvalue()))

figkey = base64.b64encode(key).decode()
fix = lambda t: t.replace('[[fig p', '[[fig c2-p')
t0 = 1796700000000
docs = {}
for k, T in enumerate(TOPICS):
    c = t0 + k * 100
    items = {
        'main': {'kind': 'note', 'title': 'Главное', 'text': '\n'.join('- ' + m for m in T['main']), 'created': c + 1},
        'lec1': {'kind': 'note', 'title': T['lec'][0], 'text': fix(T['lec'][1]), 'figkey': figkey, 'created': c + 2},
        'fixed': {'kind': 'note', 'title': 'Исправлено по учебнику', 'text': '\n'.join('- ' + m for m in T['fixed']), 'created': c + 3},
    }
    if T['check']:
        items['check'] = {'kind': 'note', 'title': 'Сверить с тетрадью', 'text': '\n'.join('- ' + m for m in T['check']), 'created': c + 3}
    for j, (term, text, src) in enumerate(T['defs']):
        items['d%02d' % j] = {'kind': 'def', 'term': term, 'text': text, 'source': src, 'learned': False, 'created': c + 10 + j}
    docs['topics/' + T['id']] = {'section': 'chem', 'title': T['title'], 'about': T['about'], 'slot': 18 + k,
                                 'links': {o: {'why': w} for o, w in T['links'].items()},
                                 'steps': {'hw': False, 'check': False, 'notes': False, 'video': False, 'breakdown': False},
                                 'example': False, 'created': c, 'updated': c}
    docs['content/' + T['id']] = {'items': items}
compl_item = {'kind': 'note', 'title': 'Дополнение из тетради (16.11 и 23.11.26)', 'text': COMPL_ADD, 'created': t0 + 900}
json.dump({'docs': docs, 'compl_item': compl_item}, open(out, 'w'), ensure_ascii=False)
print('figs', len(CROPS), 'docs', len(docs), 'KB', round(len(json.dumps(docs, ensure_ascii=False).encode()) / 1000))
