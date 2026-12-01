# Собирает пакет тем для сайта: imports/l1.bin (зашифрованный JSON в формате копии) и figs/l1-*.bin (зашифрованные вырезки).
# Ключ один на пакет; он попадает в ссылку для пользователя и в записи (figkey). Запуск: python3 build_import.py <папка-репозитория>
import base64, io, json, os, pathlib, re, sys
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
OVR = {'id': 'mx28kgauzo7xot', 'title': 'ОВР', 'pos': {'x': -75, 'y': -646}, 'steps': {'notes': True, 'video': True}, 'created': 1795980750726}
LINKS = {
 'c1atom':   {'c1period': 'Периодические свойства объясняются электронным строением атомов', 'c1bond': 'Связь образуют валентные электроны и орбитали атомов'},
 'c1period': {'c1polar': 'Полярность связи зависит от разности электроотрицательностей'},
 'c1bond':   {'c1hybr': 'Гибридизация — часть метода валентных связей', 'c1mo': 'Два подхода к ковалентной связи: метод ВС и метод МО'},
 'c1hybr':   {'c1compl': 'Гибридизация комплексообразователя задаёт строение комплекса'},
 'c1mo':     {'c1polar': 'Магнитные свойства молекул объясняют по методу МО'},
 'c1polar':  {'c1inter': 'Межмолекулярные силы зависят от полярности молекул'},
 'c1inter':  {'c1thchem': 'Теплота испарения воды — энергия на разрыв водородных связей'},
 'c1thchem': {'c1thdyn': 'Энтальпия реакции входит в расчёт энергии Гиббса'},
 'c1thdyn':  {'c1equil': 'ΔG° = −RT·ln K связывает термодинамику и равновесие', 'mx28kgauzo7xot': 'Энергия Гиббса и ЭДС определяют, пойдёт ли ОВР'},
 'c1kin':    {'c1equil': 'Равновесие — равенство скоростей прямой и обратной реакций'},
 'c1equil':  {'c1weak': 'Константа диссоциации — это константа равновесия', 'c1ionr': 'Произведение растворимости — константа гетерогенного равновесия'},
 'c1sol':    {'c1weak': 'Расчёты для слабых электролитов опираются на α и константу диссоциации'},
 'c1weak':   {'c1ph': 'Константы диссоциации и мольные доли нужны для расчёта pH'},
 'c1ph':     {'c1hydr': 'Гидролиз солей меняет pH раствора', 'mx28kgauzo7xot': 'pH влияет на окислительно-восстановительный потенциал'},
 'c1ionr':   {'c1hydr': 'Гидролиз — ионная реакция соли с водой', 'mx28kgauzo7xot': 'Малорастворимые соединения меняют О-В потенциал'},
 'c1compl':  {'c1ionr': 'Комплексообразование растворяет осадки (AgCl в аммиаке)', 'mx28kgauzo7xot': 'Комплексообразование меняет О-В потенциал'},
}
ART = {p.stem: p.read_text() for p in (base / 'art').glob('*.svg')} if (base / 'art').exists() else {}
ART_OK = set(json.load(open(base / 'art/approved.json'))) if (base / 'art/approved.json').exists() else set()

def lecture_title(dates):
    if not dates: return 'Лекция'
    return 'Лекция ' + dates[0] if len(dates) == 1 else 'Лекции ' + ', '.join(dates)

topics, content = [], {}
last_date = None
t0 = 1796200000000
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
    text = re.sub(r'\[\[fig (l1-p\d\d-f\d+)[^\]]*\]\]', add_art, text)
    figs_used.update(re.findall(r'\[\[fig (l1-p\d\d-f\d+)', text))
    items = {}
    items['main'] = {'kind': 'note', 'title': 'Главное', 'text': meta['main'].strip(), 'created': t0 + slot * 10 + 1}
    lec = {'kind': 'note', 'title': lecture_title(dates), 'text': text.strip(), 'created': t0 + slot * 10 + 2}
    if info['figs']: lec['figkey'] = base64.b64encode(key).decode()
    if art: lec['art'] = art
    items['lec1'] = lec
    if meta.get('defs'):
        items['defs'] = {'kind': 'note', 'title': 'Похоже на определения (выбери, что учить дословно)', 'text': '\n'.join('- **%s** — %s (%s)' % (d['term'], d['text'], d.get('where', '')) for d in meta['defs']), 'created': t0 + slot * 10 + 4}
    if meta.get('check'):
        items['check'] = {'kind': 'note', 'title': 'Сверить с тетрадью', 'text': '\n'.join('- ' + c for c in meta['check']), 'created': t0 + slot * 10 + 3}
    links = {k: {'why': v} for k, v in LINKS.get(tid, {}).items()}
    if tid == OVR['id']:
        topics.append({'id': tid, 'section': 'chem', 'title': OVR['title'], 'about': meta['about'], 'slot': 0, 'pos': OVR['pos'], 'links': links, 'steps': OVR['steps'], 'created': OVR['created']})
    else:
        topics.append({'id': tid, 'section': 'chem', 'title': info['title'], 'about': meta['about'], 'slot': slot + 1, 'links': links, 'steps': {}, 'created': t0 + slot * 10})
    content[tid] = items

pack = {'app': 'moya-ucheba', 'version': 1, 'saved': '2026-12-01', 'topics': topics, 'content': content}
raw = json.dumps(pack, ensure_ascii=False).encode()
(repo / 'imports').mkdir(exist_ok=True); (repo / 'figs').mkdir(exist_ok=True)
(repo / 'imports/l1.bin').write_bytes(seal(raw))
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
