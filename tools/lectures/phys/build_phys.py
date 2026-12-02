# Собирает пакет физики (1 семестр): imports/p1.bin — темы, конспекты, определения и два коллоквиума с ответами.
# Запуск: python3 build_phys.py <папка-репозитория>. Ключ хранится в key.bin (в репозиторий не попадает).
import base64, json, math, os, pathlib, re, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

base = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(base))
import mech_topics, elec_topics, questions

repo = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
keyfile = base / 'key.bin'
if not keyfile.exists(): keyfile.write_bytes(os.urandom(32))
key = keyfile.read_bytes()

ART = {p.stem: p.read_text() for p in (base / 'art').glob('*.svg')}
SUB = {'n': 'ₙ', 'x': 'ₓ', 'a': 'ₐ', 'l': 'ₗ', 's': 'ₛ', 'i': 'ᵢ', 'k': 'ₖ', 'r': 'ᵣ'}
DIG = str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')

def fix(s):
    """Векторы — жирным (стрелка над буквой на части устройств не рисуется), индексы — подстрочными знаками."""
    s = s.replace('⟂', '⊥')
    s = re.sub(r'_τ(\d)', lambda m: '_τ' + m.group(1).translate(DIG), s)
    s = re.sub(r'_(n|x|a|l|s|i|k|r)(\d?)(?![A-Za-z])', lambda m: SUB[m.group(1)] + m.group(2).translate(DIG), s)
    out, parts = [], s.split('**')
    for i, p in enumerate(parts):
        if i % 2:
            out.append('**' + p.replace('⃗', '') + '**')
        else:
            out.append(re.sub(r'(\S)⃗', r'**\1**', p).replace('****', ''))
    return ''.join(out)

TOPICS = mech_topics.T + elec_topics.T
BY = {t['id']: t for t in TOPICS}

def section(tid, prefix):
    lines = BY[tid]['lec'].split('\n')
    out, on = [], False
    for ln in lines:
        if ln.startswith('## '):
            if on: break
            if ln[3:].startswith(prefix): on = True
        if on: out.append(ln)
    if not out: raise SystemExit('нет раздела %s / %s' % (tid, prefix))
    return '\n'.join(out)

def expand(ans):
    return re.sub(r'\{S:([a-z0-9]+):([^}]+)\}', lambda m: section(m.group(1), m.group(2)), ans)

def arts(text):
    ids = re.findall(r'\[\[art ([A-Za-z0-9_-]+)', text)
    miss = [i for i in ids if i not in ART]
    if miss: raise SystemExit('нет схемы ' + ', '.join(miss))
    return {i: ART[i] for i in ids}

def ring(cx, cy, r, n, start=-math.pi / 2):
    return [{'x': round(cx + r * math.cos(start + 2 * math.pi * k / n)), 'y': round(cy + r * 0.82 * math.sin(start + 2 * math.pi * k / n))} for k in range(n)]

MECH_AT, ELEC_AT = {'x': 1000, 'y': 1350}, {'x': 2200, 'y': 1400}
pos = dict(zip([t['id'] for t in mech_topics.T], ring(MECH_AT['x'], MECH_AT['y'], 430, len(mech_topics.T))))
pos.update(zip([t['id'] for t in elec_topics.T], ring(ELEC_AT['x'], ELEC_AT['y'], 480, len(elec_topics.T))))

LINKS = {
 'p1vec': {'p1kin': 'Скорость и ускорение — векторы', 'p1rigid': 'Момент силы — векторное произведение r⃗ × F⃗'},
 'p1kin': {'p1rot': 'a_n = v²/R = ω²R связывает поступательное и вращательное движение', 'p1newt': 'Ускорение из кинематики входит во второй закон Ньютона'},
 'p1newt': {'p1mom': 'dp⃗/dt = F⃗ — импульсная форма второго закона', 'p1work': 'Теорема о кинетической энергии выводится из второго закона'},
 'p1rot': {'p1rigid': 'Угловое ускорение ε входит в уравнение Iε = M'},
 'p1rigid': {'p1angmom': 'L = Iω и dL/dt = M — то же уравнение динамики вращения'},
 'p1mom': {'p1angmom': 'Законы сохранения импульса и момента импульса доказываются одинаково'},
 'p1work': {'p2pot': 'Работа консервативной силы равна убыли потенциальной энергии — так же вводится потенциал'},
 'p2field': {'p2gauss': 'Теорема Гаусса — способ найти E⃗ для симметричных зарядов', 'p2pot': 'E⃗ = −grad φ', 'p2dipole': 'Поле диполя — суперпозиция полей двух зарядов'},
 'p2gauss': {'p2diel': 'Теорема Гаусса для D⃗ в диэлектриках', 'p2cond': 'Поле между обкладками находят по теореме Гаусса'},
 'p2pot': {'p2cond': 'C = q/U: ёмкость через разность потенциалов', 'p2energy': 'W = ½Σqᵢφᵢ — энергия через потенциалы', 'p2ohm': 'U = φ₁ − φ₂ в законе Ома'},
 'p2dipole': {'p2diel': 'Молекулы диэлектрика — диполи'},
 'p2cond': {'p2energy': 'Энергия конденсатора W = CU²/2'},
 'p2current': {'p2ohm': 'Закон Ома связывает ток с полем: j⃗ = σE⃗'},
}
# мосты к другим предметам (темы химии и математики уже есть на сайте)
BRIDGES = {
 'p1kin': {'m1limit': 'Скорость — предел: v = lim Δr/Δt при Δt → 0, это и есть производная'},
 'p1work': {'c1thdyn': 'Закон сохранения энергии в механике и первое начало термодинамики — одна идея: энергия не исчезает'},
 'p2field': {'c1atom': 'Электрон в атоме держит кулоновское поле ядра: E = kq/r²'},
 'p2dipole': {'c1polar': 'Полярная молекула — это диполь: её дипольный момент p = ql'},
 'p2pot': {'mx28kgauzo7xot': 'ЭДС и электродные потенциалы в ОВР — та же разность потенциалов φ₁ − φ₂'},
}
for k, v in BRIDGES.items(): LINKS.setdefault(k, {}).update(v)


t0 = 1796600000000
topics, content = [], {}
for slot, t in enumerate(TOPICS):
    items = {}
    items['main'] = {'kind': 'note', 'title': 'Главное', 'text': fix(t['main']), 'created': t0 + slot * 20 + 1}
    lec = {'kind': 'note', 'title': 'Конспект', 'text': fix(t['lec']), 'created': t0 + slot * 20 + 2}
    a = arts(t['lec'])
    if a: lec['art'] = a
    items['lec1'] = lec
    tasks = {'kind': 'note', 'title': 'Задачи с решениями', 'text': fix(t['tasks']), 'created': t0 + slot * 20 + 3}
    items['tasks'] = tasks
    for k, d in enumerate(t['defs']):
        items['d%02d' % k] = {'kind': 'def', 'term': fix(d[0]).replace('**', ''), 'text': fix(d[1]), 'sym': fix(d[2]), 'source': 'важное определение', 'learned': False, 'created': t0 + 5000000 + slot * 100 + k}
    links = {k: {'why': fix(v).replace('**', '')} for k, v in LINKS.get(t['id'], {}).items()}
    topics.append({'id': t['id'], 'section': 'phys', 'sem': 1, 'title': fix(t['title']).replace('**', ''), 'about': fix(t['about']).replace('**', ''), 'slot': slot + 1, 'pos': pos[t['id']], 'links': links, 'steps': {}, 'created': t0 + slot * 20})
    content[t['id']] = items

def colloq(xid, title, at, qs, c0):
    items = {}
    for i, (n, text, lvl, ts, ans) in enumerate(qs):
        for tid in ts:
            if tid not in BY: raise SystemExit('нет темы ' + tid)
        body = fix(expand(ans))
        qid = ('r%02d' if lvl == '45' else 'q%02d') % n
        q = {'kind': 'question', 'n': n, 'text': fix(text), 'lvl': lvl, 'topics': ts, 'cover': 'full', 'gap': '', 'answer': body, 'learned': False, 'created': c0 + i}
        a = arts(body)
        if a: q['art'] = a
        items[qid] = q
    topics.append({'id': xid, 'section': 'phys', 'sem': 1, 'kind': 'exam', 'etype': 'colloq', 'title': title, 'about': '', 'slot': 0, 'pos': at, 'links': {}, 'steps': {}, 'created': c0})
    content[xid] = items

colloq('p1colmech', 'Коллоквиум «Механика»', MECH_AT, questions.MECH, t0 + 9000000)
colloq('p1colelec', 'Коллоквиум «Электричество»', ELEC_AT, questions.ELEC, t0 + 9100000)

pack = {'app': 'moya-ucheba', 'version': 1, 'saved': '2026-12-02', 'topics': topics, 'content': content}
raw = json.dumps(pack, ensure_ascii=False).encode()
json.dump(pack, open(base / 'pack-preview.json', 'w'), ensure_ascii=False, indent=1)
leftover = [m for m in re.findall(r'.⃗', raw.decode())]
print('topics', len(topics), 'pack KB %.0f' % (len(raw) / 1e3), 'questions', sum(len(content[x]) for x in ('p1colmech', 'p1colelec')), 'arrows left', len(leftover))
if repo:
    aes = AESGCM(key); iv = os.urandom(12)
    (repo / 'imports').mkdir(exist_ok=True)
    (repo / 'imports/p1.bin').write_bytes(iv + aes.encrypt(iv, raw, None))
    print('LINK_KEY', base64.urlsafe_b64encode(key).decode().rstrip('='))
