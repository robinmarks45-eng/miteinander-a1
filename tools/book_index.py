"""Index which words occur on each chapter's pages of the Miteinander book.

Usage: python3 tools/book_index.py BOOKDIR
  BOOKDIR holds ch00.txt … ch16.txt made with `pdftotext -layout chNN.pdf` from the chapter PDFs
  (the PDFs themselves are not in the repo).
Writes data/book_tokens.json: {chapter: [folded word forms and lemmas]} — a word list only, no book text.
build.py uses it to fill `seen` (the chapters whose texts/exercises use a word).
Needs: pip install wordfreq simplemma
Lernwortschatz pages are left out, so `seen` means "used in the lesson itself".
A1.2 (L9–16) PDFs are OCR scans: lost umlauts / ß read as B or R are repaired against the wordfreq list.
"""
import re, sys, json, collections
import simplemma
from wordfreq import zipf_frequency as zf, iter_wordlist

def fold(s): return s.lower().replace('ä', 'a').replace('ö', 'o').replace('ü', 'u').replace('ß', 'ss')

B = sys.argv[1].rstrip('/') + '/'
REAL = {}
for i, w in enumerate(iter_wordlist('de')):
    if i > 120000: break
    if re.fullmatch(r"[a-zäöüß-]+", w): REAL.setdefault(fold(w), w)
FIX = {'dos': 'das', 'lch': 'ich', '1st': 'ist', 'van': 'von', 'urn': 'um', 'fur': 'für', 'uber': 'über', 'mochte': 'möchte',
       'konnen': 'können', 'horen': 'hören', 'erganzen': 'ergänzen', 'worter': 'wörter', 'gem': 'gern'}
out = {}
for n in range(17):
    pages = open(f'{B}ch{n:02d}.txt', encoding='utf-8').read().split('\f')
    keep = [p for i, p in enumerate(pages) if not ('LERNWORTSCHAT' in p.upper() and i >= 15) and not (n == 0 and i < 12)]
    txt = '\n'.join(keep).replace('\xad', '').replace('-\n', '')
    keys = set()
    for t in re.findall(r"[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*", txt):
        lo = t.lower()
        if n >= 9:
            lo = FIX.get(lo, lo)
            if zf(lo, 'de') < 1.5:
                for v in (re.sub(r'(?<=[a-zäöü])R(?=[a-z])', 'ß', t).lower(), re.sub(r'(?<=[a-zäöü])B(?=[a-z])', 'ß', t).lower(), lo):
                    r = REAL.get(fold(v))
                    if r and zf(r, 'de') >= 1.5: lo = r; break
        keys.add(fold(lo))
        keys.add(fold(simplemma.lemmatize(lo.capitalize() if t[0].isupper() else lo, lang='de')))
        if '-' in lo: keys.update(fold(x) for x in lo.split('-') if x)
    out[n] = sorted(k for k in keys if len(k) > 1)
json.dump(out, open('data/book_tokens.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print({n: len(v) for n, v in out.items()})
