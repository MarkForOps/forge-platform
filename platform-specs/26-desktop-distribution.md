# AGENT SPEC: Desktop Distribution (Windows, Mac, Linux)
**Agent Name:** desktop-agent
**Reads:** `gdd.json` + existing game build at `projects/{project-id}/game/`
**Writes:** Electron wrapper, platform-specific installers, itch.io pipeline
**Depends On:** 03-game-engine.md complete, game builds and runs in browser
**New Dependency:** `npm install electron electron-builder --save-dev`

---

## What This Builds

Three distributable formats:
- Windows: `.exe` installer (NSIS) + portable `.zip`
- Mac: `.dmg` disk image (notarized for Gatekeeper)
- Linux: `.AppImage` (runs on any distro without install)

Distribution channels:
- Direct download from your platform (no store cut)
- itch.io (indie game marketplace, 10% optional cut, large audience)

---

## Step 1: Add Electron to the Game Project

```bash
cd projects/{project-id}/game
npm install --save-dev electron electron-builder
npm install --save-dev @electron/notarize  # Mac notarization
```

Write `electron/main.js`:

```javascript
const { app, BrowserWindow, shell } = require("electron");
const path = require("path");
const isDev = process.env.NODE_ENV === "development";

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 540,
    height: 960,
    resizable: false,           // Fixed size — game is designed for 540x960
    title: process.env.GAME_TITLE || "Game",
    icon: path.join(__dirname, "../public/icon.png"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
    backgroundColor: "#000000",
    show: false,                // Don't show until ready to avoid flash
  });

  // Load the built game
  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  // Show when ready to avoid white flash
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  // Open external links in browser, not Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => { mainWindow = null; });
}

// Allow resizing to landscape if game supports it
// Read orientation from gdd.json and set accordingly
app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Security: prevent navigation to external URLs
app.on("web-contents-created", (_, contents) => {
  contents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) event.preventDefault();
  });
});
```

---

## Step 2: Electron Builder Configuration

Add to `projects/{project-id}/game/package.json`:

```json
{
  "main": "electron/main.js",
  "scripts": {
    "electron:dev": "NODE_ENV=development electron .",
    "electron:build": "npm run build && electron-builder",
    "electron:build:win": "npm run build && electron-builder --win",
    "electron:build:mac": "npm run build && electron-builder --mac",
    "electron:build:linux": "npm run build && electron-builder --linux"
  },
  "build": {
    "appId": "com.yourplatform.{project-id}",
    "productName": "{GAME_TITLE}",
    "directories": {
      "output": "dist-electron"
    },
    "files": [
      "dist/**/*",
      "electron/**/*",
      "package.json"
    ],
    "win": {
      "target": [
        { "target": "nsis", "arch": ["x64", "ia32"] },
        { "target": "portable", "arch": ["x64"] }
      ],
      "icon": "public/icon.ico",
      "certificateFile": "${env.WIN_CERTIFICATE_PATH}",
      "certificatePassword": "${env.WIN_CERTIFICATE_PASSWORD}",
      "publisherName": "Your Platform Name",
      "verifyUpdateCodeSignature": false
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true,
      "shortcutName": "{GAME_TITLE}"
    },
    "mac": {
      "target": [
        { "target": "dmg", "arch": ["x64", "arm64"] }
      ],
      "icon": "public/icon.icns",
      "category": "public.app-category.games",
      "hardenedRuntime": true,
      "entitlements": "electron/entitlements.mac.plist",
      "entitlementsInherit": "electron/entitlements.mac.plist",
      "gatekeeperAssess": false,
      "notarize": {
        "teamId": "${env.APPLE_TEAM_ID}"
      }
    },
    "dmg": {
      "contents": [
        { "x": 130, "y": 220 },
        { "x": 410, "y": 220, "type": "link", "path": "/Applications" }
      ],
      "window": { "width": 540, "height": 380 }
    },
    "linux": {
      "target": ["AppImage", "deb"],
      "icon": "public/icons",
      "category": "Game",
      "synopsis": "{SHORT_DESCRIPTION}"
    },
    "publish": null
  }
}
```

---

## Step 3: Mac Entitlements

Write `electron/entitlements.mac.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>com.apple.security.cs.allow-jit</key>
    <true/>
    <key>com.apple.security.cs.allow-unsigned-executable-memory</key>
    <true/>
    <key>com.apple.security.cs.disable-library-validation</key>
    <true/>
    <key>com.apple.security.network.client</key>
    <true/>
  </dict>
</plist>
```

---

## Step 4: Windows Code Signing Setup

Without code signing, Windows shows "Unknown Publisher" SmartScreen warning.
Players can still install but many won't. A code signing certificate costs
$200-400/year from Sectigo, DigiCert, or similar.

Write `electron/sign-windows.js`:

```javascript
/**
 * Windows code signing hook for electron-builder.
 * Called automatically during build when WIN_CERTIFICATE_PATH is set.
 */
exports.default = async function(configuration) {
  if (!process.env.WIN_CERTIFICATE_PATH) {
    console.warn("WIN_CERTIFICATE_PATH not set — skipping Windows code signing");
    console.warn("Players will see SmartScreen warning on install");
    return;
  }

  const { execSync } = require("child_process");
  execSync([
    `signtool sign`,
    `/f "${process.env.WIN_CERTIFICATE_PATH}"`,
    `/p "${process.env.WIN_CERTIFICATE_PASSWORD}"`,
    `/t http://timestamp.sectigo.com`,
    `/fd sha256`,
    `"${configuration.path}"`,
  ].join(" "));
};
```

Add to `package.json` build config:
```json
"win": {
  "sign": "./electron/sign-windows.js"
}
```

---

## Step 5: Icon Format Conversion

Electron needs platform-specific icon formats.
Write `scripts/convert-icons-desktop.sh`:

```bash
#!/bin/bash
# Converts the 1024x1024 master icon to all desktop formats
# Requires: ImageMagick (brew install imagemagick / apt install imagemagick)

PROJECT_ID=$1
ICON_SRC="projects/${PROJECT_ID}/assets/store/app-icon.png"
ICON_OUT="projects/${PROJECT_ID}/game/public"

echo "Converting icons for desktop..."

# Windows .ico (multiple sizes in one file)
convert "${ICON_SRC}" \
  -define icon:auto-resize=256,128,64,48,32,16 \
  "${ICON_OUT}/icon.ico"

# Mac .icns
mkdir -p /tmp/icon.iconset
for size in 16 32 64 128 256 512; do
  convert "${ICON_SRC}" -resize ${size}x${size} \
    "/tmp/icon.iconset/icon_${size}x${size}.png"
  convert "${ICON_SRC}" -resize $((size*2))x$((size*2)) \
    "/tmp/icon.iconset/icon_${size}x${size}@2x.png"
done
iconutil -c icns /tmp/icon.iconset -o "${ICON_OUT}/icon.icns"
rm -rf /tmp/icon.iconset

# Linux (multiple PNGs in a directory)
mkdir -p "${ICON_OUT}/icons"
for size in 16 32 48 64 128 256 512; do
  convert "${ICON_SRC}" -resize ${size}x${size} \
    "${ICON_OUT}/icons/${size}x${size}.png"
done

echo "Icons ready at ${ICON_OUT}"
```

---

## Step 6: itch.io Publishing Pipeline

itch.io uses a CLI tool called `butler` for uploads.

Write `scripts/publish-itchio.sh`:

```bash
#!/bin/bash
# Publish desktop builds to itch.io
# Usage: ./scripts/publish-itchio.sh {project-id} "creator-name/game-slug"
# Example: ./scripts/publish-itchio.sh fox-forest-20260404 "alexdesigns/fox-forest-run"
#
# Prerequisites:
# 1. Install butler: https://itch.io/docs/butler/installing.html
# 2. Login: butler login
# 3. Create game on itch.io first (itch.io/game/new)

PROJECT_ID=$1
ITCHIO_TARGET=$2  # format: "username/game-slug"
BUILD_DIR="projects/${PROJECT_ID}/game/dist-electron"

if [ -z "$PROJECT_ID" ] || [ -z "$ITCHIO_TARGET" ]; then
  echo "Usage: ./scripts/publish-itchio.sh {project-id} username/game-slug"
  exit 1
fi

echo "Publishing to itch.io: ${ITCHIO_TARGET}"

# Push Windows build
if ls "${BUILD_DIR}"/*.exe 1>/dev/null 2>&1; then
  butler push "${BUILD_DIR}/*Setup*.exe" \
    "${ITCHIO_TARGET}:windows-installer"
  echo "✓ Windows installer uploaded"
fi

# Push Mac build
if ls "${BUILD_DIR}"/*.dmg 1>/dev/null 2>&1; then
  butler push "${BUILD_DIR}/*.dmg" \
    "${ITCHIO_TARGET}:mac"
  echo "✓ Mac build uploaded"
fi

# Push Linux build
if ls "${BUILD_DIR}"/*.AppImage 1>/dev/null 2>&1; then
  butler push "${BUILD_DIR}"/*.AppImage \
    "${ITCHIO_TARGET}:linux"
  echo "✓ Linux AppImage uploaded"
fi

echo ""
echo "All builds uploaded to https://itch.io/dashboard"
echo "Set your game page as public when ready to launch"
```

---

## Step 7: GitHub Actions — Desktop Builds CI

Write `.github/workflows/build-desktop-{project-id}.yml`:

```yaml
name: Desktop Build

on:
  workflow_dispatch:
    inputs:
      platform:
        description: 'Platform'
        required: true
        default: 'all'
        type: choice
        options: [windows, mac, linux, all]

jobs:
  build-windows:
    if: ${{ inputs.platform == 'windows' || inputs.platform == 'all' }}
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Install and build
        working-directory: projects/{project-id}/game
        run: |
          npm ci
          npm run build
          npm run electron:build:win
        env:
          WIN_CERTIFICATE_PATH: ${{ secrets.WIN_CERTIFICATE_PATH }}
          WIN_CERTIFICATE_PASSWORD: ${{ secrets.WIN_CERTIFICATE_PASSWORD }}
      - uses: actions/upload-artifact@v4
        with:
          name: windows-build
          path: projects/{project-id}/game/dist-electron/*.exe

  build-mac:
    if: ${{ inputs.platform == 'mac' || inputs.platform == 'all' }}
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - name: Install and build
        working-directory: projects/{project-id}/game
        run: |
          npm ci
          npm run build
          npm run electron:build:mac
        env:
          APPLE_ID: ${{ secrets.APPLE_ID }}
          APPLE_APP_SPECIFIC_PASSWORD: ${{ secrets.APPLE_APP_SPECIFIC_PASSWORD }}
          APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
      - uses: actions/upload-artifact@v4
        with:
          name: mac-build
          path: projects/{project-id}/game/dist-electron/*.dmg

  build-linux:
    if: ${{ inputs.platform == 'linux' || inputs.platform == 'all' }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: sudo apt-get install -y flatpak-builder
      - name: Install and build
        working-directory: projects/{project-id}/game
        run: |
          npm ci
          npm run build
          npm run electron:build:linux
      - uses: actions/upload-artifact@v4
        with:
          name: linux-build
          path: projects/{project-id}/game/dist-electron/*.AppImage
```

---

## Step 8: Platform UI — Desktop Download Section

Add to the GameReady screen in the platform:

```
Platform Picker additions (05b-platform-targeting.md already handles mobile/web):

Desktop card:
  Icon: 🖥️
  Label: Desktop App
  Sub: Players install like any app — Windows, Mac, or Linux
  Cost: Free to distribute directly · 10% optional cut on itch.io
  No store review required
```

---

## Step 9: New Environment Variables

Add to `.env.example`:

```
# ── DESKTOP (ELECTRON) ───────────────────────────────────────────────────
WIN_CERTIFICATE_PATH=        # Path to .pfx code signing cert (Windows)
WIN_CERTIFICATE_PASSWORD=    # Password for the .pfx cert
APPLE_APP_SPECIFIC_PASSWORD= # App-specific password for Mac notarization
                             # Generate at: appleid.apple.com → Security
ITCHIO_API_KEY=              # butler API key (butler login generates this)
```

---

## Completion Status

Write `projects/{project-id}/desktop-agent-complete.json`:

```json
{
  "agent": "desktop-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "platforms": ["windows", "mac", "linux"],
  "formats": {
    "windows": ["nsis-installer", "portable-zip"],
    "mac": ["dmg-universal"],
    "linux": ["appimage", "deb"]
  },
  "distributionChannels": ["direct-download", "itch.io"],
  "codeSigningConfigured": false,
  "notarizationConfigured": false,
  "notes": "Code signing certs must be purchased separately before Windows/Mac builds show no warnings"
}
```
