# Mes reviews GitHub

Extension Chrome qui affiche les reviews à faire et les retours reçus sur tes PR, avec un compteur, des notifications et des relances.

![Aperçu](docs/apercu.png)

*(données fictives)*

## Installer

Il faut :

- Linux avec Chrome, Chromium, Brave ou Edge (pas en version Snap ou Flatpak)
- `python3`
- [`gh`](https://cli.github.com) 2.97.0 ou plus récent, connecté avec `gh auth login`

```bash
git clone git@github.com:Lucas-Malatchoumy/github-reviews-extension.git
cd github-reviews-extension
bash install.sh
```

`install.sh` doit afficher ton pseudo et ton nombre de PR. Ensuite, dans `chrome://extensions` :

1. Active le **mode développeur**.
2. Clique sur **Charger l'extension non empaquetée** et choisis `~/.local/share/mes-reviews/extension` (dossier caché : Ctrl+H).
3. Épingle l'extension avec l'icône puzzle.

## Mettre à jour

```bash
git pull && bash install.sh
```

Puis clique sur ↻ dans `chrome://extensions`. Tes réglages sont conservés.

## Utiliser

- **À relire** : les reviews en retard en premier, avec ⚠, puis les plus récentes. L'œil marque une PR comme vue : plus de compteur ni de relance pour elle. Rien n'est envoyé à GitHub.
- **Mes PR** : ce que tes collègues ont approuvé, commenté ou demandé de corriger.
- **Réglages** : notifications, délai avant retard, jours et horaires, dépôts à ignorer.

## Sécurité

- L'extension n'a accès à aucun site, ni à ta session GitHub.
- Un script local lance une seule requête `gh`, fixe et en lecture seule. Ton token reste dans `gh`.
- Les réglages restent sur ton PC.
- Les avatars sont chargés depuis `avatars.githubusercontent.com`.

## En cas de problème

| Problème | Solution |
|---|---|
| Le compteur affiche `!` | Ouvre l'extension : le message d'erreur est en haut. Souvent, `gh auth login` suffit. |
| « native messaging host not found » | Relance `bash install.sh`, puis ↻. |
| Il manque les PR d'une organisation | Autorise `gh` pour cette organisation (SSO) : `gh auth refresh`. |
| Aucune notification | Réglages → **Tester**, et vérifie le mode « Ne pas déranger ». |

## Désinstaller

`bash install.sh --uninstall`, puis supprime l'extension dans `chrome://extensions`.

## Contribuer

L'extension n'a ni build ni dépendance. Node 22 ne sert qu'aux contrôles :

```bash
npm install
npm run check   # lint, types et tests
```

Ouvre une PR vers `main`, fusionnée en **squash**. Son titre suit les [Conventional Commits](https://www.conventionalcommits.org/fr), car il alimente le changelog et le numéro de version :

- `feat: ...` ajoute une fonctionnalité (1.6.0 → 1.7.0)
- `fix: ...` corrige un bug (1.6.0 → 1.6.1)
- `docs:`, `test:`, `chore:`, `ci:` ne publient rien

`release-please` tient à jour une PR de release. La fusionner crée le tag, la release et son zip.
