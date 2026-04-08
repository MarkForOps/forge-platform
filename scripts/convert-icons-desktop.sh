#!/bin/bash
# Spec 26 — Convert 1024×1024 master icon to all desktop formats.
# Requires: ImageMagick (brew install imagemagick / apt install imagemagick)
# Usage: ./scripts/convert-icons-desktop.sh <project-id>

set -e

PROJECT_ID=${1:?Usage: $0 <project-id>}
ICON_SRC="projects/${PROJECT_ID}/assets/store/app-icon.png"
ICON_OUT="projects/${PROJECT_ID}/game/public"

if [ ! -f "$ICON_SRC" ]; then
  echo "Error: icon not found at $ICON_SRC"
  exit 1
fi

mkdir -p "$ICON_OUT/icons"
echo "Converting icons for project: $PROJECT_ID"

# Windows .ico (multiple sizes in one file)
convert "$ICON_SRC" \
  -define icon:auto-resize=256,128,64,48,32,16 \
  "$ICON_OUT/icon.ico"
echo "✓ Windows icon.ico"

# Linux PNGs
for size in 16 32 48 64 128 256 512; do
  convert "$ICON_SRC" -resize ${size}x${size} "$ICON_OUT/icons/${size}x${size}.png"
done
echo "✓ Linux PNGs"

# Mac .icns (macOS only — requires iconutil)
if command -v iconutil &>/dev/null; then
  mkdir -p /tmp/forge-icon.iconset
  for size in 16 32 64 128 256 512; do
    convert "$ICON_SRC" -resize ${size}x${size}     "/tmp/forge-icon.iconset/icon_${size}x${size}.png"
    convert "$ICON_SRC" -resize $((size*2))x$((size*2)) "/tmp/forge-icon.iconset/icon_${size}x${size}@2x.png"
  done
  iconutil -c icns /tmp/forge-icon.iconset -o "$ICON_OUT/icon.icns"
  rm -rf /tmp/forge-icon.iconset
  echo "✓ Mac icon.icns"
else
  echo "⚠  iconutil not found — skipping Mac .icns (macOS only)"
fi

echo ""
echo "Icons ready at $ICON_OUT"
