# AGENT SPEC: Deep Linking & Universal Links
**Agent Name:** deep-linking-agent
**Reads:** existing game source + Capacitor config + apps/api
**Writes:** Deep link handlers, universal link config, share link generation
**Depends On:** 05b-platform-targeting.md complete

---

## What This Builds

- Android App Links and iOS Universal Links (tap a URL → opens app, not browser)
- In-game deep link handling (open to specific level)
- Share link generation ("share level 12 with a friend")
- Web fallback when app is not installed

---

## Step 1: Capacitor App Links Plugin

Add to `projects/{project-id}/game/capacitor.config.ts`:

```typescript
import { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.yourplatform.{project-id}",
  appName: "{GAME_TITLE}",
  webDir: "dist",
  plugins: {
    AppLauncher: {},
  },
};
export default config;
```

Install the App plugin:
```bash
npm install @capacitor/app
npx cap sync
```

---

## Step 2: Deep Link Handler

Write `projects/{project-id}/game/src/engine/DeepLinkHandler.ts`:

```typescript
import { App, URLOpenListenerEvent } from "@capacitor/app";

export type DeepLinkTarget =
  | { type: "level"; levelId: number }
  | { type: "leaderboard" }
  | { type: "shop" }
  | { type: "home" };

/**
 * Handles incoming deep links and universal links.
 *
 * URL format: https://play.yourplatform.com/{projectId}/level/{N}
 * App scheme:  yourplatform://{projectId}/level/{N}
 *
 * Register handlers before the game starts so links
 * received while app is closed are not missed.
 */
export class DeepLinkHandler {
  private handlers: Array<(target: DeepLinkTarget) => void> = [];

  constructor() {
    // Handle links when app is already open
    App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
      const target = this.parseURL(event.url);
      if (target) this.dispatch(target);
    });
  }

  /** Register a handler — called when a deep link is received */
  onLink(handler: (target: DeepLinkTarget) => void): void {
    this.handlers.push(handler);
  }

  /** Parse a URL into a DeepLinkTarget */
  parseURL(url: string): DeepLinkTarget | null {
    try {
      const parsed = new URL(url);
      const parts = parsed.pathname.split("/").filter(Boolean);
      // path: /{projectId}/level/{N}
      if (parts[1] === "level" && parts[2]) {
        return { type: "level", levelId: parseInt(parts[2]) };
      }
      if (parts[1] === "leaderboard") return { type: "leaderboard" };
      if (parts[1] === "shop") return { type: "shop" };
      return { type: "home" };
    } catch { return null; }
  }

  private dispatch(target: DeepLinkTarget): void {
    for (const handler of this.handlers) handler(target);
  }
}
```

Wire into GameEngine:

```typescript
const deepLinkHandler = new DeepLinkHandler();
deepLinkHandler.onLink((target) => {
  switch (target.type) {
    case "level":
      engine.loadScene(new GameScene(contentLoader.levels[target.levelId - 1], ...));
      break;
    case "leaderboard":
      engine.loadScene(new LeaderboardScene(...));
      break;
    case "shop":
      engine.loadScene(new ShopScene(...));
      break;
    default:
      engine.loadScene(new MenuScene(...));
  }
});
```

---

## Step 3: Android App Links Config

Write `android/app/src/main/res/xml/network_security_config.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="true">play.yourplatform.com</domain>
  </domain-config>
</network-security-config>
```

Add to `android/app/src/main/AndroidManifest.xml`:
```xml
<intent-filter android:autoVerify="true">
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data
    android:scheme="https"
    android:host="play.yourplatform.com"
    android:pathPrefix="/{project-id}" />
</intent-filter>
```

---

## Step 4: Asset Links File (Android Verification)

Write `apps/web/public/.well-known/assetlinks.json`:
```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.yourplatform.{project-id}",
    "sha256_cert_fingerprints": [
      "{SHA256_FINGERPRINT_FROM_KEYSTORE}"
    ]
  }
}]
```

Get the fingerprint:
```bash
keytool -list -v -keystore your-release-key.jks | grep SHA256
```

---

## Step 5: iOS Universal Links Config

Write `apple-app-site-association` (no extension) in `apps/web/public/.well-known/`:
```json
{
  "applinks": {
    "apps": [],
    "details": [{
      "appID": "{APPLE_TEAM_ID}.com.yourplatform.{project-id}",
      "paths": ["/{project-id}/*"]
    }]
  }
}
```

---

## Step 6: Share Link Generator

Write `projects/{project-id}/game/src/engine/ShareLink.ts`:

```typescript
const BASE_URL = import.meta.env.VITE_GAME_BASE_URL ?? "https://play.yourplatform.com";
const PROJECT_ID = import.meta.env.VITE_PROJECT_ID;

export class ShareLink {
  /** Generate a shareable link to a specific level */
  static forLevel(levelId: number): string {
    return `${BASE_URL}/${PROJECT_ID}/level/${levelId}`;
  }

  /** Generate a shareable link to the leaderboard */
  static forLeaderboard(): string {
    return `${BASE_URL}/${PROJECT_ID}/leaderboard`;
  }

  /** Share via native share sheet (mobile) or copy to clipboard (desktop) */
  static async share(url: string, title: string, text: string): Promise<void> {
    if (navigator.share) {
      await navigator.share({ url, title, text });
    } else {
      await navigator.clipboard.writeText(url);
      // Show "Link copied!" toast via game UI
    }
  }
}
```

---

## Completion Status

Write `deep-linking-agent-complete.json`:
```json
{
  "agent": "deep-linking-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "androidAppLinksConfigured": true,
  "iosUniversalLinksConfigured": true,
  "deepLinkTargets": ["level", "leaderboard", "shop", "home"],
  "shareLinksEnabled": true,
  "webFallback": "Users without app installed see the web version",
  "manualStep": "Add SHA256 fingerprint to assetlinks.json after generating keystore"
}
```
