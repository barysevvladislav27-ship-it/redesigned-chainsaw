# Собирает расшифровки страниц в темы. Разрез — по строке-заголовку (или первой строке страницы).
import re, json, pathlib
base = pathlib.Path(__file__).resolve().parent
TOPICS = [  # id, название, стр., начало (регэксп строки) или None = с начала страницы
 ('c1atom',   'Строение атома: волновая теория и квантовые числа', 1, None),
 ('c1period', 'Периодические свойства атомов', 6, r'^## Периодические'),
 ('c1bond',   'Химическая связь. Ковалентная связь и метод ВС', 7, r'^## Химическая связь'),
 ('c1hybr',   'Гибридизация атомных орбиталей', 11, r'^## Гибридизация'),
 ('c1mo',     'Метод молекулярных орбиталей', 14, r'^## Метод молекулярных'),
 ('c1polar',  'Магнитные свойства и полярность молекул', 17, r'^## Магнитные свойства'),
 ('c1inter',  'Межмолекулярные взаимодействия, водородная и галогенная связь', 18, r'^## Межмолекулярные'),
 ('c1thchem', 'Термохимия. Закон Гесса', 21, r'^## Элементарные основы'),
 ('c1thdyn',  'Химическая термодинамика: энтальпия, энтропия, энергия Гиббса', 23, r'^## Химическая термодинамика изучает'),
 ('c1kin',    'Химическая кинетика и катализ', 28, r'^## ! Химическая кинетика'),
 ('c1equil',  'Химическое равновесие', 31, r'^## Химическое равновесие'),
 ('c1sol',    'Растворы. Электролитическая диссоциация', 32, r'^\*\*Дата: 19\.10\.26'),
 ('c1weak',   'Равновесия в растворах слабых электролитов', 36, r'^\*\*Дата: 21\.10\.26'),
 ('c1ph',     'Ионное произведение воды, pH. Теории кислот и оснований', 38, r'^\*\*Дата: 26\.10\.26'),
 ('c1ionr',   'Ионные реакции. Произведение растворимости', 42, r'^## Ионные реакции'),
 ('c1hydr',   'Гидролиз солей. Буферные растворы', 45, r'^## Гидролиз солей'),
 ('c1compl',  'Комплексные соединения', 49, r'^## Комплексные соединения'),
 ('mx28kgauzo7xot', 'ОВР', 57, r'^Определение возможности протекания ОВР'),
]
pages = {}
doubts = {}
for n in range(1, 60):
    raw = (base / 'tr' / ('p%02d.md' % n)).read_text()
    parts = re.split(r'\n---\n(?=Сомнения:)', raw, maxsplit=1)
    pages[n] = parts[0].rstrip('\n').split('\n')
    doubts[n] = parts[1].strip() if len(parts) > 1 else ''
# точки разреза: (стр., индекс строки)
cuts = []
for tid, title, pg, rx in TOPICS:
    if rx is None: cuts.append((pg, 0)); continue
    idx = next(i for i, l in enumerate(pages[pg]) if re.search(rx, l))
    cuts.append((pg, idx))
out = {}
for k, (tid, title, pg, rx) in enumerate(TOPICS):
    p0, i0 = cuts[k]
    p1, i1 = cuts[k + 1] if k + 1 < len(cuts) else (59, len(pages[59]))
    lines, used = [], []
    for p in range(p0, p1 + 1):
        a = i0 if p == p0 else 0
        b = i1 if p == p1 else len(pages[p])
        if p == p1 and k + 1 < len(cuts) and b == 0: break
        seg = pages[p][a:b]
        if seg and any(s.strip() for s in seg):
            lines += seg + ['']; used.append(p)
    text = '\n'.join(lines)
    text = re.sub(r'\[\[fig p(\d\d)-f(\d+)', lambda m: '[[fig l1-p%s-f%s' % (m.group(1), m.group(2)), text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip() + '\n'
    dates = re.findall(r'\*\*Дата: ([\d.]+)\*\*', text)
    figs = re.findall(r'\[\[fig (l1-p\d\d-f\d+)', text)
    out[tid] = {'title': title, 'pages': used, 'dates': dates, 'figs': figs, 'chars': len(text)}
    (base / 'topics' / (tid + '.md')).write_text(text)
    (base / 'topics' / (tid + '.doubts.txt')).write_text('\n\n'.join('стр. %d: %s' % (p, doubts[p]) for p in used))
json.dump(out, open(base / 'topics/index.json', 'w'), ensure_ascii=False, indent=1)
for tid, v in out.items(): print(tid, v['pages'][0], '-', v['pages'][-1], v['dates'], len(v['figs']), 'figs', v['chars'], 'chars')
allf = sorted(set(f for v in out.values() for f in v['figs']))
import os
files = sorted('l1-' + f[:-4] for f in os.listdir(base / 'figs') if f.endswith('.jpg'))
print('figs referenced', len(allf), 'files', len(files), 'missing files', sorted(set(allf) - set(files)), 'unreferenced', sorted(set(files) - set(allf)))
