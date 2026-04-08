#!/bin/bash
# Spec 26 — Publish desktop builds to itch.io via butler.
# Usage: ./scripts/publish-itchio.sh <project-id> <username/game-slug>
# Prerequisites:
#   1. Install butler: https://itch.io/docs/butler/installing.html
#   2. Login:         butler login
#   3. Create game on itch.io first (itch.io/game/new)

set -e

PROJECT_ID=${1:?Usage: $0 <project-id> username/game-slug}
ITCHIO_TARGET=${2:?Usage: $0 <project-id> username/game-slug}
BUILD_DIR="projects/${PROJECT_ID}/game/dist-electron"

if ! command -v butler &>/dev/null; then
  echo "Error: butler not found. Install from https://itch.io/docs/butler/installing.html"
  exit 1
fi

if [ ! -d "$BUILD_DIR" ]; then
  echo "Error: build directory not found at $BUILD_DIR"
  echo "Run 'npm run electron:build' first inside projects/${PROJECT_ID}/game/"
  exit 1
fi

echo "Publishing to itch.io: ${ITCHIO_TARGET}"
echo ""

# Windows installer
WIN_FILE=$(ls "${BUILD_DIR}"/*Setup*.exe 2>/dev/null | head -1)
if [ -n "$WIN_FILE" ]; then
  butler push "$WIN_FILE" "${ITCHIO_TARGET}:windows-installer"
  echo "✓ Windows installer uploaded"
fi

# Windows portable
WIN_ZIP=$(ls "${BUILD_DIR}"/*.zip 2>/dev/null | head -1)
if [ -n "$WIN_ZIP" ]; then
  butler push "$WIN_ZIP" "${ITCHIO_TARGET}:windows-portable"
  echo "✓ Windows portable uploaded"
fi

# Mac
MAC_FILE=$(ls "${BUILD_DIR}"/*.dmg 2>/dev/null | head -1)
if [ -n "$MAC_FILE" ]; then
  butler push "$MAC_FILE" "${ITCHIO_TARGET}:mac"
  echo "✓ Mac build uploaded"
fi

# Linux AppImage
LINUX_FILE=$(ls "${BUILD_DIR}"/*.AppImage 2>/dev/null | head -1)
if [ -n "$LINUX_FILE" ]; then
  butler push "$LINUX_FILE" "${ITCHIO_TARGET}:linux"
  echo "✓ Linux AppImage uploaded"
fi

echo ""
echo "All available builds uploaded to https://itch.io/dashboard"
echo "Set your game page as public when ready to launch."
