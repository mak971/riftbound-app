/* Riftbound · Compte et synchronisation entre appareils (Supabase).
   L'appli reste « local d'abord » : tout est enregistré sur l'appareil, puis envoyé au compte dès qu'il y a du réseau.
   Chaque carte de la collection, chaque deck, chaque match et chaque groupe de réglages est synchronisé séparément :
   en cas de conflit, la modification la plus récente l'emporte. La clé API de l'arbitre n'est jamais synchronisée. */
'use strict';

// Projet Supabase de l'appli. La clé « publishable » est publique par conception : la table est protégée par RLS.
const SYNC_CONF = { url: 'https://qlndlrqwaqzzgdznuwsw.supabase.co', key: 'sb_publishable_JgBp0BEGsu1E0lQAiL6MFg_tdXjNrNR' };
const SYNC_ON = () => !!(SYNC_CONF.url && SYNC_CONF.key);

const SYNC_KEYS = { 'rb.owned': 'owned', 'rb.decks': 'deck', 'rb.matches': 'match', 'rb.settings': 'pref', 'rb.duelPrefs': 'pref', 'rb.quickAdd': 'pref' };
const PREF_KEYS = ['rb.settings', 'rb.duelPrefs', 'rb.quickAdd'];

const sync = {
  sb: null, user: null, busy: false, timer: 0, msg: '', recovery: false,
  state: Object.assign({ lastPull: '', lastSync: '', shadow: {}, dirty: {} }, store.get('rb.sync', {})),
};
const saveSyncState = () => localStorage.setItem('rb.sync', JSON.stringify(sync.state));

// Empreinte courte d'une valeur, pour savoir ce qui a changé depuis la dernière synchro.
function syncHash(v) {
  const s = JSON.stringify(v);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}.${h.toString(36)}`;
}

function localEntries(kind) {
  if (kind === 'owned') return Object.entries(store.get('rb.owned', {})).filter(([, n]) => n > 0);
  if (kind === 'deck') return store.get('rb.decks', []).filter((d) => d && d.id).map((d) => [d.id, d]);
  if (kind === 'match') return store.get('rb.matches', []).filter((m) => m && m.id).map((m) => [m.id, m]);
  return PREF_KEYS.map((k) => [k, store.get(k, null)]).filter(([, v]) => v != null);
}

// Compare l'état local à la dernière synchro et note les éléments à envoyer.
function noteChange(kind, changedAt = Date.now()) {
  if (!sync.user) return;
  const cur = new Map(localEntries(kind));
  const sh = sync.state.shadow[kind] || (sync.state.shadow[kind] = {});
  let any = false;
  for (const [id, v] of cur) {
    const h = syncHash(v);
    if (sh[id] !== h) { sh[id] = h; sync.state.dirty[`${kind}|${id}`] = { kind, id, data: v, deleted: false, changed_at: changedAt }; any = true; }
  }
  for (const id of Object.keys(sh)) {
    if (!cur.has(id)) { delete sh[id]; sync.state.dirty[`${kind}|${id}`] = { kind, id, data: null, deleted: true, changed_at: changedAt }; any = true; }
  }
  if (any) { saveSyncState(); schedulePush(); }
}

// Chaque écriture dans le stockage local d'une donnée synchronisée est repérée ici.
const rawSet = store.set.bind(store);
store.set = (key, value) => { rawSet(key, value); if (SYNC_KEYS[key]) noteChange(SYNC_KEYS[key]); };

function schedulePush() {
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => syncNow(), 2500);
}

// Applique les changements reçus du compte aux données de l'appli (en mémoire et sur l'appareil).
function applyRemote(rows) {
  const by = { owned: [], deck: [], match: [], pref: [] };
  for (const r of rows) if (by[r.kind]) by[r.kind].push(r);
  const shadow = (kind) => sync.state.shadow[kind] || (sync.state.shadow[kind] = {});
  if (by.owned.length) {
    for (const r of by.owned) {
      if (r.deleted || !r.data) { delete owned[r.id]; delete shadow('owned')[r.id]; } else { owned[r.id] = r.data; shadow('owned')[r.id] = syncHash(r.data); }
    }
    rawSet('rb.owned', owned);
  }
  if (by.deck.length) {
    const arr = store.get('rb.decks', []);
    for (const r of by.deck) {
      const i = arr.findIndex((d) => d.id === r.id);
      if (r.deleted || !r.data) { if (i >= 0) arr.splice(i, 1); delete shadow('deck')[r.id]; } else { if (i >= 0) arr[i] = r.data; else arr.push(r.data); shadow('deck')[r.id] = syncHash(r.data); }
    }
    rawSet('rb.decks', arr);
    decks = arr;
  }
  if (by.match.length) {
    const arr = store.get('rb.matches', []);
    for (const r of by.match) {
      const i = arr.findIndex((m) => m.id === r.id);
      if (r.deleted || !r.data) { if (i >= 0) arr.splice(i, 1); delete shadow('match')[r.id]; } else { if (i >= 0) arr[i] = r.data; else arr.push(r.data); shadow('match')[r.id] = syncHash(r.data); }
    }
    rawSet('rb.matches', arr);
  }
  for (const r of by.pref) {
    if (r.deleted || r.data == null || !PREF_KEYS.includes(r.id)) continue;
    if (r.id === 'rb.settings') { Object.assign(settings, r.data, { fields: { ...settings.fields, ...(r.data.fields || {}) } }); applyAccent(); }
    if (r.id === 'rb.duelPrefs') Object.assign(duelPrefs, r.data);
    if (r.id === 'rb.quickAdd') quickAdd = !!r.data;
    rawSet(r.id, r.data);
    shadow('pref')[r.id] = syncHash(store.get(r.id, null));
  }
  return rows.length > 0;
}

async function pullRemote() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let q = sync.sb.from('items').select('kind,id,data,deleted,changed_at,updated_at').order('updated_at', { ascending: true }).range(from, from + 999);
    if (sync.state.lastPull) q = q.gt('updated_at', sync.state.lastPull);
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const apply = [];
  for (const r of rows) {
    const k = `${r.kind}|${r.id}`, d = sync.state.dirty[k];
    if (d && d.changed_at > Number(r.changed_at)) continue; // la version locale est plus récente : elle sera envoyée
    delete sync.state.dirty[k];
    // Nos propres envois reviennent lors de la synchro suivante : s'ils sont identiques à l'état local, rien à faire.
    const known = (sync.state.shadow[r.kind] || {})[r.id];
    if (r.deleted ? known === undefined : known === syncHash(r.data)) continue;
    apply.push(r);
  }
  if (rows.length) sync.state.lastPull = rows[rows.length - 1].updated_at;
  const changed = applyRemote(apply);
  saveSyncState();
  return changed;
}

async function pushLocal() {
  const items = Object.values(sync.state.dirty);
  for (let i = 0; i < items.length; i += 300) {
    const part = items.slice(i, i + 300);
    const { error } = await sync.sb.from('items').upsert(part.map((d) => ({
      user_id: sync.user.id, kind: d.kind, id: d.id, data: d.deleted ? null : d.data, deleted: d.deleted, changed_at: d.changed_at,
    })), { onConflict: 'user_id,kind,id' });
    if (error) throw error;
    for (const d of part) { const k = `${d.kind}|${d.id}`; if (sync.state.dirty[k]?.changed_at === d.changed_at) delete sync.state.dirty[k]; }
    saveSyncState();
  }
}

async function syncNow() {
  if (!sync.sb || !sync.user || sync.busy) return;
  if (!navigator.onLine) { sync.msg = 'Hors connexion : les changements seront envoyés au retour du réseau.'; refreshAccount(); return; }
  sync.busy = true; sync.msg = 'Synchronisation…'; refreshAccount();
  try {
    const changed = await pullRemote();
    await pushLocal();
    sync.state.lastSync = new Date().toISOString(); saveSyncState();
    sync.msg = '';
    if (changed) refreshAfterSync();
  } catch (e) {
    sync.msg = `Synchronisation impossible pour l'instant (${e.message || e}). Nouvel essai automatique plus tard.`;
  } finally {
    sync.busy = false; refreshAccount();
  }
}

// Après réception de changements, on redessine l'écran sauf si l'utilisateur est en train d'écrire ou de jouer.
function refreshAfterSync() {
  listDirty = true;
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
  if (location.hash.startsWith('#/duel') && duel) return;
  if (location.hash.startsWith('#/arbitre') || location.hash.startsWith('#/compte')) return;
  const y = window.scrollY;
  route();
  window.scrollTo(0, y); // on reste au même endroit de la page
}

// Première connexion sur cet appareil : tout ce qui est déjà ici est fusionné avec le compte (le compte gagne en cas de doublon).
function firstMerge() {
  for (const kind of ['owned', 'deck', 'match', 'pref']) noteChange(kind, 1);
}

function resetSyncState() {
  sync.state = { lastPull: '', lastSync: '', shadow: {}, dirty: {} };
  saveSyncState();
}

let sbPromise = null;
function initSync() {
  if (!SYNC_ON()) return Promise.resolve(null);
  if (!sbPromise) {
    sbPromise = import('./vendor/supabase.mjs').then(({ createClient }) => {
      sync.sb = createClient(SYNC_CONF.url, SYNC_CONF.key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sync.sb.auth.onAuthStateChange((event, session) => {
        const was = sync.user?.id;
        sync.user = session?.user || null;
        if (event === 'PASSWORD_RECOVERY') { sync.recovery = true; location.hash = '#/compte'; }
        if (sync.user && sync.user.id !== was) {
          if (sync.state.userId !== sync.user.id) { resetSyncState(); sync.state.userId = sync.user.id; saveSyncState(); firstMerge(); }
          setTimeout(syncNow, 0);
        }
        refreshAccount();
      });
      return sync.sb;
    }).catch((e) => { sbPromise = null; sync.msg = 'Module de synchronisation indisponible (hors connexion ?).'; throw e; });
  }
  return sbPromise;
}

window.addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 120000);

// ---------- Écran Compte ----------
const authError = (e) => {
  const m = String(e?.message || e);
  if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/email not confirmed/i.test(m)) return 'Confirme d\'abord ton adresse avec le lien reçu par e-mail.';
  if (/already registered|already been registered/i.test(m)) return 'Un compte existe déjà avec cette adresse : connecte-toi.';
  if (/rate limit/i.test(m)) return 'Trop d\'e-mails envoyés pour le moment. Réessaie dans une heure.';
  if (/password/i.test(m) && /(6|characters|short|weak)/i.test(m)) return 'Mot de passe trop court ou trop simple (8 caractères minimum conseillés).';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'La connexion Google n\'est pas encore activée dans Supabase.';
  if (/fetch|network/i.test(m)) return 'Pas de connexion. Réessaie avec du réseau.';
  return m;
};
const frTime = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'jamais');

function accountSummaryHtml() {
  if (!SYNC_ON()) return '';
  return `<div class="section">
    <h2>Compte et synchronisation</h2>
    <p>${sync.user ? `Connecté : ${esc(sync.user.email)}. Dernière synchro : ${esc(frTime(sync.state.lastSync))}.` : 'Crée un compte pour retrouver ta collection, tes decks et ton historique sur ton PC et ton téléphone. Optionnel : sans compte, tout reste sur cet appareil.'}</p>
    <a class="btn" href="#/compte">${sync.user ? 'Gérer mon compte' : 'Se connecter ou créer un compte'}</a>
  </div>`;
}

function refreshAccount() {
  if (location.hash.startsWith('#/compte')) renderAccount();
}

let accountMsg = '';
async function renderAccount() {
  if (!SYNC_ON()) { location.hash = '#/reglages'; return; }
  try { await initSync(); } catch { /* message affiché plus bas */ }
  if (!location.hash.startsWith('#/compte')) return;
  const pending = Object.keys(sync.state.dirty).length;
  const keepFocus = document.activeElement?.id;
  const vals = Object.fromEntries([...otherEl.querySelectorAll('#acctForm input')].map((i) => [i.id, i.value]));
  let body;
  if (sync.recovery && sync.user) {
    body = `<form class="section" id="acctForm" data-mode="newpass">
      <h2>Nouveau mot de passe</h2>
      <label class="field"><span>Nouveau mot de passe</span><input id="acPass" type="password" autocomplete="new-password" minlength="8" required></label>
      <button type="submit" class="btn primary">Enregistrer</button>
    </form>`;
  } else if (sync.user) {
    body = `<div class="section">
      <h2>Mon compte</h2>
      <p>Connecté : <b style="color:var(--ink)">${esc(sync.user.email)}</b></p>
      <p>Dernière synchro : ${esc(frTime(sync.state.lastSync))}${pending ? ` · ${pending} changement(s) en attente d'envoi` : ''}</p>
      <p>Synchronisés : collection, decks, historique des matchs et réglages d'affichage. Restent sur cet appareil : la clé API de l'arbitre, ses conversations et la partie en cours.</p>
      <button type="button" class="btn primary" id="acSync" ${sync.busy ? 'disabled' : ''}>Synchroniser maintenant</button>
      <button type="button" class="btn" id="acOut">Se déconnecter</button>
    </div>`;
  } else {
    body = `<form class="section" id="acctForm" data-mode="login" autocomplete="on">
      <h2>Se connecter</h2>
      <p>Un seul compte pour ton téléphone et ton PC. Ce qui est déjà sur cet appareil est fusionné avec le compte à la première connexion.</p>
      <button type="button" class="btn google" data-act="google"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>Continuer avec Google</button>
      <p style="text-align:center">ou avec ton e-mail</p>
      <label class="field"><span>E-mail</span><input id="acEmail" type="email" autocomplete="email"></label>
      <label class="field"><span>Mot de passe</span><input id="acPass" type="password" autocomplete="current-password" minlength="8"></label>
      <button type="submit" class="btn primary" data-act="login">Se connecter</button>
      <button type="button" class="btn" data-act="signup">Créer un compte</button>
      <button type="button" class="btn" data-act="reset" style="border:0;background:transparent;color:var(--muted)">Mot de passe oublié</button>
    </form>`;
  }
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:20px">Compte</h1>
    </div>
    <div class="page" style="padding-top:0">
      ${body}
      <p id="acMsg" class="arb-note" aria-live="polite">${esc(accountMsg || sync.msg)}</p>
      <p class="arb-note">Les données du compte sont hébergées par Supabase (Europe) et ne sont visibles que par toi.</p>
    </div>`;
  for (const [id, v] of Object.entries(vals)) { const el = document.getElementById(id); if (el && v) el.value = v; }
  if (keepFocus) document.getElementById(keepFocus)?.focus();
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/reglages'; });
  $('#acSync', otherEl)?.addEventListener('click', () => { accountMsg = ''; syncNow(); });
  $('#acOut', otherEl)?.addEventListener('click', async () => {
    await syncNow();
    await sync.sb.auth.signOut({ scope: 'local' });
    resetSyncState();
    accountMsg = 'Déconnecté. Tes données restent sur cet appareil.';
    renderAccount();
  });
  const form = $('#acctForm', otherEl);
  if (!form) return;
  const say = (t) => { accountMsg = t; const m = $('#acMsg', otherEl); if (m) m.textContent = t; };
  const go = async (act) => {
    const email = $('#acEmail', otherEl)?.value.trim();
    const password = $('#acPass', otherEl)?.value || '';
    const redirect = location.origin + location.pathname;
    try {
      if (!sync.sb) throw new Error('fetch');
      if (form.dataset.mode === 'newpass') {
        if (password.length < 8) return say('8 caractères minimum.');
        const { error } = await sync.sb.auth.updateUser({ password });
        if (error) throw error;
        sync.recovery = false; say('Mot de passe changé.'); renderAccount(); return;
      }
      if (act === 'google') {
        say('Ouverture de Google…');
        const st = await (await fetch(`${SYNC_CONF.url}/auth/v1/settings`, { headers: { apikey: SYNC_CONF.key } })).json();
        if (!st.external?.google) return say('La connexion Google n\'est pas encore activée dans Supabase.');
        const { error } = await sync.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect } });
        if (error) throw error;
        return;
      }
      if (!email) return say('Indique ton e-mail.');
      if (act === 'reset') {
        const { error } = await sync.sb.auth.resetPasswordForEmail(email, { redirectTo: redirect });
        if (error) throw error;
        return say('Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d\'être envoyé. Ouvre le lien sur cet appareil.');
      }
      if (password.length < 8) return say('Mot de passe : 8 caractères minimum.');
      say(act === 'signup' ? 'Création du compte…' : 'Connexion…');
      if (act === 'signup') {
        const { data, error } = await sync.sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (!data.session) return say('Compte créé. Ouvre le lien de confirmation reçu par e-mail, puis reviens ici pour te connecter.');
      } else {
        const { error } = await sync.sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      accountMsg = '';
    } catch (e) { say(authError(e)); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); go(e.submitter?.dataset.act || 'login'); });
  form.querySelectorAll('button[type=button][data-act]').forEach((b) => b.addEventListener('click', () => go(b.dataset.act)));
}

if (SYNC_ON()) initSync().catch(() => {});
