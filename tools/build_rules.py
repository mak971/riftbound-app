#!/usr/bin/env python3
"""Construit la bibliothèque de règles hors connexion (data/rules/*.json).

Sources :
- Core Rules et Tournament Rules officielles (PDF de Riot, via le Rules Hub) ;
- errata, FAQ, notes de patch et liste des cartes bannies (articles officiels de Riot) ;
- rulings communautaires de riftboundfaq.com (via RiftHunt, licence CC BY-SA 4.0).

Usage : python3 tools/build_rules.py   (nécessite pdftotext et un accès réseau)
"""
import html, json, os, re, subprocess, tempfile, urllib.request

OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'rules')
UA = {'User-Agent': 'riftbound-app-rules-builder/1.0 (personal offline app)'}

PDFS = [
    ('core', 'Core Rules', '2026-10-09', 'https://cmsassets.rgpub.io/sanity/files/dsfx7636/news_live/5c7946f7c3b8c6e0faff85ab6dadc6d2e721ea94.pdf'),
    ('tournament', 'Tournament Rules', '2026-10-09', 'https://cmsassets.rgpub.io/sanity/files/dsfx7636/news_live/861752822d217edf37d9febaeaf77a7d924c1bb6.pdf'),
]
PR, LOL = 'https://playriftbound.com/en-us/news', 'https://riftbound.leagueoflegends.com/en-us/news/rules-and-releases'
ARTICLES = [
    ('faq-radiance', 'faq', 'Radiance Rules FAQ and Clarifications', f'{PR}/organizedplay/radiance-rules-faq-and-clarifications'),
    ('errata-radiance', 'errata', 'Radiance Errata', f'{PR}/announcements/radiance-errata-updates'),
    ('errata-vendetta', 'errata', 'Vendetta Errata', f'{PR}/announcements/vendetta-errata-updates'),
    ('errata-unleashed', 'errata', 'Unleashed Errata', f'{PR}/rules-and-releases/unleashed-errata-updates'),
    ('errata-spiritforged', 'errata', 'Spiritforged Errata', f'{LOL}/riftbound-spiritforged-errata/'),
    ('errata-origins', 'errata', 'Origins Errata', f'{LOL}/riftbound-origins-card-errata/'),
    ('patch-radiance', 'patch', 'Core Rules Patch Notes: Radiance', f'{PR}/announcements/core-rules-radiance-patch-notes-effective-october-16-2026'),
    ('patch-vendetta', 'patch', 'Core Rules Patch Notes: Vendetta', f'{PR}/announcements/core-rules-vendetta-patch-notes'),
    ('patch-unleashed', 'patch', 'Core Rules Patch Notes: Unleashed', f'{LOL}/riftbound-core-rules-unleashed-patch-notes/'),
    ('patch-spiritforged', 'patch', 'Core Rules Patch Notes: Spiritforged', f'{LOL}/riftbound-core-rules-spiritforged-patch-notes/'),
    ('patch-origins', 'patch', 'Core Rules Patch Notes: first update (Origins)', f'{LOL}/riftbound-core-rules-patch-notes/'),
    ('banlist', 'banlist', 'Ban list update (effective November 23, 2026)', f'{PR}/announcements/radiance-ban-list-updates-effective-november-23-2026'),
    ('legality', 'banlist', 'Rules Hub: format legality', 'https://playriftbound.com/en-us/rules-hub/'),
]
RULINGS = 'https://api.rifthunt.com/bulk/rulings'


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def parse_pdf(path):
    txt = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, check=True, text=True).stdout
    rx = re.compile(r'^\s{0,3}(\d{3}(?:\.\d+)*(?:\.[a-z](?:\.\d+)*)*)\.?\s+(.*)$')
    rules, cur = [], None
    for ln in txt.replace('\f', '\n').split('\n'):
        m = rx.match(ln)
        if m:
            cur = {'n': m.group(1), 't': m.group(2).strip()}
            rules.append(cur)
            continue
        s = ln.strip()
        if not s or cur is None or 'Last Updated' in s or re.fullmatch(r'\d{1,3}', s):
            continue
        cur['t'] += ('\n' if s.startswith(('Example', 'See rule')) else ' ') + s
    for r in rules:
        r['t'] = re.sub(r'[ \t]+', ' ', r['t']).strip()
    return rules


def article_text(raw):
    s = raw.decode('utf-8', 'replace')
    s = re.sub(r'<script.*?</script>|<style.*?</style>|<nav.*?</nav>|<footer.*?</footer>', '', s, flags=re.S)
    s = re.sub(r'<(br|/p|/div|/li|/h\d|/tr)[^>]*>', '\n', s)
    t = html.unescape(re.sub(r'<[^>]+>', '', s))
    t = re.sub(r'[\t\xa0]+', ' ', t)
    t = re.sub(r'\n (?=\S)', ' ', t)          # lignes coupées au milieu d'une phrase
    t = re.sub(r' +', ' ', t)
    t = re.sub(r'\n\s*\n+', '\n', t).strip()
    t = t.split('Related Articles')[0]
    m = re.search(r'(\d{4}-\d{2}-\d{2})T\d\d:', t)
    lines = [re.sub(r'^\w[\w ]*?\d{4}-\d{2}-\d{2}T[\d:.]+Z', '', l).strip() for l in t.split('\n')]
    lines = [l for l in lines if l]
    # On retire le titre répété et la ligne de date.
    while lines and (re.search(r'\d{4}-\d{2}-\d{2}T\d\d:', lines[0]) or (len(lines) > 1 and lines[0] == lines[1])):
        lines.pop(0)
    return (m.group(1) if m else ''), lines


def chunk(kind, lines):
    """Découpe un article en passages : une carte par erratum, une question par entrée de FAQ, sinon des paragraphes."""
    chunks, cur = [], None
    head = ''
    def flush():
        nonlocal cur
        if cur and cur['t'].strip():
            chunks.append(cur)
        cur = None
    for i, l in enumerate(lines):
        nxt = lines[i + 1] if i + 1 < len(lines) else ''
        starts_card = kind == 'errata' and nxt.startswith('[NEW TEXT]')
        starts_q = kind in ('faq', 'patch') and l.endswith('?') and len(l) > 25
        is_head = len(l) < 70 and not re.search(r'[.:?!”"]$', l) and not l.startswith('[') and not starts_card
        if starts_card or starts_q:
            flush(); cur = {'h': l, 't': l}; continue
        if is_head and kind != 'errata' and not (cur and cur['h'] == l):
            head = l
            if kind not in ('faq', 'banlist') or not cur:
                flush()
            if cur is None:
                cur = {'h': head, 't': l}
                continue
        if cur is None:
            cur = {'h': head, 't': ''}
        cur['t'] += ('\n' if cur['t'] else '') + l
        if len(cur['t']) > 1400 and kind == 'patch':
            flush()
    flush()
    return [{'h': c['h'], 't': c['t'].strip()} for c in chunks]


def strip_html(h):
    h = re.sub(r'<sup class="cite">(.*?)</sup>', lambda m: ' [' + re.sub(r'<[^>]+>', '', m.group(1)) + ']', h)
    h = re.sub(r'</p>\s*<p>', '\n', h)
    return re.sub(r'\s+\n', '\n', html.unescape(re.sub(r'<[^>]+>', '', h))).strip()


def main():
    os.makedirs(OUT, exist_ok=True)
    meta = {'built': '', 'documents': []}
    with tempfile.TemporaryDirectory() as tmp:
        for did, title, date, url in PDFS:
            p = os.path.join(tmp, did + '.pdf')
            open(p, 'wb').write(get(url))
            rules = parse_pdf(p)
            json.dump({'id': did, 'title': title, 'date': date, 'url': url, 'rules': rules},
                      open(os.path.join(OUT, did + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
            meta['documents'].append({'id': did, 'kind': 'rules', 'title': title, 'date': date, 'url': url, 'count': len(rules)})
            print(did, len(rules), 'règles')
    docs = []
    for did, kind, title, url in ARTICLES:
        date, lines = article_text(get(url))
        ch = chunk(kind, lines)
        docs.append({'id': did, 'kind': kind, 'title': title, 'date': date, 'url': url, 'chunks': ch})
        meta['documents'].append({'id': did, 'kind': kind, 'title': title, 'date': date, 'url': url, 'count': len(ch)})
        print(did, date, len(ch), 'passages')
    json.dump(docs, open(os.path.join(OUT, 'docs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    rj = json.loads(get(RULINGS))
    rulings = [{'card': c['card'], 'url': c['url'], 'rv': c.get('rulesVersion', ''),
                'items': [{'q': r['question'], 'a': strip_html(r['html'])} for r in c['rulings']]} for c in rj['cards']]
    json.dump({'source': 'riftboundfaq.com', 'license': rj.get('license'), 'licenseUrl': rj.get('licenseUrl'),
               'date': (rj.get('committedAt') or '')[:10], 'cards': rulings},
              open(os.path.join(OUT, 'rulings.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    meta['documents'].append({'id': 'rulings', 'kind': 'community', 'title': 'Community rulings (riftboundfaq.com, unofficial)',
                              'date': (rj.get('committedAt') or '')[:10], 'url': 'https://www.riftboundfaq.com/',
                              'count': sum(len(c['items']) for c in rulings), 'license': rj.get('license')})
    import datetime
    meta['built'] = datetime.date.today().isoformat()
    json.dump(meta, open(os.path.join(OUT, 'index.json'), 'w'), ensure_ascii=False, indent=1)
    print('rulings', meta['documents'][-1]['count'])


if __name__ == '__main__':
    main()
