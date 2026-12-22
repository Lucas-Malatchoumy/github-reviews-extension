#!/usr/bin/env bash
# Installs the native host that links the extension to gh.   bash install.sh --uninstall removes everything.
set -euo pipefail

ID="blijbibbjepbnkaabdgiapllalocmaca"
NOM="fr.mes_reviews.gh"
DEST="${HOME:?}/.local/share/mes-reviews"
CONF="${XDG_CONFIG_HOME:-$HOME/.config}"
NAVIGATEURS=(google-chrome chromium BraveSoftware/Brave-Browser microsoft-edge)
ICI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${1:-}" == "--uninstall" ]]; then
  for n in "${NAVIGATEURS[@]}"; do
    rm -f "${CONF:?}/${n:?}/NativeMessagingHosts/${NOM:?}.json"
  done
  rm -rf "${HOME:?}/.local/share/mes-reviews"
  echo "Removed. Also remove the extension in chrome://extensions."
  exit 0
fi

GH="$(command -v gh)" || { echo "gh was not found." >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 was not found." >&2; exit 1; }

mkdir -p "$DEST/extension"
cp "$ICI"/extension/* "$DEST/extension/"
sed "s|@GH@|$GH|" "$ICI/host/gh_reviews_host.py" > "$DEST/gh_reviews_host.py"
chmod 755 "$DEST/gh_reviews_host.py"

trouve=0
for n in "${NAVIGATEURS[@]}"; do
  [[ -d "$CONF/$n" ]] || continue
  mkdir -p "$CONF/$n/NativeMessagingHosts"
  cat > "$CONF/$n/NativeMessagingHosts/$NOM.json" <<JSON
{
  "name": "$NOM",
  "description": "Reads GitHub reviews through gh",
  "path": "$DEST/gh_reviews_host.py",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$ID/"]
}
JSON
  echo "Native host installed for $n"
  trouve=1
done
[[ $trouve == 1 ]] || { echo "No Chrome, Chromium, Brave or Edge browser found in $CONF." >&2; exit 1; }

echo "Folder to load in chrome://extensions: $DEST/extension"
echo "Testing gh:"
"$DEST/gh_reviews_host.py" --test
