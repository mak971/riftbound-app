"""Convertit l'export Riftcodex (liste de cartes) en data/cards.json compact pour l'appli.
Usage : python3 tools/build_data.py chemin/vers/export.json data/cards.json
"""
import html, json, re, sys

def paragraphs(rich, plain):
    if rich:
        parts = re.findall(r'<p>(.*?)</p>', rich, re.S) or [rich]
        out = []
        for p in parts:
            p = re.sub(r'<br\s*/?>', '\n', p)
            p = re.sub(r'<[^>]+>', '', p)
            p = html.unescape(p).strip()
            if p:
                out.append(p)
        return out
    return [html.unescape(plain)] if plain else []

def main(src, dst):
    cards = json.load(open(src, encoding='utf-8'))
    out = []
    for c in cards:
        cl, at, md, me = c['classification'], c['attributes'], c['metadata'], c['media']
        text = paragraphs(c['text'].get('rich'), c['text'].get('plain'))
        if text == ['[NO TEXT]']:
            text = []
        variant = 'signature' if md.get('signature') else 'overnumbered' if md.get('overnumbered') else 'alt' if md.get('alternate_art') else None
        out.append({
            'id': c['id'], 'rid': c['riftbound_id'], 'name': c['name'],
            'set': c['set']['set_id'], 'setName': c['set']['label'], 'num': c['collector_number'],
            'type': cl['type'], 'super': cl.get('supertype'), 'rarity': cl['rarity'],
            'domains': cl.get('domain') or [],
            'energy': at.get('energy'), 'might': at.get('might'), 'power': at.get('power'),
            'text': text, 'flavour': html.unescape(c['text']['flavour']) if c['text'].get('flavour') else None,
            'artist': me.get('artist'), 'img': me.get('image_url'), 'tags': c.get('tags') or [],
            'variant': variant, 'landscape': c.get('orientation') == 'landscape',
        })
    order = {'OGN': 0, 'OGS': 1, 'SFD': 2, 'UNL': 3, 'VEN': 4, 'PR': 5, 'OPP': 6, 'JDG': 7}
    out.sort(key=lambda x: (order.get(x['set'], 99), x['num'] or 0, x['variant'] or ''))
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'cartes écrites dans', dst)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
