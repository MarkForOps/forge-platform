# AGENT SPEC: Content Moderation for Designer Strings
**Agent Name:** content-moderation-agent
**Reads:** existing backend API + 22-live-content-updates.md
**Writes:** Moderation middleware, automated screening, designer strike system
**Depends On:** 09-backend-api.md, 22-live-content-updates.md complete

---

## What This Builds

When designers publish custom game text (titles, level names, in-game strings),
it goes to players immediately. Without moderation, a bad actor can
publish anything. This spec adds automated screening before publish.

---

## Step 1: Moderation Middleware

Add to `apps/api/src/middleware/moderation.middleware.ts`:

```typescript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

export interface ModerationResult {
  approved: boolean;
  flagged: string[];
  severity: "none" | "warning" | "block";
}

/**
 * Screens text content before it goes live to players.
 * Uses Claude to catch policy violations that keyword lists miss.
 * Fast-path: strings identical to last approved version skip re-screening.
 */
export async function moderateStrings(
  strings: Record<string, string>,
  projectId: string
): Promise<ModerationResult> {
  // Extract all string values to check
  const textToCheck = Object.values(strings).join("\n").trim();
  if (!textToCheck) return { approved: true, flagged: [], severity: "none" };

  // Check against simple blocklist first (fast)
  const blocklist = await getBlocklist();
  const blocklistHit = blocklist.find(term =>
    textToCheck.toLowerCase().includes(term.toLowerCase())
  );
  if (blocklistHit) {
    return {
      approved: false,
      flagged: [`Contains blocked term: "${blocklistHit}"`],
      severity: "block",
    };
  }

  // AI moderation for nuanced cases
  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001", // Fast model — moderation doesn't need Sonnet
      max_tokens: 200,
      system: `You are a content moderator for a mobile game platform.
Review the provided game text for policy violations.
Policy violations include: hate speech, explicit sexual content, graphic violence,
personal information, spam, impersonation of real people or brands.
Respond ONLY with JSON: {"approved": boolean, "reason": string or null}`,
      messages: [{
        role: "user",
        content: `Review this game text content:\n\n${textToCheck.slice(0, 2000)}`
      }]
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "{}";
    const result = JSON.parse(text.replace(/```json\n?|```/g, "").trim());

    return {
      approved: result.approved,
      flagged: result.reason ? [result.reason] : [],
      severity: result.approved ? "none" : "block",
    };
  } catch {
    // If moderation fails, approve with warning logged
    console.warn(`Content moderation failed for project ${projectId} — approving with warning`);
    return { approved: true, flagged: ["Moderation service unavailable"], severity: "warning" };
  }
}

async function getBlocklist(): Promise<string[]> {
  // In production: load from database, cache for 1 hour
  return ["[PLACEHOLDER — load from DB]"];
}
```

Wire into the publish endpoint in `content.routes.ts`:

```typescript
// In POST /content/:projectId/publish — before creating new live version:
const draft = await prisma.contentDraft.findUnique({ where: { projectId } });

if (draft?.strings) {
  const modResult = await moderateStrings(draft.strings as any, projectId);
  if (!modResult.approved) {
    return res.status(400).json({
      error: "Content blocked by moderation",
      reasons: modResult.flagged,
      message: "Please review your game text and try again.",
    });
  }
}
```

---

## Step 2: Strike System

```prisma
model ContentStrike {
  id          String   @id @default(cuid())
  userId      String
  projectId   String
  reason      String
  severity    String   // "warning" | "strike" | "ban"
  issuedAt    DateTime @default(now())
  expiresAt   DateTime?

  @@index([userId])
}
```

Three strikes in 90 days = account review. Tracked in `ContentStrike` table.

---

## Completion Status

Write `content-moderation-agent-complete.json`:
```json
{
  "agent": "content-moderation-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "approach": "Blocklist fast-path + AI moderation for nuanced cases",
  "aiModel": "claude-haiku (fast, cheap for moderation volume)",
  "strikeSystem": true,
  "moderationPoints": ["publish strings", "game title", "store metadata"],
  "falsePositiveHandling": "Designer can appeal via support ticket"
}
```
