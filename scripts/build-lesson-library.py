#!/usr/bin/env python3
"""Build the "Lesson Plans" library (Balvatika – Class 8) from the chapter HTML files.

Usage:
  python3 scripts/build-lesson-library.py <LESSON_PLANS_DIR> <LO_MASTER.json> <BOOKS.json>

  LESSON_PLANS_DIR  folder with Balvatika/, Class_1/ ... Class_8/ (one HTML per chapter,
                    each holding <section class="period-card" id="pN"> blocks)
  LO_MASTER.json    official LO list (class_name, subject_id, cg, cg_text, competency,
                    competency_text, lo_code, lo_text)
  BOOKS.json        {className: [{book, chapters: [[no, name], ...]}]} from the live site,
                    used for proper chapter names when a file has none

Writes lib/data/lesson-library/index.json and lib/data/lesson-library/ch/<id>.json.gz.
Every period's CG / Competency / LO cards are rewritten with the official text from the
LO master; periods whose codes are missing or unknown get the closest LO by text.
"""
import collections, gzip, hashlib, html, json, math, os, re, sys

SRC, MASTER, BOOKS = sys.argv[1:4]
OUT = os.path.join(os.path.dirname(__file__), '..', 'lib', 'data', 'lesson-library')

CLASSES = [
    ('Balvatika', 'ବାଲବାଟିକା', 'Balvatika'), ('Class_1', 'ପ୍ରଥମ ଶ୍ରେଣୀ', 'Class 1'), ('Class_2', 'ଦ୍ୱିତୀୟ ଶ୍ରେଣୀ', 'Class 2'),
    ('Class_3', 'ତୃତୀୟ ଶ୍ରେଣୀ', 'Class 3'), ('Class_4', 'ଚତୁର୍ଥ ଶ୍ରେଣୀ', 'Class 4'), ('Class_5', 'ପଞ୍ଚମ ଶ୍ରେଣୀ', 'Class 5'),
    ('Class_6', 'ଷଷ୍ଠ ଶ୍ରେଣୀ', 'Class 6'), ('Class_7', 'ସପ୍ତମ ଶ୍ରେଣୀ', 'Class 7'), ('Class_8', 'ଅଷ୍ଟମ ଶ୍ରେଣୀ', 'Class 8'),
]
# folder -> (display name, short tag, kind, master subject ids, live book name)
SUBJECTS = {
    'Language_Literacy': ('ଭାଷା ଓ ସାକ୍ଷରତା', 'Language', 'odia', ['OD'], None),
    'Math_Cognitive': ('ଗଣିତ (ବୌଦ୍ଧିକ ବିକାଶ)', 'Math', 'math', ['OTHER'], None),
    'Math_Ganita_Khela': ('ଗଣିତ ଖେଳ', 'Math', 'math', ['OTHER'], 'ଗଣିତ ଖେଳ'),
    'Odia_Jhulana': ('ଓଡ଼ିଆ (ଝୁଲଣା)', 'Odia', 'odia', ['OD'], 'ଝୁଲଣା-'),
    'Math_Majare_Majare_Ganita': ('ମଜାରେ ମଜାରେ ଗଣିତ', 'Math', 'math', ['OTHER'], 'ମଜାରେ ମଜାରେ ଗଣିତ'),
    'Art_Indradhanu': ('କଳା ଶିକ୍ଷା (ଇନ୍ଦ୍ରଧନୁ)', 'Art', 'art', ['AE'], 'ଇନ୍ଦ୍ରଧନୁ'),
    'EVS_Aama_Bichitra_Pruthibi': ('ଆମ ବିଚିତ୍ର ପୃଥିବୀ (ପରିବେଶ)', 'EVS', 'evs', ['EV'], 'ଆମ ବିଚିତ୍ର ପୃଥିବୀ'),
    'EVS_Aama_Bichitra_Bishwa': ('ଆମ ବିଚିତ୍ର ବିଶ୍ୱ (ପରିବେଶ)', 'EVS', 'evs', ['EV'], 'ଆମ ବିଚିତ୍ର ବିଶ୍'),
    'English_Pallavi': ('Pallavi (English)', 'English', 'english', ['E'], 'English (Pallavi)'),
    'English_Jasmine': ('Jasmine (English)', 'English', 'english', ['E'], 'Jasmine'),
    'Math_Ganita_Mela': ('ଗଣିତ ମେଳା', 'Math', 'math', ['MATH'], 'ଗଣିତ ମେଳା'),
    'Odia_Bhasa_Mahaka_1': ('ଭାଷା ମହକ (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ଭାଷା ମହକ'),
    'Odia_Bhasa_Mahaka_2': ('ଭାଷା ମହକ (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ଭାଷା ମହକ'),
    'Odia_Bhasa_Mahaka_3': ('ଭାଷା ମହକ (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ଭାଷାମହକ'),
    'PE_Khela_O_Joga': ('ଖେଳ ଓ ଯୋଗ', 'PE', 'pe', ['PE'], 'ଖେଳ ଓ ଯୋଗ'),
    'PE_Krida_O_Joga': ('କ୍ରୀଡ଼ା ଓ ଯୋଗ', 'PE', 'pe', ['PE'], 'କ୍ରୀଡ଼ା ଓ ଯୋଗ'),
    'Art_Nabarasa': ('କଳା ଶିକ୍ଷା (ନବରସ)', 'Art', 'art', ['AE'], 'ନବରସ'),
    'Art_Kalakunja': ('କଳା ଶିକ୍ଷା (କଳାକୁଞ୍ଜ)', 'Art', 'art', ['AE'], 'କଳାକୁଞ୍ଜ'),
    'Art_Kruti': ('କଳା ଶିକ୍ଷା (କୃତି)', 'Art', 'art', ['AE'], None),
    'Hindi_Kalika': ('हिंदी (कलिका)', 'Hindi', 'hindi', ['H'], None),
    'Math_Ganita_Prakasha': ('ଗଣିତ ପ୍ରକାଶ', 'Math', 'math', ['MATH'], 'ଗଣିତ (ଗଣିତ ପ୍ରକାଶ)'),
    'Math_Ganita_Prakasha_Part1': ('ଗଣିତ ପ୍ରକାଶ (ଭାଗ-୧)', 'Math', 'math', ['MATH'], 'ଗଣିତ (ଗଣିତ ପ୍ରକାଶ)'),
    'Math_Ganita_Prakasha_Part2': ('ଗଣିତ ପ୍ରକାଶ (ଭାଗ-୨)', 'Math', 'math', ['MATH'], None),
    'Odia_Sahitya_Sudha': ('ସାହିତ୍ୟ ସୁଧା (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ଓଡ଼ିଆ (ସାହିତ୍ୟ ସୁଧା)'),
    'Odia_Sahitya_Suman': ('ସାହିତ୍ୟ ସୁମନ (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ଓଡ଼ିଆ (ସାହିତ୍ୟ ସୁମନ)'),
    'Odia_Sahitya_Surabhi': ('ସାହିତ୍ୟ ସୁରଭି (ଓଡ଼ିଆ)', 'Odia', 'odia', ['OD'], 'ସାହିତ୍ୟ ସୁରଭି'),
    'PE_Khela_Sikshya': ('ଖେଳ ଶିକ୍ଷା', 'PE', 'pe', ['PE'], None),
    'Sanskrit_Kalika_1': ('संस्कृत कलिका', 'Sanskrit', 'sanskrit', ['S'], None),
    'Sanskrit_Kalika_2': ('संस्कृत कलिका', 'Sanskrit', 'sanskrit', ['S'], None),
    'Sanskrit_Kalika_3': ('संस्कृत कलिका', 'Sanskrit', 'sanskrit', ['S'], None),
    'Science_Jijnasa': ('ଜିଜ୍ଞାସା (ବିଜ୍ଞାନ)', 'Science', 'science', ['SC'], 'ଜିଜ୍ଞାସା (ବିଜ୍ଞାନ)'),
    'Social_Science_Samajika_Bijnana': ('ସାମାଜିକ ବିଜ୍ଞାନ', 'Social Science', 'social', ['SS'], None),
    'Vocational_Koushala_Bodha': ('କୌଶଳ ବୋଧ (ବୃତ୍ତିଗତ ଶିକ୍ଷା)', 'Vocational', 'vocational', ['VE'], None),
}
SKIP = {('Class_3', 'Odia'), ('Class_7', 'Math_Ganita_Prakasha')}  # duplicates of other folders
SUBJECT_ORDER = ['odia', 'english', 'math', 'evs', 'science', 'social', 'hindi', 'sanskrit', 'art', 'pe', 'vocational']
MONTHS = {'April': 'ଏପ୍ରିଲ୍', 'May': 'ମେ', 'June': 'ଜୁନ୍', 'July': 'ଜୁଲାଇ', 'August': 'ଅଗଷ୍ଟ', 'September': 'ସେପ୍ଟେମ୍ବର',
          'October': 'ଅକ୍ଟୋବର', 'November': 'ନଭେମ୍ବର', 'December': 'ଡିସେମ୍ବର', 'January': 'ଜାନୁଆରୀ', 'February': 'ଫେବୃଆରୀ', 'March': 'ମାର୍ଚ୍ଚ'}
OD_DIGITS = str.maketrans('0123456789', '୦୧୨୩୪୫୬୭୮୯')


def text(x):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x or ''))).strip()


def norm(code):
    c = html.unescape(code).upper().replace('–', '-').replace('—', '-')
    c = re.sub(r'AE\)T\)', 'AE(T)', c)
    return re.sub(r'[\s\-]', '', c)


# ---------- LO master ----------
master = json.load(open(MASTER, encoding='utf-8'))
LO = collections.defaultdict(dict)        # (class folder, subject id) -> {norm code: row}
for r in master:
    if not r.get('lo_code'):
        continue
    cn = r['class_name']
    key = 'Balvatika' if cn.startswith('Sishuvatika') else cn.replace('Class ', 'Class_')
    if cn.startswith('Sishuvatika') and cn != 'Sishuvatika 3' and norm(r['lo_code']) in LO[(key, r['subject_id'])]:
        continue
    LO[(key, r['subject_id'])].setdefault(norm(r['lo_code']), r)
    LO[(key, '*')].setdefault(norm(r['lo_code']), r)


def grams(s):
    s = re.sub(r'[\s\W\d_]+', ' ', s.lower())
    return collections.Counter(s[i:i + 3] for i in range(len(s) - 2))


GRAMS = {}


def best_lo(cls, sids, txt, prefix=None):
    """Closest official LO by text (character trigrams, cosine)."""
    q = grams(txt)
    qn = math.sqrt(sum(v * v for v in q.values())) or 1
    best, score = None, 0
    for sid in sids:
        for code, r in LO[(cls, sid)].items():
            if prefix and not code.startswith(prefix):
                continue
            g = GRAMS.get(id(r))
            if g is None:
                g = GRAMS[id(r)] = grams(r['lo_text'] + ' ' + r.get('competency_text', ''))
            gn = math.sqrt(sum(v * v for v in g.values())) or 1
            sc = sum(q[k] * g[k] for k in q if k in g) / (qn * gn)
            if sc > score:
                best, score = r, sc
    return best


def expand(code):
    """'M 1.1.1 – M 1.1.5' / 'SC 1.3.5–13' / 'E 11.1.1–6' -> list of codes."""
    code = html.unescape(code).strip()
    m = re.match(r'^([A-Za-z()\-]*)\s*(\d+)\.(\d+)\.(\d+)\s*[–\-]\s*(?:[A-Za-z()\-]*\s*)?(?:(\d+)\.(\d+)\.)?(\d+)$', code)
    if m:
        p, a, b, c, a2, b2, e = m.groups()
        if (a2 is None or (a2 == a and b2 == b)) and int(e) >= int(c) and int(e) - int(c) < 15:
            return [f'{p} {a}.{b}.{n}' for n in range(int(c), int(e) + 1)]
    return [code]


def resolve(cls, sids, raw, ctx):
    """Badge text -> official master rows (deduplicated, in order)."""
    rows, seen = [], set()
    parts = [x for x in re.split(r'\s*[·,;/]\s*', html.unescape(raw or '')) if x.strip() and x.strip() not in ('—', '-')]
    for part in parts:
        for c in expand(part):
            n = norm(c)
            r = None
            for sid in sids + ['*']:
                r = LO[(cls, sid)].get(n)
                if r:
                    break
            if not r and re.match(r'^\d+\.\d+\.\d+$', n):      # code without subject prefix
                cands = [(code, row) for sid in sids for code, row in LO[(cls, sid)].items()
                         if re.sub(r'^[A-Z()]+', '', code) == n]
                if len(cands) == 1:
                    r = cands[0][1]
                elif cands:
                    r = max(cands, key=lambda cr: sum((grams(ctx) & grams(cr[1]['lo_text'])).values()))[1]
            if r and norm(r['lo_code']) not in seen:
                seen.add(norm(r['lo_code']))
                rows.append(r)
    return rows


def card(kind, badge, title, items):
    li = ''.join(f'<li><b>{html.escape(c)}</b> {html.escape(t)}</li>' for c, t in items)
    return (f'<div class="align-card align-{kind}"><span class="code-badge bg-{kind}">{html.escape(badge)}</span>'
            f'<span class="align-title">{title}</span><ul class="lg-official">{li}</ul></div>')


def official_cards(cls, sids, seg):
    """Rewrite the CG / C / LO cards of one period from the LO master."""
    m = re.search(r'<span class="code-badge bg-lo">(.*?)</span>', seg, re.S)
    ctx = text(seg[:6000])
    rows = resolve(cls, sids, m.group(1) if m else '', ctx)
    how = 'code'
    if not rows:
        r = best_lo(cls, sids, ctx)
        rows = [r] if r else []
        how = 'text'
    if not rows:
        return seg, None
    cgs = list(dict.fromkeys((r['cg'], r['cg_text']) for r in rows if r.get('cg')))
    cs = list(dict.fromkeys((r['competency'], r['competency_text']) for r in rows if r.get('competency')))
    los = [(r['lo_code'], r['lo_text']) for r in rows]
    new = ''
    if cgs:
        new += card('cg', ' · '.join(c for c, _ in cgs), 'ପାଠ୍ୟକ୍ରମ ଲକ୍ଷ୍ୟ (CG)', cgs)
    if cs:
        new += card('c', ' · '.join(c for c, _ in cs), 'ଦକ୍ଷତା (Competency)', cs)
    new += card('lo', ' · '.join(c for c, _ in los), 'ଶିକ୍ଷଣ ଫଳାଫଳ (LO)', los)
    # replace the three generated cards (keep the developmental-goal card if present)
    pat = re.compile(r'<div class="align-card align-(?:cg|c|lo)">.*?</p>\s*</div>', re.S)
    first = pat.search(seg)
    if first:
        seg = seg[:first.start()] + '\x00' + seg[first.end():]
        seg = pat.sub('', seg).replace('\x00', new, 1)
    else:
        seg = seg.replace('<div class="tlm-box">', f'<div class="align-grid">{new}</div><div class="tlm-box">', 1)
    return seg, {'cg': [c for c, _ in cgs], 'c': [c for c, _ in cs], 'lo': [c for c, _ in los], 'by': how}


def sections(s):
    """Return (start, end) of each top-level <section ...> inside <main>."""
    out, depth, start = [], 0, None
    for m in re.finditer(r'<(/?)section\b[^>]*>', s):
        if m.group(1):
            depth -= 1
            if depth == 0:
                out.append((start, m.end()))
        else:
            if depth == 0:
                start = m.start()
            depth += 1
    return out


# ---------- chapter names from the live site ----------
books = json.load(open(BOOKS, encoding='utf-8'))


def live_name(cls_label, book_hint, num):
    if not book_hint or num is None:
        return None
    for b in books.get(cls_label, []):
        if b['book'] and b['book'].startswith(book_hint) or book_hint in (b['book'] or ''):
            for no, name in b['chapters']:
                if no == num and name:
                    return re.sub(r'\[cite:[^\]]*\]', '', name).strip()
    return None


# ---------- fuzzy match of romanised file names to live chapter names ----------
import difflib
_IND = {}
for off, ch in {0x15: 'k', 0x16: 'k', 0x17: 'g', 0x18: 'g', 0x19: 'n', 0x1A: 'c', 0x1B: 'c', 0x1C: 'j', 0x1D: 'j',
                0x1E: 'n', 0x1F: 't', 0x20: 't', 0x21: 'd', 0x22: 'd', 0x23: 'n', 0x24: 't', 0x25: 't', 0x26: 'd',
                0x27: 'd', 0x28: 'n', 0x2A: 'p', 0x2B: 'p', 0x2C: 'b', 0x2D: 'b', 0x2E: 'm', 0x2F: 'j', 0x30: 'r',
                0x32: 'l', 0x33: 'l', 0x35: 'b', 0x36: 's', 0x37: 's', 0x38: 's', 0x02: 'n', 0x0B: 'r', 0x43: 'r',
                0x5C: 'd', 0x5D: 'd', 0x5F: 'j', 0x71: 'b'}.items():
    _IND[0x0900 + off] = ch
    _IND[0x0B00 + off] = ch


def skel_indic(t):
    t = re.sub(r'\[cite:[^\]]*\]', '', t)
    t = re.sub(r'(ପାଠ|ଅଧ୍ୟାୟ|ଏକକ|ପ୍ରକଳ୍ପ|इकाई|पाठ|पाठः|प्रथमः|द्वितीयः|तृतीयः)', ' ', t)
    out = ''.join(_IND.get(ord(c), '') for c in t)
    return re.sub(r'(.)\1+', r'\1', out)


def skel_latin(t):
    t = t.lower().replace('x', 'ks').replace('q', 'k').replace('f', 'p').replace('z', 'j')
    t = re.sub(r'[^a-z]', '', t).replace('h', '')
    t = t.translate(str.maketrans('vwy', 'bbj'))
    t = re.sub(r'[aeiou]', '', t)
    return re.sub(r'(.)\1+', r'\1', t)


BOOK_KIND = {'hindi': 'हिन्दी|हिंदी|Hindi', 'sanskrit': 'संस्कृत|ସଂସ୍କୃତ', 'social': 'ସାମାଜିକ|ଭାରତ ଓ ଆମ',
             'art': 'କଳା|ଇନ୍ଦ୍ରଧନୁ', 'vocational': 'କୌଶଳ|ବୃତ୍ତି', 'pe': 'ଖେଳ|କ୍ରୀଡ଼ା|ଶାରୀରିକ', 'math': 'ଗଣିତ',
             'science': 'ଜିଜ୍ଞାସା', 'odia': 'ଓଡ଼ିଆ|ସାହିତ୍ୟ|ଭାଷା|ଝୁଲଣା', 'evs': 'ପରିବେଶ|ବିଚିତ୍ର'}
USED = collections.defaultdict(set)


def fuzzy_live(cls_label, roman, script, skind, num):
    a = skel_latin(roman)
    if len(a) < 3:
        return None
    best, score = None, 0
    for b in books.get(cls_label, []):
        if skind in BOOK_KIND and not re.search(BOOK_KIND[skind], b['book'] or ''):
            continue
        for no, name in b['chapters']:
            if name in USED[(cls_label, skind)]:
                continue
            if not name or (script == 'deva') != bool(re.search('[\u0900-\u097F]', name)):
                continue
            k = skel_indic(name)
            if not k:
                continue
            m = sum(x.size for x in difflib.SequenceMatcher(None, a, k, autojunk=False).get_matching_blocks())
            sc = m / max(len(a), 1) - 0.15 * max(0, len(k) - len(a) - 6) / max(len(k), 1) + (0.05 if no == num else 0)
            if sc > score:
                best, score = name, sc
    if best and score >= 0.85:
        USED[(cls_label, skind)].add(best)
        return re.sub(r'\[cite:[^\]]*\]', '', best).strip()
    return None


GENERIC = lambda t: (not t) or 'ପ୍ରସଙ୍ଗ / ଉପ-ପ୍ରସଙ୍ଗ' in t or re.match(r'^Lesson[ _]Plan', t)


def chapter_meta(fname, h1, title, cls_label, book_hint, skind):
    base = re.sub(r'_Lesson_Plans\.html$', '', fname)
    m = re.search(r'_(?:P\d_)?(?:Ch|Prakalpa)(\d+)_', base + '_')
    num = int(m.group(1)) if m else None
    kind = 'chapter'
    if re.search(r'_April_', base) or 'Sikhyana' in base:
        kind, label = 'prep', 'ଶିକ୍ଷଣ ପ୍ରସ୍ତୁତି (ଏପ୍ରିଲ୍)'
    elif re.search(r'_Rev\d+_(\w+)', base):
        mon = re.search(r'_Rev\d+_([A-Za-z]+)', base).group(1)
        kind, label = 'revision', f'ପୁନରାବୃତ୍ତି ({MONTHS.get(mon, mon)})'
    elif re.search(r'_Unit(\d+)_([A-Za-z]+)', base):
        u, mon = re.search(r'_Unit(\d+)_([A-Za-z]+)', base).groups()
        kind, label = 'unit', f'ୟୁନିଟ୍ {str(int(u)).translate(OD_DIGITS)} ({MONTHS.get(mon, mon)})'
    else:
        label = None
    name = h1 if not GENERIC(h1) else None
    last = title.split('|')[-1].strip()
    if not name and not GENERIC(last):
        name = last
    if kind == 'chapter':
        name = name or live_name(cls_label, book_hint, num)
    if not name:
        name = label
    tail = re.sub(r'^.*?_(?:Ch|Extra|Rev|Unit|Prakalpa)\d+_', '', base)
    if (not name or (re.search(r'[A-Za-z]{4,}', name) and not re.search(r'[\u0900-\u0B7F]', name))) and kind != 'unit':
        script = 'deva' if re.search(r'Hindi|Sanskrit', base) else 'odia'
        if not re.search(r'English', base):
            name = fuzzy_live(cls_label, tail, script, skind, num) or name
    if not name:   # last resort: readable file name
        name = re.sub(r'(?<=[a-z])(?=[A-Z0-9])', ' ', tail).replace('_', ' ')
    if 'Extra' in base:
        kind = 'extra'
    name = re.sub(r'^\s*(?:ः\s*:|/पाठ\s*:|/ପ୍ରକଳ୍ପ\s*:|\(Chapter\)\s*:)\s*', '', name)
    return name.strip(), num, kind


# ---------- build ----------
os.makedirs(os.path.join(OUT, 'ch'), exist_ok=True)
for f in os.listdir(os.path.join(OUT, 'ch')):
    os.remove(os.path.join(OUT, 'ch', f))
STYLE = None
index, stats = [], collections.Counter()
for cfolder, codia, clabel in CLASSES:
    cdir = os.path.join(SRC, cfolder)
    subjects = {}
    for sfolder in sorted(os.listdir(cdir)):
        if (cfolder, sfolder) in SKIP or not os.path.isdir(os.path.join(cdir, sfolder)):
            continue
        sname, stag, skind, sids, bhint = SUBJECTS[sfolder]
        chapters = []
        for fname in sorted(os.listdir(os.path.join(cdir, sfolder))):
            if not fname.endswith('.html'):
                continue
            s = open(os.path.join(cdir, sfolder, fname), encoding='utf-8').read()
            style = re.search(r'<style[^>]*>(.*?)</style>', s, re.S).group(1)
            STYLE = STYLE or style
            h1 = text((re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S) or [None, ''])[1] if re.search(r'<h1', s) else '')
            title = text(re.search(r'<title>(.*?)</title>', s, re.S).group(1))
            name, num, kind = chapter_meta(fname, h1, title, clabel, bhint, skind)
            secs = sections(s)
            intro, periods = [], []
            for a, b in secs:
                seg = s[a:b]
                pm = re.match(r'<section class="period-card" id="p(\d+)"', seg)
                if not pm:
                    intro.append(seg)
                    continue
                seg, codes = official_cards(cfolder, sids, seg)
                stats['periods'] += 1
                stats['by_' + (codes['by'] if codes else 'none')] += 1
                topic = text((re.search(r'<h3 class="diary-topic">(.*?)</h3>', seg, re.S) or [None, ''])[1]
                             if re.search(r'diary-topic', seg) else '')
                mins = re.search(r'<span class="time-pill">(.*?)</span>', seg)
                periods.append({'n': int(pm.group(1)), 'topic': topic, 'mins': text(mins.group(1)) if mins else '',
                                'lo': codes['lo'] if codes else [], 'html': seg})
            if not periods:
                continue
            cid = hashlib.sha1(f'{cfolder}/{sfolder}/{fname}'.encode()).hexdigest()[:12]
            doc = {'id': cid, 'class': clabel, 'subject': sname, 'title': name, 'intro': ''.join(intro),
                   'periods': periods}
            with gzip.open(os.path.join(OUT, 'ch', cid + '.json.gz'), 'wt', encoding='utf-8', compresslevel=9) as g:
                json.dump(doc, g, ensure_ascii=False, separators=(',', ':'))
            chapters.append({'id': cid, 'title': name, 'num': num, 'kind': kind, 'periods': len(periods),
                             'topics': [p['topic'] for p in periods]})
        if chapters:
            key = sname
            if key in subjects:   # same book split over folders (e.g. Math Part 1 / 2) stays separate
                key = sname + sfolder
            subjects[key] = {'id': hashlib.sha1(f'{cfolder}/{sfolder}'.encode()).hexdigest()[:10], 'name': sname,
                             'tag': stag, 'kind': skind, 'chapters': chapters}
    subs = sorted(subjects.values(), key=lambda x: (SUBJECT_ORDER.index(x['kind']), x['name']))
    index.append({'id': cfolder.lower().replace('_', '-'), 'name': codia, 'label': clabel, 'subjects': subs,
                  'chapters': sum(len(x['chapters']) for x in subs),
                  'periods': sum(c['periods'] for x in subs for c in x['chapters'])})

json.dump({'classes': index}, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False)
open(os.path.join(OUT, 'style.css'), 'w', encoding='utf-8').write(STYLE)
print(json.dumps(stats), 'chapters', sum(c['chapters'] for c in index))
for c in index:
    print(c['label'], c['chapters'], 'chapters', c['periods'], 'periods', [s['name'] for s in c['subjects']])
