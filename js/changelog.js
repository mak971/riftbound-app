/* Riftbound · Numéro de version et historique des nouveautés (affichés dans les Réglages).
   Numérotation : majeure = l'appli change de dimension, mineure = nouvelle fonction, correctif = amélioration ou correction. */
'use strict';

const APP_VERSION = '2.3.0';
const CHANGELOG = [
  { v: '2.3.0', date: '2026-12-18', title: 'Méta et conseils de deckbuilding', items: [
    'Méta du set en cours par légende : taux de victoire, cartes incontournables, meilleures listes de tournoi et matchups (données BoundRift, mises à jour chaque semaine, consultables hors connexion).',
    'Une liste de tournoi se copie dans tes decks en un geste.',
    'Dans l\'éditeur de deck : incontournables absents, choix peu joués en tournoi et cartes à compléter dans ta collection.',
    'Conseiller IA : analyse d\'un deck par rapport au méta, à tes résultats et à ta collection, avec des échanges de cartes précis.',
  ] },
  { v: '2.2.1', date: '2026-12-17', title: 'L\'appli s\'appelle Michui Rift', items: [
    'Nouveau nom de l\'appli : Michui Rift.',
  ] },
  { v: '2.2.0', date: '2026-12-17', title: 'Nouveautés dans les Réglages', items: [
    'Historique des versions de l\'appli consultable dans les Réglages.',
    'Numéro de version affiché en bas des Réglages.',
  ] },
  { v: '2.1.1', date: '2026-12-17', title: 'Correctif de la synchro', items: [
    'En ajout rapide, la page ne remonte plus toute seule en haut après quelques secondes.',
    'Quand des changements arrivent d\'un autre appareil, la page se met à jour sans bouger.',
  ] },
  { v: '2.1.0', date: '2026-12-16', title: 'Compte et synchronisation', items: [
    'Compte optionnel pour retrouver sa collection, ses decks, son historique et ses réglages sur PC et smartphone.',
    'Connexion avec Google ou par e-mail.',
    'Tout continue de marcher hors connexion : les changements partent dès que le réseau revient.',
    'En cas de conflit, la modification la plus récente l\'emporte, carte par carte, deck par deck et match par match.',
  ] },
  { v: '2.0.0', date: '2026-12-16', title: 'Arbitre IA et règles officielles', items: [
    'Bibliothèque des règles consultable hors connexion : Core Rules et Tournament Rules du 9 octobre 2026, FAQ Radiance, errata des 5 sets, notes de patch, bannissements, rulings communautaires.',
    'Arbitre IA (Claude) : réponses en français avec renvoi vers chaque règle citée, prise en compte des errata et de l\'état de la partie en cours.',
    'Accès depuis la liste des cartes, chaque fiche carte et l\'écran Duel.',
    'Fonctionne avec sa propre clé API, gardée sur l\'appareil.',
  ] },
  { v: '1.6.0', date: '2026-12-15', title: 'Radiance et nouvelle source des cartes', items: [
    'Cartes issues des données officielles de Riot : 1 769 cartes et 14 sets, dont Radiance et les promos.',
    'La collection et les decks existants sont convertis automatiquement.',
  ] },
  { v: '1.5.0', date: '2026-12-15', title: 'Import et export de decklists', items: [
    'Import d\'une decklist depuis une liste texte, et export au même format.',
    'Sideboard dans les decks.',
    'Les cartes non reconnues sont gardées et rattachées après une mise à jour des cartes.',
  ] },
  { v: '1.4.1', date: '2026-12-15', title: 'Historique dans Duel', items: [
    'L\'historique s\'ouvre depuis l\'écran Duel : la barre du bas revient à 4 onglets.',
    'Mises à jour de l\'appli plus fiables.',
  ] },
  { v: '1.4.0', date: '2026-12-15', title: 'Decklists', items: [
    'Création de decks avec contrôle des règles officielles de construction.',
    'Cartes manquantes par rapport à la collection et courbe de coût.',
    'Deck utilisé enregistré dans chaque match et statistiques par deck.',
  ] },
  { v: '1.3.0', date: '2026-12-15', title: 'Historique des matchs', items: [
    'Liste des matchs et taux de victoire par légende jouée, légende adverse et adversaire.',
    'Filtres et repérage des matchups difficiles.',
  ] },
  { v: '1.2.1', date: '2026-12-15', title: 'Légendes en grand', items: [
    'L\'illustration de la légende remplit la zone de chaque joueur pendant le duel.',
  ] },
  { v: '1.2.0', date: '2026-12-15', title: 'Duel', items: [
    'Compteur de points et d\'XP, partie unique ou match en 3 manches.',
    'Modes 1v1, 1v1v1, 1v1v1v1 (8 points) et 2v2 (11 points par équipe).',
    'Visuel des légendes choisies et enregistrement des matchs.',
  ] },
  { v: '1.1.0', date: '2026-12-15', title: 'Collection', items: [
    'Progression par set et ajout rapide des cartes.',
    'Sauvegarde et restauration de la collection dans un fichier.',
  ] },
  { v: '1.0.1', date: '2026-12-15', title: 'Illustrations hors connexion', items: [
    'Les grandes illustrations s\'affichent aussi sans réseau, avec téléchargement groupé possible.',
  ] },
  { v: '1.0.0', date: '2026-12-15', title: 'Première version', items: [
    'Liste de toutes les cartes avec recherche par nom, texte ou mot-clé et filtres.',
    'Fiche carte détaillée et réglable, style « Nuit runique ».',
    'Appli installable qui fonctionne hors connexion.',
  ] },
];

const frDay = (d) => d.split('-').reverse().join('/');

function changelogSummaryHtml() {
  const last = CHANGELOG[0];
  return `<div class="section">
    <h2>Nouveautés</h2>
    <p>Version ${esc(APP_VERSION)} du ${esc(frDay(last.date))} : ${esc(last.title)}.</p>
    <a class="btn" href="#/nouveautes">Voir l'historique des versions</a>
  </div>`;
}

function renderChangelog() {
  otherEl.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn" id="back" aria-label="Retour">${icon('back')}</button>
      <h1 style="font-size:20px">Nouveautés</h1>
    </div>
    <div class="page" style="padding-top:0">
      <p class="arb-note">Numérotation : le premier chiffre change quand l'appli change de dimension, le deuxième à chaque nouvelle fonction, le troisième pour une amélioration ou une correction.</p>
      ${CHANGELOG.map((e) => {
        const kind = /\.0\.0$/.test(e.v) ? 'Majeure' : /\.0$/.test(e.v) ? 'Fonction' : 'Correctif';
        return `<div class="section cl">
          <div class="cl-head"><span class="cl-v">${esc(e.v)}</span><span class="cl-k ${kind === 'Majeure' ? 'major' : kind === 'Correctif' ? 'patch' : ''}">${kind}</span><span class="cl-d">${esc(frDay(e.date))}</span></div>
          <h2>${esc(e.title)}</h2>
          <ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>`;
      }).join('')}
    </div>`;
  $('#back', otherEl).addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/reglages'; });
}
