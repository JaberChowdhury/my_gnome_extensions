# Minimal Monitor GNOME Shell Extension

A lightweight GNOME Shell extension that displays CPU, RAM, and network speed in a unified top bar widget using `libgtop`.

## Files

- `metadata.json` — extension metadata and shell compatibility.
- `extension.js` — main extension implementation with dynamic widget rendering and live metrics.
- `prefs.js` — Adw-based preferences UI.
- `schemas/org.gnome.shell.extensions.minimal-monitor.gschema.xml` — GSettings schema definitions.
- `install.sh` — developer install/uninstall helper.

## Development install

Run this from the extension root directory:

```bash
./install.sh
```

To remove the extension from your local shell extensions directory:

```bash
./install.sh uninstall
```

After installation, restart GNOME Shell with `Alt+F2` then `r`, or log out and log back in.

## Preferences

The preferences window exposes:

- show/hide toggles for CPU, RAM, and network components
- display mode selection for each metric (Icon + Value, Icon Only, Value Only)
- top bar placement (`left`, `center`, or `right`)
- numeric priority index for panel ordering

## Notes

This extension avoids raw shell commands and relies on `libgtop` through GObject Introspection for stable system metrics polling.
