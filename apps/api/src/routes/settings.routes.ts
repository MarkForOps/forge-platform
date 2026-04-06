import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

const OPENAI_KEY = "openai_api_key";

/**
 * GET /settings/api-key
 * Returns whether the OpenAI API key is configured (never returns the key itself).
 */
router.get("/api-key", requireAuth, async (_req, res, next) => {
  try {
    const setting = await prisma.setting.findUnique({ where: { key: OPENAI_KEY } });
    res.json({
      configured: !!(setting?.value),
      // Show last 4 chars of key so user knows which key is set
      hint: setting?.value ? `...${setting.value.slice(-4)}` : null,
    });
  } catch (err) { next(err); }
});

/**
 * PUT /settings/api-key
 * Saves the OpenAI API key to the DB and updates process.env at runtime.
 * Body: { apiKey: string }
 */
router.put("/api-key", requireAuth, async (req, res, next) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || !apiKey.startsWith("sk-")) {
      throw Object.assign(new Error("Invalid API key — must start with sk-"), { status: 400 });
    }

    await prisma.setting.upsert({
      where: { key: OPENAI_KEY },
      update: { value: apiKey },
      create: { key: OPENAI_KEY, value: apiKey },
    });

    // Apply immediately so current process uses it without restart
    process.env.OPENAI_API_KEY = apiKey;

    res.json({ success: true, hint: `...${apiKey.slice(-4)}` });
  } catch (err) { next(err); }
});

export { router as settingsRouter };
