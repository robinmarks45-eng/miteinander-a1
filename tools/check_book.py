"""Compare the app data with the Miteinander Lernwortschatz.
Usage: put the chapter PDFs as chNN.pdf (00..16) in a folder, run `pdftotext -layout` on them, then
  python3 tools/check_book.py FOLDER
Prints book headwords not matched in words.json, chapter mismatches, entries marked Ergänzung that the book lists.
A1.2 PDFs are scans (OCR), so expect noise: check every hit by hand."""
import os, sys
os.chdir(sys.argv[1] if len(sys.argv) > 1 else ".")
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "words.json")
# --- extract LERNWORTSCHATZ pages ---
import re
for n in range(0, 17):
    if not os.path.exists(f'ch{n:02d}.txt'): continue
    t = open(f'ch{n:02d}.txt').read().split('\f')
    idx = [i for i, p in enumerate(t) if 'LERNWORTSCHAT' in p.upper() and i >= (20 if n == 0 else 15)]
    open(f'lws{n:02d}.txt', 'w').write('\n\f\n'.join(t[i] for i in idx))
import glob,json,collections
NUMW={'vier':4,'funf':5,'fünf':5,'sechs':6,'sieben':7,'acht':8,'neun':9,'zehn':10,'elf':11,'zwolf':12,'zwötf':12,'zwotf':12,'zwölf':12,'dreizehn':13,'vierzehn':14,'funfzehn':15,'fünfzehn':15,'sechzehn':16,'siebzehn':17,'achtzehn':18,'neunzehn':19,'zwanzig':20,'einundzwanzig':21,'zweiundzwanzig':22}
NAMES1={'Maria':1,'Ahmet':2,'Zofia':3,'Samir':4,'Luna':5,'Pekka':6,'Hoa':7,'Amadou':8}
NAMES2={'Ahmet':9,'Zofia':10,'Samir':11,'Maria':12,'Luna':13,'Amadou':14,'Hoa':15,'Pekka':16}
pages={}
for f in sorted(glob.glob('lws*.txt')):
    vol=1 if int(f[3:5])<=8 else 2
    for p in open(f).read().split('\f'):
        m=re.findall(r'zweihundert(\w+)',p)
        if not m: continue
        w=m[-1].lower()
        if w not in NUMW: print('??',f,w); continue
        pg=(vol,200+NUMW[w])
        if pg not in pages or len(p)>len(pages[pg]): pages[pg]=p
print(sorted(pages))
out=[]; ch=0
for pg in sorted(pages):
    if pg[0]==2 and ch<9: ch=9
    names=NAMES1 if pg[0]==1 else NAMES2
    for line in pages[pg].split('\n'):
        s=line.rstrip()
        m=re.search(r'Lektion\s+(\d{1,2})\b',s)
        if m and int(m.group(1))>=ch: ch=int(m.group(1)); continue
        m=re.match(r'^\s*(?:\d{1,2}\s+)?(\w+)\s*[-–]\s*\S',s)
        if m and m.group(1) in names and names[m.group(1)]>=ch and len(s.strip())<60: ch=names[m.group(1)]; continue
        if re.match(r'^\s*\d{1,2}\s*$',s): continue
        if 'LERNWORTSCHATZ' in s.upper() or 'Telegram' in s or re.search(r'zweihundert',s): continue
        segs=re.split(r'\s{3,}',s.strip())
        if not segs or not segs[0]: continue
        while segs and re.match(r'^(?:\d{1,2}|[A-E][\dlI]|S|Tipp)$',segs[0]): segs=segs[1:]
        if not segs: continue
        left=segs[0]
        left=re.sub(r'^(?:[A-E][\dlI]\s+|\d{1,2}\s+|S\s+)','',left)
        left=re.sub(r'^(?:©[a-z]\s*|[•®·*]\s*)','',left).strip()
        if not left or re.match(r'^\d+$',left): continue
        ex=segs[1] if len(segs)>1 else ''
        out.append((ch,pg[1],left,ex))
json.dump(out,open('lws_items.json','w'),ensure_ascii=False)
print(collections.Counter(c for c,*_ in out))
import json,re,difflib,collections
items=json.load(open('lws_items.json'))
W=json.load(open(APP))['words']
def fold(s):
    s=s.lower().replace('ä','a').replace('ö','o').replace('ü','u').replace('ß','ss')
    return s
def key(s):
    s=s.strip()
    s=re.sub(r'^(dos|das|der|die|den)(?=[A-ZÄÖÜ])',r'\1 ',s)
    s=re.sub(r'^dos\s','das ',s)
    s=re.sub(r'\(.*?\)|\(.*$','',s)
    s=re.sub(r'→.*','',s)
    s=re.sub(r',.*$','',s)
    s=re.sub(r'^(der/ ?• ?die|der/die|der|die|das)\s+','',s)
    s=s.replace('·','').replace(';','').replace('|','').replace('•','')
    s=re.sub(r'[!?.…:]+$','',s).strip()
    return fold(s)
apps=[]
for w in W:
    for part in re.split(r'\s*/\s*',w['lemma']):
        apps.append((key(part),w))
    apps.append((key(w['lemma']),w))
    apps.append((key(w['de']),w))
akeys=collections.defaultdict(list)
for k,w in apps: akeys[k].append(w)
AK=list(akeys)
matched=set(); missing=[]; chdiff=[]; supp=[]
for ch,pg,left,ex in items:
    k=key(left)
    if len(k)<2 or left.startswith('(') or re.match(r'^[a-z\-]',left) and ' ' in left and len(left.split())>3: continue
    if k in akeys: ws=akeys[k]; r=1
    else:
        m=difflib.get_close_matches(k,AK,1,0.84)
        if not m: missing.append((ch,pg,left,ex)); continue
        ws=akeys[m[0]]; r=0.9
    for w in ws: matched.add(w['id'])
    if not any(w['ch']==ch for w in ws):
        chdiff.append((ch,left,[(w['ch'],w['de'],w['src']) for w in ws]))
    elif all(w['src']=='supp' for w in ws if w['ch']==ch):
        supp.append((ch,left,[(w['ch'],w['de'],w['src']) for w in ws]))
json.dump(dict(missing=missing,chdiff=chdiff,supp=supp,unmatched=[(w['ch'],w['de']) for w in W if w['src']=='book' and w['id'] not in matched]),open('cmp.json','w'),ensure_ascii=False,indent=0)
print(len(missing),len(chdiff),len(supp),sum(1 for w in W if w['src']=='book' and w['id'] not in matched))
d=json.load(open('cmp.json'))
for k in ('missing','chdiff','supp','unmatched'):
    print('==',k); [print(x) for x in d[k]]
