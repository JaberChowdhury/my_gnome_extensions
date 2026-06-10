#!/usr/bin/env bash

set -euo pipefail

EXTENSION_UUID="minimal-monitor@local"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$EXTENSION_UUID"

function compile_schemas() {
  if command -v glib-compile-schemas >/dev/null 2>&1; then
    if [[ -d "$DEST_DIR/schemas" ]]; then
      glib-compile-schemas "$DEST_DIR/schemas"
    fi
  fi
}

if [[ ${1:-} == "uninstall" ]]; then
  rm -rf "$DEST_DIR"
  echo "Removed extension from: $DEST_DIR"
  exit 0
fi

mkdir -p "$DEST_DIR"
rsync -a --delete --exclude='.git' --exclude='install.sh' --exclude='gtop_debug.txt' --exclude='gtop_symbols.txt' "$SRC_DIR/" "$DEST_DIR/"
compile_schemas

echo "Installed extension to: $DEST_DIR"
echo "Restart GNOME Shell with Alt+F2, then 'r', or log out and back in."
