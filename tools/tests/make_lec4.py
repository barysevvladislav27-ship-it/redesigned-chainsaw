# Проверочный пакет m2 для pack_test_m2 и layout_test, когда расшифровок тетради нет.
# Страницы PDF (листы 106–144) становятся картинками тем, определения и связи берутся из math2/content.py.
# Запуск: python3 make_lec4.py <файл.pdf> <рабочая папка>  (в ней появятся lec4/ и check/srv3/imports/m2.bin, figs/m2-*.bin)
# Ключ создаётся во временной копии math2 и пишется в lec4/build.log. В репозиторий ничего не кладётся.
import json, pathlib, re, shutil, subprocess, sys, tempfile
pdf, work = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]).resolve()
math2 = pathlib.Path(__file__).resolve().parent.parent / 'lectures/math2'
tmp = pathlib.Path(tempfile.mkdtemp())
shutil.copytree(math2, tmp / 'math2', ignore=shutil.ignore_patterns('key.bin'))
(tmp / 'pages').mkdir()
subprocess.run(['pdftoppm', '-r', '90', '-jpeg', '-jpegopt', 'quality=80', str(pdf), str(tmp / 'pages/p')], check=True)
src = (math2 / 'assemble.py').read_text()
ns = {}
exec(src[src.index('SHEET ='):src.index('pages, doubts')], {'re': re}, ns)
SHEET, ORDER, TOPICS = ns['SHEET'], ns['ORDER'], ns['TOPICS']
L = work / 'lec4'
(L / 'figs').mkdir(parents=True, exist_ok=True); (L / 'topics').mkdir(exist_ok=True)
bypage = {int(re.search(r'-(\d+)\.jpg$', p.name).group(1)): p for p in (tmp / 'pages').glob('p-*.jpg')}
starts = [ORDER.index(t[2]) for t in TOPICS]
out = {}
for k, (tid, title, pg, rx) in enumerate(TOPICS):
    used = [n for n in ORDER[starts[k]:starts[k + 1] if k + 1 < len(starts) else len(ORDER)] if SHEET[n]]
    lines, figs = ['Проверочная копия для тестов: страницы тетради картинками.', ''], []
    for n in used:
        shutil.copy(bypage[n], L / 'figs' / ('p%02d-f1.jpg' % n))
        lines.append('[[fig m2-p%02d-f1 | Лист %s]]' % (n, SHEET[n])); figs.append('m2-p%02d-f1' % n)
    (L / 'topics' / (tid + '.md')).write_text('\n'.join(lines) + '\n')
    out[tid] = {'title': title, 'pages': used, 'sheets': [str(SHEET[n]) for n in used], 'figs': figs, 'chars': 0}
json.dump(out, open(L / 'topics/index.json', 'w'), ensure_ascii=False, indent=1)
log = subprocess.run([sys.executable, str(tmp / 'math2/build_import.py'), str(L), str(work / 'check/srv3')], check=True, capture_output=True, text=True).stdout
(L / 'build.log').write_text(log)
shutil.rmtree(tmp)
print(log.splitlines()[0])
