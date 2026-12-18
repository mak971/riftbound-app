#!/usr/bin/env python3
"""Instantané du méta du set en cours (données de tournoi BoundRift) pour l'appli : data/meta.json.

Par légende : taux de victoire, matchups, cartes incontournables (taux d'inclusion) et meilleures decklists de tournoi.
Source : API publique https://boundrift.com/api (sans clé, ~600 requêtes/min). Pas de CORS : l'appli ne peut pas
l'appeler directement, d'où cet instantané régénéré chaque semaine par .github/workflows/meta.yml.
Usage : python3 tools/build_meta.py
"""
import json, os, re, sys, time, urllib.error, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), '..')
API = 'https://boundrift.com/api'
UA = {'User-Agent': 'michui-rift-meta/1.0 (personal Riftbound app; github.com/mak971/riftbound-app)'}
TOP_DECKS = 8
STAPLES = 45


def get(path, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(f'{API}/{path}', headers=UA), timeout=40) as r:
                time.sleep(0.12)
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code == 429:
                time.sleep(int(e.headers.get('Retry-After', '10')))
                continue
            if i == tries - 1:
                raise
        except Exception:
            if i == tries - 1:
                raise
        time.sleep(2 * (i + 1))


def slugify(name):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', name.lower().replace("'", '-'))).strip('-')


def main():
    cards = json.load(open(os.path.join(ROOT, 'data', 'cards.json')))
    by_rid = {}
    for c in cards:
        if c['rid'] and (c['rid'] not in by_rid or not c.get('variant')):
            by_rid.setdefault(c['rid'], c)
            if not c.get('variant'):
                by_rid[c['rid']] = c
    def cid(rid):
        c = by_rid.get((rid or '').lower())
        return c['id'] if c else None

    scope = get('stats/scope')
    set_name = scope['name']
    legends = {}
    for c in cards:
        if c['type'] == 'Legend' and not c.get('variant'):
            base = re.sub(r'\s*\([^)]*\)\s*$', '', c['name']).replace(' - ', ', ')
            legends.setdefault(slugify(base), base)
    out = {'source': 'BoundRift', 'sourceUrl': 'https://boundrift.com', 'set': set_name,
           'start': scope.get('startDate', '')[:10], 'end': scope.get('endDate', '')[:10],
           'built': time.strftime('%Y-%m-%d'), 'legends': {}}
    for slug, name in sorted(legends.items()):
        st = get(f'stats/legends/{slug}/staples?set={set_name}')
        if not st or not st.get('totalDecks'):
            continue
        det = get(f'legends/{slug}/detail?set={set_name}') or {}
        top = get(f'stats/legends/{slug}/top-decks?set={set_name}&limit={TOP_DECKS}') or {}
        lists = []
        for d in (top.get('decks') or [])[:TOP_DECKS]:
            full = get(f"d/{d['slug']}")
            if not full:
                continue
            sec = {'champion': [], 'battlefields': [], 'main': {}, 'runes': {}, 'side': {}, 'unknown': []}
            for s in full.get('sections', []):
                t = s.get('type')
                for x in s.get('cards', []):
                    i, q = cid(x.get('cardId')), x.get('quantity', 1)
                    if not i:
                        sec['unknown'].append({'name': x.get('name'), 'n': q, 'section': {'battlefield': 'battlefields', 'rune': 'runes', 'rune_pool': 'runes', 'sideboard': 'side'}.get(t, t)})
                    elif t == 'champion':
                        sec['champion'].append(i)
                        if q > 1:
                            sec['main'][i] = sec['main'].get(i, 0) + q - 1
                    elif t == 'battlefield':
                        sec['battlefields'] += [i] * q
                    elif t in ('rune', 'rune_pool', 'runes'):
                        sec['runes'][i] = sec['runes'].get(i, 0) + q
                    elif t in ('sideboard', 'side'):
                        sec['side'][i] = sec['side'].get(i, 0) + q
                    elif t == 'main':
                        sec['main'][i] = sec['main'].get(i, 0) + q
            lists.append({'slug': d['slug'], 'author': d.get('author'), 'placement': d.get('placement'), 'event': d.get('eventName'),
                          'date': d.get('eventDate'), 'size': d.get('eventSize'), 'region': d.get('region'),
                          'legendId': cid(d.get('legendCardId')), **sec})
        ov = det.get('overall') or {}
        out['legends'][slug] = {
            'name': st.get('legendName') or name, 'decks': st['totalDecks'],
            'winRate': ov.get('winRate'), 'games': ov.get('total'), 'pilots': ov.get('pilotCount'), 'events': ov.get('eventCount'),
            'matchups': [{'opp': m['opponent'], 'wr': m['winRate'], 'n': m['total']} for m in det.get('matchups', []) if not m.get('mirror')],
            'staples': [{'id': cid(x['cardId']), 'rid': x['cardId'], 'pct': x['playRatePct'], 'avg': x['avgCopies']} for x in st['cards'][:STAPLES]],
            'top': lists,
        }
        print(f"{slug}: {st['totalDecks']} decks, {len(lists)} listes", file=sys.stderr)
    json.dump(out, open(os.path.join(ROOT, 'data', 'meta.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"{len(out['legends'])} légendes, set {set_name}", file=sys.stderr)


if __name__ == '__main__':
    main()
