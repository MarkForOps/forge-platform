/**
 * Spec 26 — Desktop Distribution routes
 * GET /desktop/:projectId/config       → electron-builder package.json fragment
 * GET /desktop/:projectId/main-js      → electron/main.js template (text)
 * GET /desktop/:projectId/entitlements → Mac entitlements plist
 * GET /desktop/:projectId/sign-win     → Windows code-signing hook
 */
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/:projectId/config", requireAuth, async (req, res) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: String(req.params.projectId), userId: String((req as any).userId) },
      select: { id: true, title: true, description: true },
    });
    if (!project) return res.status(404).json({ error: "Project not found" });

    const safe = project.id.replace(/[^a-z0-9-]/gi, "-");
    const config = {
      main: "electron/main.js",
      scripts: {
        "electron:dev":         "NODE_ENV=development electron .",
        "electron:build":       "npm run build && electron-builder",
        "electron:build:win":   "npm run build && electron-builder --win",
        "electron:build:mac":   "npm run build && electron-builder --mac",
        "electron:build:linux": "npm run build && electron-builder --linux",
      },
      build: {
        appId:       `com.forgeplatform.${safe}`,
        productName: project.title,
        directories: { output: "dist-electron" },
        files: ["dist/**/*", "electron/**/*", "package.json"],
        win: {
          target: [
            { target: "nsis",     arch: ["x64", "ia32"] },
            { target: "portable", arch: ["x64"] },
          ],
          icon: "public/icon.ico",
          sign: "./electron/sign-windows.js",
        },
        nsis: {
          oneClick: false,
          allowToChangeInstallationDirectory: true,
          createDesktopShortcut: true,
          shortcutName: project.title,
        },
        mac: {
          target: [{ target: "dmg", arch: ["x64", "arm64"] }],
          icon: "public/icon.icns",
          category: "public.app-category.games",
          hardenedRuntime: true,
          entitlements: "electron/entitlements.mac.plist",
          entitlementsInherit: "electron/entitlements.mac.plist",
          gatekeeperAssess: false,
        },
        linux: {
          target: ["AppImage", "deb"],
          icon: "public/icons",
          category: "Game",
          synopsis: (project.description ?? project.title).slice(0, 80),
        },
        publish: null,
      },
    };
    res.json(config);
  } catch { res.status(500).json({ error: "Failed" }); }
});

router.get("/:projectId/main-js", requireAuth, async (req, res) => {
  const project = await prisma.project.findFirst({
    where: { id: String(req.params.projectId), userId: String((req as any).userId) },
    select: { title: true },
  });
  if (!project) return res.status(404).json({ error: "Not found" });

  res.setHeader("Content-Type", "text/javascript");
  res.send(`const { app, BrowserWindow, shell } = require("electron");
const path = require("path");
const isDev = process.env.NODE_ENV === "development";

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 540, height: 960, resizable: false,
    title: "${project.title}",
    icon: path.join(__dirname, "../public/icon.png"),
    webPreferences: { nodeIntegration: false, contextIsolation: true, webSecurity: true },
    backgroundColor: "#000000",
    show: false,
  });
  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("web-contents-created", (_, contents) => {
  contents.on("will-navigate", (event, url) => { if (!url.startsWith("file://")) event.preventDefault(); });
});
`);
});

router.get("/:projectId/entitlements", requireAuth, (_req, res) => {
  res.setHeader("Content-Type", "application/xml");
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.security.cs.allow-jit</key><true/>
  <key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>
  <key>com.apple.security.cs.disable-library-validation</key><true/>
  <key>com.apple.security.network.client</key><true/>
</dict></plist>`);
});

export { router as desktopRouter };
