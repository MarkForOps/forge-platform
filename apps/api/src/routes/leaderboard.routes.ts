/**
 * Spec 23 — Leaderboards & Cross-Device Player Accounts
 *
 * Player auth uses short-lived JWTs signed with PLAYER_JWT_SECRET (fallback to JWT_SECRET).
 * The leaderboard is hidden until the activation threshold is crossed.
 */
import { Router }   from "express";
import jwt          from "jsonwebtoken";
import { prisma }   from "../lib/prisma";

const router = Router();

const PLAYER_SECRET = () => process.env.PLAYER_JWT_SECRET ?? process.env.JWT_SECRET ?? "dev-player-secret";

// ── Helpers ──────────────────────────────────────────────────────────────────

function signPlayerToken(playerId: string): string {
  return jwt.sign({ sub: playerId, type: "player" }, PLAYER_SECRET(), { expiresIn: "30d" });
}

function verifyPlayerToken(token: string): string | null {
  try {
    const p = jwt.verify(token, PLAYER_SECRET()) as any;
    return p?.type === "player" ? p.sub : null;
  } catch { return null; }
}

async function checkActivationThreshold(projectId: string): Promise<void> {
  const cfg = await (prisma.leaderboardConfig.findUnique as any)({ where: { projectId } });
  if (!cfg || cfg.isActive) return;
  const uniquePlayers = await (prisma.leaderboardEntry.groupBy as any)({
    by: ["playerId"], where: { projectId },
  });
  if (uniquePlayers.length >= cfg.activationThreshold) {
    await (prisma.leaderboardConfig.update as any)({ where: { projectId }, data: { isActive: true } });
  }
}

// ── Auth ─────────────────────────────────────────────────────────────────────

/**
 * POST /leaderboard/:projectId/auth
 * Create or sign in a player. provider = "google" | "apple" | "guest"
 * For "guest": pass a stable client-generated UUID as `externalId`.
 * For "google"/"apple": pass the ID token — for now stored as-is (TODO: verify with SDK).
 */
router.post("/:projectId/auth", async (req, res, next) => {
  try {
    const { provider, externalId, displayName, avatarUrl } = req.body;
    if (!provider || !externalId) return res.status(400).json({ error: "provider and externalId required" });

    const player = await (prisma.playerAccount.upsert as any)({
      where: {
        projectId_externalId_provider: {
          projectId: req.params.projectId,
          externalId,
          provider,
        },
      },
      create: { projectId: req.params.projectId, externalId, provider, displayName: displayName ?? "Player", avatarUrl },
      update:  { displayName: displayName ?? undefined, avatarUrl: avatarUrl ?? undefined },
    });

    // Ensure leaderboard config exists for this project
    await (prisma.leaderboardConfig.upsert as any)({
      where:  { projectId: req.params.projectId },
      create: { projectId: req.params.projectId },
      update: {},
    });

    const sessionToken = signPlayerToken(player.id);
    res.json({ playerId: player.id, sessionToken, displayName: player.displayName });
  } catch (err) { next(err); }
});

// ── Score Submission ──────────────────────────────────────────────────────────

/**
 * POST /leaderboard/:projectId/score
 * Submit or update a personal best. Requires X-Player-Session header.
 */
router.post("/:projectId/score", async (req, res, next) => {
  try {
    const sessionToken = req.headers["x-player-session"] as string;
    const playerId     = verifyPlayerToken(sessionToken);
    if (!playerId) return res.status(401).json({ error: "Invalid or expired session" });

    const { score, scope = "global", metadata = {} } = req.body;
    if (typeof score !== "number" || score < 0) return res.status(400).json({ error: "Invalid score" });

    const existing = await (prisma.leaderboardEntry.findUnique as any)({
      where: { projectId_playerId_scope: { projectId: req.params.projectId, playerId, scope } },
    });

    const isPersonalBest = !existing || score > existing.score;

    if (isPersonalBest) {
      await (prisma.leaderboardEntry.upsert as any)({
        where:  { projectId_playerId_scope: { projectId: req.params.projectId, playerId, scope } },
        create: { projectId: req.params.projectId, playerId, scope, score, metadata },
        update: { score, metadata, submittedAt: new Date() },
      });
      await checkActivationThreshold(req.params.projectId);
    }

    res.json({ accepted: true, isPersonalBest });
  } catch (err) { next(err); }
});

// ── Leaderboard Query ─────────────────────────────────────────────────────────

/**
 * GET /leaderboard/:projectId/board?scope=global&playerId=xxx
 * Returns top scores. If below activation threshold, returns personalBest only.
 */
router.get("/:projectId/board", async (req, res, next) => {
  try {
    const { scope = "global", playerId } = req.query as Record<string, string>;

    const cfg = await (prisma.leaderboardConfig.findUnique as any)({ where: { projectId: req.params.projectId } });

    if (!cfg?.isActive) {
      if (playerId) {
        const personal = await (prisma.leaderboardEntry.findUnique as any)({
          where: { projectId_playerId_scope: { projectId: req.params.projectId, playerId, scope } },
        });
        return res.json({ active: false, personalBest: personal?.score ?? null, message: "Leaderboard unlocks soon!" });
      }
      return res.json({ active: false });
    }

    const topEntries = await (prisma.leaderboardEntry.findMany as any)({
      where:   { projectId: req.params.projectId, scope },
      orderBy: { score: "desc" },
      take:    cfg.maxEntriesShown,
      include: { player: { select: { displayName: true, avatarUrl: true } } },
    });

    const board = topEntries.map((e: any, i: number) => ({
      rank: i + 1, playerId: e.playerId,
      displayName: e.player.displayName, avatarUrl: e.player.avatarUrl,
      score: e.score, submittedAt: e.submittedAt,
      isCurrentPlayer: e.playerId === playerId,
    }));

    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ active: true, board, totalPlayers: topEntries.length });
  } catch (err) { next(err); }
});

// ── Save Data ─────────────────────────────────────────────────────────────────

/** GET /leaderboard/:projectId/save?playerId=xxx — load cross-device save */
router.get("/:projectId/save", async (req, res, next) => {
  try {
    const sessionToken = req.headers["x-player-session"] as string;
    const playerId     = verifyPlayerToken(sessionToken);
    if (!playerId) return res.status(401).json({ error: "Invalid session" });
    const save = await (prisma.playerSaveData.findUnique as any)({ where: { playerId } });
    res.json({ save: save ?? null });
  } catch (err) { next(err); }
});

/** PUT /leaderboard/:projectId/save — upsert cross-device save */
router.put("/:projectId/save", async (req, res, next) => {
  try {
    const sessionToken = req.headers["x-player-session"] as string;
    const playerId     = verifyPlayerToken(sessionToken);
    if (!playerId) return res.status(401).json({ error: "Invalid session" });

    const { levelsCompleted, levelStars, totalScore, totalPlayTime, coinsCollected, customData } = req.body;

    const save = await (prisma.playerSaveData.upsert as any)({
      where:  { playerId },
      create: { playerId, projectId: req.params.projectId, levelsCompleted: levelsCompleted ?? [], levelStars: levelStars ?? {}, totalScore: totalScore ?? 0, totalPlayTime: totalPlayTime ?? 0, coinsCollected: coinsCollected ?? 0, customData: customData ?? {} },
      update: {
        ...(levelsCompleted !== undefined && { levelsCompleted }),
        ...(levelStars      !== undefined && { levelStars }),
        ...(totalScore      !== undefined && { totalScore }),
        ...(totalPlayTime   !== undefined && { totalPlayTime }),
        ...(coinsCollected  !== undefined && { coinsCollected }),
        ...(customData      !== undefined && { customData }),
      },
    });
    res.json({ save });
  } catch (err) { next(err); }
});

// ── Studio Dashboard ──────────────────────────────────────────────────────────

/**
 * GET /leaderboard/:projectId/stats — designer-only stats for Studio dashboard
 */
router.get("/:projectId/stats", async (req, res, next) => {
  try {
    const cfg = await (prisma.leaderboardConfig.findUnique as any)({ where: { projectId: req.params.projectId } });
    const uniquePlayers = await (prisma.leaderboardEntry.groupBy as any)({ by: ["playerId"], where: { projectId: req.params.projectId } });
    const topScores     = await (prisma.leaderboardEntry.findMany as any)({
      where: { projectId: req.params.projectId, scope: "global" },
      orderBy: { score: "desc" }, take: 10,
      include: { player: { select: { displayName: true } } },
    });
    res.json({
      uniquePlayers:   uniquePlayers.length,
      threshold:       cfg?.activationThreshold ?? 50,
      isActive:        cfg?.isActive ?? false,
      topScores:       topScores.map((e: any) => ({ displayName: e.player.displayName, score: e.score })),
    });
  } catch (err) { next(err); }
});

export { router as leaderboardRouter };
