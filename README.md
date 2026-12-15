# Riftbound · Ma base de cartes

Appli web installable (PWA) pour Android et PC : toutes les cartes Riftbound, recherche par mot-clé, filtres, fiche carte personnalisable, compteur de collection. Fonctionne hors connexion.

- Aucune dépendance, aucun build : ouvrir `index.html` via un serveur (`python3 -m http.server`).
- Données : `data/cards.json` (+ `data/aliases.json`), générées depuis RiftHunt (`https://api.rifthunt.com/bulk/cards`, données Riot) avec `tools/build_data_rifthunt.py`, qui conserve les identifiants déjà utilisés.
- Hors connexion : `sw.js` (penser à changer `VERSION` à chaque mise à jour des fichiers).
- Réglages et collection : stockés sur l'appareil (localStorage).
