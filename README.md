# Michui Rift

Appli perso pour Riftbound : cartes, collection, decks, duels, historique, règles et arbitre IA.

Appli web installable (PWA) pour Android et PC : toutes les cartes Riftbound, recherche par mot-clé, filtres, fiche carte personnalisable, compteur de collection. Fonctionne hors connexion.

- Aucune dépendance, aucun build : ouvrir `index.html` via un serveur (`python3 -m http.server`).
- Données : `data/cards.json` (+ `data/aliases.json`), générées depuis RiftHunt (`https://api.rifthunt.com/bulk/cards`, données Riot) avec `tools/build_data_rifthunt.py`, qui conserve les identifiants déjà utilisés.
- Hors connexion : `sw.js` (penser à changer `VERSION` à chaque mise à jour des fichiers).
- Réglages et collection : stockés sur l'appareil (localStorage).

## Arbitre IA et règles

- `data/rules/` : Core Rules et Tournament Rules officielles (9 octobre 2026), FAQ Radiance, errata, notes de patch et bannissements (articles de Riot), rulings communautaires de riftboundfaq.com (CC BY-SA 4.0). Régénérer avec `python3 tools/build_rules.py`.
- `#/regles` : bibliothèque consultable hors connexion. `#/arbitre` : questions à Claude (claude-opus-5-5) avec citations des règles.
- La clé API est saisie par chaque utilisateur et stockée seulement dans le navigateur (`rb.arbiter.settings`). L'appel part directement du téléphone vers l'API Anthropic.
- `js/vendor/anthropic-sdk.mjs` : SDK officiel `@anthropic-ai/sdk` 1.21.0 empaqueté avec esbuild (licence dans `anthropic-sdk.LICENSE`), car l'appli n'a pas d'étape de build.
