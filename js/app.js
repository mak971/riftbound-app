/* Michui Rift — appli mobile hors connexion (PWA, sans framework). */
'use strict';

// ---------- Constantes ----------
const DOMAINS = ['Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order', 'Colorless'];
const DOMAIN_FR = { Fury: 'Fureur', Calm: 'Calme', Mind: 'Esprit', Body: 'Corps', Chaos: 'Chaos', Order: 'Ordre', Colorless: 'Incolore' };
const TYPES = ['Legend', 'Unit', 'Spell', 'Gear', 'Battlefield', 'Rune'];
const TYPE_FR = { Legend: 'Légende', Unit: 'Unité', Spell: 'Sort', Gear: 'Équipement', Battlefield: 'Champ de bataille', Rune: 'Rune' };
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Showcase', 'Promo'];
const RARITY_FR = { Common: 'Commune', Uncommon: 'Peu commune', Rare: 'Rare', Epic: 'Épique', Showcase: 'Showcase', Promo: 'Promo' };
const VARIANT_FR = { alt: 'Art alternatif', overnumbered: 'Hors numérotation', signature: 'Signature' };
const COSTS = ['0', '1', '2', '3', '4', '5', '6', '7+'];
const ACCENTS = ['#D9A441', '#7FB4E8', '#E0533D', '#9B5BD1', '#5FBF8A'];
const FIELDS = {
  image: 'Image de la carte', stats: 'Énergie, Might et Power', domain: 'Domaine', rarity: 'Rareté',
  text: 'Texte de règles', reminder: 'Texte de rappel (entre parenthèses)', flavour: 'Texte d\'ambiance',
  set: 'Set et numéro', artist: 'Artiste', tags: 'Tags', owned: 'Compteur de collection', variants: 'Autres versions de la carte',
};
const DEFAULT_SETTINGS = {
  accent: ACCENTS[0], showVariants: false, rowText: true,
  fields: { image: true, stats: true, domain: true, rarity: true, text: true, reminder: true, flavour: true, set: true, artist: false, tags: false, owned: true, variants: true },
};
const DATA_CACHE = 'rb-data';
const IMG_CACHE = 'rb-img-v1';

// ---------- Stockage local ----------
const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage plein */ } },
};
const saved = store.get('rb.settings', {});
const settings = { ...DEFAULT_SETTINGS, ...saved, fields: { ...DEFAULT_SETTINGS.fields, ...(saved.fields || {}) } };
const owned = store.get('rb.owned', {});
const filters = Object.assign({ q: '', sets: [], domains: [], types: [], costs: [], rarities: [], ownedOnly: false, sort: 'set' }, store.get('rb.filters', {}));

function saveSettings() { store.set('rb.settings', settings); applyAccent(); }
function saveFilters() { store.set('rb.filters', filters); }
function applyAccent() { document.documentElement.style.setProperty('--accent', settings.accent); }

// ---------- Outils ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const domColor = (d) => `var(--${(d || 'colorless').toLowerCase()})`;
// Le CDN de Riot sait redimensionner les images ; les autres sources sont utilisées telles quelles.
const sized = (u, w, q) => !u ? '' : u.includes('cmsassets.rgpub.io') ? `${u}${u.includes('?') ? '&' : '?'}w=${w}&fm=webp&q=${q}` : u;
const thumbUrl = (c) => sized(c.img, 160, 75);
const largeUrl = (c) => sized(c.img, 744, 85);
// Si le CDN refuse les paramètres de redimensionnement, on retombe sur l'image d'origine.
// Hors connexion, la grande image peut manquer : on essaie ensuite l'original puis la miniature déjà téléchargée.
window.rbImgFallback = (img) => {
  const alts = (img.dataset.alts || '').split(' ').filter(Boolean);
  const next = alts.shift();
  img.dataset.alts = alts.join(' ');
  if (next) img.src = next; else img.remove();
};
const imgTag = (src, alts, alt, lazy = true) => src ? `<img src="${esc(src)}" data-alts="${esc([].concat(alts).filter(Boolean).join(' '))}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ''} decoding="async" onerror="rbImgFallback(this)">` : '';
const costBucket = (c) => c.energy == null ? null : c.energy >= 7 ? '7+' : String(c.energy);
const icon = (name) => ({
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  scale: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/></svg>',
  filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
}[name]);

// Texte de règles : symboles, mots-clés et texte de rappel.
function renderRules(paragraph) {
  let h = esc(paragraph);
  if (!settings.fields.reminder) h = h.replace(/\s*\([^()]*\)/g, '');
  else h = h.replace(/\(([^()]*)\)/g, '<span class="reminder">($1)</span>');
  h = h.replace(/\[&gt;\]/g, '<span class="kw">▸</span>');
  h = h.replace(/\[([^\]]+)\]/g, '<span class="kw">$1</span>');
  h = h.replace(/:rb_energy_(\d+):/g, '<span class="sym energy" aria-label="$1 énergie">$1</span>');
  h = h.replace(/:rb_might:/g, '<span class="sym might" aria-label="Might">M</span>');
  h = h.replace(/:rb_exhaust:/g, '<span class="sym exhaust" aria-label="Épuiser">↷</span>');
  h = h.replace(/:rb_rune_rainbow:/g, '<span class="sym rune" style="background:var(--colorless)" aria-label="Rune au choix">✦</span>');
  h = h.replace(/:rb_rune_([a-z]+):/g, (_, d) => {
    const D = d[0].toUpperCase() + d.slice(1);
    return `<span class="sym rune" style="background:${domColor(D)}" aria-label="Rune ${esc(DOMAIN_FR[D] || D)}">${esc((DOMAIN_FR[D] || D)[0])}</span>`;
  });
  return h;
}
const plainRules = (c) => c.text.join(' ').replace(/:rb_energy_(\d+):/g, '$1').replace(/:rb_might:/g, 'M').replace(/:rb_[a-z_]+:/g, '').replace(/\s*\([^()]*\)/g, '').replace(/\[>\]/g, '').replace(/[[\]]/g, '');

// ---------- Données ----------
let CARDS = [];
let BY_ID = new Map();
let SETS = [];

async function loadCards() {
  let data = null;
  try {
    const cache = await caches.open(DATA_CACHE);
    const hit = await cache.match('cards.json');
    if (hit) data = await hit.json();
  } catch { /* Cache API indisponible */ }
  // Les données livrées avec l'appli remplacent une ancienne mise à jour locale si elles sont plus complètes.
  try { const shipped = await (await fetch('data/cards.json')).json(); if (!data || shipped.length >= data.length) data = shipped; }
  catch (e) { if (!data) throw e; }
  indexCards(data);
}

// Quand la source des cartes change, certaines cartes changent d'identifiant : on convertit la collection et les decks.
async function migrateIds() {
  let aliases = {};
  try { aliases = await (await fetch('data/aliases.json')).json(); } catch { return; }
  const map = (id) => (BY_ID.has(id) ? id : aliases[id] && BY_ID.has(aliases[id]) ? aliases[id] : id);
  let changed = false;
  for (const id of Object.keys(owned)) {
    const to = map(id);
    if (to !== id) { owned[to] = (owned[to] || 0) + owned[id]; delete owned[id]; changed = true; }
  }
  if (changed) store.set('rb.owned', owned);
  const ds = store.get('rb.decks', []);
  let dChanged = false;
  const remapBag = (bag) => { const out = {}; for (const [id, n] of Object.entries(bag || {})) { const to = map(id); if (to !== id) dChanged = true; out[to] = (out[to] || 0) + n; } return out; };
  for (const d of ds) {
    for (const k of ['legendId', 'championId']) { if (d[k] && map(d[k]) !== d[k]) { d[k] = map(d[k]); dChanged = true; } }
    d.battlefields = (d.battlefields || []).map((id) => { const to = map(id); if (to !== id) dChanged = true; return to; });
    d.main = remapBag(d.main); d.side = remapBag(d.side);
  }
  if (dChanged) { store.set('rb.decks', ds); decks = ds; }
}

function indexCards(data) {
  CARDS = data;
  BY_ID = new Map(CARDS.map((c) => [c.id, c]));
  const seen = new Map();
  for (const c of CARDS) {
    c._search = norm([c.name, TYPE_FR[c.type], c.type, c.super, ...c.domains, ...c.domains.map((d) => DOMAIN_FR[d]), ...c.tags, plainRules(c), c.setName, c.set, c.artist, c.rid].join(' '));
    c._base = c.name.replace(/\s*\((Signature|Alternate Art|Overnumbered|\d+)\)\s*$/i, '').trim();
    if (!seen.has(c.set)) seen.set(c.set, c.setName);
  }
  SETS = [...seen.entries()].map(([id, name]) => ({ id, name }));
}

function filtered() {
  const words = norm(filters.q).split(/\s+/).filter(Boolean);
  const out = CARDS.filter((c) => {
    if (!settings.showVariants && c.variant) return false;
    if (filters.sets.length && !filters.sets.includes(c.set)) return false;
    if (filters.domains.length && !c.domains.some((d) => filters.domains.includes(d))) return false;
    if (filters.types.length && !filters.types.includes(c.type)) return false;
    if (filters.costs.length && !filters.costs.includes(costBucket(c))) return false;
    if (filters.rarities.length && !filters.rarities.includes(c.rarity)) return false;
    if (filters.ownedOnly && !owned[c.id]) return false;
    return words.every((w) => c._search.includes(w));
  });
  if (filters.sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name));
  else if (filters.sort === 'cost') out.sort((a, b) => (a.energy ?? 99) - (b.energy ?? 99) || a.name.localeCompare(b.name));
  return out;
}

// ---------- Vue liste ----------
const listEl = document.createElement('section');
const otherEl = document.createElement('section');
let results = [];
let shown = 0;
let filtersOpen = false;
let listScroll = 0;
const PAGE = 50;

function activeFilterCount() {
  return filters.sets.length + filters.domains.length + filters.types.length + filters.costs.length + filters.rarities.length + (filters.ownedOnly ? 1 : 0);
}

function buildList() {
  listEl.innerHTML = `
    <div class="top">
      <div class="title-row">
        <h1>Cartes</h1>
        <span class="count" id="count"></span>
        <a class="icon-btn" href="#/arbitre" aria-label="Arbitre IA">${icon('scale')}</a>
        <a class="icon-btn" href="#/reglages" aria-label="Réglages">${icon('gear')}</a>
      </div>
      <label class="search">
        ${icon('search')}
        <input id="q" type="search" placeholder="Nom, texte, mot-clé…" aria-label="Rechercher une carte" autocomplete="off" enterkeyhint="search">
        <button class="clear" id="clear" type="button" aria-label="Effacer la recherche">×</button>
      </label>
      <div class="chips" id="quick"></div>
    </div>
    <div class="filters" id="filters" hidden></div>
    <div class="list" id="list" aria-live="polite"></div>
    <div class="more" id="more"></div>`;
  const q = $('#q', listEl);
  q.value = filters.q;
  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { filters.q = q.value; saveFilters(); refreshList(); }, 120); });
  $('#clear', listEl).addEventListener('click', () => { q.value = ''; filters.q = ''; saveFilters(); refreshList(); q.focus(); });
  new IntersectionObserver((e) => { if (e[0].isIntersecting && listEl.isConnected && !listEl.hidden) renderMore(); }, { rootMargin: '600px' }).observe($('#more', listEl));
  listEl.addEventListener('click', onFilterClick);
  listEl.addEventListener('change', (e) => {
    if (e.target.id === 'sort') { filters.sort = e.target.value; saveFilters(); refreshList(); }
    if (e.target.id === 'ownedOnly') { filters.ownedOnly = e.target.checked; saveFilters(); refreshList(); }
  });
}

function chipBtn(group, value, label, extra = '') {
  const on = group === 'toggle' ? filtersOpen : filters[group].includes(value);
  return `<button type="button" class="chip${on ? ' on' : ''}" data-group="${group}" data-value="${esc(value)}" aria-pressed="${on}">${extra}${esc(label)}</button>`;
}

function renderQuick() {
  const n = activeFilterCount();
  $('#quick', listEl).innerHTML =
    `<button type="button" class="chip${filtersOpen || n ? ' on' : ''}" data-group="toggle" aria-expanded="${filtersOpen}">Filtres${n ? ` (${n})` : ''}</button>` +
    DOMAINS.slice(0, 6).map((d) => chipBtn('domains', d, DOMAIN_FR[d], `<span class="dom-dot" style="background:${domColor(d)};margin-right:6px"></span>`)).join('');
  const f = $('#filters', listEl);
  f.hidden = !filtersOpen;
  if (!filtersOpen) return;
  f.innerHTML = `
    <div><h2>Set</h2><div class="wrap">${SETS.map((s) => chipBtn('sets', s.id, s.name)).join('')}</div></div>
    <div><h2>Type</h2><div class="wrap">${TYPES.map((t) => chipBtn('types', t, TYPE_FR[t])).join('')}</div></div>
    <div><h2>Coût en énergie</h2><div class="wrap">${COSTS.map((c) => chipBtn('costs', c, c)).join('')}</div></div>
    <div><h2>Rareté</h2><div class="wrap">${RARITIES.map((r) => chipBtn('rarities', r, RARITY_FR[r])).join('')}</div></div>
    <div class="row">
      <label class="toggle" style="flex:1"><span>Seulement mes cartes</span><input type="checkbox" id="ownedOnly" ${filters.ownedOnly ? 'checked' : ''}></label>
    </div>
    <div class="row">
      <label for="sort" style="font-size:14px">Trier par</label>
      <select id="sort">
        <option value="set" ${filters.sort === 'set' ? 'selected' : ''}>Set et numéro</option>
        <option value="name" ${filters.sort === 'name' ? 'selected' : ''}>Nom</option>
        <option value="cost" ${filters.sort === 'cost' ? 'selected' : ''}>Coût</option>
      </select>
      <button type="button" class="btn" data-group="reset">Tout effacer</button>
    </div>`;
}

function onFilterClick(e) {
  const b = e.target.closest('[data-group]');
  if (!b) return;
  const g = b.dataset.group;
  if (g === 'toggle') filtersOpen = !filtersOpen;
  else if (g === 'reset') Object.assign(filters, { sets: [], domains: [], types: [], costs: [], rarities: [], ownedOnly: false });
  else {
    const v = b.dataset.value;
    const arr = filters[g];
    const i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
  }
  saveFilters();
  if (g === 'toggle') renderQuick(); else refreshList();
}

function rowHtml(c) {
  const dom = c.domains.length ? c.domains.map((d) => DOMAIN_FR[d] || d).join(' / ') : '';
  const type = [TYPE_FR[c.type] || c.type, c.super === 'Champion' ? 'Champion' : c.super === 'Token' ? 'Jeton' : null].filter(Boolean).join(' · ');
  const meta = [dom, type, c.setName + (c.variant ? ` · ${VARIANT_FR[c.variant]}` : '')].filter(Boolean).join(' · ');
  const n = owned[c.id] || 0;
  return `<a class="row-card" href="#/carte/${c.id}">
    <div class="thumb${c.landscape ? ' land' : ''}" style="background:${domColor(c.domains[0])}">
      ${imgTag(thumbUrl(c), c.img, '')}
      ${c.energy != null ? `<span class="cost">${c.energy}</span>` : ''}
    </div>
    <div class="row-main">
      <div class="row-name">${esc(c.name)}</div>
      <div class="row-meta">${esc(meta)}</div>
      ${settings.rowText && c.text.length ? `<div class="row-text">${esc(plainRules(c))}</div>` : ''}
    </div>
    ${n ? `<span class="owned-badge" aria-label="${n} possédée(s)">×${n}</span>` : ''}
  </a>`;
}

function refreshList() {
  results = filtered();
  shown = 0;
  $('#count', listEl).textContent = `${results.length} carte${results.length > 1 ? 's' : ''}`;
  renderQuick();
  const list = $('#list', listEl);
  list.innerHTML = results.length ? '' : '<p class="empty">Aucune carte ne correspond. Essaie un autre mot-clé ou retire des filtres.</p>';
  renderMore();
}

function renderMore(target = 0) {
  const list = $('#list', listEl);
  const end = Math.min(results.length, Math.max(shown + PAGE, target));
  if (end <= shown) return;
  list.insertAdjacentHTML('beforeend', results.slice(shown, end).map(rowHtml).join(''));
  shown = end;
}

// ---------- Fiche carte ----------
function renderDetail(id) {
  const c = BY_ID.get(id);
  if (!c) { otherEl.innerHTML = '<p class="empty">Carte introuvable.</p>'; return; }
  const F = settings.fields;
  const n = owned[c.id] || 0;
  const type = [TYPE_FR[c.type] || c.type, c.super === 'Champion' ? 'Champion' : c.super === 'Token' ? 'Jeton' : null].filter(Boolean).join(' · ');
  const versions = CARDS.filter((x) => x._base === c._base && x.type === c.type);
  const stats = [
    c.energy != null ? `<span class="pill">Énergie ${c.energy}</span>` : '',
    c.might != null ? `<span class="pill">Might ${c.might}</span>` : '',
    c.power != null ? `<span class="pill">Power ${c.power}</span>` : '',
  ].join('');
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <span class="spacer"></span>
      <a class="icon-btn" href="#/arbitre/carte/${c.id}" aria-label="Demander à l'arbitre">${icon('scale')}</a>
      <a class="icon-btn" href="#/reglages" aria-label="Réglages de la fiche">${icon('gear')}</a>
    </div>
    <article class="detail">
      ${F.image && c.img ? `<div class="art${c.landscape ? ' land' : ''}">${imgTag(largeUrl(c), [c.img, thumbUrl(c)], c.name, false)}</div>` : ''}
      <div>
        <h1>${esc(c.name)}</h1>
        <div class="sub">${esc(type)}${c.variant ? ` · ${esc(VARIANT_FR[c.variant])}` : ''}</div>
      </div>
      <div class="pills">
        ${F.stats ? stats : ''}
        ${F.domain ? c.domains.map((d) => `<span class="pill dom" style="background:${domColor(d)}">${esc(DOMAIN_FR[d] || d)}</span>`).join('') : ''}
        ${F.rarity ? `<span class="pill">${esc(RARITY_FR[c.rarity] || c.rarity)}</span>` : ''}
      </div>
      ${F.text && c.text.length ? `<div class="rules">${c.text.map((p) => `<p>${renderRules(p)}</p>`).join('')}</div>` : ''}
      <a class="btn arb-ask" href="#/arbitre/carte/${c.id}">${icon('scale')} Poser une question sur cette carte</a>
      ${F.flavour && c.flavour ? `<p class="flavour">« ${esc(c.flavour.replace(/^"|"$/g, ''))} »</p>` : ''}
      <div class="facts">
        ${F.set ? `<span>${esc(c.setName)} · n° ${esc(c.num)} · ${esc(c.rid.toUpperCase())}</span>` : ''}
        ${F.artist && c.artist ? `<span>Illustration : ${esc(c.artist)}</span>` : ''}
        ${F.tags && c.tags.length ? `<span>Tags : ${esc(c.tags.join(', '))}</span>` : ''}
      </div>
      ${F.owned ? `<div class="owned">
        <span class="l">Dans ma collection</span>
        <button type="button" class="round" data-own="-1" aria-label="Retirer un exemplaire">−</button>
        <span class="n" id="ownN" aria-live="polite">${n}</span>
        <button type="button" class="round primary" data-own="1" aria-label="Ajouter un exemplaire">+</button>
      </div>` : ''}
      ${F.variants && versions.length > 1 ? `<div><div class="sub" style="margin-bottom:8px">Autres versions</div><div class="variants">${versions.map((v) => `<a href="#/carte/${v.id}" class="${v.id === c.id ? 'cur' : ''}" aria-label="${esc(v.name)}">${imgTag(thumbUrl(v), v.img, '')}</a>`).join('')}</div></div>` : ''}
    </article>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/cartes'; });
  otherEl.querySelectorAll('[data-own]').forEach((b) => b.addEventListener('click', () => {
    $('#ownN', otherEl).textContent = setOwned(c.id, (owned[c.id] || 0) + Number(b.dataset.own));
  }));
}

// ---------- Réglages ----------
function renderSettings() {
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:20px">Réglages</h1>
    </div>
    <div class="page" style="padding-top:0">
      <div class="section">
        <h2>Couleur d'accent</h2>
        <div class="swatches">${ACCENTS.map((a) => `<button type="button" class="swatch${a === settings.accent ? ' on' : ''}" style="background:${a}" data-accent="${a}" aria-label="Accent ${a}" aria-pressed="${a === settings.accent}"></button>`).join('')}</div>
      </div>
      <div class="section">
        <h2>Infos affichées sur la fiche carte</h2>
        ${Object.entries(FIELDS).map(([k, label]) => `<label class="toggle"><span>${esc(label)}</span><input type="checkbox" data-field="${k}" ${settings.fields[k] ? 'checked' : ''}></label>`).join('')}
      </div>
      <div class="section">
        <h2>Liste des cartes</h2>
        <label class="toggle"><span>Afficher un aperçu du texte</span><input type="checkbox" data-opt="rowText" ${settings.rowText ? 'checked' : ''}></label>
        <label class="toggle"><span>Inclure les versions alternatives (arts alternatifs, signatures…)</span><input type="checkbox" data-opt="showVariants" ${settings.showVariants ? 'checked' : ''}></label>
      </div>
      <div class="section">
        <h2>Hors connexion</h2>
        <p>Les cartes et leurs textes sont toujours disponibles hors connexion. Les images sont gardées dès que tu les as vues une fois avec du réseau. Tu peux aussi tout télécharger d'un coup (à faire en Wi-Fi) : les miniatures pour la liste, et les grandes illustrations pour la fiche carte.</p>
        <button type="button" class="btn primary" id="dlImgs">Télécharger toutes les miniatures</button>
        <button type="button" class="btn" id="dlLarge">Télécharger aussi les grandes illustrations (plus lourd)</button>
        <div class="progress" hidden id="dlBar"><div></div></div>
        <p id="dlMsg" aria-live="polite"></p>
      </div>
      ${accountSummaryHtml()}
      ${changelogSummaryHtml()}
      <div id="arbSettings">${arbKeyHtml().replace('<h2>Clé API Claude</h2>', '<h2>Arbitre IA</h2>')}</div>
      <div class="section">
        <h2>Données des cartes</h2>
        <p>${CARDS.length} cartes · source : RiftHunt (données officielles de Riot, tous les sets dont Radiance). Textes en anglais.</p>
        <button type="button" class="btn" id="update">Chercher de nouvelles cartes</button>
        <p id="upMsg" aria-live="polite"></p>
      </div>
      <p class="app-version">Michui Rift · version ${esc(APP_VERSION)}</p>
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/cartes'; });
  otherEl.addEventListener('change', onSettingsChange);
  otherEl.querySelectorAll('[data-accent]').forEach((b) => b.addEventListener('click', () => { settings.accent = b.dataset.accent; saveSettings(); renderSettings(); }));
  $('#dlImgs', otherEl).addEventListener('click', () => downloadImages(thumbUrl, 'Toutes les miniatures sont disponibles hors connexion.'));
  $('#dlLarge', otherEl).addEventListener('click', () => downloadImages(largeUrl, 'Toutes les grandes illustrations sont disponibles hors connexion.'));
  $('#update', otherEl).addEventListener('click', updateCards);
  bindKeyForm();
}

function onSettingsChange(e) {
  const t = e.target;
  if (t.dataset.field) settings.fields[t.dataset.field] = t.checked;
  if (t.dataset.opt) settings[t.dataset.opt] = t.checked;
  saveSettings();
  listDirty = true;
}

async function downloadImages(urlFor, doneText) {
  const btns = [$('#dlImgs', otherEl), $('#dlLarge', otherEl)], bar = $('#dlBar', otherEl), msg = $('#dlMsg', otherEl);
  if (!('caches' in window)) { msg.textContent = 'Ton navigateur ne permet pas le stockage hors connexion.'; return; }
  btns.forEach((b) => { b.disabled = true; }); bar.hidden = false;
  const cache = await caches.open(IMG_CACHE);
  const urls = CARDS.filter((c) => c.img).map(urlFor);
  let done = 0, failed = 0;
  const worker = async () => {
    while (urls.length) {
      const u = urls.pop();
      try {
        if (!(await cache.match(u))) {
          const r = await fetch(u, { mode: 'no-cors' });
          await cache.put(u, r);
        }
      } catch { failed++; }
      done++;
      if (bar.isConnected) { bar.firstElementChild.style.width = `${(done / CARDS.length) * 100}%`; msg.textContent = `${done} / ${CARDS.length}`; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (msg.isConnected) msg.textContent = failed ? `Terminé, ${failed} image(s) non récupérée(s). Relance plus tard pour compléter.` : doneText;
  btns.forEach((b) => { b.disabled = false; });
}

// Récupère la liste à jour depuis RiftHunt (données officielles de Riot, tous les sets). Les cartes déjà connues gardent leur identifiant.
async function updateCards() {
  const msg = $('#upMsg', otherEl);
  msg.textContent = 'Recherche en cours…';
  try {
    const r = await fetch('https://api.rifthunt.com/bulk/cards');
    if (!r.ok) throw new Error(r.status);
    const fresh = (await r.json()).cards;
    const key = (n) => norm(n).replace(/\s*[-,–]\s*/g, ' - ').replace(/\s+/g, ' ').trim();
    const base = (n) => key(n.replace(/\s*\([^)]*\)\s*$/, ''));
    const byRid = new Map();
    for (const c of CARDS) { if (!byRid.has(c.rid)) byRid.set(c.rid, []); byRid.get(c.rid).push(c); }
    const used = new Set();
    const data = fresh.map((x) => {
      const cands = (byRid.get(x.riftboundId) || []).filter((c) => !used.has(c.id));
      const prev = cands.find((c) => key(c.name) === key(x.name)) || cands.find((c) => base(c.name) === base(x.name)) || (cands.length === 1 ? cands[0] : null);
      const card = convertRH(x, prev);
      if (used.has(card.id)) card.id = `${x.riftboundId}~${String(x.printing_id).slice(0, 8)}`;
      used.add(card.id);
      return card;
    });
    for (const c of CARDS) if (!used.has(c.id)) { const { _search, _base, ...rest } = c; data.push(rest); }
    const before = CARDS.length;
    const cache = await caches.open(DATA_CACHE);
    await cache.put('cards.json', new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
    indexCards(data);
    listDirty = true;
    msg.textContent = data.length > before ? `${data.length - before} nouvelle(s) carte(s) ajoutée(s).` : 'Tu as déjà toutes les cartes.';
  } catch {
    msg.textContent = 'Impossible de joindre la source des cartes pour le moment. Les données actuelles restent disponibles.';
  }
}

function convertRH(x, prev) {
  const unesc = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  const rich = x.rich || '';
  let text = (rich.match(/<p>([\s\S]*?)<\/p>/g) || (rich ? [rich] : [])).map((p) => unesc(p.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).trim()).filter(Boolean);
  if (!text.length && x.text) text = [x.text];
  if (text.length === 1 && text[0] === '[NO TEXT]') text = [];
  const [head, ...rest] = x.name.split(', ');
  const display = rest.length && (x.tags || []).includes(head) ? `${head} - ${rest.join(', ')}` : x.name;
  return {
    id: prev ? prev.id : x.riftboundId, rid: x.riftboundId, name: prev ? prev.name : display, set: x.set, setName: x.setName, num: x.num,
    type: x.type, super: x.supertype, rarity: x.rarity, domains: x.domains || [], energy: x.energy, might: x.might, power: x.power, text,
    flavour: x.flavour ? unesc(x.flavour) : null, artist: x.artist, img: x.imgUrl, tags: x.tags || [],
    variant: x.sig || x.variant === 'signature' ? 'signature' : x.over || x.variant === 'overnumbered' ? 'overnumbered' : x.alt || ['alternate', 'showcase'].includes(x.variant) ? 'alt' : null,
    landscape: x.orientation === 'landscape',
  };
}

// ---------- Collection ----------
let quickAdd = store.get('rb.quickAdd', false);
let setFilter = 'all';

function setOwned(id, v) {
  v = Math.max(0, v);
  if (v) owned[id] = v; else delete owned[id];
  store.set('rb.owned', owned);
  listDirty = true;
  return v;
}

const inCollectionScope = (c) => settings.showVariants || !c.variant;

function renderCollection() {
  const scope = CARDS.filter(inCollectionScope);
  const copies = Object.values(owned).reduce((a, b) => a + b, 0);
  const uniq = scope.filter((c) => owned[c.id]).length;
  const pct = scope.length ? Math.round((uniq / scope.length) * 100) : 0;
  const rows = SETS.map((s) => {
    const cards = scope.filter((c) => c.set === s.id);
    const have = cards.filter((c) => owned[c.id]).length;
    const p = cards.length ? (have / cards.length) * 100 : 0;
    return `<a class="set-row" href="#/collection/${esc(s.id)}">
      <div class="set-head"><span class="set-name">${esc(s.name)}</span><span class="set-count">${have} / ${cards.length}</span></div>
      <div class="progress"><div style="width:${p}%"></div></div>
    </a>`;
  }).join('');
  otherEl.innerHTML = `
    <div class="page">
      <h1>Collection</h1>
      <div class="stats">
        <div class="stat"><span class="big">${uniq}</span><span>cartes différentes</span></div>
        <div class="stat"><span class="big">${copies}</span><span>exemplaires</span></div>
        <div class="stat"><span class="big">${pct}%</span><span>du jeu complet</span></div>
      </div>
      <div class="sets">${rows}</div>
      <div class="section">
        <h2>Sauvegarde</h2>
        <p>Ta collection est enregistrée uniquement sur ce téléphone. Exporte-la de temps en temps dans un fichier pour ne rien perdre (changement de téléphone, nettoyage du navigateur…).</p>
        <div class="btn-row">
          <button type="button" class="btn primary" id="exportCol">Exporter</button>
          <label class="btn" for="importCol" style="display:inline-flex;align-items:center">Importer un fichier</label>
          <input type="file" id="importCol" accept="application/json,.json" class="sr-only">
        </div>
        <p id="colMsg" aria-live="polite"></p>
      </div>
    </div>`;
  $('#exportCol', otherEl).addEventListener('click', exportCollection);
  $('#importCol', otherEl).addEventListener('change', importCollection);
}

function exportCollection() {
  const data = { app: 'riftbound-app', version: 1, exportedAt: new Date().toISOString(), owned,
    cards: Object.fromEntries(Object.keys(owned).map((id) => [id, BY_ID.get(id)?.rid || null])) };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collection-riftbound-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('#colMsg', otherEl).textContent = 'Fichier enregistré dans tes téléchargements.';
}

async function importCollection(e) {
  const msg = $('#colMsg', otherEl);
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data.owned !== 'object') throw new Error('format');
    const byRid = new Map(CARDS.map((c) => [c.rid, c.id]));
    let n = 0;
    for (const k of Object.keys(owned)) delete owned[k];
    for (const [id, count] of Object.entries(data.owned)) {
      const realId = BY_ID.has(id) ? id : byRid.get(data.cards?.[id]);
      const v = Math.floor(Number(count));
      if (realId && v > 0) { owned[realId] = v; n++; }
    }
    store.set('rb.owned', owned);
    listDirty = true;
    renderCollection();
    $('#colMsg', otherEl).textContent = `Collection restaurée : ${n} cartes différentes.`;
  } catch {
    msg.textContent = 'Ce fichier n\'est pas une sauvegarde de collection valide.';
  }
}

function renderSet(setId) {
  const set = SETS.find((s) => s.id === setId);
  if (!set) { location.hash = '#/collection'; return; }
  const all = CARDS.filter((c) => c.set === setId && inCollectionScope(c));
  const have = all.filter((c) => owned[c.id]).length;
  const cards = all.filter((c) => setFilter === 'all' || (setFilter === 'owned' ? owned[c.id] : !owned[c.id]));
  const seg = (v, label) => `<button type="button" class="chip${setFilter === v ? ' on' : ''}" data-setfilter="${v}" aria-pressed="${setFilter === v}">${label}</button>`;
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <div style="flex:1;min-width:0"><h1 style="font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(set.name)}</h1><div class="count" id="setCount">${have} / ${all.length} possédées</div></div>
    </div>
    <div class="page" style="padding-top:0;gap:12px">
      <div class="chips">${seg('all', 'Toutes')}${seg('owned', 'Possédées')}${seg('missing', 'Manquantes')}</div>
      <label class="toggle quick"><span><strong>Ajout rapide</strong><br><span class="count">Touche une carte pour ajouter un exemplaire</span></span><input type="checkbox" id="quickAdd" ${quickAdd ? 'checked' : ''}></label>
      <div class="grid" id="grid">${cards.length ? cards.map(tileHtml).join('') : '<p class="empty">Aucune carte ici.</p>'}</div>
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { location.hash = '#/collection'; });
  $('#quickAdd', otherEl).addEventListener('change', (e) => { quickAdd = e.target.checked; store.set('rb.quickAdd', quickAdd); });
  otherEl.querySelectorAll('[data-setfilter]').forEach((b) => b.addEventListener('click', () => { setFilter = b.dataset.setfilter; renderSet(setId); }));
  $('#grid', otherEl).addEventListener('click', (e) => {
    const tile = e.target.closest('.tile');
    if (!tile) return;
    const id = tile.dataset.id;
    const minus = e.target.closest('.tile-minus');
    if (!minus && !quickAdd) { location.hash = `#/carte/${id}`; return; }
    e.preventDefault();
    const v = setOwned(id, (owned[id] || 0) + (minus ? -1 : 1));
    tile.outerHTML = tileHtml(BY_ID.get(id));
    const h = all.filter((c) => owned[c.id]).length;
    $('#setCount', otherEl).textContent = `${h} / ${all.length} possédées`;
    if (navigator.vibrate) navigator.vibrate(15);
    void v;
  });
}

function tileHtml(c) {
  const n = owned[c.id] || 0;
  return `<div class="tile${n ? ' have' : ''}" data-id="${c.id}">
    <button type="button" class="tile-main" aria-label="${esc(c.name)}, ${n} exemplaire(s)">
      <span class="tile-img${c.landscape ? ' land' : ''}" style="background:${domColor(c.domains[0])}">${imgTag(thumbUrl(c), c.img, '')}</span>
      <span class="tile-num">n° ${esc(c.num)}${c.variant ? ' ★' : ''}</span>
    </button>
    ${n ? `<span class="tile-count">×${n}</span><button type="button" class="tile-minus" aria-label="Retirer un exemplaire de ${esc(c.name)}">−</button>` : ''}
  </div>`;
}

// ---------- Decklists ----------
// Règles officielles (Core Rules 103) : 1 légende, 1 champion choisi lié à la légende, deck principal d'au moins 40 cartes
// (champion compris), 3 exemplaires max par nom, cartes limitées aux 2 domaines de la légende, 3 cartes Signature max
// (du champion de la légende), 12 runes des domaines de la légende, 3 champs de bataille différents.
let decks = store.get('rb.decks', []);
const saveDecks = () => store.set('rb.decks', decks);
const deckById = (id) => decks.find((d) => d.id === id);
let pickerQ = '';

// Une seule version par nom (la version de base) pour les listes de choix.
function baseCards(filter) {
  const seen = new Set(), out = [];
  for (const c of CARDS) {
    if (c.variant || !filter(c)) continue;
    const k = c.name.replace(/\s*\([^)]*\)\s*$/, '');
    if (seen.has(k)) continue;
    seen.add(k); out.push(c);
  }
  return out;
}
const cardKey = (c) => c.name.replace(/\s*\([^)]*\)\s*$/, '');
const ownedByName = (() => {
  let cache = null, sig = '';
  return (name) => {
    const s = JSON.stringify(owned);
    if (!cache || s !== sig) {
      sig = s; cache = new Map();
      for (const [id, n] of Object.entries(owned)) { const c = BY_ID.get(id); if (c) cache.set(cardKey(c), (cache.get(cardKey(c)) || 0) + n); }
    }
    return cache.get(name) || 0;
  };
})();
const legendTag = (leg) => leg?.tags?.[0] || '';
const fitsIdentity = (c, leg) => c.domains.every((d) => d === 'Colorless' || leg.domains.includes(d));
const isMainCard = (c) => ['Unit', 'Spell', 'Gear'].includes(c.type) && c.super !== 'Token';

function deckCounts(d) {
  const byName = new Map();
  const add = (c, n) => byName.set(cardKey(c), (byName.get(cardKey(c)) || 0) + n);
  const champ = BY_ID.get(d.championId);
  if (champ) add(champ, 1);
  for (const [id, n] of Object.entries(d.main)) { const c = BY_ID.get(id); if (c) add(c, n); }
  return byName;
}
const mainTotal = (d) => Object.values(d.main).reduce((a, b) => a + b, 0) + (d.championId ? 1 : 0) + (d.unknown || []).filter((e) => e.section === 'main' || (e.section === 'champion' && !d.championId)).reduce((a, e) => a + e.n, 0);
const runeTotal = (d) => Object.values(d.runes).reduce((a, b) => a + b, 0);

function validateDeck(d) {
  const leg = BY_ID.get(d.legendId);
  const issues = [];
  if (!leg) return ['Choisis une légende.'];
  const champ = BY_ID.get(d.championId);
  const unk = d.unknown || [];
  if (!champ && !unk.some((e) => e.section === 'champion')) issues.push('Choisis ton champion (unité champion liée à ta légende).');
  const total = mainTotal(d);
  if (total < 40) issues.push(`Deck principal : ${total} / 40 cartes minimum.`);
  for (const [name, n] of deckCounts(d)) if (n > 3) issues.push(`${name} : ${n} exemplaires (3 maximum).`);
  const off = Object.keys(d.main).map((id) => BY_ID.get(id)).filter((c) => c && !fitsIdentity(c, leg));
  if (off.length) issues.push(`Hors de tes domaines : ${off.map((c) => c.name).join(', ')}.`);
  const sig = Object.entries(d.main).reduce((a, [id, n]) => a + (BY_ID.get(id)?.super === 'Signature' ? n : 0), 0);
  if (sig > 3) issues.push(`${sig} cartes Signature (3 maximum au total).`);
  const badSig = Object.keys(d.main).map((id) => BY_ID.get(id)).filter((c) => c?.super === 'Signature' && !c.tags.includes(legendTag(leg)));
  if (badSig.length) issues.push(`Signature d'un autre champion : ${badSig.map((c) => c.name).join(', ')}.`);
  if (runeTotal(d) !== 12) issues.push(`Runes : ${runeTotal(d)} / 12.`);
  const bf = d.battlefields.map((id) => BY_ID.get(id)).filter(Boolean);
  const bfUnk = unk.filter((e) => e.section === 'battlefields').reduce((a, e) => a + e.n, 0);
  if (unk.length) issues.push(`${unk.length} carte(s) pas encore dans la base (nouveau set ?) : impossible de tout vérifier. Elles seront reconnues après une mise à jour des cartes.`);
  if (bf.length + bfUnk !== 3) issues.push(`Champs de bataille : ${bf.length + bfUnk} / 3.`);
  else if (new Set(bf.map(cardKey)).size < bf.length) issues.push('Les 3 champs de bataille doivent être différents.');
  return issues;
}

function missingCards(d) {
  const out = [];
  for (const [name, n] of deckCounts(d)) { const have = ownedByName(name); if (have < n) out.push({ name, need: n - have }); }
  for (const id of d.battlefields) { const c = BY_ID.get(id); if (c && !ownedByName(cardKey(c))) out.push({ name: c.name, need: 1 }); }
  const leg = BY_ID.get(d.legendId);
  if (leg && !ownedByName(cardKey(leg))) out.push({ name: leg.name, need: 1 });
  return out;
}

function newDeck(legendId) {
  const leg = BY_ID.get(legendId);
  const d = { id: Date.now().toString(36), name: `Deck ${baseLegendName(leg.name)}`, legendId, championId: null, battlefields: [], runes: Object.fromEntries(leg.domains.map((x) => [x, 12 / leg.domains.length])), main: {}, side: {}, unknown: [], notes: '', updatedAt: new Date().toISOString() };
  const champs = championsFor(leg);
  if (champs.length === 1) d.championId = champs[0].id;
  decks.push(d); saveDecks();
  return d;
}
const championsFor = (leg) => baseCards((c) => c.type === 'Unit' && c.super === 'Champion' && c.tags.includes(legendTag(leg)) && fitsIdentity(c, leg));
const touch = (d) => { d.updatedAt = new Date().toISOString(); saveDecks(); };

function renderDecks() {
  otherEl.innerHTML = `
    <div class="page">
      <div class="title-row"><h1>Decks</h1></div>
      <div class="btn-row"><a class="btn primary" href="#/decks/nouveau" style="display:inline-flex;align-items:center;text-decoration:none">Nouveau deck</a><a class="btn" href="#/decks/import" style="display:inline-flex;align-items:center;text-decoration:none">Importer une liste</a><a class="btn" href="#/meta" style="display:inline-flex;align-items:center;text-decoration:none">Méta du set</a></div>
      ${decks.length ? `<div class="matches">${decks.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => {
        const leg = BY_ID.get(d.legendId), issues = validateDeck(d), miss = missingCards(d).reduce((a, x) => a + x.need, 0);
        return `<a class="stat-line" href="#/deck/${esc(d.id)}" style="text-decoration:none;color:inherit">
          ${legendThumb(leg ? baseLegendName(leg.name) : '')}
          <span class="stat-main"><span class="stat-name">${esc(d.name)}</span>
          <span class="count">${esc(leg ? baseLegendName(leg.name) : '')} · ${mainTotal(d)} cartes</span>
          <span class="count ${issues.length ? 'warn' : 'ok'}">${issues.length ? `${issues.length} point${issues.length > 1 ? 's' : ''} à corriger` : 'Deck valide'}${miss ? ` · il te manque ${miss} carte${miss > 1 ? 's' : ''}` : ' · complet dans ta collection'}</span></span>
        </a>`;
      }).join('')}</div>` : '<p class="empty">Aucun deck pour l\'instant. Crée ton premier deck en choisissant une légende.</p>'}
    </div>`;
}

// Liste de choix générique (légende, champ de bataille, cartes du deck principal).
function renderPicker(kind, deck) {
  const leg = deck && BY_ID.get(deck.legendId);
  const filter = {
    legend: (c) => c.type === 'Legend',
    battlefield: (c) => c.type === 'Battlefield',
    main: (c) => isMainCard(c) && fitsIdentity(c, leg) && (c.super !== 'Signature' || c.tags.includes(legendTag(leg))),
  }[kind === 'side' ? 'main' : kind];
  const bagName = kind === 'side' ? 'side' : 'main';
  const words = norm(pickerQ).split(/\s+/).filter(Boolean);
  const list = baseCards(filter).filter((c) => words.every((w) => c._search.includes(w)));
  if (kind === 'main' || kind === 'side') list.sort((a, b) => (a.energy ?? 99) - (b.energy ?? 99) || a.name.localeCompare(b.name));
  const counts = deck ? deckCounts(deck) : new Map();
  const title = { legend: 'Choisir une légende', battlefield: 'Choisir un champ de bataille', main: 'Ajouter des cartes', side: 'Ajouter au sideboard' }[kind];
  const back = deck ? `#/deck/${deck.id}` : '#/decks';
  otherEl.innerHTML = `
    <div class="top">
      <div class="title-row">
        <a class="icon-btn" href="${back}" aria-label="Retour">${icon('back')}</a>
        <h1 style="flex:1;font-size:20px">${title}</h1>
        ${kind === 'main' ? `<span class="count" id="pkTotal">${mainTotal(deck)} / 40</span>` : kind === 'side' ? '<span class="count" id="pkTotal"></span>' : ''}
      </div>
      <label class="search">${icon('search')}<input id="pq" type="search" placeholder="Nom, texte, mot-clé…" aria-label="Rechercher" value="${esc(pickerQ)}" autocomplete="off"></label>
      ${kind === 'main' || kind === 'side' ? `<p class="count" style="margin:0">Seules les cartes de tes domaines (${leg.domains.map((x) => DOMAIN_FR[x]).join(' / ')}) sont proposées.</p>` : ''}
    </div>
    <div class="list" id="pk">${list.slice(0, 300).map((c) => pickRow(c, kind, deck, counts)).join('') || '<p class="empty">Aucune carte.</p>'}</div>`;
  const q = $('#pq', otherEl);
  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { pickerQ = q.value; renderPicker(kind, deck); const n = $('#pq', otherEl); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200); });
  $('#pk', otherEl).addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick],[data-add]');
    if (!b) return;
    if (b.dataset.pick) {
      if (kind === 'legend') { const d = newDeck(b.dataset.pick); pickerQ = ''; location.hash = `#/deck/${d.id}`; return; }
      if (kind === 'battlefield') { if (deck.battlefields.length < 3) deck.battlefields.push(b.dataset.pick); touch(deck); pickerQ = ''; location.hash = `#/deck/${deck.id}`; return; }
    }
    const bag = deck[bagName];
    const id = b.dataset.add, v = Math.max(0, (bag[id] || 0) + Number(b.dataset.d));
    if (v) bag[id] = v; else delete bag[id];
    touch(deck);
    const c = BY_ID.get(id);
    b.closest('.row-card').outerHTML = pickRow(c, kind, deck, deckCounts(deck));
    if (kind === 'main') $('#pkTotal', otherEl).textContent = `${mainTotal(deck)} / 40`;
  });
}

function pickRow(c, kind, deck, counts) {
  const have = ownedByName(cardKey(c));
  const inDeck = kind === 'main' ? (counts.get(cardKey(c)) || 0) : kind === 'side' ? (deck.side[c.id] || 0) : 0;
  const meta = [c.domains.map((d) => DOMAIN_FR[d] || d).join(' / '), TYPE_FR[c.type], c.super === 'Signature' ? 'Signature' : c.super === 'Champion' ? 'Champion' : null, `${have} possédée${have > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  const main = `<span class="thumb${c.landscape ? ' land' : ''}" style="background:${domColor(c.domains[0])}">${imgTag(thumbUrl(c), c.img, '')}${c.energy != null ? `<span class="cost">${c.energy}</span>` : ''}</span>
    <span class="row-main"><span class="row-name">${esc(c.name)}</span><span class="row-meta">${esc(meta)}</span>${c.text.length ? `<span class="row-text">${esc(plainRules(c))}</span>` : ''}</span>`;
  if (kind !== 'main' && kind !== 'side') return `<div class="row-card"><button type="button" class="pick-btn" data-pick="${c.id}">${main}</button></div>`;
  return `<div class="row-card">${main}
    <span class="stepper">
      <button type="button" class="round" data-add="${c.id}" data-d="-1" aria-label="Retirer ${esc(c.name)}" ${c.id in deck[kind === 'side' ? 'side' : 'main'] ? '' : 'disabled'}>−</button>
      <span class="n ${inDeck > 3 ? 'over' : ''}">${inDeck}</span>
      <button type="button" class="round primary" data-add="${c.id}" data-d="1" aria-label="Ajouter ${esc(c.name)}" ${inDeck >= 3 ? 'disabled' : ''}>+</button>
    </span></div>`;
}

function renderDeck(id, sub) {
  const d = deckById(id);
  if (!d) { location.hash = '#/decks'; return; }
  if (sub === 'ajout') { renderPicker('main', d); return; }
  if (sub === 'bf') { renderPicker('battlefield', d); return; }
  d.side = d.side || {}; d.unknown = d.unknown || [];
  if (resolveUnknown(d)) touch(d);
  if (sub === 'side') { renderPicker('side', d); return; }
  const leg = BY_ID.get(d.legendId);
  const issues = validateDeck(d), miss = missingCards(d);
  const champs = championsFor(leg);
  const counts = deckCounts(d);
  const groups = ['Unit', 'Spell', 'Gear'].map((t) => ({ t, cards: Object.entries(d.main).map(([cid, n]) => ({ c: BY_ID.get(cid), n })).filter((x) => x.c && x.c.type === t).sort((a, b) => (a.c.energy ?? 99) - (b.c.energy ?? 99) || a.c.name.localeCompare(b.c.name)) }));
  const curve = Array.from({ length: 8 }, (_, i) => Object.entries(d.main).reduce((a, [cid, n]) => { const e = BY_ID.get(cid)?.energy; return a + ((e != null && Math.min(e, 7) === i) ? n : 0); }, 0));
  const maxC = Math.max(1, ...curve);
  otherEl.innerHTML = `
    <div class="detail-top">
      <a class="icon-btn" href="#/decks" aria-label="Retour aux decks">${icon('back')}</a>
      <input class="deck-name" id="dname" value="${esc(d.name)}" aria-label="Nom du deck" maxlength="40">
    </div>
    <div class="page" style="padding-top:0">
      <div class="deck-hero">
        ${legendThumb(baseLegendName(leg.name), 'leg leg-xl')}
        <div class="stat-main">
          <a href="#/carte/${leg.id}" class="stat-name" style="color:var(--ink)">${esc(baseLegendName(leg.name))}</a>
          <div class="pills">${leg.domains.map((x) => `<span class="pill dom" style="background:${domColor(x)}">${DOMAIN_FR[x]}</span>`).join('')}</div>
          <span class="count">${mainTotal(d)} cartes · ${runeTotal(d)} runes · ${d.battlefields.length} champs de bataille</span>
        </div>
      </div>
      <div class="section ${issues.length ? 'warn-box' : 'ok-box'}">
        <h2>${issues.length ? 'À corriger' : 'Deck valide'}</h2>
        ${issues.length ? `<ul class="issues">${issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Ce deck respecte les règles de construction officielles.</p>'}
        ${miss.length ? `<details><summary class="count" style="cursor:pointer">Il te manque ${miss.reduce((a, x) => a + x.need, 0)} carte(s) dans ta collection</summary><p style="margin-top:6px">${esc(miss.map((x) => `${x.need}× ${x.name}`).join(', '))}</p></details>` : '<p>Tu possèdes toutes les cartes de ce deck.</p>'}
      </div>
      ${deckMetaHtml(d)}
      <div class="section">
        <h2>Champion choisi</h2>
        ${champs.length ? `<select id="champ" aria-label="Champion choisi"><option value="">Choisir…</option>${champs.map((c) => `<option value="${c.id}" ${c.id === d.championId ? 'selected' : ''}>${esc(c.name)} (${c.energy ?? '–'})</option>`).join('')}</select>` : '<p>Aucun champion trouvé pour cette légende.</p>'}
      </div>
      <div class="section">
        <h2>Runes (${runeTotal(d)} / 12)</h2>
        ${leg.domains.map((x) => `<div class="toggle"><span><span class="dom-dot" style="background:${domColor(x)};margin-right:8px"></span>Rune ${DOMAIN_FR[x]}</span>
          <span class="stepper"><button type="button" class="round" data-rune="${x}" data-d="-1" aria-label="Retirer une rune ${DOMAIN_FR[x]}">−</button><span class="n">${d.runes[x] || 0}</span><button type="button" class="round primary" data-rune="${x}" data-d="1" aria-label="Ajouter une rune ${DOMAIN_FR[x]}">+</button></span></div>`).join('')}
      </div>
      <div class="section">
        <h2>Champs de bataille (${d.battlefields.length} / 3)</h2>
        ${d.battlefields.map((bid, i) => { const c = BY_ID.get(bid); return c ? `<div class="toggle"><a href="#/carte/${c.id}" style="color:var(--ink)">${esc(c.name)}</a><button type="button" class="round" data-bfdel="${i}" aria-label="Retirer ${esc(c.name)}">×</button></div>` : ''; }).join('')}
        ${d.battlefields.length < 3 ? `<a class="btn" href="#/deck/${d.id}/bf" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">Ajouter un champ de bataille</a>` : ''}
      </div>
      <div class="section">
        <div class="title-row"><h2>Deck principal (${mainTotal(d)} / 40)</h2><a class="btn primary" href="#/deck/${d.id}/ajout" style="display:inline-flex;align-items:center;text-decoration:none">Ajouter</a></div>
        <div class="curve" aria-label="Courbe d'énergie">${curve.map((n, i) => `<div class="curve-col"><span class="curve-n">${n || ''}</span><span class="curve-bar" style="height:${(n / maxC) * 60}px"></span><span class="curve-l">${i === 7 ? '7+' : i}</span></div>`).join('')}</div>
        ${d.championId ? `<div class="deck-line"><span class="cost-s">${BY_ID.get(d.championId)?.energy ?? ''}</span><a href="#/carte/${d.championId}" class="deck-card">${esc(BY_ID.get(d.championId)?.name || '')}</a><span class="count">Champion · 1</span></div>` : ''}
        ${groups.filter((g) => g.cards.length).map((g) => `<h3 class="deck-group">${TYPE_FR[g.t]}s (${g.cards.reduce((a, x) => a + x.n, 0)})</h3>${g.cards.map(({ c, n }) => {
          const have = ownedByName(cardKey(c));
          return `<div class="deck-line"><span class="cost-s">${c.energy ?? ''}</span><a href="#/carte/${c.id}" class="deck-card">${esc(c.name)}</a>${have < n ? `<span class="miss" title="Possédées : ${have}">manque ${n - have}</span>` : ''}
            <span class="stepper"><button type="button" class="round" data-main="${c.id}" data-d="-1" aria-label="Retirer ${esc(c.name)}">−</button><span class="n">${n}</span><button type="button" class="round primary" data-main="${c.id}" data-d="1" aria-label="Ajouter ${esc(c.name)}" ${(counts.get(cardKey(c)) || 0) >= 3 ? 'disabled' : ''}>+</button></span></div>`;
        }).join('')}`).join('')}
      </div>
      ${d.unknown.length ? `<div class="section warn-box"><h2>Cartes non reconnues</h2><p>Absentes de la base actuelle (sans doute un set plus récent). Elles sont gardées et seront reconnues automatiquement après « Chercher de nouvelles cartes » dans les Réglages, quand la source les aura ajoutées.</p>${d.unknown.map((e, i) => `<div class="deck-line"><span class="cost-s">?</span><span class="deck-card">${esc(e.name)}</span><span class="count">${{ main: 'Deck', side: 'Sideboard', champion: 'Champion', battlefields: 'Champ de bataille', runes: 'Runes' }[e.section] || ''} · ${e.n}</span><button type="button" class="round" data-unkdel="${i}" aria-label="Retirer ${esc(e.name)}">×</button></div>`).join('')}</div>` : ''}
      <div class="section">
        <div class="title-row"><h2>Sideboard (${Object.values(d.side).reduce((a, b) => a + b, 0)})</h2><a class="btn" href="#/deck/${d.id}/side" style="display:inline-flex;align-items:center;text-decoration:none">Ajouter</a></div>
        ${Object.entries(d.side).map(([cid, n]) => ({ c: BY_ID.get(cid), n })).filter((x) => x.c).sort((a, b) => (a.c.energy ?? 99) - (b.c.energy ?? 99)).map(({ c, n }) => `<div class="deck-line"><span class="cost-s">${c.energy ?? ''}</span><a href="#/carte/${c.id}" class="deck-card">${esc(c.name)}</a>
          <span class="stepper"><button type="button" class="round" data-sidec="${c.id}" data-d="-1" aria-label="Retirer ${esc(c.name)}">−</button><span class="n">${n}</span><button type="button" class="round primary" data-sidec="${c.id}" data-d="1" aria-label="Ajouter ${esc(c.name)}">+</button></span></div>`).join('') || '<p>Aucune carte.</p>'}
      </div>
      <div class="section">
        <h2>Notes</h2>
        <textarea id="dnotes" rows="3" placeholder="Plan de jeu, mulligan, idées…">${esc(d.notes)}</textarea>
      </div>
      <div class="btn-row">
        <button type="button" class="btn" id="dcopy">Copier la liste</button>
        <button type="button" class="btn" id="ddup">Dupliquer</button>
        <button type="button" class="btn danger" id="ddel">Supprimer le deck</button>
      </div>
      <p id="dmsg" class="count" aria-live="polite"></p>
    </div>`;
  const page = otherEl;
  $('#dname', page).addEventListener('change', (e) => { d.name = e.target.value.trim() || d.name; touch(d); });
  $('#dnotes', page).addEventListener('change', (e) => { d.notes = e.target.value; touch(d); });
  $('#champ', page)?.addEventListener('change', (e) => { d.championId = e.target.value || null; touch(d); renderDeck(id); });
  page.querySelector('.page').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rune],[data-bfdel],[data-main],[data-sidec],[data-unkdel],#dcopy,#ddup,#ddel');
    if (!b) return;
    if (b.dataset.rune) { const x = b.dataset.rune; d.runes[x] = Math.max(0, (d.runes[x] || 0) + Number(b.dataset.d)); }
    else if (b.dataset.bfdel) d.battlefields.splice(Number(b.dataset.bfdel), 1);
    else if (b.dataset.main) { const v = Math.max(0, (d.main[b.dataset.main] || 0) + Number(b.dataset.d)); if (v) d.main[b.dataset.main] = v; else delete d.main[b.dataset.main]; }
    else if (b.dataset.sidec) { const v = Math.max(0, (d.side[b.dataset.sidec] || 0) + Number(b.dataset.d)); if (v) d.side[b.dataset.sidec] = v; else delete d.side[b.dataset.sidec]; }
    else if (b.dataset.unkdel) d.unknown.splice(Number(b.dataset.unkdel), 1);
    else if (b.id === 'dcopy') { copyDeck(d); return; }
    else if (b.id === 'ddup') { const c = { ...JSON.parse(JSON.stringify(d)), id: Date.now().toString(36), name: `${d.name} (copie)` }; decks.push(c); touch(c); location.hash = `#/deck/${c.id}`; return; }
    else if (b.id === 'ddel') {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Touche encore pour supprimer'; return; }
      decks = decks.filter((x) => x.id !== d.id); saveDecks(); location.hash = '#/decks'; return;
    }
    touch(d);
    const y = window.scrollY; renderDeck(id); window.scrollTo(0, y);
  });
}

async function copyDeck(d) {
  try { await navigator.clipboard.writeText(deckToText(d)); $('#dmsg', otherEl).textContent = 'Liste copiée au même format que l\'import : tu peux la coller dans un message.'; }
  catch { $('#dmsg', otherEl).textContent = 'La copie n\'est pas disponible sur cet appareil.'; }
}

// ---------- Import / export de decklist (format texte « Legend: / Champion: / MainDeck: / Battlefields: / Runes: / Sideboard: ») ----------
const nameKey = (s) => norm(s).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*[-,–]\s*/g, ' , ').replace(/[^a-z0-9,!' ]/g, '').replace(/\s+/g, ' ').trim();
let NAME_INDEX = null;
function resolveName(name, types) {
  if (!NAME_INDEX || NAME_INDEX.size === 0 || NAME_INDEX._n !== CARDS.length) {
    NAME_INDEX = new Map(); NAME_INDEX._n = CARDS.length;
    for (const c of CARDS) { const k = nameKey(c.name); if (!NAME_INDEX.has(k)) NAME_INDEX.set(k, []); NAME_INDEX.get(k).push(c); }
  }
  const all = (NAME_INDEX.get(nameKey(name)) || []).filter((c) => !types || types.includes(c.type));
  return all.find((c) => !c.variant && !/\(/.test(c.name)) || all.find((c) => !c.variant) || all[0] || null;
}
const SECTION_KEYS = { legend: 'legend', champion: 'champion', maindeck: 'main', main: 'main', deck: 'main', battlefields: 'battlefields', battlefield: 'battlefields', runes: 'runes', rune: 'runes', sideboard: 'side' };
const SECTION_TYPES = { legend: ['Legend'], champion: ['Unit'], main: ['Unit', 'Spell', 'Gear'], battlefields: ['Battlefield'], runes: ['Rune'], side: ['Unit', 'Spell', 'Gear'] };

function parseDecklist(text) {
  let section = 'main', name = '';
  const entries = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) { if (!name) name = line.replace(/^#+\s*/, ''); continue; }
    const head = line.match(/^([A-Za-zÀ-ÿ ]+):\s*$/);
    if (head) { section = SECTION_KEYS[norm(head[1]).replace(/\s+/g, '')] || section; continue; }
    const m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    entries.push({ section, n: m ? Number(m[1]) : 1, name: (m ? m[2] : line).trim() });
  }
  return { name, entries };
}

function deckFromText(text) {
  const { name, entries } = parseDecklist(text);
  const legEntry = entries.find((e) => e.section === 'legend');
  const leg = legEntry && resolveName(legEntry.name, ['Legend']);
  if (!leg) return { error: legEntry ? `Légende inconnue : « ${legEntry.name} ».` : 'La liste doit contenir une section « Legend: » avec ta légende.' };
  const d = { id: Date.now().toString(36), name: name || `Deck ${baseLegendName(leg.name)}`, legendId: leg.id, championId: null, battlefields: [], runes: {}, main: {}, side: {}, unknown: [], notes: '', updatedAt: new Date().toISOString() };
  for (const e of entries) placeEntry(d, e);
  return { deck: d };
}

// Range une ligne dans le deck ; une carte absente de la base est gardée de côté et reconnue plus tard.
function placeEntry(d, e) {
  const c = resolveName(e.name, SECTION_TYPES[e.section] || null) || resolveName(e.name);
  if (e.section === 'legend') return true;
  if (!c) { d.unknown.push(e); return false; }
  if (e.section === 'champion' && !d.championId) { d.championId = c.id; if (e.n > 1) d.main[c.id] = (d.main[c.id] || 0) + e.n - 1; }
  else if (e.section === 'battlefields') { for (let i = 0; i < e.n; i++) d.battlefields.push(c.id); }
  else if (e.section === 'runes' || c.type === 'Rune') { const dom = c.domains[0]; d.runes[dom] = (d.runes[dom] || 0) + e.n; }
  else { const bag = e.section === 'side' ? d.side : d.main; bag[c.id] = (bag[c.id] || 0) + e.n; }
  return true;
}

function resolveUnknown(d) {
  if (!d.unknown?.length) return false;
  const before = d.unknown;
  d.unknown = [];
  for (const e of before) placeEntry(d, e);
  return d.unknown.length !== before.length;
}

function deckToText(d) {
  const leg = BY_ID.get(d.legendId), champ = BY_ID.get(d.championId);
  const clean = (c) => c.name.replace(/\s*\([^)]*\)\s*$/, '').replace(' - ', ', ');
  const lines = (bag) => Object.entries(bag).map(([id, n]) => BY_ID.get(id) && `${n} ${clean(BY_ID.get(id))}`).filter(Boolean);
  const unk = (sec) => (d.unknown || []).filter((e) => e.section === sec).map((e) => `${e.n} ${e.name}`);
  const bf = new Map();
  d.battlefields.forEach((id) => { const c = BY_ID.get(id); if (c) bf.set(clean(c), (bf.get(clean(c)) || 0) + 1); });
  const out = [`# ${d.name}`, '', 'Legend:', leg ? `1 ${clean(leg)}` : '', '', 'Champion:', ...(champ ? [`1 ${clean(champ)}`] : []), ...unk('champion'), '',
    'MainDeck:', ...lines(d.main), ...unk('main'), '', 'Battlefields:', ...[...bf].map(([n, k]) => `${k} ${n}`), ...unk('battlefields'), '',
    'Runes:', ...Object.entries(d.runes).filter(([, n]) => n).map(([x, n]) => `${n} ${x} Rune`)];
  const side = [...lines(d.side || {}), ...unk('side')];
  if (side.length) out.push('', 'Sideboard:', ...side);
  return out.join('\n');
}

function renderImport() {
  otherEl.innerHTML = `
    <div class="page">
      <div class="title-row" style="justify-content:flex-start"><a class="icon-btn" href="#/decks" aria-label="Retour aux decks">${icon('back')}</a><h1>Importer une liste</h1></div>
      <div class="section">
        <p>Colle une liste avec les sections Legend:, Champion:, MainDeck:, Battlefields:, Runes: et Sideboard: (une carte par ligne, précédée du nombre d'exemplaires).</p>
        <textarea id="imptext" rows="14" placeholder="Legend:&#10;1 Master Yi, Wuju Bladesman&#10;&#10;Champion:&#10;1 Master Yi, Tempered&#10;&#10;MainDeck:&#10;3 Charm&#10;…" spellcheck="false" autocapitalize="off"></textarea>
        <div class="btn-row">
          <button type="button" class="btn" id="imppaste">Coller</button>
          <button type="button" class="btn primary" id="impgo">Importer</button>
        </div>
        <p id="impmsg" class="count" aria-live="polite"></p>
      </div>
    </div>`;
  $('#imppaste', otherEl).addEventListener('click', async () => {
    try { $('#imptext', otherEl).value = await navigator.clipboard.readText(); } catch { $('#impmsg', otherEl).textContent = 'Colle la liste directement dans le champ (appui long > Coller).'; }
  });
  $('#impgo', otherEl).addEventListener('click', () => {
    const r = deckFromText($('#imptext', otherEl).value);
    if (r.error) { $('#impmsg', otherEl).textContent = r.error; return; }
    decks.push(r.deck); saveDecks();
    location.hash = `#/deck/${r.deck.id}`;
  });
}

// ---------- Duel ----------
// Règles officielles : 1v1 et chacun pour soi (3 ou 4 joueurs) = 8 points ; 2v2 = 11 points par équipe.
// L'XP est propre à chaque joueur et repart de 0 à chaque partie.
const MODES = {
  '1v1': { label: '1v1', target: 8, sides: [['Moi'], ['Adversaire']] },
  '1v1v1': { label: '1v1v1', target: 8, sides: [['Moi'], ['Adversaire 1'], ['Adversaire 2']] },
  '1v1v1v1': { label: '1v1v1v1', target: 8, sides: [['Moi'], ['Adversaire 1'], ['Adversaire 2'], ['Adversaire 3']] },
  '2v2': { label: '2v2', target: 11, sides: [['Moi', 'Partenaire'], ['Adversaire 1', 'Adversaire 2']] },
};
const duelPrefs = Object.assign({ me: 'Moi', myLegend: '', mode: '1v1', bestOf: 1, target: null }, store.get('rb.duelPrefs', {}));
let duel = store.get('rb.duel', null);
if (duel && !duel.sides) duel = null; // ancienne version
let setupDraft = null;
const saveDuel = () => store.set('rb.duel', duel);
const baseLegendName = (n) => n.replace(/\s*\([^)]*\)\s*$/, '');
const legendNames = () => [...new Set(CARDS.filter((c) => c.type === 'Legend').map((c) => baseLegendName(c.name)))].sort();
function legendCard(name) {
  if (!name) return null;
  const n = norm(name);
  const all = CARDS.filter((c) => c.type === 'Legend' && norm(baseLegendName(c.name)) === n);
  return all.find((c) => !c.variant && !/\(/.test(c.name)) || all.find((c) => !c.variant) || all[0] || null;
}
const legendThumb = (name, cls = 'leg') => {
  const c = legendCard(name);
  return `<span class="${cls}" style="background:${domColor(c?.domains[0])}">${c ? imgTag(thumbUrl(c), c.img, '') : ''}</span>`;
};
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* non supporté */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && duel && location.hash.startsWith('#/duel')) keepAwake(true); });

function renderDuel() {
  document.body.classList.toggle('duel-on', !!duel);
  if (!duel) { keepAwake(false); renderDuelSetup(); return; }
  keepAwake(true);
  renderDuelBoard();
}

function newDraft(mode) {
  const prev = setupDraft;
  const m = MODES[mode];
  const sides = m.sides.map((names, si) => names.map((n, pi) => {
    const old = prev?.sides?.[si]?.[pi];
    if (si === 0 && pi === 0) return { name: old?.name ?? duelPrefs.me, legend: old?.legend ?? duelPrefs.myLegend, deckId: old?.deckId ?? (deckById(duelPrefs.deckId) ? duelPrefs.deckId : '') };
    return { name: old?.name || '', legend: old?.legend || '', placeholder: n };
  }));
  return { mode, sides, bestOf: prev?.bestOf ?? duelPrefs.bestOf, target: m.target };
}

function renderDuelSetup() {
  if (!setupDraft) setupDraft = newDraft(MODES[duelPrefs.mode] ? duelPrefs.mode : '1v1');
  const d = setupDraft, m = MODES[d.mode];
  const legends = legendNames().map((n) => `<option value="${esc(n)}"></option>`).join('');
  const deckSel = (p) => decks.length ? `<label class="field"><span>Mon deck</span><select data-deck="1"><option value="">Aucun</option>${decks.map((dk) => `<option value="${esc(dk.id)}" ${dk.id === p.deckId ? 'selected' : ''}>${esc(dk.name)}</option>`).join('')}</select></label>` : '';
  const playerHtml = (p, si, pi) => `
    ${si === 0 && pi === 0 ? deckSel(p) : ''}
    <div class="player">
      ${legendThumb(p.legend, 'leg leg-lg')}
      <div class="player-fields">
        <label class="field"><span>${si === 0 && pi === 0 ? 'Mon nom' : 'Nom'}</span><input data-si="${si}" data-pi="${pi}" data-k="name" value="${esc(p.name)}" placeholder="${esc(p.placeholder || '')}" maxlength="24"></label>
        <label class="field"><span>Légende</span><input data-si="${si}" data-pi="${pi}" data-k="legend" list="legends" value="${esc(p.legend)}" placeholder="Choisir une légende"></label>
      </div>
    </div>`;
  const sideTitle = (si) => d.mode === '2v2' ? (si === 0 ? 'Mon équipe' : 'Équipe adverse') : si === 0 ? 'Moi' : (m.sides.length > 2 ? `Adversaire ${si}` : 'Adversaire');
  otherEl.innerHTML = `
    <form class="page" id="duelForm" autocomplete="off">
      <div class="title-row"><h1>Duel</h1><a class="btn arb-ask" href="#/arbitre">${icon('scale')} Arbitre</a><a class="btn" href="#/historique" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>Historique</a></div>
      <div class="section">
        <h2>Mode de jeu</h2>
        <div class="chips" style="flex-wrap:wrap">${Object.entries(MODES).map(([k, v]) => `<button type="button" class="chip${k === d.mode ? ' on' : ''}" data-mode="${k}" aria-pressed="${k === d.mode}">${v.label}</button>`).join('')}</div>
        <p>${d.mode === '2v2' ? '2 équipes de 2 joueurs : la première équipe à 11 points gagne. Chaque joueur garde son XP.' : `Chacun pour soi : le premier à 8 points gagne.`}</p>
      </div>
      ${d.sides.map((players, si) => `<div class="section"><h2>${sideTitle(si)}</h2>${players.map((p, pi) => playerHtml(p, si, pi)).join('')}</div>`).join('')}
      <div class="section">
        <h2>Format</h2>
        <div class="chips" style="flex-wrap:wrap">
          <button type="button" class="chip${d.bestOf === 1 ? ' on' : ''}" data-bo="1" aria-pressed="${d.bestOf === 1}">Une partie</button>
          <button type="button" class="chip${d.bestOf === 3 ? ' on' : ''}" data-bo="3" aria-pressed="${d.bestOf === 3}">Match en 3 manches (BO3)</button>
        </div>
        <label class="field"><span>Points pour gagner (règle officielle : ${m.target})</span><input id="target" type="number" inputmode="numeric" min="1" max="30" value="${d.target}"></label>
      </div>
      <datalist id="legends">${legends}</datalist>
      <button class="btn primary big" type="submit">Commencer</button>
    </form>`;
  const form = $('#duelForm', otherEl);
  form.addEventListener('change', (e) => {
    if (!e.target.dataset.deck) return;
    const dk = deckById(e.target.value), me = d.sides[0][0];
    me.deckId = dk ? dk.id : '';
    if (dk) { const lg = BY_ID.get(dk.legendId); if (lg) me.legend = baseLegendName(lg.name); }
    renderDuelSetup();
  });
  form.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'target') { d.target = Math.max(1, Number(t.value) || m.target); return; }
    if (!t.dataset.k) return;
    d.sides[t.dataset.si][t.dataset.pi][t.dataset.k] = t.value;
    if (t.dataset.k === 'legend') {
      const box = t.closest('.player').querySelector('.leg');
      box.outerHTML = legendThumb(t.value, 'leg leg-lg');
    }
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode],[data-bo]');
    if (!b) return;
    if (b.dataset.mode) setupDraft = newDraft(b.dataset.mode);
    else d.bestOf = Number(b.dataset.bo);
    renderDuelSetup();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const me = d.sides[0][0];
    Object.assign(duelPrefs, { me: me.name.trim() || 'Moi', myLegend: me.legend.trim(), deckId: me.deckId || '', mode: d.mode, bestOf: d.bestOf });
    store.set('rb.duelPrefs', duelPrefs);
    duel = {
      startedAt: new Date().toISOString(), mode: d.mode, target: d.target, bestOf: d.bestOf,
      sides: d.sides.map((players) => ({ players: players.map((p) => ({ name: p.name.trim() || p.placeholder || 'Moi', legend: legendCard(p.legend) ? baseLegendName(legendCard(p.legend).name) : p.legend.trim(), ...(p.deckId ? { deckId: p.deckId } : {}) })) })),
      games: [], undo: [],
    };
    duel.cur = freshGame();
    setupDraft = null;
    saveDuel();
    renderDuel();
  });
}

const freshGame = () => ({ pts: duel.sides.map(() => 0), xp: duel.sides.map((s) => s.players.map(() => 0)) });
const sideName = (si) => duel.sides[si].players.map((p) => p.name).join(' & ');
const winsOf = (si) => duel.games.filter((g) => g.winner === si).length;
const needed = () => Math.floor(duel.bestOf / 2) + 1;
const matchOver = () => duel.sides.some((_, si) => winsOf(si) >= needed());

function sideHtml(si, compact) {
  const side = duel.sides[si], pts = duel.cur.pts[si];
  const pct = Math.min(100, (pts / duel.target) * 100);
  const name = sideName(si);
  const bg = side.players.map((p) => legendCard(p.legend)).filter(Boolean);
  return `<section class="side${compact ? ' compact' : ''}${si === 0 ? '' : ' flip'}${bg.length ? ' has-bg' : ''}" aria-label="${esc(name)}">
    ${bg.length ? `<div class="side-bg" aria-hidden="true">${bg.map((c) => `<span>${imgTag(largeUrl(c), [c.img, thumbUrl(c)], '', false)}</span>`).join('')}</div>` : ''}
    <div class="side-head">
      ${bg.length ? '' : `<span class="legs">${side.players.map((p) => legendThumb(p.legend)).join('')}</span>`}
      <span class="side-id"><span class="side-name">${esc(name)}</span><span class="side-legend">${esc(side.players.map((p) => p.legend).filter(Boolean).join(' · '))}</span></span>
      ${duel.bestOf > 1 ? `<span class="side-wins" aria-label="Manches gagnées : ${winsOf(si)}">${'●'.repeat(winsOf(si))}${'○'.repeat(Math.max(0, needed() - winsOf(si)))}</span>` : ''}
    </div>
    <div class="score-row">
      <button type="button" class="score-btn" data-act="pts" data-si="${si}" data-d="-1" aria-label="Retirer un point à ${esc(name)}">−</button>
      <div class="score" aria-live="polite"><span class="pts">${pts}</span><span class="of">/ ${duel.target}</span></div>
      <button type="button" class="score-btn plus" data-act="pts" data-si="${si}" data-d="1" aria-label="Ajouter un point à ${esc(name)}">+</button>
    </div>
    <div class="track"><div style="width:${pct}%"></div></div>
    <div class="xp-rows">${side.players.map((p, pi) => `
      <div class="xp-row">
        <button type="button" class="xp-btn" data-act="xp" data-si="${si}" data-pi="${pi}" data-d="-1" aria-label="Retirer 1 XP à ${esc(p.name)}">−</button>
        <span class="xp"><span class="xp-l">${side.players.length > 1 ? esc(p.name) : 'XP'}</span> ${duel.cur.xp[si][pi]}</span>
        <button type="button" class="xp-btn" data-act="xp" data-si="${si}" data-pi="${pi}" data-d="1" aria-label="Ajouter 1 XP à ${esc(p.name)}">+</button>
      </div>`).join('')}
    </div>
  </section>`;
}

function renderDuelBoard() {
  const n = duel.sides.length;
  const winner = duel.cur.pts.findIndex((p) => p >= duel.target);
  const top = n === 2 ? sideHtml(1, false) : `<div class="side-grid">${sideHtml(1, true)}${sideHtml(2, true)}</div>`;
  const bottom = n === 4 ? `<div class="side-grid">${sideHtml(0, true)}${sideHtml(3, true).replace(' flip', '')}</div>` : sideHtml(0, n > 2 && duel.sides[0].players.length > 1);
  const score = duel.sides.map((_, si) => winsOf(si)).join('-');
  otherEl.innerHTML = `
    <div class="board mode-${duel.mode}">
      ${top}
      <div class="mid">
        <button type="button" class="mid-btn" data-act="undo" ${duel.undo.length ? '' : 'disabled'}>Annuler</button>
        <a class="mid-btn mid-arb" href="#/arbitre/duel" aria-label="Arbitre">${icon('scale')}</a>
        <span class="mid-info">${MODES[duel.mode].label} · ${duel.bestOf > 1 ? `Manche ${duel.games.length + 1} · ${score}` : 'Partie unique'}</span>
        <button type="button" class="mid-btn" data-act="menu">Terminer</button>
      </div>
      ${bottom}
      ${winner >= 0 ? `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="winTitle">
        <div class="overlay-box">
          <span class="legs" style="justify-content:center">${duel.sides[winner].players.map((p) => legendThumb(p.legend, 'leg leg-lg')).join('')}</span>
          <h2 id="winTitle">${esc(sideName(winner))} ${duel.sides[winner].players.length > 1 ? 'gagnent' : 'gagne'} ${duel.bestOf > 1 ? 'la manche' : 'la partie'} !</h2>
          <p>${duel.cur.pts.join(' – ')}</p>
          <button type="button" class="btn primary big" data-act="endGame" data-si="${winner}">Valider</button>
          <button type="button" class="btn" data-act="undo">Annuler le dernier point</button>
        </div>
      </div>` : ''}
      <div class="overlay" id="menu" hidden role="dialog" aria-modal="true" aria-labelledby="menuTitle">
        <div class="overlay-box">
          <h2 id="menuTitle">Terminer ${duel.bestOf > 1 ? 'la manche' : 'la partie'}</h2>
          <p>Qui remporte ${duel.bestOf > 1 ? 'la manche' : 'la partie'} (abandon) ?</p>
          ${duel.sides.map((_, si) => `<button type="button" class="btn${si === 0 ? ' primary' : ''}" data-act="endGame" data-si="${si}" data-conceded="1">${esc(sideName(si))}</button>`).join('')}
          ${duel.games.length ? '<button type="button" class="btn" data-act="saveNow">Arrêter et enregistrer le match tel quel</button>' : ''}
          <button type="button" class="btn danger" data-act="discard">Quitter sans enregistrer</button>
          <button type="button" class="btn" data-act="closeMenu">Reprendre</button>
        </div>
      </div>
    </div>`;
  otherEl.querySelector('.board').addEventListener('click', onDuelClick);
}

let confirmDiscard = false;
function onDuelClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, si = Number(b.dataset.si);
  if (act === 'pts' || act === 'xp') {
    const arr = act === 'pts' ? duel.cur.pts : duel.cur.xp[si];
    const i = act === 'pts' ? si : Number(b.dataset.pi);
    const v = Math.max(0, arr[i] + Number(b.dataset.d));
    if (v === arr[i]) return;
    duel.undo.push(JSON.stringify(duel.cur));
    if (duel.undo.length > 100) duel.undo.shift();
    arr[i] = v;
    if (navigator.vibrate) navigator.vibrate(12);
  } else if (act === 'undo') {
    const prev = duel.undo.pop();
    if (prev) duel.cur = JSON.parse(prev);
  } else if (act === 'menu') { $('#menu', otherEl).hidden = false; return; }
  else if (act === 'closeMenu') { $('#menu', otherEl).hidden = true; return; }
  else if (act === 'endGame') {
    duel.games.push({ winner: si, pts: duel.cur.pts.slice(), conceded: !!b.dataset.conceded });
    duel.cur = freshGame();
    duel.undo = [];
    if (matchOver()) { finishMatch(); return; }
  } else if (act === 'saveNow') { finishMatch(); return; }
  else if (act === 'discard') {
    if (!confirmDiscard) { confirmDiscard = true; b.textContent = 'Touche encore pour confirmer'; setTimeout(() => { confirmDiscard = false; }, 4000); return; }
    confirmDiscard = false; duel = null; saveDuel(); renderDuel(); return;
  }
  saveDuel();
  renderDuelBoard();
}

function finishMatch() {
  const w = duel.sides.map((_, si) => winsOf(si));
  const best = Math.max(...w);
  const result = w[0] === best ? (w.filter((x) => x === best).length > 1 ? 'draw' : 'win') : 'loss';
  const p = (pl) => ({ name: pl.name, legend: pl.legend, ...(pl.deckId ? { deckId: pl.deckId } : {}) });
  const record = {
    id: Date.now().toString(36), date: duel.startedAt, endedAt: new Date().toISOString(), mode: duel.mode,
    me: p(duel.sides[0].players[0]), opp: duel.mode === '1v1' ? p(duel.sides[1].players[0]) : null,
    sides: duel.sides.map((s) => ({ players: s.players.map(p) })),
    bestOf: duel.bestOf, target: duel.target, games: duel.games, wins: w, result, deckId: duel.sides[0].players[0].deckId || null,
  };
  const matches = store.get('rb.matches', []);
  matches.push(record);
  store.set('rb.matches', matches);
  const sides = duel.sides;
  duel = null; saveDuel();
  document.body.classList.remove('duel-on');
  keepAwake(false);
  const label = { win: 'Victoire', loss: 'Défaite', draw: 'Égalité' }[result];
  otherEl.innerHTML = `<div class="page">
    <h1>${label}</h1>
    <div class="section">
      ${sides.map((s, si) => `<div class="player">${s.players.map((pl) => legendThumb(pl.legend)).join('')}<div class="player-fields"><strong>${esc(s.players.map((pl) => pl.name).join(' & '))}</strong><span class="count">${esc(s.players.map((pl) => pl.legend || 'Légende non renseignée').join(' · '))}</span></div><span class="big-num">${w[si]}</span></div>`).join('')}
      <p>${record.games.map((g, i) => `Manche ${i + 1} : ${g.pts.join(' – ')}${g.conceded ? ' (abandon)' : ''}`).join('<br>')}</p>
    </div>
    <p class="count">Match enregistré dans l'<a href="#/historique">historique</a>.</p>
    <button type="button" class="btn primary big" id="again">Nouveau duel</button>
  </div>`;
  $('#again', otherEl).addEventListener('click', renderDuel);
}

// ---------- Historique des matchs ----------
const histState = Object.assign({ view: 'list', myLegend: '', oppLegend: '', opponent: '', mode: '', deck: '' }, store.get('rb.histState', {}));
let openMatch = null;
let confirmDelete = null;

// Ramène tous les matchs au même format (les tout premiers matchs 1v1 avaient un format plus simple).
function normMatch(m) {
  const sides = m.sides || [{ players: [m.me] }, { players: [m.opp] }];
  const games = (m.games || []).map((g) => g.pts ? g : { winner: g.winner === 'me' ? 0 : 1, pts: [g.me, g.opp], conceded: g.conceded });
  const wins = m.wins || sides.map((_, si) => games.filter((g) => g.winner === si).length);
  const opponents = sides.slice(1).flatMap((s) => s.players);
  const partner = sides[0].players[1] || null;
  const deck = deckById(m.deckId);
  return { ...m, mode: m.mode || '1v1', sides, games, wins, opponents, partner, myLegend: sides[0].players[0].legend || '', deckName: deck ? deck.name : '' };
}
const allMatches = () => store.get('rb.matches', []).map(normMatch).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
const RESULT_FR = { win: 'Victoire', loss: 'Défaite', draw: 'Égalité' };
const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const uniqSorted = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));

function filterMatches(ms) {
  return ms.filter((m) =>
    (!histState.myLegend || m.myLegend === histState.myLegend) &&
    (!histState.oppLegend || m.opponents.some((p) => p.legend === histState.oppLegend)) &&
    (!histState.opponent || m.opponents.some((p) => p.name === histState.opponent)) &&
    (!histState.mode || m.mode === histState.mode) &&
    (!histState.deck || m.deckName === histState.deck));
}

function statRows(ms, keysOf) {
  const map = new Map();
  for (const m of ms) {
    for (const k of new Set(keysOf(m))) {
      const r = map.get(k) || { key: k, n: 0, w: 0, l: 0, d: 0 };
      r.n++; r[m.result === 'win' ? 'w' : m.result === 'loss' ? 'l' : 'd']++;
      map.set(k, r);
    }
  }
  // Les matchups les plus difficiles d'abord : taux de victoire le plus bas, puis le plus de matchs.
  return [...map.values()].map((r) => ({ ...r, rate: r.n ? r.w / r.n : 0 })).sort((a, b) => a.rate - b.rate || b.n - a.n);
}

const deckLegendName = (deckName) => { const d = decks.find((x) => x.name === deckName); const l = d && BY_ID.get(d.legendId); return l ? baseLegendName(l.name) : ''; };

function renderHistory() {
  const all = allMatches();
  const ms = filterMatches(all);
  const sel = (id, label, values, cur) => `<label class="field"><span>${label}</span><select id="${id}"><option value="">Tous</option>${values.map((v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  const views = [['list', 'Matchs'], ['myLegend', 'Mes légendes'], ['deck', 'Mes decks'], ['oppLegend', 'Légendes adverses'], ['opponent', 'Adversaires']];
  const total = statRows(ms, () => ['all'])[0];
  const nFilters = ['myLegend', 'deck', 'oppLegend', 'opponent', 'mode'].filter((k) => histState[k]).length;
  let body;
  if (!all.length) body = '<p class="empty">Aucun match enregistré pour l\'instant. Lance un duel depuis l\'onglet Duel : le résultat arrivera ici automatiquement.</p>';
  else if (!ms.length) body = '<p class="empty">Aucun match ne correspond à ces filtres.</p>';
  else if (histState.view === 'list') body = `<div class="matches">${ms.map(matchHtml).join('')}</div>`;
  else {
    const keysOf = { deck: (m) => [m.deckName || 'Deck non renseigné'], myLegend: (m) => [m.myLegend || 'Légende non renseignée'], oppLegend: (m) => m.opponents.map((p) => p.legend || 'Légende non renseignée'), opponent: (m) => m.opponents.map((p) => p.name) }[histState.view];
    const rows = statRows(ms, keysOf);
    body = `<p class="count">Classé du plus difficile au plus facile. Touche une ligne pour voir les matchs.</p><div class="matches">${rows.map((r) => `
      <button type="button" class="stat-line" data-drill="${esc(r.key)}">
        ${histState.view === 'opponent' ? '' : histState.view === 'deck' ? legendThumb(deckLegendName(r.key)) : legendThumb(r.key)}
        <span class="stat-main"><span class="stat-name">${esc(r.key)}</span><span class="count">${r.n} match${r.n > 1 ? 's' : ''} · ${r.w} V · ${r.l} D${r.d ? ` · ${r.d} É` : ''}</span>
        <span class="bar" aria-hidden="true"><span style="width:${Math.round(r.rate * 100)}%"></span></span></span>
        <span class="rate ${r.rate < 0.5 ? 'bad' : ''}">${Math.round(r.rate * 100)}%</span>
      </button>`).join('')}</div>`;
  }
  otherEl.innerHTML = `
    <div class="page">
      <div class="title-row" style="justify-content:flex-start"><a class="icon-btn" href="#/duel" aria-label="Retour au duel">${icon('back')}</a><h1>Historique</h1></div>
      ${all.length ? `<div class="stats">
        <div class="stat"><span class="big">${ms.length}</span><span>match${ms.length > 1 ? 's' : ''}</span></div>
        <div class="stat"><span class="big">${total ? total.w : 0}–${total ? total.l : 0}</span><span>victoires – défaites</span></div>
        <div class="stat"><span class="big">${total ? Math.round(total.rate * 100) : 0}%</span><span>de victoires</span></div>
      </div>
      <div class="chips" style="flex-wrap:wrap">${views.map(([k, l]) => `<button type="button" class="chip${histState.view === k ? ' on' : ''}" data-view="${k}" aria-pressed="${histState.view === k}">${l}</button>`).join('')}</div>
      <details class="section" ${nFilters ? 'open' : ''}>
        <summary>Filtres${nFilters ? ` (${nFilters})` : ''}</summary>
        ${sel('f-myLegend', 'Ma légende', uniqSorted(all.map((m) => m.myLegend)), histState.myLegend)}
        ${sel('f-deck', 'Mon deck', uniqSorted(all.map((m) => m.deckName)), histState.deck)}
        ${sel('f-oppLegend', 'Légende adverse', uniqSorted(all.flatMap((m) => m.opponents.map((p) => p.legend))), histState.oppLegend)}
        ${sel('f-opponent', 'Adversaire', uniqSorted(all.flatMap((m) => m.opponents.map((p) => p.name))), histState.opponent)}
        ${sel('f-mode', 'Mode', uniqSorted(all.map((m) => m.mode)), histState.mode)}
        ${nFilters ? '<button type="button" class="btn" id="f-reset">Effacer les filtres</button>' : ''}
      </details>` : ''}
      ${body}
    </div>`;
  const page = otherEl.firstElementChild;
  page.addEventListener('change', (e) => {
    if (e.target.dataset.setdeck) {
      const ms = store.get('rb.matches', []);
      const rec = ms.find((x) => x.id === e.target.dataset.setdeck);
      if (rec) { rec.deckId = e.target.value || null; store.set('rb.matches', ms); renderHistory(); }
      return;
    }
    const k = e.target.id?.startsWith('f-') && e.target.id.slice(2);
    if (k) { histState[k] = e.target.value; store.set('rb.histState', histState); renderHistory(); }
  });
  page.addEventListener('click', onHistoryClick);
}

function onHistoryClick(e) {
  const b = e.target.closest('[data-view],[data-drill],[data-open],[data-del],#f-reset');
  if (!b) return;
  if (b.id === 'f-reset') Object.assign(histState, { myLegend: '', oppLegend: '', opponent: '', mode: '', deck: '' });
  else if (b.dataset.view) histState.view = b.dataset.view;
  else if (b.dataset.drill != null) { histState[histState.view] = /non renseigné/.test(b.dataset.drill) ? '' : b.dataset.drill; histState.view = 'list'; }
  else if (b.dataset.open) openMatch = openMatch === b.dataset.open ? null : b.dataset.open;
  else if (b.dataset.del) {
    if (confirmDelete !== b.dataset.del) { confirmDelete = b.dataset.del; b.textContent = 'Touche encore pour supprimer'; setTimeout(() => { confirmDelete = null; }, 4000); return; }
    store.set('rb.matches', store.get('rb.matches', []).filter((m) => m.id !== b.dataset.del));
    confirmDelete = null; openMatch = null;
  }
  store.set('rb.histState', histState);
  renderHistory();
}

function matchHtml(m) {
  const me = m.sides[0].players.map((p) => p.name).join(' & ');
  const opp = m.sides.slice(1).map((s) => s.players.map((p) => p.name).join(' & ')).join(' · ');
  const open = openMatch === m.id;
  return `<article class="match ${m.result}">
    <button type="button" class="match-head" data-open="${esc(m.id)}" aria-expanded="${open}">
      <span class="legs">${legendThumb(m.myLegend)}</span>
      <span class="match-main">
        <span class="match-title"><span class="res">${RESULT_FR[m.result] || ''}</span> ${m.wins.join('–')} <span class="count">· ${esc(MODES[m.mode]?.label || m.mode)}</span></span>
        <span class="count">contre ${esc(opp)}${m.deckName ? ` · ${esc(m.deckName)}` : ''}</span>
        <span class="count">${esc(fmtDate(m.date))}</span>
      </span>
      <span class="legs">${m.opponents.map((p) => legendThumb(p.legend)).join('')}</span>
    </button>
    ${open ? `<div class="match-body">
      <p><strong>${esc(me)}</strong> : ${esc(m.sides[0].players.map((p) => p.legend || 'légende non renseignée').join(' · '))}</p>
      ${m.sides.slice(1).map((s) => `<p><strong>${esc(s.players.map((p) => p.name).join(' & '))}</strong> : ${esc(s.players.map((p) => p.legend || 'légende non renseignée').join(' · '))}</p>`).join('')}
      <p>${m.games.map((g, i) => `Manche ${i + 1} : ${g.pts.join(' – ')}${g.conceded ? ' (abandon)' : ''}`).join('<br>') || 'Aucune manche jouée'}</p>
      <label class="field"><span>Deck utilisé</span><select data-setdeck="${esc(m.id)}"><option value="">Non renseigné</option>${decks.map((dk) => `<option value="${esc(dk.id)}" ${dk.id === m.deckId ? 'selected' : ''}>${esc(dk.name)}</option>`).join('')}</select></label>
      <button type="button" class="btn danger" data-del="${esc(m.id)}">Supprimer ce match</button>
    </div>` : ''}
  </article>`;
}

// ---------- Pages à venir ----------
const SOON = {
};

// ---------- Routage ----------
let listDirty = false;
function route() {
  const [, page = 'cartes', arg] = location.hash.split('/');
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (page === 'carte' || page === 'reglages' || page === 'compte' || page === 'nouveautes' ? 'cartes' : page === 'deck' || page === 'meta' ? 'decks' : page === 'historique' || page === 'arbitre' || page === 'regles' ? 'duel' : page)));
  if (page !== 'duel') document.body.classList.remove('duel-on');
  if (page === 'cartes') {
    otherEl.hidden = true; listEl.hidden = false;
    if (listDirty) { listDirty = false; const keep = shown; refreshList(); renderMore(keep); }
    requestAnimationFrame(() => window.scrollTo(0, listScroll));
    return;
  }
  if (!listEl.hidden) listScroll = window.scrollY;
  listEl.hidden = true; otherEl.hidden = false;
  if (page === 'carte') renderDetail(arg);
  else if (page === 'reglages') renderSettings();
  else if (page === 'compte') renderAccount();
  else if (page === 'nouveautes') renderChangelog();
  else if (page === 'meta') renderMeta(arg);
  else if (page === 'duel') renderDuel();
  else if (page === 'historique') renderHistory();
  else if (page === 'arbitre') renderArbiter(arg, location.hash.split('/')[3]);
  else if (page === 'regles') renderRulesLib(arg, location.hash.split('/')[3]);
  else if (page === 'decks') { if (arg === 'nouveau') renderPicker('legend', null); else if (arg === 'import') renderImport(); else renderDecks(); }
  else if (page === 'deck') renderDeck(decodeURIComponent(arg || ''), location.hash.split('/')[3]);
  else if (page === 'collection') { if (arg) renderSet(decodeURIComponent(arg)); else renderCollection(); }
  else if (SOON[page]) otherEl.innerHTML = `<div class="soon"><h1>${SOON[page][0]}</h1><p>${SOON[page][1]}</p><p>Bientôt disponible.</p></div>`;
  else { location.hash = '#/cartes'; return; }
  window.scrollTo(0, 0);
}

// ---------- Démarrage ----------
async function start() {
  applyAccent();
  const view = $('#view');
  view.append(listEl, otherEl);
  otherEl.hidden = true;
  listEl.innerHTML = '<p class="empty">Chargement des cartes…</p>';
  try { await loadCards(); await migrateIds(); }
  catch { listEl.innerHTML = '<p class="empty">Impossible de charger les cartes. Vérifie ta connexion pour le tout premier lancement.</p>'; return; }
  buildList();
  refreshList();
  window.addEventListener('hashchange', route);
  // Toucher l'onglet déjà actif recharge la page (ex. revenir au départ du duel).
  document.querySelector('.tabbar').addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && a.getAttribute('href') === location.hash) route(); });
  if (!location.hash) history.replaceState(null, '', '#/cartes');
  route();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  // Quand une nouvelle version est installée, on recharge une fois pour que tous les fichiers soient à jour ensemble.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
// On démarre une fois tous les scripts chargés (l'arbitre est dans un fichier à part).
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
