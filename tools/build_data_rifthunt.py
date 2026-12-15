"""Construit data/cards.json depuis l'export RiftHunt (https://api.rifthunt.com/bulk/cards, données Riot).
Les identifiants déjà utilisés par l'appli (collection, decks) sont conservés : une carte déjà connue garde son id,
une nouvelle carte prend un id dérivé de son numéro Riftbound. Les anciennes cartes absentes de la source sont gardées.
Usage : python3 tools/build_data_rifthunt.py export_rifthunt.json data/cards.json
"""
import html, json, re, sys

def paragraphs(rich, plain):
    if rich:
        out = []
        for p in re.findall(r'<p>(.*?)</p>', rich, re.S) or [rich]:
            p = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', '\n', p))).strip()
            if p:
                out.append(p)
        return out
    return [html.unescape(plain)] if plain else []

def key(name):
    return re.sub(r'\s+', ' ', re.sub(r'\s*[-,–]\s*', ' - ', name.lower())).strip()

def base(name):
    return key(re.sub(r'\s*\([^)]*\)\s*$', '', name))

def display_name(x):
    # « Irelia, Fervent » -> « Irelia - Fervent » quand la partie avant la virgule est le champion (même style que le reste de l'appli).
    head, sep, rest = x['name'].partition(', ')
    return f'{head} - {rest}' if sep and head in (x.get('tags') or []) else x['name']

def variant_of(x):
    if x.get('sig') or x.get('variant') == 'signature': return 'signature'
    if x.get('over') or x.get('variant') == 'overnumbered': return 'overnumbered'
    if x.get('alt') or x.get('variant') in ('alternate', 'showcase'): return 'alt'
    return None

def used_twice(_):
    return ()

def main(src, dst):
    new = json.load(open(src, encoding='utf-8'))['cards']
    old = json.load(open(dst, encoding='utf-8'))
    by_key = {(o['rid'], key(o['name'])): o for o in old}
    by_rid = {}
    for o in old:
        by_rid.setdefault(o['rid'], []).append(o['id'])
    used, out, kept = set(), [], 0
    for x in new:
        rid = x['riftboundId']
        prev = by_key.get((rid, key(x['name'])))
        cid = prev['id'] if prev else None
        if not cid and len(by_rid.get(rid, [])) == 1:
            cid = by_rid[rid][0]
            prev = next(o for o in old if o['id'] == cid)
        if cid in used or not cid:
            cid = rid if rid not in used else f"{rid}~{x['printing_id'][:8]}"
        else:
            kept += 1
        used.add(cid)
        text = paragraphs(x.get('rich'), x.get('text'))
        if text == ['[NO TEXT]']:
            text = []
        out.append({
            'id': cid, 'rid': rid, 'name': prev['name'] if prev and cid not in used_twice(cid) else display_name(x), 'set': x['set'], 'setName': x['setName'], 'num': x['num'],
            'type': x['type'], 'super': x.get('supertype'), 'rarity': x['rarity'], 'domains': x.get('domains') or [],
            'energy': x.get('energy'), 'might': x.get('might'), 'power': x.get('power'), 'text': text,
            'flavour': html.unescape(x['flavour']) if x.get('flavour') else None, 'artist': x.get('artist'),
            'img': x.get('imgUrl'), 'tags': x.get('tags') or [], 'variant': variant_of(x), 'landscape': x.get('orientation') == 'landscape',
        })
    # Anciennes cartes sans équivalent exact : on les redirige vers la nouvelle carte de même numéro (alias),
    # l'appli convertit alors la collection et les decks au démarrage. Sans équivalent du tout, on garde l'ancienne carte.
    by_rid_new = {}
    for c in out:
        by_rid_new.setdefault(c['rid'], []).append(c)
    aliases, orphans = {}, []
    for o in old:
        if o['id'] in used:
            continue
        cands = by_rid_new.get(o['rid'], [])
        match = next((c for c in cands if key(c['name']) == key(o['name'])), None) \
            or next((c for c in cands if base(c['name']) == base(o['name'])), None) \
            or (cands[0] if len(cands) == 1 else None)
        if match:
            aliases[o['id']] = match['id']
        else:
            orphans.append(o)
    out += orphans
    json.dump(aliases, open(dst.replace('cards.json', 'aliases.json'), 'w'), separators=(',', ':'))
    print(len(aliases), 'alias')
    order = {'OGN': 0, 'OGS': 1, 'SFD': 2, 'UNL': 3, 'VEN': 4, 'RAD': 5}
    out.sort(key=lambda c: (order.get(c['set'], 50), c['set'], c['num'] or 0, c['variant'] or ''))
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} cartes ({kept} ids conservés, {len(orphans)} anciennes cartes gardées) -> {dst}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
