# AGENT SPEC: Social Sharing & Viral Loops
**Agent Name:** social-sharing-agent
**Reads:** existing game source + ResultScene + leaderboard
**Writes:** Share card generator, native share integration, viral score sharing
**Depends On:** 23-leaderboards.md, 24-player-experience-store.md complete

---

## What This Builds

When players finish a level or hit a high score they want to share it.
This spec generates shareable image cards and integrates native share sheets.
Viral sharing is the cheapest user acquisition channel available.

---

## Step 1: Share Card Generator

Write `projects/{project-id}/game/src/engine/ShareCardGenerator.ts`:

```typescript
/**
 * Generates a branded share image from the current game state.
 * Result is a PNG data URL — passed directly to the share sheet.
 *
 * Card dimensions: 1080×1080 (square — works on all social platforms)
 * Contains: game logo, score, level, player name, subtle branding
 */
export class ShareCardGenerator {

  static async generate(opts: {
    gameTitle: string;
    score: number;
    levelId: number;
    stars: number;
    isHighScore: boolean;
    playerName?: string;
    brandColor?: string;
    logoUrl?: string;
    gameScreenshot?: string;   // base64 of current game canvas
  }): Promise<string> {
    const { gameTitle, score, levelId, stars, isHighScore, playerName, brandColor = "#ff5c35" } = opts;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d")!;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#0a0a0f");
    grad.addColorStop(1, "#1a1a2e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Game screenshot (blurred background if available)
    if (opts.gameScreenshot) {
      const img = new Image();
      img.src = opts.gameScreenshot;
      await new Promise(r => img.onload = r);
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.filter = "blur(8px)";
      ctx.drawImage(img, 0, 0, 1080, 1080);
      ctx.restore();
    }

    // Brand accent line
    ctx.fillStyle = brandColor;
    ctx.fillRect(0, 0, 1080, 8);

    // Game title
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "bold 42px Arial";
    ctx.textAlign = "center";
    ctx.fillText(gameTitle.toUpperCase(), 540, 100);

    // Main score
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${isHighScore ? "160" : "140"}px Arial`;
    ctx.textAlign = "center";
    ctx.fillText(score.toLocaleString(), 540, 420);

    // Score label
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = "36px Arial";
    ctx.fillText(isHighScore ? "🏆 NEW HIGH SCORE!" : "Score", 540, 480);

    // Stars
    ctx.font = "80px Arial";
    const starStr = "★".repeat(stars) + "☆".repeat(3 - stars);
    ctx.fillStyle = stars === 3 ? "#FFD700" : "rgba(255,255,255,0.3)";
    ctx.fillText(starStr, 540, 620);

    // Level
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.font = "32px Arial";
    ctx.fillText(`Level ${levelId}`, 540, 700);

    // Player name
    if (playerName) {
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.font = "28px Arial";
      ctx.fillText(playerName, 540, 760);
    }

    // Download prompt
    ctx.fillStyle = brandColor;
    ctx.beginPath();
    ctx.roundRect(340, 820, 400, 72, 36);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px Arial";
    ctx.fillText("Play Free →", 540, 866);

    // Bottom URL
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.font = "22px Arial";
    ctx.fillText("play.yourplatform.com", 540, 1040);

    return canvas.toDataURL("image/png");
  }
}
```

---

## Step 2: Share Integration

Add to `ResultScene.ts` — share button on win screen:

```typescript
// In win screen render, after stars and score:
import { ShareCardGenerator } from "../engine/ShareCardGenerator";
import { ShareLink } from "../engine/ShareLink";

async function handleShare(
  gameCanvas: HTMLCanvasElement,
  score: number,
  levelId: number,
  stars: number,
  isHighScore: boolean
): Promise<void> {
  // Generate share card
  const screenshot = gameCanvas.toDataURL("image/jpeg", 0.7);
  const cardDataUrl = await ShareCardGenerator.generate({
    gameTitle: contentLoader.getString("gameTitle", "Game"),
    score,
    levelId,
    stars,
    isHighScore,
    gameScreenshot: screenshot,
  });

  // Convert to blob for sharing
  const blob = await (await fetch(cardDataUrl)).blob();
  const file = new File([blob], "my-score.png", { type: "image/png" });

  const shareUrl = ShareLink.forLevel(levelId);
  const shareText = isHighScore
    ? `New high score! ${score.toLocaleString()} points on Level ${levelId} 🏆`
    : `I got ${score.toLocaleString()} points on Level ${levelId}! Can you beat me?`;

  if (navigator.canShare?.({ files: [file] })) {
    // Mobile: native share sheet with image file
    await navigator.share({ files: [file], title: "My Score", text: shareText, url: shareUrl });
  } else if (navigator.share) {
    // Fallback: share text + URL only
    await navigator.share({ title: "My Score", text: shareText, url: shareUrl });
  } else {
    // Desktop: copy to clipboard
    await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    // Show "Copied!" toast
  }
}
```

---

## Completion Status

Write `social-sharing-agent-complete.json`:
```json
{
  "agent": "social-sharing-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "shareCardSize": "1080x1080 (square for all social platforms)",
  "platforms": "Works on Instagram, TikTok, Twitter/X, WhatsApp via native share sheet",
  "scoreCard": true,
  "viralLoop": "Share card includes 'Play Free →' CTA linking to web game"
}
```

---

# AGENT SPEC: Push Notification Delivery Infrastructure
**Agent Name:** push-infra-agent
**Reads:** existing backend API + Capacitor config
**Writes:** FCM/APNs integration, server-side push sending, notification preferences
**Depends On:** 09-backend-api.md, 23-leaderboards.md complete
**Note:** Spec 25-retention handles *scheduling* local notifications. This spec adds *server-sent* push notifications.

---

## What This Builds

Server-sent push notifications are different from local notifications.
Local: the device fires them (spec 25 — comeback messages).
Server-sent: your backend sends them (needed for: leaderboard beaten alerts,
LiveOps event announcements, creator build complete notifications).

---

## Step 1: Firebase Cloud Messaging Setup

```bash
npm install firebase-admin --save  # In apps/api
```

Add to `apps/api/src/services/PushService.ts`:

```typescript
import * as admin from "firebase-admin";

// Initialize once
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FCM_PROJECT_ID,
      clientEmail: process.env.FCM_CLIENT_EMAIL,
      privateKey: process.env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

export class PushService {

  /**
   * Send a push notification to a specific player.
   * playerId maps to their FCM token stored in PlayerAccount.
   */
  static async sendToPlayer(
    playerId: string,
    notification: { title: string; body: string; data?: Record<string, string> }
  ): Promise<void> {
    const account = await prisma.playerAccount.findUnique({
      where: { id: playerId },
      select: { fcmToken: true }
    });
    if (!account?.fcmToken) return;

    try {
      await admin.messaging().send({
        token: account.fcmToken,
        notification: { title: notification.title, body: notification.body },
        data: notification.data,
        android: { priority: "normal" },
        apns: { payload: { aps: { sound: "default" } } },
      });
    } catch (err: any) {
      if (err.code === "messaging/registration-token-not-registered") {
        // Token expired — clear it
        await prisma.playerAccount.update({
          where: { id: playerId },
          data: { fcmToken: null }
        });
      }
    }
  }

  /**
   * Send to all players of a project.
   * Used for LiveOps announcements.
   * Batches to stay within FCM limits.
   */
  static async sendToProject(
    projectId: string,
    notification: { title: string; body: string; data?: Record<string, string> }
  ): Promise<void> {
    const accounts = await prisma.playerAccount.findMany({
      where: { projectId, fcmToken: { not: null } },
      select: { id: true, fcmToken: true }
    });

    const BATCH_SIZE = 500; // FCM max multicast size
    for (let i = 0; i < accounts.length; i += BATCH_SIZE) {
      const batch = accounts.slice(i, i + BATCH_SIZE);
      const tokens = batch.map(a => a.fcmToken!).filter(Boolean);
      if (tokens.length === 0) continue;

      await admin.messaging().sendEachForMulticast({
        tokens,
        notification: { title: notification.title, body: notification.body },
        data: notification.data,
      });
    }
  }
}
```

Add `fcmToken String?` field to `PlayerAccount` in Prisma schema.

---

## Step 2: FCM Token Registration in Game

Add to `PlayerSession.ts`:

```typescript
import { PushNotifications } from "@capacitor/push-notifications";

async registerForPush(): Promise<void> {
  try {
    const permission = await PushNotifications.requestPermissions();
    if (permission.receive !== "granted") return;

    await PushNotifications.register();

    PushNotifications.addListener("registration", async (token) => {
      // Send token to backend
      await fetch(`${API}/leaderboard/${this.projectId}/push-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-player-session": this.session!.sessionToken },
        body: JSON.stringify({ playerId: this.session!.playerId, token: token.value }),
      });
    });
  } catch { /* Push not available in web */ }
}
```

---

## New Environment Variables

Add to `.env.example`:
```
# ── PUSH NOTIFICATIONS (Firebase Cloud Messaging) ──────────────────────
FCM_PROJECT_ID=         # Firebase Console → Project Settings → General
FCM_CLIENT_EMAIL=       # Firebase Console → Project Settings → Service Accounts
FCM_PRIVATE_KEY=        # Download service account JSON, copy private_key value
```

---

## Completion Status

Write `push-infra-agent-complete.json`:
```json
{
  "agent": "push-infra-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "provider": "Firebase Cloud Messaging (FCM) + APNs",
  "capabilities": ["send-to-player", "send-to-project-broadcast"],
  "tokenManagement": "Stale tokens auto-cleared on delivery failure",
  "useCases": [
    "Leaderboard beaten alerts",
    "LiveOps event announcements",
    "Build complete notifications",
    "Creator payout processed"
  ]
}
```
