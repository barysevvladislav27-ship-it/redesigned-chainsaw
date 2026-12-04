# Химия c2: электрохимия (лекции 23.11–02.12.26)

Источник — фото тетради `lovepdf_4.pdf` (51 страница), присланное 04.12.26.

- `topics.py` — расшифровка страниц 21–29 (гальванический элемент, Нернст), 38–43 (электролиз), 43–46 (ХИТ) и дополнение к комплексам (стр. 8, 21).
- `build_c2.py` — режет схемы со страниц, шифрует их в `figs/c2-*.bin` и готовит записи для базы (`docs.json`). Темы записаны в базу напрямую: `c2galv`, `c2elz`, `c2hit`, в `c1compl` добавлен пункт `lec2`, в экзамене по химии вопросы 37, 38, 40 ссылаются на новые темы.
- Ключ шифрования лежит в базе в записи темы (`content/c2galv` → `items.lec1.figkey`, base64). Локальный `key.bin` не коммитится.

## На будущее: водород и химия s-элементов

`drafts/hydrogen.bin` — страницы 46–51 той же тетради (водород: строение, сравнение со щелочными металлами и галогенами, получение, свойства, дейтерий и тритий) и черновые заметки. Зашифровано тем же ключом (AES-GCM, первые 12 байт — IV), внутри tar-архив: `page-46.jpg` … `page-51.jpg`, `notes.md`.

Достать:

```python
import base64, io, tarfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
key = base64.b64decode('<figkey из content/c2galv>')
b = open('drafts/hydrogen.bin', 'rb').read()
tarfile.open(fileobj=io.BytesIO(AESGCM(key).decrypt(b[:12], b[12:], None))).extractall('hydrogen')
```
