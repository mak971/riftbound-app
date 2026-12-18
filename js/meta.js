/* Michui Rift · Méta du set en cours : cartes incontournables, meilleures decklists de tournoi et matchups par légende.
   Données : instantané hebdomadaire de BoundRift (data/meta.json, généré par tools/build_meta.py), disponible hors connexion. */
'use strict';

let META = null, metaPromise = null;
function loadMeta() {
  if (!metaPromise) metaPromise = fetch('data/meta.json').then((r) => r.json()).then((m) => (META = m)).catch((e) => { metaPromise = null; throw e; });
  return metaPromise;
}
const metaSlug = (name) => norm(baseLegendName(name).replace(' - ', ', ')).replace(/'/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const metaFor = (legCard) => (META && legCard ? META.legends[metaSlug(legCard.name)] : null);
const pctTxt = (x) => `${Math.round(x)} %`;
const wrTxt = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);
const placeTxt = (p) => (p === 1 ? '1er' : p ? `Top ${p <= 4 ? 4 : p <= 8 ? 8 : p <= 16 ? 16 : p}` : '');
const metaCardName = (id) => BY_ID.get(id)?.name || '?';
const legendByMetaName = (n) => legendCard(n.replace(', ', ' - ')) || legendCard(n);

function metaSourceNote() {
  return `<p class="arb-note">Données de tournoi du set ${esc(META.set)} (depuis le ${esc(frDay(META.start))}), source <a href="${esc(META.sourceUrl)}" target="_blank" rel="noopener">${esc(META.source)}</a>, mises à jour le ${esc(frDay(META.built))}.</p>`;
}

// ---------- Liste des légendes ----------
async function renderMeta(slug) {
  otherEl.innerHTML = '<p class="empty">Chargement du méta…</p>';
  try { await loadMeta(); } catch { otherEl.innerHTML = '<p class="empty">Données du méta indisponibles.</p>'; return; }
  if (slug) { renderMetaLegend(decodeURIComponent(slug)); return; }
  const list = Object.entries(META.legends).sort((a, b) => b[1].decks - a[1].decks);
  const total = list.reduce((a, [, l]) => a + l.decks, 0);
  otherEl.innerHTML = `
    <div class="detail-top">
      <a class="icon-btn" href="#/decks" aria-label="Retour aux decks">${icon('back')}</a>
      <h1 style="font-size:20px">Méta ${esc(META.set)}</h1>
    </div>
    <div class="page" style="padding-top:0">
      ${metaSourceNote()}
      <div class="matches">${list.map(([s, l]) => `<a class="stat-line" href="#/meta/${s}" style="text-decoration:none;color:inherit">
        ${legendThumb(baseLegendName(legendByMetaName(l.name)?.name || l.name))}
        <span class="stat-main"><span class="stat-name">${esc(l.name)}</span>
        <span class="count">${l.decks} decks (${pctTxt((l.decks / total) * 100)} du méta) · victoires ${wrTxt(l.winRate)}</span></span>
      </a>`).join('')}</div>
    </div>`;
}

// ---------- Fiche d'une légende ----------
function renderMetaLegend(slug) {
  const l = META.legends[slug];
  if (!l) { otherEl.innerHTML = `<div class="detail-top"><a class="icon-btn" href="#/meta" aria-label="Retour">${icon('back')}</a></div><p class="empty">Pas assez de decks de tournoi pour cette légende dans le set en cours.</p>`; return; }
  const leg = legendByMetaName(l.name);
  const mu = l.matchups.filter((m) => m.n >= 30).sort((a, b) => b.wr - a.wr);
  const muRow = (m) => `<div class="mu-row"><span>${esc(m.opp)}</span><span class="mu-bar"><span style="width:${m.wr * 100}%;background:${m.wr >= 0.5 ? 'var(--calm)' : 'var(--fury)'}"></span></span><b>${wrTxt(m.wr)}</b><small>${m.n}</small></div>`;
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:18px">${esc(l.name)}</h1>
    </div>
    <div class="page" style="padding-top:0">
      <div class="deck-hero">
        ${legendThumb(baseLegendName(leg?.name || l.name), 'leg leg-xl')}
        <div class="stat-main">
          <span class="stat-name">${esc(l.name)}</span>
          <span class="count">${l.decks} decks de tournoi · ${l.pilots || '?'} joueurs · ${l.events || '?'} tournois</span>
          <span class="count">Taux de victoire : <b style="color:var(--ink)">${wrTxt(l.winRate)}</b> sur ${l.games || 0} parties</span>
        </div>
      </div>
      <div class="section">
        <h2>Cartes incontournables</h2>
        <p>Part des decks de tournoi qui jouent la carte, et nombre moyen d'exemplaires.</p>
        ${l.staples.filter((s) => s.id && BY_ID.get(s.id)?.type !== 'Rune').slice(0, 30).map((s) => {
          const c = BY_ID.get(s.id), have = c ? ownedByName(cardKey(c)) : 0;
          return `<div class="deck-line"><span class="cost-s">${c?.energy ?? ''}</span><a href="#/carte/${s.id}" class="deck-card">${esc(c?.name || s.rid)}</a><span class="count">${pctTxt(s.pct)} · ×${s.avg.toFixed(1)}</span>${have ? '' : '<span class="miss">pas à moi</span>'}</div>`;
        }).join('')}
      </div>
      <div class="section">
        <h2>Meilleures listes du set</h2>
        ${l.top.map((t, i) => `<div class="meta-list">
          <div class="meta-list-head"><span class="place">${esc(placeTxt(t.placement))}</span><span class="stat-main"><span class="stat-name">${esc(t.event || 'Tournoi')}</span><span class="count">${esc(frDay(t.date || ''))} · ${t.size || '?'} joueurs · ${esc(t.author || '')}</span></span></div>
          <details><summary class="count">Voir la liste</summary><p class="meta-cards">${esc(metaListText(t))}</p></details>
          <button type="button" class="btn small" data-imp="${i}">Copier dans mes decks</button>
        </div>`).join('') || '<p>Aucune liste publiée.</p>'}
      </div>
      ${mu.length ? `<div class="section">
        <h2>Matchups</h2>
        <p>Taux de victoire de ${esc(l.name)} contre chaque légende (nombre de parties à droite).</p>
        ${mu.map(muRow).join('')}
      </div>` : ''}
      ${metaSourceNote()}
      <p id="metaMsg" class="count" aria-live="polite"></p>
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/meta'; });
  otherEl.querySelectorAll('[data-imp]').forEach((b) => b.addEventListener('click', () => {
    const d = deckFromMeta(l, l.top[Number(b.dataset.imp)], leg);
    decks.push(d); saveDecks();
    location.hash = `#/deck/${d.id}`;
  }));
}

function metaListText(t) {
  const part = (bag) => Object.entries(bag).map(([id, n]) => `${n} ${metaCardName(id)}`).join(', ');
  return [
    t.champion.length ? `Champion : ${t.champion.map(metaCardName).join(', ')}` : '',
    `Deck : ${part(t.main)}`,
    `Champs de bataille : ${t.battlefields.map(metaCardName).join(', ')}`,
    Object.keys(t.runes).length ? `Runes : ${part(t.runes)}` : '',
    Object.keys(t.side).length ? `Sideboard : ${part(t.side)}` : '',
  ].filter(Boolean).join('\n');
}

function deckFromMeta(l, t, leg) {
  const runes = {};
  for (const [id, n] of Object.entries(t.runes)) { const dom = BY_ID.get(id)?.domains[0]; if (dom) runes[dom] = (runes[dom] || 0) + n; }
  return {
    id: Date.now().toString(36), name: `${baseLegendName(leg?.name || l.name).split(' - ')[0]} · ${placeTxt(t.placement)} ${t.event || ''}`.slice(0, 40).trim(),
    legendId: leg?.id || t.legendId, championId: t.champion[0] || null, battlefields: [...t.battlefields], runes,
    main: { ...t.main }, side: { ...t.side }, unknown: [...(t.unknown || [])],
    notes: `Liste de ${t.author || '?'} : ${placeTxt(t.placement)} au ${t.event || 'tournoi'} (${t.size || '?'} joueurs, ${frDay(t.date || '')}). Source : ${META.source}.`,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Comparaison d'un deck avec le méta (dans l'éditeur) ----------
function deckMetaHtml(d) {
  const leg = BY_ID.get(d.legendId);
  if (!META) { loadMeta().then(() => { if (location.hash === `#/deck/${d.id}`) { const y = window.scrollY; renderDeck(d.id); window.scrollTo(0, y); } }).catch(() => {}); return ''; }
  const l = metaFor(leg);
  const actions = `<div class="btn-row">${l ? `<a class="btn" href="#/meta/${metaSlug(leg.name)}">Méta de la légende</a>` : ''}<a class="btn arb-ask" href="#/arbitre/deck/${esc(d.id)}">${icon('scale')} Conseils IA</a></div>`;
  if (!l) return `<div class="section"><h2>Comparaison avec le méta</h2><p>Pas assez de decks de tournoi pour cette légende dans le set ${esc(META.set)}.</p>${actions}</div>`;
  const counts = deckCounts(d);
  const inDeck = new Set([...counts.keys()]);
  const byName = new Map(l.staples.filter((s) => s.id && BY_ID.get(s.id)).map((s) => [cardKey(BY_ID.get(s.id)), s]));
  const missing = [...byName].filter(([n, s]) => s.pct >= 50 && !inDeck.has(n) && BY_ID.get(s.id).type !== 'Battlefield' && BY_ID.get(s.id).type !== 'Rune' && BY_ID.get(s.id).super !== 'Champion');
  const rare = [...counts.keys()].filter((n) => !byName.has(n) || byName.get(n).pct < 15);
  const buy = [...byName].filter(([n, s]) => s.pct >= 50 && ownedByName(n) < Math.min(3, Math.round(s.avg)) && BY_ID.get(s.id).type !== 'Rune');
  const line = ([n, s]) => `<li><a href="#/carte/${s.id}">${esc(n)}</a> <span class="count">${pctTxt(s.pct)} des decks, ×${s.avg.toFixed(1)}</span></li>`;
  return `<div class="section">
    <h2>Comparaison avec le méta ${esc(META.set)}</h2>
    <p>${l.decks} decks de tournoi avec cette légende · victoires ${wrTxt(l.winRate)}.</p>
    ${missing.length ? `<h3 class="deck-group">Incontournables absents de ton deck</h3><ul class="meta-ul">${missing.slice(0, 10).map(line).join('')}</ul>` : '<p>Tu joues tous les incontournables (plus de 50 % des decks).</p>'}
    ${rare.length ? `<h3 class="deck-group">Tes choix peu joués en tournoi</h3><ul class="meta-ul">${rare.map((n) => `<li>${esc(n)} <span class="count">${byName.has(n) ? `${pctTxt(byName.get(n).pct)} des decks` : 'rarement ou jamais joué'}</span></li>`).join('')}</ul>` : ''}
    ${buy.length ? `<details><summary class="count" style="cursor:pointer">Incontournables à compléter dans ta collection (${buy.length})</summary><ul class="meta-ul">${buy.map(([n, s]) => `<li>${esc(n)} <span class="count">tu en as ${ownedByName(n)}, joué ×${s.avg.toFixed(1)} en moyenne</span></li>`).join('')}</ul></details>` : ''}
    ${actions}
  </div>`;
}

// ---------- Contexte pour le conseiller IA ----------
function deckAdviceContext(d) {
  const leg = BY_ID.get(d.legendId);
  const l = metaFor(leg);
  const parts = [`Player's deck "${d.name}" (legend ${leg ? baseLegendName(leg.name) : '?'}):\n${deckToText(d)}`];
  const issues = validateDeck(d);
  parts.push(issues.length ? `Deck construction issues detected by the app: ${issues.join(' ')}` : 'The app finds this deck legal.');
  const miss = missingCards(d);
  if (miss.length) parts.push(`Cards of this deck missing from the player's collection: ${miss.map((x) => `${x.need} ${x.name}`).join(', ')}.`);
  if (l) {
    parts.push(`Tournament meta for this legend, set ${META.set} (source ${META.source}, updated ${META.built}): ${l.decks} tournament decks, win rate ${wrTxt(l.winRate)} over ${l.games} games.`);
    parts.push(`Most played cards (share of decks, average copies): ${l.staples.filter((s) => s.id && BY_ID.get(s.id)?.type !== 'Rune').slice(0, 35).map((s) => `${metaCardName(s.id)} ${Math.round(s.pct)}% x${s.avg.toFixed(1)} (player owns ${ownedByName(cardKey(BY_ID.get(s.id)))})`).join('; ')}.`);
    l.top.slice(0, 3).forEach((t) => parts.push(`Top list: ${placeTxt(t.placement)} at ${t.event} (${t.size} players, ${t.date}):\n${metaListText(t)}`));
    const mu = l.matchups.filter((m) => m.n >= 30).sort((a, b) => a.wr - b.wr);
    if (mu.length) parts.push(`Meta matchups of this legend (win rate, games): ${mu.map((m) => `${m.opp} ${wrTxt(m.wr)} (${m.n})`).join('; ')}.`);
  } else parts.push('No tournament meta data for this legend in the current set.');
  const ms = allMatches().filter((m) => m.deckId === d.id || (leg && m.myLegend === baseLegendName(leg.name)));
  if (ms.length) {
    const by = new Map();
    for (const m of ms) for (const o of m.opponents) { const k = o.legend || 'unknown'; const r = by.get(k) || { w: 0, l: 0 }; if (m.result === 'win') r.w++; else if (m.result === 'loss') r.l++; by.set(k, r); }
    parts.push(`Player's own match history with this deck or legend (${ms.length} matches), by opponent legend: ${[...by].map(([k, r]) => `${k} ${r.w}W-${r.l}L`).join('; ')}.`);
  } else parts.push('No recorded matches with this deck yet.');
  return parts.join('\n\n');
}
