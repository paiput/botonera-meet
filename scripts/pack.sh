#!/bin/sh
# Arma el ZIP instalable de la extensión (carpeta extension/).
# Uso: ./scripts/pack.sh [carpeta-de-salida]   (por defecto: dist/)
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/extension"
OUT_DIR="${1:-$ROOT/dist}"
mkdir -p "$OUT_DIR"
OUT="$(cd "$OUT_DIR" && pwd)/botonera-meet.zip"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir "$STAGE/botonera-meet"
cp -R "$SRC/manifest.json" "$SRC/src" "$SRC/options" "$SRC/icons" "$SRC/vendor" "$SRC/README.md" "$STAGE/botonera-meet/"
find "$STAGE" -name .DS_Store -delete

rm -f "$OUT"
(cd "$STAGE" && zip -r -X -q "$OUT" botonera-meet)
echo "$OUT"
