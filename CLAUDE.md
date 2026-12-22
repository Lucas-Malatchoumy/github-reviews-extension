# CLAUDE.md

Chrome Manifest V3 extension in plain JavaScript, HTML and CSS, with no build step and no runtime dependency.

## Commands

- `npm run check`: lint, types (JSDoc checked by `tsc`) and tests
- `bash install.sh`, then ↻ in `chrome://extensions`: try a change

## Data flow

`background.js` (alarm) → native message → `host/gh_reviews_host.py` → `gh api graphql` → `logic.js` → `chrome.storage.local` → `popup.js`

## Rules to follow

- **English is the standard**: branches, commits, PRs, comments, docs, test names, installer messages and default interface. French is only an interface language users can pick in the settings. Many existing identifiers, file names and storage keys are still in French; storage keys cannot be renamed without migrating users' data.
- **Commits and PR titles** are `type(scope): description`, always with a scope, e.g. `feat(popup): ...`. PRs are squash merged, so the PR title becomes the commit and feeds the changelog.
- **No site permissions.** Data goes through `gh`: the token never enters the extension. A test checks this.
- **The native host only runs one fixed query.** It ignores the content of the message it receives; never make it run anything coming from the extension.
- **`logic.js` is pure**: no `chrome`, no network, no reading the current time. Rules belong there, with their tests.
- **No `innerHTML`**: titles and comments come from other people, so everything goes through `textContent`.
- **Interface texts** all live in `textes.js`, in English and French, with `data-t*` attributes in the HTML. The native host returns error codes, never text to translate.
- **`key` in `manifest.json`** sets the extension ID, which `install.sh` allows. Changing one means changing the other.
- **`install.sh` keeps no state of its own**: the install folder is read back from the browsers' native host manifest. It only ever deletes its own files, since users can pick any folder with `--dir`.
- **A review's `cle` = PR + request date.** A re-requested review therefore gets a new key, which clears "seen" and restarts the delay.
- **`etat.v`**: bump it in `logic.js` and `popup.js` when the shape of the stored data changes.
- **Versions** are managed by release-please; do not edit them by hand.
