#!/usr/bin/env bash

set -euo pipefail

EXTENSION_UUID="minimal-monitor@local"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$EXTENSION_UUID"
GNOME_EXTENSIONS_CMD="$(command -v gnome-extensions || true)"

function compile_schemas() {
  if command -v glib-compile-schemas >/dev/null 2>&1; then
    if [[ -d "$DEST_DIR/schemas" ]]; then
      glib-compile-schemas "$DEST_DIR/schemas"
    fi
  fi
}

function reload_extension() {
  if [[ -z "$GNOME_EXTENSIONS_CMD" ]]; then
    echo "Note: gnome-extensions is not available; restart GNOME Shell manually."
    return
  fi

  if "$GNOME_EXTENSIONS_CMD" info "$EXTENSION_UUID" >/dev/null 2>&1; then
    if "$GNOME_EXTENSIONS_CMD" reset "$EXTENSION_UUID" >/dev/null 2>&1; then
      echo "Reloaded extension: $EXTENSION_UUID"
      return
    fi
  fi

  if "$GNOME_EXTENSIONS_CMD" enable "$EXTENSION_UUID" >/dev/null 2>&1; then
    echo "Enabled extension: $EXTENSION_UUID"
  else
    echo "Installed extension, but could not automatically reload it."
  fi
}

if [[ ${1:-} == "uninstall" ]]; then
  rm -rf "$DEST_DIR"
  echo "Removed extension from: $DEST_DIR"

  if [[ -n "$GNOME_EXTENSIONS_CMD" ]]; then
    "$GNOME_EXTENSIONS_CMD" disable "$EXTENSION_UUID" >/dev/null 2>&1 || true
  fi

  exit 0
fi

mkdir -p "$DEST_DIR"
rsync -a --delete --exclude='.git' --exclude='install.sh' --exclude='gtop_debug.txt' --exclude='gtop_symbols.txt' "$SRC_DIR/" "$DEST_DIR/"
compile_schemas

echo "Installed extension to: $DEST_DIR"
reload_extension

echo "If you do not see the extension update immediately, restart GNOME Shell with Alt+F2 then 'r', or log out and back in."
