# Собирает расшифровки страниц (pNN.md) в темы второго пакета по матанализу (листы 106–144).
# Запуск: python3 assemble.py <папка с tr/ и figs/>  → <папка>/topics/<id>.md, index.json
import re, json, pathlib, sys
L = pathlib.Path(sys.argv[1])
# лист тетради для каждой страницы PDF (0 — копия, пропускаем)
SHEET = {**{n: 105 + n for n in range(1, 21)}, 21: 127, 22: 128, 23: 130, 24: 0, 25: 131, 26: 132, 27: 133, 28: 134, 29: 135,
         30: 136, 31: 137, 32: 139, 33: 140, 34: 141, 36: '141′', 35: 142, 37: '142′', 38: 143, 39: 144}
ORDER = [n for n in range(1, 35)] + [36, 35, 37, 38, 39]   # подробности к примерам — сразу после самих примеров
TOPICS = [
 ('m2deriv', 'Производная и дифференциал. Геометрический и механический смысл', 1, None),
 ('m2chain', 'Производная сложной и обратной функции. Высшие порядки', 9, r'^## III\. Производная сложной'),
 ('m2param', 'Дифференцирование функций, заданных параметрически', 13, r'^## § 3\.'),
 ('m2mean',  'Теоремы о средних значениях: Ферма, Ролль, Лагранж, Коши', 14, r'^## § 4\.'),
 ('m2lhop',  'Правило Лопиталя', 19, r'^## Правило Лопиталя'),
 ('m2extr',  'Постоянство и монотонность функции. Локальные экстремумы', 21, r'^## § 5\.'),
 ('m2conv',  'Выпуклость и точки перегиба графика', 28, r'^### IV\.'),
 ('m2asym',  'Асимптоты. Полное исследование функции', 32, r'^### V\.'),
]
pages, doubts = {}, {}
for n in ORDER:
    raw = (L / 'tr' / ('p%02d.md' % n)).read_text()
    parts = re.split(r'\n?---\n(?=Сомнения:)', raw, maxsplit=1)
    body = parts[0].rstrip('\n')
    pages[n] = body.split('\n') if body.strip() else []
    doubts[n] = re.sub(r'\nСхемы:.*', '', parts[1], flags=re.S).strip() if len(parts) > 1 else ''
cuts = []
for tid, title, pg, rx in TOPICS:
    if rx is None: cuts.append((ORDER.index(pg), 0)); continue
    cuts.append((ORDER.index(pg), next(i for i, l in enumerate(pages[pg]) if re.search(rx, l))))
red = lambda s: s.replace('{red}', '').replace('{/red}', '')
out = {}
for k, (tid, title, pg, rx) in enumerate(TOPICS):
    o0, i0 = cuts[k]
    o1, i1 = cuts[k + 1] if k + 1 < len(cuts) else (len(ORDER) - 1, len(pages[ORDER[-1]]))
    lines, used = [], []
    for o in range(o0, o1 + 1):
        n = ORDER[o]
        a = i0 if o == o0 else 0
        b = i1 if o == o1 else len(pages[n])
        seg = pages[n][a:b]
        if seg and any(s.strip() for s in seg):
            lines += seg + ['']; used.append(n)
    text = red('\n'.join(lines))
    text = re.sub(r'\[\[fig p(\d\d)-f(\d+)', lambda m: '[[fig m2-p%s-f%s' % (m.group(1), m.group(2)), text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip() + '\n'
    sheets = [SHEET[n] for n in used if SHEET[n]]
    figs = re.findall(r'\[\[fig (m2-p\d\d-f\d+)', text)
    out[tid] = {'title': title, 'pages': used, 'sheets': [str(s) for s in sheets], 'figs': figs, 'chars': len(text)}
    (L / 'topics').mkdir(exist_ok=True)
    (L / 'topics' / (tid + '.md')).write_text(text)
    (L / 'topics' / (tid + '.doubts.txt')).write_text('\n\n'.join('лист %s: %s' % (SHEET[n], doubts[n]) for n in used if doubts[n] and doubts[n] != 'нет'))
json.dump(out, open(L / 'topics/index.json', 'w'), ensure_ascii=False, indent=1)
for tid, v in out.items(): print(tid, v['sheets'][0], '-', v['sheets'][-1], len(v['figs']), 'figs', v['chars'], 'chars')
