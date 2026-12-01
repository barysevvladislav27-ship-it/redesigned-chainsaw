# Собирает расшифровки страниц в темы. Разрез — по строке-заголовку (или первой строке страницы).
import re, json, pathlib
base = pathlib.Path(__file__).resolve().parent
TOPICS = [
 ('m1func',  'Числовая прямая и числовые функции', 1, None),
 ('m1limit', 'Предел функции в точке. Односторонние пределы', 5, r'^## III\. Предел функции'),
 ('m1seq',   'Числовые последовательности. Число e', 11, r'^## § 3\.'),
 ('m1cont',  'Непрерывность функции в точке', 15, r'^## §4'),
 ('m1small', 'Бесконечно малые и бесконечно большие функции', 16, r'^## §5'),
 ('m1lims',  'Теоремы о пределах. Первый замечательный предел', 21, r'^## §7'),
 ('m1disc',  'Односторонняя непрерывность. Точки разрыва', 28, r'^## §8'),
 ('m1seg',   'Функции, непрерывные на отрезке: теоремы Коши и Вейерштрасса', 31, r'^## §9'),
]
pages = {}
doubts = {}
SKIP = {3, 8, 14, 18}
for n in range(1, 33):
    raw = '' if n in SKIP else (base / 'tr' / ('p%02d.md' % n)).read_text()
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
    p1, i1 = cuts[k + 1] if k + 1 < len(cuts) else (32, len(pages[32]))
    lines, used = [], []
    for p in range(p0, p1 + 1):
        a = i0 if p == p0 else 0
        b = i1 if p == p1 else len(pages[p])
        if p == p1 and k + 1 < len(cuts) and b == 0: break
        seg = pages[p][a:b]
        if seg and any(s.strip() for s in seg):
            lines += seg + ['']; used.append(p)
    text = '\n'.join(lines)
    text = re.sub(r'\[\[fig p(\d\d)-f(\d+)', lambda m: '[[fig m1-p%s-f%s' % (m.group(1), m.group(2)), text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip() + '\n'
    dates = re.findall(r'\*\*Дата: ([\d.]+)\*\*', text)
    figs = re.findall(r'\[\[fig (m1-p\d\d-f\d+)', text)
    out[tid] = {'title': title, 'pages': used, 'dates': dates, 'figs': figs, 'chars': len(text)}
    (base / 'topics' / (tid + '.md')).write_text(text)
    (base / 'topics' / (tid + '.doubts.txt')).write_text('\n\n'.join('стр. %d: %s' % (p, doubts[p]) for p in used))
json.dump(out, open(base / 'topics/index.json', 'w'), ensure_ascii=False, indent=1)
for tid, v in out.items(): print(tid, v['pages'][0], '-', v['pages'][-1], v['dates'], len(v['figs']), 'figs', v['chars'], 'chars')
allf = sorted(set(f for v in out.values() for f in v['figs']))
import os
files = sorted('m1-' + f[:-4] for f in os.listdir(base / 'figs') if f.endswith('.jpg'))
print('figs referenced', len(allf), 'files', len(files), 'missing files', sorted(set(allf) - set(files)), 'unreferenced', sorted(set(files) - set(allf)))
