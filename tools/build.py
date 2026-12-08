import re, json, glob, subprocess
from wordfreq import zipf_frequency as zf

CH_TITLES = {}
rows = []
for f in sorted(glob.glob('data/ch*.txt')):
    ch = int(re.search(r'ch(\d+)', f).group(1))
    for line in open(f, encoding='utf-8'):
        line = line.rstrip('\n')
        if line.startswith('# ') and ch not in CH_TITLES:
            CH_TITLES[ch] = line[2:].strip()
            continue
        if not line.strip() or line.startswith('#'):
            continue
        p = line.split('|')
        if len(p) < 9:
            p += [''] * (9 - len(p))
        pos, de, forms, en, my, ex, mn, fam, assoc = [x.strip() for x in p[:9]]
        # '+' = Ergänzung (not in the book), '*' = in the lesson's texts/exercises but not in its Lernwortschatz
        src = 'supp' if pos.startswith('+') else 'text' if pos.startswith('*') else 'book'
        rows.append(dict(ch=ch, pos=pos.lstrip('+*'), de=de, forms=forms, en=en, my=my, ex=ex,
                         mn=mn, fam=fam, assoc=assoc, src=src))

def lemma(de):
    s = re.sub(r'^(der/die|der|die|das)\s+', '', de)
    s = re.sub(r'\s*\(.*?\)', '', s)
    return s.replace('·', '').strip(' !?.…')

# dedupe: book entries win over supplement; same lemma+similar meaning collapses
seen = {}
out = []
for r in sorted(rows, key=lambda r: (('book', 'supp', 'text').index(r['src']), r['ch'])):
    k = lemma(r['de']).lower()
    if k in seen:
        prev = seen[k]
        if prev['en'][:5].lower() == r['en'][:5].lower() or r['src'] in ('supp', 'text'):
            continue
    seen.setdefault(k, r)
    out.append(r)
out.sort(key=lambda r: (r['ch'], rows.index(r)))

# ---------- grammar helpers ----------
def gender(de):
    m = re.match(r'^(der/die|der|die|das)\s', de)
    return m.group(1) if m else ''

def noun_rule(r):
    g, w = gender(r['de']), lemma(r['de'])
    rules = []
    if r['forms'] == 'Pl.':
        rules.append('အများကိန်းပုံစံသာ ရှိ (Pl. only) → article အမြဲ "die"')
    elif r['forms'] == 'Sg.':
        rules.append('အနည်းကိန်းသာ သုံး (Sg.) — plural မရှိ/မသုံး')
    sfx = [('ung', 'die', '-ung → အမြဲ die'), ('heit', 'die', '-heit → အမြဲ die'), ('keit', 'die', '-keit → အမြဲ die'),
           ('schaft', 'die', '-schaft → အမြဲ die'), ('ion', 'die', '-ion → die'), ('tät', 'die', '-tät → die'),
           ('ei', 'die', '-ei → die'), ('in', 'die', '-in (အမျိုးသမီး) → die, Pl. -innen'),
           ('chen', 'das', '-chen (အသေး) → အမြဲ das'), ('lein', 'das', '-lein → das'), ('um', 'das', '-um → das'),
           ('ment', 'das', '-ment → das'), ('ling', 'der', '-ling → der'), ('ismus', 'der', '-ismus → der'),
           ('ist', 'der', '-ist → der (n-Deklination)'), ('ent', 'der', '-ent (လူ) → der (n-Deklination)'),
           ('er', 'der', '-er (လူ/စက်) → များသောအားဖြင့် der'), ('e', 'die', '-e → အများစု die')]
    for s, gg, txt in sfx:
        if w.endswith(s) and g == gg:
            rules.append('Gender rule: ' + txt); break
    days = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']
    if w in days or w in ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember','Frühling','Sommer','Herbst','Winter']:
        rules.append('နေ့/လ/ရာသီ → အမြဲ der; "am Montag", "im Mai", "im Sommer"')
    if 'n-Deklination' in r['assoc'] or re.search(r'(Kollege|Kunde|Junge|Nachbar|Mensch|Herr|Student|Tourist|Patient|Polizist|Fotograf|Name|Buchstabe|Automat)$', w):
        rules.append('n-Deklination: Akk/Dat/Gen မှာ -(e)n ထပ် → den/dem ' + w + ('n' if w.endswith('e') or w in ('Herr', 'Nachbar') else 'en'))
    if '/' in g:
        rules.append('Adjektiv-Nomen: der Deutsche / ein Deutscher — adjective ending လို ပြောင်း')
    if w[:1].isupper():
        rules.append('Nomen တွေကို စာလုံးကြီးနဲ့ အမြဲ စရေး')
    return rules

STRONG_E_I = None
def conj(r):
    """Return Präsens table + Perfekt for verbs."""
    de = r['de']
    inf = re.sub(r'^\(sich\)\s*', '', de).split(' (')[0].strip()
    refl = de.startswith('(sich)')
    forms = r['forms']
    irregular = {
        'sein': ['bin','bist','ist','sind','seid','sind'],
        'haben': ['habe','hast','hat','haben','habt','haben'],
        'werden': ['werde','wirst','wird','werden','werdet','werden'],
        'wissen': ['weiß','weißt','weiß','wissen','wisst','wissen'],
        'können': ['kann','kannst','kann','können','könnt','können'],
        'müssen': ['muss','musst','muss','müssen','müsst','müssen'],
        'dürfen': ['darf','darfst','darf','dürfen','dürft','dürfen'],
        'wollen': ['will','willst','will','wollen','wollt','wollen'],
        'sollen': ['soll','sollst','soll','sollen','sollt','sollen'],
        'mögen': ['mag','magst','mag','mögen','mögt','mögen'],
        'möchten': ['möchte','möchtest','möchte','möchten','möchtet','möchten'],
        'tun': ['tue','tust','tut','tun','tut','tun'],
    }
    # Präteritum entries ("war (sein)", "hatte (haben)"): show the Präteritum table, not a fake Präsens
    PRET = {'war': ['war','warst','war','waren','wart','waren'], 'hatte': ['hatte','hattest','hatte','hatten','hattet','hatten']}
    if re.match(r'^(war|hatte) \(', de):
        pron = ['ich','du','er/sie/es','wir','ihr','sie/Sie']
        return dict(table=[[pron[i], f] for i, f in enumerate(PRET[inf])], perf='', pret='', sep=False, refl=False,
                    inf=re.search(r'\((\w+)\)', de).group(1), tense='Präteritum')
    if ' ' in inf.replace('·',''):
        return None
    prefix = ''
    base = inf
    if '·' in inf:
        prefix, base = inf.split('·', 1)
    if base in irregular:
        t = irregular[base]
    else:
        stem = base[:-2] if base.endswith('en') else base[:-1]
        er = forms.split(',')[0].strip()
        if prefix and er.endswith(' ' + prefix):
            er = er[: -len(prefix) - 1]
        er = er.split(' (')[0].strip()
        if not er or ' ' in er:
            er = stem + ('et' if re.search(r'(t|d|chn|ffn|gn|dm|tm)$', stem) else 't')
        # du-form derived from er-form (vowel change carries over)
        if er.endswith('et') and re.search(r'(t|d|chn|ffn|gn)$', stem):
            du = er[:-1] + 'st'
        elif stem.endswith('t') and er.endswith('t') and not er.endswith('et'):
            du = er + 'st'
        elif re.search(r'(s|ß|z|x)$', er[:-1]):
            du = er  # heißt, isst, sitzt
        else:
            du = er[:-1] + 'st'
        ich = stem + 'e'
        if base.endswith('ern') or base.endswith('eln'):
            stem = base[:-1]; ich = (base[:-3] + 'le') if base.endswith('eln') else base[:-1] + 'e'
            ihr = stem + 't'; wir = base
        else:
            wir = base
            ihr = stem + ('et' if re.search(r'(t|d|chn|ffn|gn)$', stem) else 't')
        t = [ich, du, er, wir, ihr, wir]
    pron = ['ich','du','er/sie/es','wir','ihr','sie/Sie']
    rp = ['mich','dich','sich','uns','euch','sich']
    table = []
    for i, f in enumerate(t):
        s = f
        if refl: s += ' ' + rp[i]
        if prefix: s += ' ' + prefix
        table.append([pron[i], s])
    perf = ''
    m = re.search(r'(hat|ist|hat/ist)\s+([^,;()]+)', forms)
    if m:
        perf = m.group(1) + ' ' + m.group(2).strip()
        if refl and ' sich ' not in ' ' + perf + ' ':
            perf = perf.replace(' ', ' sich ', 1)
    pret = ''
    m2 = re.search(r'\((war|hatte)\)', forms)
    if base == 'sein': pret = 'war'
    if base == 'haben': pret = 'hatte'
    return dict(table=table, perf=perf, pret=pret, sep=bool(prefix), refl=refl, inf=inf.replace('·',''))

def verb_rules(r, c):
    rules = []
    if not c: return rules
    if c.get('tense') == 'Präteritum':
        return ['Präteritum (past): ' + c['inf'] + ' ကို ပြောတဲ့အခါ Perfekt ထက် Präteritum ပိုသုံး (ich ' + c['table'][0][1] + ', du ' + c['table'][1][1] + ')',
                'ich နဲ့ er/sie/es ပုံစံ တူ (-t မပါ)']
    if c['sep']:
        p = r['de'].split('·')[0].replace('(sich) ','')
        rules.append(f'Trennbares Verb: prefix "{p}" က ဝါကျအဆုံးသွား → "{c["table"][0][1]} …" ; Perfekt မှာ ge က အလယ်ဝင် ({c["perf"]})')
    if c['perf'].startswith('ist'):
        rules.append('Perfekt with SEIN: နေရာရွှေ့ခြင်း/အခြေအနေပြောင်းခြင်း verb → ist + Partizip')
    elif c['perf'].startswith('hat'):
        rules.append('Perfekt with HABEN: hat + Partizip II (ဝါကျအဆုံး)')
    inf = c['inf']
    er = c['table'][2][1].split()[0]
    base = inf[len(inf) - len(c['table'][3][1].split()[0]):] if c['sep'] else inf
    wir = c['table'][3][1].split()[0]
    stem = wir[:-2] if wir.endswith('en') else wir[:-1]
    if inf not in ('sein', 'haben', 'werden', 'wissen', 'können', 'müssen', 'dürfen', 'wollen', 'sollen', 'mögen', 'möchten', 'tun') and er != stem + 't' and er != stem + 'et' and er != stem:
        if re.search('[äÄ]', er) and not re.search('[äÄ]', stem):
            rules.append('Stem vowel change (a→ä / au→äu): du & er/sie/es မှာသာ ပြောင်း')
        elif 'i' in er and er.replace('ie', 'e').replace('i', 'e') != er:
            rules.append('Stem vowel change (e→i / e→ie): du & er/sie/es မှာသာ ပြောင်း')
    if inf in ('können','müssen','dürfen','wollen','sollen','mögen','möchten'):
        rules.append('Modalverb: ich/er/sie/es ပုံစံ တူ (-t မပါ); main verb (Infinitiv) ကို ဝါကျအဆုံးထား')
    if inf.endswith('ieren'):
        rules.append('-ieren verb: Perfekt မှာ ge- မထည့် (hat ' + inf[:-2] + 't)')
    part = c['perf'].split()[-1] if c['perf'] else ''
    pm = re.match(r'^(be|ver|er|ent|zer|ge|emp|miss)', inf)
    # gehen/geben: "ge" is part of the stem, not a prefix (gegangen, gegeben)
    if pm and not c['sep'] and inf not in ('gehen', 'geben') and part and not (pm.group(1) != 'ge' and part.startswith('ge')):
        rules.append('Untrennbares Präfix (be-/ver-/er-/ent-…): prefix မခွဲ၊ Perfekt မှာ ge- မထည့်')
    # only when the er-form really takes -et (not werden → wird, halten → hält, laden → lädt, möchten → möchte)
    if re.search(r'(t|d)en$', inf) and not inf.endswith('ieren') and er.endswith('et'):
        rules.append('-ten/-den stem: du arbeitest, er arbeitet (-e- ထပ်ထည့်)')
    if 'Dativ' in r['assoc'] or 'Dat' in r['assoc']:
        rules.append('Dativ verb/structure: ' + r['assoc'])
    if c['refl']:
        rules.append('Reflexiv: sich ကို subject နဲ့ ကိုက်အောင် ပြောင်း (mich, dich, sich, uns, euch, sich)')
    return rules

PREP_RULES = {
    'aus':'Dativ preposition (aus, bei, mit, nach, seit, von, zu)','bei':'Dativ preposition','mit':'Dativ preposition','nach':'Dativ preposition','zu':'Dativ preposition — zum/zur',
    'von':'Dativ preposition','seit':'Dativ preposition',
    'für':'Akkusativ preposition (durch, für, gegen, ohne, um)','ohne':'Akkusativ preposition','gegen':'Akkusativ preposition','um':'Akkusativ preposition (um + Uhrzeit)','durch':'Akkusativ preposition',
    'in':'Wechselpräposition: wo? → Dativ / wohin? → Akkusativ','an':'Wechselpräposition: wo? → Dativ / wohin? → Akkusativ','auf':'Wechselpräposition','hinter':'Wechselpräposition','neben':'Wechselpräposition','über':'Wechselpräposition','unter':'Wechselpräposition','vor':'Wechselpräposition (+ Zeit: vor + Dativ)','zwischen':'Wechselpräposition',
    'am':'am = an + dem (Dativ): Tage/Tageszeiten','ab':'ab + Zeit/Ort (Dativ)','bis':'bis + Zeit; bis zum/zur (Dativ)','als':'als + Beruf (article မပါ)','pro':'pro + noun (article မပါ)',
}

def grammar(r, c):
    pos = r['pos']
    rules = []
    if pos == 'n': rules += noun_rule(r)
    if pos == 'v': rules += verb_rules(r, c)
    if pos == 'prep':
        rules.append(PREP_RULES.get(lemma(r['de']), r['forms']))
    if pos == 'adj':
        if r['forms']:
            rules.append('Komparativ/Superlativ: ' + r['forms'])
        else:
            rules.append('Adjektiv: verb (sein) နောက်မှာ ending မထည့် ("ist ' + lemma(r['de']) + '"); noun ရှေ့မှာ ending ထည့်')
    if pos == 'conj':
        w = lemma(r['de'])
        if w in ('weil','dass','wenn','ob'):
            rules.append('Nebensatz conjunction: verb ကို အဆုံးပို့')
        else:
            rules.append('Position-0 conjunction (und, aber, oder, denn, sondern): word order မပြောင်း')
    if pos == 'q':
        rules.append('W-Frage: W-word + verb (position 2) + subject …?')
    if pos == 'art':
        rules.append('Article word: gender/case အလိုက် ending ပြောင်း (-e, -en, -em, -er, -es)')
    if pos == 'num':
        rules.append('21–99: unit + und + tens (einundzwanzig); 1 → eins, ဒါပေမဲ့ einundzwanzig')
    return rules

# ---------- IPA via espeak ----------
import shutil
HAVE_ESPEAK = shutil.which('espeak-ng') is not None
words = [re.sub(r'\s*\(.*?\)|[!?.…]|^\(sich\)\s*', '', r['de']).replace('·', '').replace('/', ' ').strip() for r in out]
ipa_lines = []
B = 200
for i in (range(0, len(words), B) if HAVE_ESPEAK else []):
    chunk = words[i:i+B]
    res = subprocess.run(['espeak-ng', '-v', 'de', '-q', '--ipa'],
                         input='\n'.join(w + '.' for w in chunk), capture_output=True, text=True)
    # espeak output lines correspond to input clauses
    lines = [l.strip() for l in res.stdout.split('\n') if l.strip()]
    if len(lines) != len(chunk):
        lines = []
        for w in chunk:
            o = subprocess.run(['espeak-ng', '-v', 'de', '-q', '--ipa'], input=w, capture_output=True, text=True).stdout
            lines.append(' '.join(o.split()))
    ipa_lines += lines

def fix_ipa(s):
    s = re.sub(r'\((en|de|fr)\)', '', s).replace('_', ' ').replace('??', 'ʊɐ')
    s = s.replace('ɾ', 'ʁ').replace('ɜ', 'ɐ').replace('r', 'ʁ').replace('ɑ', 'a')  # newer espeak writes ɑ for German a
    s = re.sub(r'ʁ(?=\s|$)', 'ɐ', s)
    return '/' + s.strip() + '/'

# ---------- frequency ----------
def freq(r):
    w = lemma(r['de'])
    toks = [t for t in re.split(r"[\s/,\-]+", w) if t and t not in ('der','die','das','…')]
    if not toks: return 0
    if len(toks) == 1:
        return round(zf(toks[0], 'de'), 2)
    return round(max(zf(t, 'de') for t in toks) - 0.3 * (len(toks) - 1), 2)

EXEN = dict(l.rstrip('\n').split('\t', 1) for l in open('data/examples_en.tsv', encoding='utf-8'))
EXMY = dict(l.rstrip('\n').split('\t', 1) for l in open('data/examples_my.tsv', encoding='utf-8') if '\t' in l and not l.startswith('#'))
# stable ids: keep the id an entry had in the previous words.json (progress in localStorage is keyed by id)
import os
OLD = {}
OLD_IPA = {}  # used when espeak-ng is not installed: keep the IPA already in words.json
if os.path.exists('words.json'):
    for e in json.load(open('words.json', encoding='utf-8'))['words']:
        OLD[(e['ch'], e['de'])] = e['id']
        OLD_IPA.setdefault(e['de'], e.get('ipa', ''))
if os.path.exists('data/ipa_extra.tsv'):
    for l in open('data/ipa_extra.tsv', encoding='utf-8'):
        if l.strip() and not l.startswith('#'):
            k, v = l.rstrip('\n').split('\t', 1)
            if not OLD_IPA.get(k): OLD_IPA[k] = v
if not HAVE_ESPEAK:
    print('espeak-ng not found: keeping IPA from the existing words.json (new words get no IPA)')
next_id = max(OLD.values(), default=0) + 1
# fallback by headword, so an entry moved to another chapter keeps its id (and its progress)
from collections import Counter as _C
_dc = _C(d for (_, d) in OLD)
OLD_DE = {d: i for (c, d), i in OLD.items() if _dc[d] == 1}
# new headword -> old headword (spelling aligned with the Miteinander book)
RENAMED = {'Tschüs!': 'Tschüss!'}
used = set()
final = []
for i, r in enumerate(out):
    c = conj(r) if r['pos'] == 'v' else None
    oid = OLD.get((r['ch'], r['de']))
    if oid is None or oid in used:
        oid = OLD_DE.get(r['de'])
    if oid is None or oid in used:
        oid = OLD_DE.get(RENAMED.get(r['de'], ''))  # headword respelled to match the book: keep its id/progress
    if oid is None or oid in used:
        oid = next_id; next_id += 1
    used.add(oid)
    e = dict(id=oid, o=i + 1, ch=r['ch'], pos=r['pos'], de=r['de'], g=gender(r['de']), lemma=lemma(r['de']), forms=r['forms'],
             en=r['en'], my=r['my'], ex=r['ex'], exen=EXEN.get(r['ex'], ''), exmy=EXMY.get(r['ex'], ''), mn=r['mn'], fam=r['fam'], assoc=r['assoc'], src=r['src'],
             ipa=OLD_IPA.get(r['de']) or (fix_ipa(ipa_lines[i]) if i < len(ipa_lines) else ''), z=freq(r), gr=grammar(r, c))
    if c: e['conj'] = c
    final.append(e)

# seen: chapters whose texts/exercises use the word (data/book_tokens.json from tools/book_index.py)
if os.path.exists('data/book_tokens.json'):
    BT = {int(k): set(v) for k, v in json.load(open('data/book_tokens.json', encoding='utf-8')).items()}
    STOP = {'der', 'die', 'das', 'sich', 'etw', 'jdn', 'jdm', 'etwas', 'ein', 'eine', 'jemand', 'jemandem', 'jemanden'}
    fold = lambda t: t.lower().replace('ä', 'a').replace('ö', 'o').replace('ü', 'u').replace('ß', 'ss')
    for e in final:
        alts = []
        for alt in re.split(r'[/,]', e['lemma']):
            toks = [fold(t) for t in re.findall(r"[A-Za-zÄÖÜäöüß]+", alt) if t.lower() not in STOP and len(t) > 1]
            if toks: alts.append(toks)
        e['seen'] = [n for n, keys in sorted(BT.items()) if any(all(t in keys for t in a) for a in alts)]
        if e['src'] == 'text' and e['ch'] not in e['seen']:
            e['seen'] = sorted(e['seen'] + [e['ch']])  # picked from this lesson's pages by hand

# global frequency rank
for rank, e in enumerate(sorted(final, key=lambda e: -e['z']), 1):
    e['rank'] = rank

json.dump(dict(chapters=CH_TITLES, words=final), open('words.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print(len(rows), 'rows ->', len(final), 'entries;', Counter(e['src'] for e in final), Counter(e['pos'] for e in final))
