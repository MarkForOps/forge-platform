/**
 * Content Moderation (Spec 42)
 * Blocklist fast-path → Claude Haiku AI check → approve/block.
 * If ANTHROPIC_API_KEY is absent, approves with a warning log.
 */
import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@forge/database";

export interface ModerationResult {
  approved: boolean;
  flagged: string[];
  severity: "none" | "warning" | "block";
}

// Hard-coded minimal blocklist — extend by loading from DB in production
const BLOCKLIST = [
  "hate", "kys", "n-word", "slur",
];

async function checkBlocklist(text: string): Promise<string | null> {
  const lower = text.toLowerCase();
  return BLOCKLIST.find(t => lower.includes(t)) ?? null;
}

/**
 * Screens all string values in `strings` before they go live to players.
 * Returns a ModerationResult; caller decides whether to block the publish.
 */
export async function moderateStrings(
  strings: Record<string, string>,
  projectId: string,
): Promise<ModerationResult> {
  const textToCheck = Object.values(strings).filter(Boolean).join("\n").trim();
  if (!textToCheck) return { approved: true, flagged: [], severity: "none" };

  // Fast-path blocklist check
  const hit = await checkBlocklist(textToCheck);
  if (hit) {
    return { approved: false, flagged: [`Contains blocked term: "${hit}"`], severity: "block" };
  }

  // AI moderation — only if API key is configured
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.warn(`[Moderation] ANTHROPIC_API_KEY not set — skipping AI check for ${projectId}`);
    return { approved: true, flagged: ["AI moderation skipped (no key)"], severity: "warning" };
  }

  try {
    const client = new Anthropic({ apiKey });
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 200,
      system: `You are a content moderator for a mobile game platform aimed at all ages.
Review the provided game text for policy violations: hate speech, explicit sexual content,
graphic violence, personal information, spam, or impersonation of real people/brands.
Respond ONLY with JSON: {"approved": boolean, "reason": string | null}`,
      messages: [{ role: "user", content: `Review:\n\n${textToCheck.slice(0, 2000)}` }],
    });

    const raw = response.content[0].type === "text" ? response.content[0].text : "{}";
    const result = JSON.parse(raw.replace(/```json\n?|```/g, "").trim()) as {
      approved: boolean; reason?: string | null;
    };

    return {
      approved: result.approved,
      flagged:  result.reason ? [result.reason] : [],
      severity: result.approved ? "none" : "block",
    };
  } catch (err) {
    console.warn(`[Moderation] AI check failed for ${projectId}:`, err);
    return { approved: true, flagged: ["Moderation service unavailable"], severity: "warning" };
  }
}

/**
 * Record a strike against a user's project.
 * Three strikes in 90 days triggers account review (enforced by admin dashboard).
 */
export async function issueStrike(
  userId: string,
  projectId: string,
  reason: string,
  severity: "warning" | "strike" | "ban" = "strike",
): Promise<void> {
  await prisma.contentStrike.create({
    data: {
      userId, projectId, reason, severity,
      expiresAt: new Date(Date.now() + 90 * 86_400_000),
    },
  });
}

/** Count active strikes for a user in the last 90 days */
export async function countStrikes(userId: string): Promise<number> {
  return prisma.contentStrike.count({
    where: {
      userId,
      issuedAt: { gte: new Date(Date.now() - 90 * 86_400_000) },
      severity: { in: ["strike", "ban"] },
    },
  });
}
