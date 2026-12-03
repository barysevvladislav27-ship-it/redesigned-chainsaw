#!/bin/sh
# версия для GitHub Pages: тот же сайт, записи в Supabase
cd "$(dirname "$0")" && sh build.sh && python3 - <<'PY'
import pathlib
src = pathlib.Path('dist/moya-ucheba.html').read_text()
head, rest = src.split('<style>', 1)
head = '\n'.join(l for l in head.splitlines() if l.startswith(('<title>', '<link')))
# шрифты берём из папки fonts/ рядом с сайтом, а не с Google: так они грузятся и через VPN
head = '\n'.join('<link rel="stylesheet" href="fonts/fonts.css">' if 'fonts.googleapis.com' in l else l for l in head.splitlines())
cut = rest.index('<script>')
body, script = '<style>' + rest[:cut], rest[cut:]
page = ('<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
        '<meta name="robots" content="noindex">\n<meta name="theme-color" content="#FF8A0A">\n<meta name="color-scheme" content="only light">\n<meta name="darkreader-lock">\n'
        + head + '\n<style>:root{color-scheme:only light;padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>\n'
        '</head>\n<body>\n' + body + '<script src="config.js"></script>\n<script src="cloud.js"></script>\n' + script + '</body>\n</html>\n')
import re
def strip(text):
    # убираем комментарии, стоящие отдельными строками или в конце строки после кода
    text = re.sub(r'(?m)^[ \t]*/\*[\s\S]*?\*/[ \t]*\n', '', text)
    text = re.sub(r'(?m)^[ \t]*<!--[\s\S]*?-->[ \t]*\n', '', text)
    text = re.sub(r'(?m)^[ \t]*//[^\n]*\n', '', text)
    text = re.sub(r'(?m)([;,{}\)])[ \t]+/\*[^\n]*?\*/[ \t]*$', r'\1', text)
    return text
page = strip(page)
out = pathlib.Path('dist-github'); out.mkdir(exist_ok=True)
(out / 'index.html').write_text(page)
for name in ('config.js', 'cloud.js', 'setup.sql', 'README.md'):
    f = pathlib.Path('github') / name
    if f.exists(): (out / name).write_text(strip(f.read_text()) if name.endswith('.js') else f.read_text())
PY
