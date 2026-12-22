#!/usr/bin/env bash
# Installs the native host that links the extension to gh.
#   bash install.sh               install or update
#   bash install.sh --dir <path>  install in another folder; updates remember it
#   bash install.sh --uninstall   remove everything
set -euo pipefail

ID="blijbibbjepbnkaabdgiapllalocmaca"
NOM="fr.mes_reviews.gh"
PONT="gh_reviews_host.py"
DEFAUT="${HOME:?}/pr-review-reminder"
ANCIEN="${HOME:?}/.local/share/mes-reviews" # default folder up to 1.7.0
CONF="${XDG_CONFIG_HOME:-$HOME/.config}"
NAVIGATEURS=(google-chrome chromium BraveSoftware/Brave-Browser microsoft-edge)
ICI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

fin() { echo "$1" >&2; exit 1; }

command -v python3 >/dev/null || fin "python3 was not found."

# The current folder is the one the browsers' manifests point to.
installe() {
  local n json
  for n in "${NAVIGATEURS[@]}"; do
    json="$CONF/$n/NativeMessagingHosts/$NOM.json"
    [[ -f "$json" ]] || continue
    dirname "$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["path"])' "$json")"
    return
  done
}

# Only removes our own files: the user may have chosen a folder that holds something else.
retirer() {
  [[ -f "$1/$PONT" ]] || return 0
  rm -rf "${1:?}/extension"
  rm -f "${1:?}/$PONT"
  rmdir "$1" 2>/dev/null || true
}

ACTUEL="$(installe)"
DEST="$ACTUEL"
[[ -n "$DEST" && "$DEST" != "$ANCIEN" ]] || DEST="$DEFAUT"

case "${1:-}" in
  "") ;;
  --dir)
    [[ -n "${2:-}" ]] || fin "Usage: bash install.sh --dir <path>"
    DEST="$(realpath -m -- "$2")" ;;
  --uninstall)
    for d in "$DEST" "$ANCIEN"; do retirer "$d"; done
    for n in "${NAVIGATEURS[@]}"; do
      rm -f "${CONF:?}/${n:?}/NativeMessagingHosts/${NOM:?}.json"
    done
    echo "Removed. Also remove the extension in chrome://extensions."
    exit 0 ;;
  *) fin "Unknown option: $1" ;;
esac

GH="$(command -v gh)" || fin "gh was not found."
if [[ -e "$DEST" && ! -f "$DEST/$PONT" ]]; then
  [[ -d "$DEST" && -z "$(ls -A "$DEST")" ]] || fin "$DEST already contains something else. Pick a new or empty folder."
fi

mkdir -p "$DEST"
rm -rf "${DEST:?}/extension"
cp -r "$ICI/extension" "$DEST/extension"
sed "s|@GH@|$GH|" "$ICI/host/$PONT" > "$DEST/$PONT"
chmod 755 "$DEST/$PONT"

trouve=0
for n in "${NAVIGATEURS[@]}"; do
  [[ -d "$CONF/$n" ]] || continue
  mkdir -p "$CONF/$n/NativeMessagingHosts"
  python3 - "$NOM" "$DEST/$PONT" "$ID" > "$CONF/$n/NativeMessagingHosts/$NOM.json" <<'PY'
import json
import sys

nom, chemin, identifiant = sys.argv[1:]
print(json.dumps({
    "name": nom,
    "description": "Reads GitHub reviews through gh",
    "path": chemin,
    "type": "stdio",
    "allowed_origins": [f"chrome-extension://{identifiant}/"],
}, indent=2))
PY
  echo "Native host installed for $n"
  trouve=1
done
[[ $trouve == 1 ]] || fin "No Chrome, Chromium, Brave or Edge browser found in $CONF."

echo "Folder to load in chrome://extensions: $DEST/extension"
# The old copy stays until the browser has loaded the new one, or the extension would vanish.
if [[ -n "$ACTUEL" && "$ACTUEL" != "$DEST" && -d "$ACTUEL" ]]; then
  echo "The folder has changed: load the new one above, then delete $ACTUEL"
fi
echo "Testing gh:"
"$DEST/$PONT" --test
