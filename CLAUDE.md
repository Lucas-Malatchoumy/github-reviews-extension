# CLAUDE.md

Extension Chrome Manifest V3 en JavaScript, HTML et CSS, sans build ni dépendance d'exécution. Code et interface en français.

## Commandes

- `npm run check` : lint, types (JSDoc vérifié par `tsc`) et tests
- `bash install.sh`, puis ↻ dans `chrome://extensions` : essayer une modification

## Circulation des données

`background.js` (alarme) → message natif → `host/gh_reviews_host.py` → `gh api graphql` → `logic.js` → `chrome.storage.local` → `popup.js`

## Choix à respecter

- **Aucune permission sur les sites.** Les données passent par `gh` : le token n'entre jamais dans l'extension. Un test le vérifie.
- **Le pont n'exécute qu'une requête fixe.** Il ignore le contenu du message reçu ; ne jamais lui faire exécuter une donnée venue de l'extension.
- **`logic.js` est pur** : ni `chrome`, ni réseau, ni heure courante lue en interne. C'est là que vont les règles, avec leurs tests.
- **Pas de `innerHTML`** : titres et commentaires viennent d'autres personnes, tout passe par `textContent`.
- **`key` dans `manifest.json`** fixe l'identifiant de l'extension, que `install.sh` autorise. Changer l'un impose de changer l'autre.
- **`cle` d'une review = PR + date de la demande.** Une review redemandée change donc de clé, ce qui annule « vue » et remet le délai à zéro.
- **`etat.v`** : à augmenter dans `logic.js` et `popup.js` quand la forme des données enregistrées change.
- **Versions** : gérées par release-please, ne pas les modifier à la main.
