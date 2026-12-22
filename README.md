# PR Review Reminder

[![Built with Claude](https://img.shields.io/badge/Built%20with-Claude-D97757?logo=claude&logoColor=white)](https://claude.com/product/claude-code)

**Never miss a GitHub review again.** A Chrome extension that shows the reviews you owe, the feedback you got on your own PRs, and reminds you when something has been waiting too long.

![The extension's two tabs: "To review" and "My PRs"](docs/preview.png)

*Sample data.*

## Features

- 🔴 **Counter** on the icon: reviews to do, plus your PRs with feedback to address
- 🔔 **Notifications** for review requests, comments, approvals and requested changes
- ⏰ **Reminders** on working days for overdue reviews, which also move to the top of the list with a ⚠
- 👀 **Mark as seen** to drop a PR from the counter and reminders, without telling GitHub
- 👥 **Who said what** on each of your PRs, with the number of unresolved threads
- ⚙️ **Settings** for reminder delay, working days and hours, ignored repositories and more
- 🌍 **English by default, French if you prefer**, with light and dark themes

## Install

You need:

- Linux with Chrome, Chromium, Brave or Edge (not the Snap or Flatpak version)
- `python3`
- [`gh`](https://cli.github.com) 2.97.0 or later, signed in with `gh auth login`

**1. Run the installer**

```bash
git clone git@github.com:Lucas-Malatchoumy/github-reviews-extension.git
cd github-reviews-extension
bash install.sh
```

It should print your GitHub username and how many PRs it found.

The extension is copied to `~/pr-review-reminder`. Keep that folder: the browser loads the extension from it. To put it somewhere else, use `bash install.sh --dir <path>`. Updates remember your choice.

**2. Load the extension** in `chrome://extensions`

1. Turn on **Developer mode**.
2. Click **Load unpacked** and pick `~/pr-review-reminder/extension`.
3. Pin the extension from the puzzle icon.

## Update

```bash
git pull && bash install.sh
```

Then click ↻ in `chrome://extensions`. Your settings are kept.

**Coming from 1.7.0 or earlier?** The default folder has changed. Click **Load unpacked** again and pick `~/pr-review-reminder/extension`, then delete `~/.local/share/mes-reviews`.

## Privacy and security

- **No access to websites**, so none to your GitHub session either.
- **Your token stays in `gh`.** A small local script runs a single, fixed, read-only query.
- **Your settings stay on your computer.**
- Avatars are loaded from `avatars.githubusercontent.com`.

## Troubleshooting

| Problem | Fix |
|---|---|
| The counter shows `!` | Open the extension: the error is at the top. `gh auth login` is often enough. |
| "native messaging host not found" | Run `bash install.sh` again, then click ↻. |
| PRs from an organization are missing | Authorize `gh` for that organization (SSO) with `gh auth refresh`. |
| No notifications | Go to **Settings → Test**, and check that "Do Not Disturb" is off. |

## Uninstall

Run `bash install.sh --uninstall`, then remove the extension in `chrome://extensions`.

## Contributing

There is no build step and no runtime dependency. Node 22 is only used for the checks:

```bash
npm install
npm run check   # lint, types and tests
```

Everything is in English: branches, commits, PRs, comments and docs. Open a PR to `main`; it gets **squash merged**, so its title must follow [Conventional Commits](https://www.conventionalcommits.org) with a scope, such as `feat(popup): add a search field`. Commits use the same format.

| Title | Effect |
|---|---|
| `feat(scope): ...` | New feature, minor version (1.6.0 → 1.7.0) |
| `fix(scope): ...` | Bug fix, patch version (1.6.0 → 1.6.1) |
| `docs(scope):`, `test(scope):`, `chore(scope):`, `ci(scope):` | No release |

`release-please` keeps a release PR up to date. Merging it creates the tag, the release and its zip file.

## License

[MIT](LICENSE)
