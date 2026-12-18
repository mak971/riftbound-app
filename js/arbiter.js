/* Riftbound · Arbitre IA et bibliothèque de règles.
   Les règles sont livrées avec l'appli (hors connexion). L'arbitre appelle l'API Claude directement
   depuis le téléphone, avec la clé API de l'utilisateur, gardée uniquement sur cet appareil. */
'use strict';

const ARB_MODEL = 'claude-opus-5-5';
const ARB_EFFORTS = { low: 'Rapide', medium: 'Normal', high: 'Approfondi' };
// Prix publics de Claude Opus 5.5, en dollars par million de tokens (estimation affichée sous chaque réponse).
const ARB_PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
const KIND_FR = { rules: 'Règles', faq: 'FAQ officielle', errata: 'Errata', patch: 'Notes de patch', banlist: 'Bannissements', community: 'Rulings communautaires (non officiels)' };

const arbSettings = Object.assign({ key: '', effort: 'medium' }, store.get('rb.arbiter.settings', {}));
const saveArbSettings = () => store.set('rb.arbiter.settings', arbSettings);

// ---------- Bibliothèque de règles ----------
const RULES = { ready: null, index: null, docs: new Map(), chunks: [], byId: new Map(), rulings: null, df: new Map(), avgLen: 1 };
const STOP = new Set('a an and are as at be by can do does for from has have if in is it its of on or that the their them then there this to was what when where which who will with you your i my me we our not no'.split(' '));
const tokenize = (s) => norm(s).replace(/[^a-z0-9.\s]/g, ' ').split(/\s+/)
  .map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w && !STOP.has(w))
  .map((w) => (/^\d/.test(w) ? w : w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1')));

function loadRules() {
  if (RULES.ready) return RULES.ready;
  RULES.ready = (async () => {
    const get = async (f) => (await fetch(`data/rules/${f}`)).json();
    const [index, core, tournament, docs, rulings] = await Promise.all(['index.json', 'core.json', 'tournament.json', 'docs.json', 'rulings.json'].map(get));
    RULES.index = index;
    RULES.rulings = rulings;
    const add = (c) => { c.tok = tokenize(`${c.head} ${c.text}`); RULES.chunks.push(c); RULES.byId.set(c.id, c); };
    for (const d of [core, tournament]) {
      RULES.docs.set(d.id, d);
      let section = '';
      for (const r of d.rules) {
        if (!r.n.includes('.') && r.t.length < 60 && !/[.:]$/.test(r.t)) section = r.t;
        add({ id: `${d.id}:${r.n}`, doc: d.id, kind: 'rules', ref: r.n, head: `${d.title} ${r.n}`, section, text: r.t });
      }
    }
    for (const d of docs) {
      RULES.docs.set(d.id, d);
      d.chunks.forEach((c, i) => add({ id: `${d.id}:${i}`, doc: d.id, kind: d.kind, ref: String(i), head: c.h || d.title, text: c.t }));
    }
    RULES.docs.set('rulings', { id: 'rulings', title: 'Community rulings (riftboundfaq.com)', kind: 'community', date: rulings.date, url: 'https://www.riftboundfaq.com/' });
    rulings.cards.forEach((card, ci) => card.items.forEach((it, i) => add({
      id: `rulings:${ci}.${i}`, doc: 'rulings', kind: 'community', ref: `${ci}.${i}`, head: card.card, card: card.card, url: card.url,
      text: `${it.q}\n${it.a}`,
    })));
    let total = 0;
    for (const c of RULES.chunks) { total += c.tok.length; for (const w of new Set(c.tok)) RULES.df.set(w, (RULES.df.get(w) || 0) + 1); }
    RULES.avgLen = total / RULES.chunks.length;
  })();
  RULES.ready.catch(() => { RULES.ready = null; });
  return RULES.ready;
}

const docTitle = (id) => RULES.docs.get(id)?.title || id;
const docDate = (id) => RULES.docs.get(id)?.date || RULES.index?.documents.find((d) => d.id === id)?.date || '';
const chunkLabel = (c) => (c.kind === 'rules' ? `${c.doc === 'core' ? 'Core Rules' : 'Tournament Rules'} ${c.ref}` : `${docTitle(c.doc)} · ${c.head.length > 90 ? `${c.head.slice(0, 88)}…` : c.head}`);
const chunkHref = (c) => `#/regles/${c.doc}/${encodeURIComponent(c.ref)}`;

// Recherche plein texte (BM25), avec un bonus pour les numéros de règle cités tels quels.
function searchRules(query, { kinds = null, limit = 8 } = {}) {
  const q = tokenize(query);
  if (!q.length) return [];
  const N = RULES.chunks.length, k1 = 1.2, b = 0.75;
  const nums = new Set((query.match(/\b\d{3}(?:\.[0-9a-z]+)*\b/g) || []));
  const scored = [];
  for (const c of RULES.chunks) {
    if (kinds && !kinds.includes(c.kind)) continue;
    let s = 0;
    const tf = new Map();
    for (const w of c.tok) tf.set(w, (tf.get(w) || 0) + 1);
    for (const w of q) {
      const f = tf.get(w);
      if (!f) continue;
      const df = RULES.df.get(w) || 1;
      s += Math.log(1 + (N - df + 0.5) / (df + 0.5)) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * c.tok.length / RULES.avgLen));
    }
    if (c.kind === 'rules' && nums.has(c.ref)) s += 50;
    if (s > 0) scored.push([s, c]);
  }
  return scored.sort((a, b2) => b2[0] - a[0]).slice(0, limit).map(([, c]) => c);
}

// Une règle et toutes ses sous-règles (ex. 103.3 → 103.3.a, 103.3.a.1…).
function ruleWithChildren(doc, n) {
  const d = RULES.docs.get(doc);
  if (!d?.rules) return [];
  const clean = String(n).trim().replace(/\.$/, '');
  return d.rules.filter((r) => r.n === clean || r.n.startsWith(`${clean}.`)).map((r) => RULES.byId.get(`${doc}:${r.n}`));
}

// ---------- Cartes pour l'arbitre ----------
const symText = (s) => s.replace(/:rb_energy_(\d+):/g, '[$1]').replace(/:rb_might:/g, '[M]').replace(/:rb_exhaust:/g, '[E]')
  .replace(/:rb_rune_rainbow:/g, '[A]').replace(/:rb_rune_([a-z]+):/g, (_, d) => `[${d[0].toUpperCase()}${d.slice(1)} power]`);
function cardPlain(c) {
  const stats = [c.energy != null ? `Energy ${c.energy}` : '', c.might != null ? `Might ${c.might}` : '', c.power != null ? `Power ${c.power}` : ''].filter(Boolean).join(', ');
  return [
    `${c._base} — ${[c.super, c.type].filter(Boolean).join(' ')}${c.domains.length ? ` (${c.domains.join('/')})` : ''}`,
    stats, c.tags.length ? `Tags: ${c.tags.join(', ')}` : '',
    ...c.text.map(symText),
    `Set: ${c.setName} ${c.rid.toUpperCase()}`,
  ].filter(Boolean).join('\n');
}
function findCards(name) {
  const k = norm(name).replace(/\s*[-,–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const key = (c) => norm(c._base).replace(/\s*[-,–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  let hits = CARDS.filter((c) => !c.variant && key(c) === k);
  if (!hits.length) hits = CARDS.filter((c) => !c.variant && key(c).includes(k)).slice(0, 5);
  const seen = new Set();
  return hits.filter((c) => { const s = `${c._base}|${c.type}`; if (seen.has(s)) return false; seen.add(s); return true; });
}
const sameName = (a, b) => norm(a).replace(/[’']/g, "'").replace(/\s*[-,–]\s*/g, ' ') === norm(b).replace(/[’']/g, "'").replace(/\s*[-,–]\s*/g, ' ');
function cardBlocks(c) {
  const blocks = [searchResult(`rb:card:${c.id}`, `Card: ${c._base}`, [`[Card text in this app's database] ${cardPlain(c)}`])];
  const err = RULES.chunks.filter((x) => x.kind === 'errata' && sameName(x.head, c._base));
  for (const e of err) blocks.push(chunkResult(e));
  const banned = RULES.chunks.filter((x) => x.kind === 'banlist' && x.text.split('\n').some((l) => sameName(l, c._base)));
  if (banned.length) blocks.push(searchResult(`rb:legality:${c.id}`, `Legality: ${c._base}`, [`${c._base} is listed as banned in: ${[...new Set(banned.map((x) => `${docTitle(x.doc)} (${docDate(x.doc)})`))].join('; ')}.`]));
  const rul = RULES.chunks.filter((x) => x.kind === 'community' && sameName(x.card, c._base));
  for (const r of rul.slice(0, 6)) blocks.push(chunkResult(r));
  return blocks;
}

// Cartes citées dans la question (noms anglais complets ou noms de base d'au moins 5 lettres).
function cardsInText(text) {
  const t = ` ${norm(text).replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ')} `;
  const found = new Map();
  const names = [...new Set(CARDS.filter((c) => !c.variant && c.type !== 'Rune').map((c) => c._base))].sort((a, b) => b.length - a.length);
  for (const n of names) {
    const k = norm(n).replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (k.length < 5) continue;
    if (t.includes(` ${k} `) && ![...found.keys()].some((f) => f.includes(k))) found.set(k, n);
    if (found.size >= 6) break;
  }
  return [...found.values()].map((n) => findCards(n)[0]).filter(Boolean);
}

// ---------- Blocs envoyés à Claude ----------
function searchResult(source, title, texts) {
  return { type: 'search_result', source, title, content: texts.map((t) => ({ type: 'text', text: t })), citations: { enabled: true } };
}
function chunkResult(c) {
  const date = docDate(c.doc);
  const prefix = c.kind === 'rules' ? `[${chunkLabel(c)}]${c.section ? ` (section: ${c.section})` : ''}` : `[${chunkLabel(c)}]`;
  return searchResult(`rb:${c.id}`, `${chunkLabel(c)}${date ? ` — ${date}` : ''}${c.kind === 'community' ? ' — UNOFFICIAL' : ''}`, [`${prefix} ${c.text}`]);
}
function rulesResult(list, title) {
  // Plusieurs règles d'un même passage : un bloc de texte par règle pour des citations précises.
  const first = list[0];
  return searchResult(`rb:${first.id}`, `${title} — ${docDate(first.doc)}`, list.map((c) => `[${chunkLabel(c)}] ${c.text}`));
}

const TOOLS = [
  {
    name: 'search_rules',
    description: 'Full-text search (English keywords) across the official Riftbound Core Rules, Tournament Rules, the official FAQ, card errata, Core Rules patch notes (one per rules update, useful to compare rules versions), ban lists, and unofficial community rulings. Returns the best-matching passages as citable search results. Use Core Rules terminology (e.g. "showdown focus pass", "replacement effect order", "hidden face down play cost").',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'English keywords or a rule number such as 355.10' },
        sources: { type: 'array', items: { type: 'string', enum: ['rules', 'faq', 'errata', 'patch', 'banlist', 'community'] }, description: 'Optional filter. rules = Core and Tournament Rules.' },
        limit: { type: 'integer', minimum: 1, maximum: 15, description: 'Number of passages, default 8' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_rules',
    description: 'Return the exact text of numbered rules, each with all of its sub-rules, from the current Core Rules or Tournament Rules. Use it to read a whole rule before citing it, or to follow a "See rule X" reference.',
    input_schema: {
      type: 'object',
      properties: {
        document: { type: 'string', enum: ['core', 'tournament'] },
        numbers: { type: 'array', items: { type: 'string' }, description: 'Rule numbers such as "103.3" or "355.9.a"', maxItems: 8 },
      },
      required: ['document', 'numbers'],
    },
  },
  {
    name: 'get_card',
    description: 'Look up a card by its English name: its text in the app database, every official erratum for it, whether it is banned, and community rulings about it.',
    input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'read_document',
    description: 'Read an FAQ, errata, patch notes or ban list article in order, 12 passages at a time. Use it to compare rules versions (patch notes describe what changed in each update) or to review a whole FAQ.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Document id from the list in the system prompt' }, offset: { type: 'integer', minimum: 0 } },
      required: ['id'],
    },
  },
];

function runTool(name, input) {
  const bad = (msg) => ({ error: true, content: msg });
  if (!input || typeof input !== 'object') return bad('Invalid input');
  if (name === 'search_rules') {
    if (typeof input.query !== 'string' || !input.query.trim()) return bad('query must be a non-empty string');
    const kinds = Array.isArray(input.sources) && input.sources.length ? input.sources.filter((s) => KIND_FR[s] || s === 'rules') : null;
    const limit = Math.min(15, Math.max(1, Number(input.limit) || 8));
    const hits = searchRules(input.query, { kinds, limit });
    return hits.length ? { content: hits.map(chunkResult), refs: hits } : { content: 'No matching passage. Try other English keywords or another source.' };
  }
  if (name === 'get_rules') {
    const doc = input.document === 'tournament' ? 'tournament' : 'core';
    const nums = (Array.isArray(input.numbers) ? input.numbers : []).slice(0, 8).map(String);
    if (!nums.length) return bad('numbers must list at least one rule number');
    const out = [], missing = [];
    for (const n of nums) {
      const list = ruleWithChildren(doc, n).slice(0, 60);
      if (list.length) out.push(rulesResult(list, `${doc === 'core' ? 'Core Rules' : 'Tournament Rules'} ${list[0].ref}`)); else missing.push(n);
    }
    if (missing.length) out.push({ type: 'text', text: `Not found in the current ${doc} rules: ${missing.join(', ')}. Rule numbers change between versions; search by keywords instead.` });
    return { content: out };
  }
  if (name === 'get_card') {
    if (typeof input.name !== 'string' || !input.name.trim()) return bad('name must be a non-empty string');
    const cards = findCards(input.name).slice(0, 3);
    if (!cards.length) return { content: `No card named "${input.name}" in the app database. Check the English spelling.` };
    return { content: cards.flatMap(cardBlocks) };
  }
  if (name === 'read_document') {
    const d = RULES.docs.get(String(input.id));
    if (!d || !d.chunks) return bad('Unknown document id. Use one listed in the system prompt (Core and Tournament Rules are read with get_rules).');
    const off = Math.max(0, Number(input.offset) || 0);
    const part = d.chunks.slice(off, off + 12).map((_, i) => RULES.byId.get(`${d.id}:${off + i}`));
    const more = off + 12 < d.chunks.length ? [{ type: 'text', text: `More passages remain: call again with offset ${off + 12} (total ${d.chunks.length}).` }] : [];
    return { content: [...part.map(chunkResult), ...more] };
  }
  return bad(`Unknown tool ${name}`);
}

function systemPrompt() {
  const core = RULES.docs.get('core');
  const golden = core.rules.filter((r) => r.n < '100').map((r) => `${r.n}. ${r.t}`).join('\n');
  const toc = core.rules.filter((r) => !r.n.includes('.') && r.t.length < 60 && !/[.:]$/.test(r.t)).map((r) => `${r.n} ${r.t}`).join(' · ');
  const docs = RULES.index.documents.map((d) => `- ${d.id}: ${d.title} (${d.date})${d.kind === 'community' ? ' — unofficial, CC BY-SA 4.0' : ''}`).join('\n');
  return `You are a Riftbound TCG rules judge inside a player's personal mobile app. The player is French: always answer in French, but keep card names, keywords and game terms exactly as printed in English (e.g. [Accelerate], Showdown, Chosen Champion) and keep rule numbers as they are.

Sources, from most to least authoritative:
1. Card text, as corrected by the latest official erratum for that card. Card text overrides the rules when they truly conflict (rule 002).
2. The official Radiance Rules FAQ (2026-10-26): it takes precedence over the Core Rules where they differ, until the next Core Rules release.
3. The current Core Rules and Tournament Rules (both dated 2026-10-09, effective 2026-10-16).
4. The rulings sections inside official patch notes.
5. Community rulings from riftboundfaq.com: unofficial, possibly written for an older rules version with different rule numbers. Use them only as hints, verify them against the official rules, and say so when you rely on one.
The card text in the app database may predate an erratum: always check get_card or the errata before ruling on a specific card.

Available documents (ids for read_document):
${docs}

Core Rules sections: ${toc}

Golden and Silver Rules (Core Rules 000-056):
${golden}

How to work:
- Search before answering. Search in English with Core Rules vocabulary, read whole rules with get_rules before citing them, and follow "See rule" references when they matter.
- For every card named in the question, check its current text, errata and rulings.
- For a complex interaction, resolve it step by step in game order (chain, priority, triggers, replacement effects, cleanups), naming the rule behind each step.
- For a game situation, use the game state given by the app, state any assumption you make, and ask for the missing information only if the answer really depends on it.
- To compare rules versions, use the patch notes: they say what changed in each update and when. Older full rules documents are not available, so say so if asked for exact old wording.
- Every rules claim must be backed by a citation of the passages you were given. If the sources do not settle the question, say so clearly and give the most likely ruling, labelled as such. Never invent rule numbers or card text.

Deckbuilding coach mode: when the player shares a deck, also act as a deckbuilding coach. Base your advice on the tournament meta data given (card play rates, top lists, matchup win rates for the current set), the player's own match history and collection, and the deck construction rules (Core Rules 103: verify with get_rules when relevant; never suggest an illegal deck or a banned card). Give concrete swaps (card out -> card in, with counts) so the deck stays at the same size, explain each one in a sentence, note which suggested cards the player does not own, and keep the player's own style in mind instead of simply copying the top list. Rules citations are only needed for rules claims, not for meta statistics.

Answer format (Markdown, mobile screen, concise):
For rules questions: **Réponse :** one or two sentences with the ruling, then **Explication :** the reasoning, step by step when useful.
For deck advice: **Bilan :** a short assessment, **Changements proposés :** a list of swaps, then **Plan de jeu :** two or three tips for the difficult matchups.
Mention the official sources by name and date when relevant (e.g. FAQ Radiance du 26/10/2026, erratum Origins). End with a short warning only if the ruling is uncertain or relies on unofficial sources.`;
}

// ---------- Conversation ----------
const arb = {
  conv: store.get('rb.arbiter.conv', null) || { turns: [], api: [] },
  ctx: [], // pièces jointes de la prochaine question : { type: 'card', id } | { type: 'duel' }
  busy: false,
  abort: null,
  live: null,
};
function saveConv() {
  let c = arb.conv;
  if (JSON.stringify(c).length > 1500000) c = { turns: c.turns, api: [] }; // trop lourd : on garde l'affichage seulement
  store.set('rb.arbiter.conv', c);
}

function duelSnapshot() {
  if (!duel) return null;
  const lines = [`Game in progress (app score tracker): mode ${MODES[duel.mode].label}, first to ${duel.target} points.`];
  if (duel.bestOf > 1) lines.push(`Best of ${duel.bestOf}, game ${duel.games.length + 1}.`);
  duel.sides.forEach((s, si) => {
    const who = s.players.map((p, pi) => `${p.name || (si === 0 && pi === 0 ? 'Me' : `Player ${si + 1}`)}${si === 0 && pi === 0 ? ' (the user)' : ''}, legend ${p.legend || 'unknown'}, XP ${duel.cur.xp?.[si]?.[pi] ?? 0}`).join(' + ');
    lines.push(`${duel.sides.length === 2 && duel.mode === '2v2' ? `Team ${si + 1}` : `Side ${si + 1}`}: ${who}; points ${duel.cur.pts[si]}.`);
  });
  return lines.join('\n');
}

function buildUserContent(q) {
  const blocks = [];
  const cardIds = new Set();
  for (const c of arb.ctx) if (c.type === 'card') cardIds.add(c.id);
  for (const c of cardsInText(q)) cardIds.add(c.id);
  let duelText = '';
  if (arb.ctx.some((c) => c.type === 'duel')) {
    duelText = duelSnapshot() || '';
    for (const s of duel?.sides || []) for (const p of s.players) { const l = legendCard(p.legend); if (l) cardIds.add(l.id); }
  }
  let deckText = '';
  for (const c of arb.ctx) if (c.type === 'deck' && deckById(c.id)) { const d = deckById(c.id); deckText += `${deckAdviceContext(d)}\n\n`; if (d.legendId) cardIds.add(d.legendId); if (d.championId) cardIds.add(d.championId); }
  for (const id of [...cardIds].slice(0, 8)) { const c = BY_ID.get(id); if (c) blocks.push(...cardBlocks(c)); }
  for (const c of searchRules(q, { limit: 4 })) blocks.push(chunkResult(c));
  const text = [deckText && `Deck to analyse (deckbuilding advice requested):\n${deckText.trim()}`, duelText && `Current game state:\n${duelText}`, `Question: ${q}`].filter(Boolean).join('\n\n');
  blocks.push({ type: 'text', text });
  return blocks;
}

let sdkPromise = null;
function loadSdk() {
  if (!sdkPromise) sdkPromise = import('./vendor/anthropic-sdk.mjs').catch((e) => { sdkPromise = null; throw e; });
  return sdkPromise;
}

function friendlyError(e, Sdk) {
  if (Sdk && e instanceof Sdk.AuthenticationError) return 'Clé API refusée. Vérifie-la dans les réglages de l\'arbitre.';
  if (Sdk && e instanceof Sdk.PermissionDeniedError) return 'Cette clé API n\'a pas accès à ce modèle.';
  if (Sdk && e instanceof Sdk.RateLimitError) return 'Trop de demandes ou crédit épuisé sur ton compte Anthropic. Réessaie dans un moment, ou vérifie ton solde.';
  if (Sdk && e instanceof Sdk.BadRequestError) return `Requête refusée par l'API : ${e.message}`;
  if (Sdk && e instanceof Sdk.InternalServerError) return 'Le service est surchargé ou indisponible. Réessaie dans un moment.';
  if (e?.name === 'AbortError' || /abort/i.test(e?.message || '')) return 'Réponse interrompue.';
  if (!navigator.onLine || (Sdk && e instanceof Sdk.APIConnectionError)) return 'Pas de connexion. L\'arbitre a besoin d\'Internet ; la bibliothèque de règles reste disponible hors connexion.';
  return `Erreur : ${e?.message || e}`;
}

async function askArbiter(q) {
  if (arb.busy || !q.trim()) return;
  if (!arbSettings.key) { renderArbiter(); return; }
  arb.busy = true;
  const turn = { q, ctx: arb.ctx.map((c) => ({ ...c })), at: Date.now(), parts: [], thinking: '', usage: null, error: null, cost: 0 };
  arb.conv.turns.push(turn);
  arb.live = turn;
  renderArbiter();
  let Sdk = null;
  try {
    await loadRules();
    Sdk = await loadSdk();
    const client = new Sdk.default({ apiKey: arbSettings.key, dangerouslyAllowBrowser: true, maxRetries: 2 });
    const api = arb.conv.api;
    api.push({ role: 'user', content: buildUserContent(q) });
    arb.ctx = [];
    arb.abort = new AbortController();
    const system = systemPrompt();
    const usage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
    for (let step = 0; step < 10; step++) {
      const stream = client.beta.messages.stream({
        model: ARB_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: arbSettings.effort },
        cache_control: { type: 'ephemeral' },
        system,
        tools: TOOLS,
        messages: api,
      }, { signal: arb.abort.signal });
      const base = turn.parts.length;
      stream.on('thinking', (d) => { turn.thinking += d; updateLive(); });
      stream.on('text', () => {
        const snap = stream.currentMessage?.content || [];
        turn.parts.length = base;
        for (const b of snap) if (b.type === 'text') turn.parts.push({ text: b.text, citations: b.citations || [] });
        updateLive();
      });
      const msg = await stream.finalMessage();
      const u = msg.usage || {};
      usage.input += u.input_tokens || 0; usage.output += u.output_tokens || 0;
      usage.cacheWrite += u.cache_creation_input_tokens || 0; usage.cacheRead += u.cache_read_input_tokens || 0;
      turn.parts.length = base;
      for (const b of msg.content) if (b.type === 'text') turn.parts.push({ text: b.text, citations: b.citations || [] });
      api.push({ role: 'assistant', content: msg.content });
      if (msg.stop_reason === 'refusal') { turn.error = 'L\'arbitre a refusé de répondre à cette demande.'; break; }
      if (msg.stop_reason === 'max_tokens') { turn.error = 'Réponse coupée (trop longue).'; break; }
      const calls = msg.content.filter((b) => b.type === 'tool_use');
      if (msg.stop_reason !== 'tool_use' || !calls.length) break;
      turn.status = calls.map((c) => toolStatus(c)).join(' · ');
      updateLive();
      api.push({ role: 'user', content: calls.map((c) => { const r = runTool(c.name, c.input); return { type: 'tool_result', tool_use_id: c.id, content: r.content, ...(r.error ? { is_error: true } : {}) }; }) });
    }
    turn.usage = usage;
    turn.cost = (usage.input * ARB_PRICE.input + usage.output * ARB_PRICE.output + usage.cacheWrite * ARB_PRICE.cacheWrite + usage.cacheRead * ARB_PRICE.cacheRead) / 1e6;
  } catch (e) {
    turn.error = friendlyError(e, Sdk);
    // La question a échoué : on retire les messages incomplets pour pouvoir continuer la conversation.
    const api = arb.conv.api;
    while (api.length && !(api[api.length - 1].role === 'assistant' && api[api.length - 1].content.every((b) => b.type !== 'tool_use'))) api.pop();
  } finally {
    turn.status = '';
    arb.busy = false; arb.abort = null; arb.live = null;
    saveConv();
    if (location.hash.startsWith('#/arbitre')) renderArbiter();
  }
}

function toolStatus(c) {
  const i = c.input || {};
  if (c.name === 'search_rules') return `Recherche « ${i.query || ''} »`;
  if (c.name === 'get_rules') return `Lecture des règles ${(i.numbers || []).join(', ')}`;
  if (c.name === 'get_card') return `Carte ${i.name || ''}`;
  if (c.name === 'read_document') return `Lecture de ${docTitle(i.id)}`;
  return c.name;
}

// ---------- Affichage des réponses ----------
function mdToHtml(src) {
  const inline = (s) => s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = [];
  let list = null;
  for (const raw of src.split('\n')) {
    const l = raw.trimEnd();
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) { const tag = /^\s*\d/.test(l) ? 'ol' : 'ul'; if (!list || list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    if (list) { out.push(`</${list}>`); list = null; }
    const hd = l.match(/^#{1,4}\s+(.*)$/);
    if (hd) out.push(`<h3>${inline(hd[1])}</h3>`);
    else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  if (list) out.push(`</${list}>`);
  return out.join('');
}

function citeInfo(ct) {
  const src = String(ct.source || '');
  const m = src.match(/^rb:(core|tournament):(.+)$/);
  if (m) {
    // Un bloc peut regrouper plusieurs règles : le numéro exact est en tête du texte cité.
    const n = (String(ct.cited_text || '').match(/\[(?:Core|Tournament) Rules ([0-9a-z.]+)\]/) || [])[1] || m[2];
    return { label: n, href: `#/regles/${m[1]}/${encodeURIComponent(n)}`, title: `${m[1] === 'core' ? 'Core Rules' : 'Tournament Rules'} ${n}` };
  }
  const card = src.match(/^rb:card:(.+)$/);
  if (card) return { label: 'Carte', href: `#/carte/${card[1]}`, title: ct.title || 'Carte' };
  const c = RULES.byId.get(src.replace(/^rb:/, ''));
  if (c) return { label: c.kind === 'errata' ? 'Errata' : c.kind === 'faq' ? 'FAQ' : c.kind === 'patch' ? 'Patch' : c.kind === 'community' ? 'Ruling*' : 'Doc', href: chunkHref(c), title: chunkLabel(c) };
  return { label: 'Source', href: '#/regles', title: ct.title || src };
}

function answerHtml(turn) {
  // On insère les renvois aux sources après chaque passage cité, puis on met en forme le Markdown.
  const marks = [];
  const raw = turn.parts.map((p) => {
    if (!p.citations?.length) return p.text;
    const seen = new Set();
    const chips = p.citations.map(citeInfo).filter((ci) => { if (seen.has(ci.href)) return false; seen.add(ci.href); return true; });
    marks.push(chips);
    return `${p.text}\u0001${marks.length - 1}\u0001`;
  }).join('');
  const quotes = [];
  let h = mdToHtml(esc(raw).replace(/&amp;/g, '&amp;'));
  h = h.replace(/\u0001(\d+)\u0001/g, (_, i) => marks[i].map((ci) => `<a class="cite" href="${esc(ci.href)}" title="${esc(ci.title)}">${esc(ci.label)}</a>`).join(''));
  const all = turn.parts.flatMap((p) => p.citations || []);
  const uniq = new Map();
  for (const ct of all) { const ci = citeInfo(ct); if (!uniq.has(ci.href)) uniq.set(ci.href, { ...ci, quote: ct.cited_text }); }
  for (const ci of uniq.values()) quotes.push(`<li><a href="${esc(ci.href)}">${esc(ci.title)}</a><blockquote>${esc(String(ci.quote || '').replace(/^\[[^\]]+\]\s*/, '').slice(0, 600))}</blockquote></li>`);
  return { body: h, sources: quotes.length ? `<details class="arb-sources"><summary>Sources citées (${quotes.length})</summary><ul>${quotes.join('')}</ul></details>` : '' };
}

function turnHtml(turn, i) {
  const live = turn === arb.live;
  const { body, sources } = answerHtml(turn);
  const ctx = turn.ctx.map((c) => c.type === 'card' ? (BY_ID.get(c.id)?.name || 'Carte') : c.type === 'deck' ? `Deck : ${deckById(c.id)?.name || '?'}` : 'État du duel').map((t) => `<span class="pill">${esc(t)}</span>`).join('');
  return `<div class="arb-turn" data-i="${i}">
    <div class="arb-q">${ctx ? `<div class="pills">${ctx}</div>` : ''}<p>${esc(turn.q)}</p></div>
    <div class="arb-a">
      ${turn.thinking ? `<details class="arb-think"${live && !turn.parts.length ? ' open' : ''}><summary>Raisonnement de l'arbitre</summary><div>${mdToHtml(esc(turn.thinking))}</div></details>` : ''}
      ${body ? `<div class="arb-body">${body}</div>` : ''}
      ${live ? `<p class="arb-status"><span class="dots"></span>${esc(turn.status || (turn.parts.length ? 'Rédaction…' : 'L\'arbitre consulte les règles…'))}</p>` : ''}
      ${turn.error ? `<p class="arb-error">${esc(turn.error)}</p>` : ''}
      ${!live ? sources : ''}
      ${!live && turn.usage ? `<p class="arb-cost">Coût estimé : ${turn.cost < 0.01 ? 'moins de 0,01' : turn.cost.toFixed(2).replace('.', ',')} $</p>` : ''}
    </div>
  </div>`;
}

let liveTimer = 0;
function updateLive() {
  if (liveTimer) return;
  liveTimer = requestAnimationFrame(() => {
    liveTimer = 0;
    const turn = arb.live;
    const el = turn && otherEl.querySelector(`.arb-turn[data-i="${arb.conv.turns.indexOf(turn)}"]`);
    if (!el) return;
    const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 120;
    el.outerHTML = turnHtml(turn, arb.conv.turns.indexOf(turn));
    if (nearBottom) window.scrollTo(0, document.body.scrollHeight);
  });
}

// ---------- Écran Arbitre ----------
function renderArbiter(arg, extra) {
  if (arg === 'carte' && extra && BY_ID.has(extra) && !arb.ctx.some((c) => c.type === 'card' && c.id === extra)) { arb.ctx.push({ type: 'card', id: extra }); history.replaceState(null, '', '#/arbitre'); }
  if (arg === 'duel' && duel && !arb.ctx.some((c) => c.type === 'duel')) { arb.ctx.push({ type: 'duel' }); history.replaceState(null, '', '#/arbitre'); }
  let prefill = '';
  if (arg === 'deck' && extra && deckById(extra)) {
    if (!arb.ctx.some((c) => c.type === 'deck' && c.id === extra)) arb.ctx.push({ type: 'deck', id: extra });
    prefill = 'Analyse ce deck par rapport au méta et à mes résultats, et propose des changements précis : cartes à ajouter et à retirer, avec les raisons.';
    history.replaceState(null, '', '#/arbitre');
    loadMeta().catch(() => {});
  }
  const t = arb.conv.turns;
  const ctxLabel = (c) => (c.type === 'card' ? (BY_ID.get(c.id)?.name || 'Carte') : c.type === 'deck' ? `Deck : ${deckById(c.id)?.name || '?'}` : 'État du duel');
  const ctxChips = arb.ctx.map((c, i) => `<button type="button" class="chip on" data-unctx="${i}" aria-label="Retirer">${esc(ctxLabel(c))} ×</button>`).join('');
  const noKey = !arbSettings.key;
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:20px">Arbitre</h1>
      <span class="spacer"></span>
      <a class="btn small" href="#/regles">Règles</a>
      ${t.length && !arb.busy ? '<button type="button" class="btn small" id="arbNew">Nouvelle question</button>' : ''}
    </div>
    <div class="page arb" style="padding-top:0">
      ${noKey ? arbKeyHtml() : ''}
      ${!noKey && !t.length ? `<div class="section arb-intro">
        <p>Pose une question de règles : interaction entre cartes, situation de jeu, errata, différences entre versions des règles. L'arbitre cite les règles officielles (Core Rules du 9 octobre 2026, FAQ Radiance, errata) et renvoie vers chaque passage.</p>
        <div class="chips" style="flex-wrap:wrap">${['Que se passe-t-il si deux effets de remplacement s\'appliquent au même événement ?', 'Quelles règles ont changé avec Radiance ?', 'Comment fonctionne le Hidden quand je joue une carte face cachée ?'].map((s) => `<button type="button" class="chip" data-sugg="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      </div>` : ''}
      <div id="arbTurns">${t.map(turnHtml).join('')}</div>
      ${noKey ? '' : `<form id="arbForm" class="arb-form" autocomplete="off">
        ${ctxChips ? `<div class="chips" style="flex-wrap:wrap">${ctxChips}</div>` : ''}
        <textarea id="arbQ" rows="3" data-prefill="${esc(prefill)}" placeholder="${t.length ? 'Question suivante (l\'arbitre garde le contexte)…' : 'Ta question, en français. Les noms de cartes en anglais.'}" ${arb.busy ? 'disabled' : ''}></textarea>
        <div class="arb-actions">
          ${duel && !arb.ctx.some((c) => c.type === 'duel') ? '<button type="button" class="btn small" id="arbDuel">Joindre l\'état du duel</button>' : '<span></span>'}
          ${arb.busy ? '<button type="button" class="btn" id="arbStop">Arrêter</button>' : '<button type="submit" class="btn primary">Demander</button>'}
        </div>
        <p class="arb-note">Réponse générée par une IA à partir des documents officiels : en tournoi, la décision d'un juge prévaut.</p>
      </form>`}
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/duel'; });
  $('#arbNew', otherEl)?.addEventListener('click', () => { arb.conv = { turns: [], api: [] }; saveConv(); renderArbiter(); });
  $('#arbStop', otherEl)?.addEventListener('click', () => arb.abort?.abort());
  $('#arbDuel', otherEl)?.addEventListener('click', () => { arb.ctx.push({ type: 'duel' }); renderArbiter(); });
  otherEl.querySelectorAll('[data-unctx]').forEach((b) => b.addEventListener('click', () => { arb.ctx.splice(Number(b.dataset.unctx), 1); renderArbiter(); }));
  otherEl.querySelectorAll('[data-sugg]').forEach((b) => b.addEventListener('click', () => askArbiter(b.dataset.sugg)));
  const form = $('#arbForm', otherEl);
  if (form) {
    const ta = $('#arbQ', otherEl);
    if (ta.dataset.prefill) ta.value = ta.dataset.prefill;
    form.addEventListener('submit', (e) => { e.preventDefault(); askArbiter(ta.value); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); askArbiter(ta.value); } });
  }
  bindKeyForm();
  loadRules().catch(() => {});
  if (t.length) requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}

function arbKeyHtml() {
  return `<div class="section arb-key">
    <h2>Clé API Claude</h2>
    <p>L'arbitre utilise Claude (Anthropic). Il faut une clé API personnelle, créée sur <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> (compte et crédit prépayé). Une question coûte en général quelques centimes, affichés sous chaque réponse.</p>
    <p>La clé reste uniquement sur ce téléphone et n'est envoyée qu'à Anthropic. Chaque personne qui utilise l'appli doit saisir sa propre clé.</p>
    <label class="field"><span>Clé API</span><input id="arbKey" type="password" placeholder="sk-ant-…" autocomplete="off" spellcheck="false" value="${esc(arbSettings.key)}"></label>
    <label class="field"><span>Niveau de réflexion</span><select id="arbEffort">${Object.entries(ARB_EFFORTS).map(([k, v]) => `<option value="${k}" ${k === arbSettings.effort ? 'selected' : ''}>${v}${k === 'medium' ? ' (conseillé)' : k === 'high' ? ' (plus lent, plus cher)' : ''}</option>`).join('')}</select></label>
    <div class="arb-actions">
      <button type="button" class="btn primary" id="arbSave">Enregistrer</button>
      ${arbSettings.key ? '<button type="button" class="btn danger" id="arbClear">Effacer la clé</button>' : ''}
    </div>
    <p id="arbKeyMsg" aria-live="polite"></p>
  </div>`;
}

function bindKeyForm() {
  const save = $('#arbSave', otherEl);
  if (!save) return;
  const msg = $('#arbKeyMsg', otherEl);
  $('#arbEffort', otherEl).addEventListener('change', (e) => { arbSettings.effort = e.target.value; saveArbSettings(); });
  $('#arbClear', otherEl)?.addEventListener('click', () => { arbSettings.key = ''; saveArbSettings(); location.hash.startsWith('#/arbitre') ? renderArbiter() : renderSettings(); });
  save.addEventListener('click', async () => {
    const key = $('#arbKey', otherEl).value.trim();
    if (!key) { msg.textContent = 'Colle ta clé API.'; return; }
    msg.textContent = 'Vérification de la clé…';
    save.disabled = true;
    let Sdk = null;
    try {
      Sdk = await loadSdk();
      const client = new Sdk.default({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 });
      await client.models.retrieve(ARB_MODEL);
      arbSettings.key = key; saveArbSettings();
      msg.textContent = 'Clé enregistrée sur ce téléphone.';
      if (location.hash.startsWith('#/arbitre')) setTimeout(renderArbiter, 600);
    } catch (e) {
      msg.textContent = friendlyError(e, Sdk);
    } finally { save.disabled = false; }
  });
}

// ---------- Bibliothèque de règles (hors connexion) ----------
let libQuery = '';
async function renderRulesLib(docId, ref) {
  otherEl.innerHTML = '<p class="empty">Chargement des règles…</p>';
  try { await loadRules(); } catch { otherEl.innerHTML = '<p class="empty">Impossible de charger les règles.</p>'; return; }
  if (docId && RULES.docs.has(docId)) { renderRulesDoc(docId, ref ? decodeURIComponent(ref) : ''); return; }
  const groups = ['rules', 'faq', 'errata', 'patch', 'banlist', 'community'];
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:20px">Règles officielles</h1>
      <span class="spacer"></span>
      <a class="btn small" href="#/arbitre">Arbitre</a>
    </div>
    <div class="page" style="padding-top:0">
      <label class="search">${icon('search')}<input id="libQ" type="search" placeholder="Mot-clé en anglais ou numéro de règle" value="${esc(libQuery)}" enterkeyhint="search" autocomplete="off"></label>
      <div id="libRes"></div>
      <div id="libDocs">
        ${groups.map((g) => {
          const ds = RULES.index.documents.filter((d) => d.kind === g);
          return ds.length ? `<div class="section"><h2>${esc(KIND_FR[g])}</h2>${ds.map((d) => `<a class="lib-doc" href="#/regles/${d.id}"><span>${esc(d.title)}</span><small>${esc(frDate(d.date))}</small></a>`).join('')}</div>` : '';
        }).join('')}
        <p class="arb-note">Documents officiels de Riot Games, téléchargés le ${esc(frDate(RULES.index.built))} et disponibles hors connexion. Rulings communautaires : riftboundfaq.com, licence CC BY-SA 4.0.</p>
      </div>
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/duel'; });
  const input = $('#libQ', otherEl);
  const run = () => {
    libQuery = input.value;
    const res = $('#libRes', otherEl), docs = $('#libDocs', otherEl);
    if (!libQuery.trim()) { res.innerHTML = ''; docs.hidden = false; return; }
    docs.hidden = true;
    const hits = searchRules(libQuery, { limit: 30 });
    res.innerHTML = hits.length ? hits.map((c) => `<a class="lib-hit" href="${chunkHref(c)}"><b>${esc(chunkLabel(c))}</b><span>${esc(c.text.slice(0, 220))}${c.text.length > 220 ? '…' : ''}</span></a>`).join('') : '<p class="empty">Aucun passage trouvé. Les documents sont en anglais.</p>';
  };
  let t = 0;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 200); });
  run();
}

const frDate = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d || '');

function renderRulesDoc(docId, ref) {
  const d = RULES.docs.get(docId);
  let body;
  if (d.rules) {
    const sections = d.rules.filter((r) => !r.n.includes('.') && r.t.length < 60 && !/[.:]$/.test(r.t));
    body = `<label class="field"><span>Aller à la section</span><select id="secJump"><option value="">—</option>${sections.map((s) => `<option value="${s.n}">${s.n} ${esc(s.t)}</option>`).join('')}</select></label>
      <div class="rules-doc">${d.rules.map((r) => {
        const depth = r.n.split('.').length - 1;
        const head = !r.n.includes('.') && r.t.length < 60 && !/[.:]$/.test(r.t);
        return `<p id="r-${r.n}" class="rl d${Math.min(depth, 4)}${head ? ' head' : ''}${r.n === ref ? ' hit' : ''}"><b>${r.n}</b> ${esc(r.t).replace(/\n/g, '<br>')}</p>`;
      }).join('')}</div>`;
  } else if (docId === 'rulings') {
    const [ci, ii] = ref.split('.').map(Number);
    body = `<p class="arb-note">Rulings rédigés par la communauté (riftboundfaq.com, licence CC BY-SA 4.0). Non officiels : ils peuvent viser une ancienne version des règles.</p>
      ${RULES.rulings.cards.map((card, cIdx) => `<div class="section"><h2><a href="${esc(card.url)}" target="_blank" rel="noopener">${esc(card.card)}</a></h2>${card.items.map((it, i) => `<div id="r-${cIdx}.${i}" class="ruling${cIdx === ci && i === ii ? ' hit' : ''}"><b>${esc(it.q)}</b><p>${esc(it.a).replace(/\n/g, '<br>')}</p></div>`).join('')}</div>`).join('')}`;
  } else {
    body = d.chunks.map((c, i) => `<div id="r-${i}" class="doc-chunk${String(i) === ref ? ' hit' : ''}">${c.t.split('\n').map((l, j) => (j === 0 && c.h && l === c.h ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`)).join('')}</div>`).join('');
  }
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:18px">${esc(d.title)}</h1>
    </div>
    <div class="page" style="padding-top:0">
      <p class="arb-note">${d.date ? `Version du ${esc(frDate(d.date))}. ` : ''}${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Document original</a>` : ''}</p>
      ${body}
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/regles'; });
  $('#secJump', otherEl)?.addEventListener('change', (e) => { const el = document.getElementById(`r-${e.target.value}`); if (el) el.scrollIntoView(); });
  if (ref) requestAnimationFrame(() => { const el = document.getElementById(`r-${ref}`); if (el) el.scrollIntoView({ block: 'center' }); });
}
