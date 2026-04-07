import { Router, Request } from "express";
import Anthropic from "@anthropic-ai/sdk";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

const router = Router({ mergeParams: true }); // mounted at /projects/:projectId/levels
const param = (req: Request, key: string): string => req.params[key] as string;

function emptyGrid(w: number, h: number) {
  return Array.from({ length: h }, () => Array(w).fill(0));
}

/** GET /projects/:projectId/levels */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const levels = await (prisma.level.findMany as any)({
      where: { projectId: param(req, "projectId") },
      select: { id: true, name: true, width: true, height: true, sortOrder: true, levelType: true, cinematicUrl: true, createdAt: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.json(levels);
  } catch (err) { next(err); }
});

/** POST /projects/:projectId/levels — create a blank level */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { name = "Level 1", width = 60, height = 15, tileSize = 32 } = req.body;
    // sortOrder = current count so new level goes to end
    const count = await prisma.level.count({ where: { projectId: param(req, "projectId") } });
    const level = await (prisma.level.create as any)({
      data: {
        projectId: param(req, "projectId"),
        name, width, height, tileSize,
        sortOrder: count,
        tiles: emptyGrid(width, height),
        entities: [],
      },
    });
    res.status(201).json(level);
  } catch (err) { next(err); }
});

/** PATCH /projects/:projectId/levels/reorder — bulk update sortOrder */
router.patch("/reorder", requireAuth, async (req, res, next) => {
  try {
    // body: { order: ["levelId1", "levelId2", ...] }
    const { order } = req.body as { order: string[] };
    if (!Array.isArray(order)) return res.status(400).json({ error: "order array required" });
    await Promise.all(
      order.map((id: string, idx: number) =>
        (prisma.level.update as any)({ where: { id }, data: { sortOrder: idx } })
      )
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/** GET /projects/:projectId/levels/:levelId */
router.get("/:levelId", requireAuth, async (req, res, next) => {
  try {
    const level = await prisma.level.findUnique({ where: { id: param(req, "levelId") } });
    if (!level || level.projectId !== param(req, "projectId")) return res.status(404).json({ error: "Not found" });
    res.json(level);
  } catch (err) { next(err); }
});

/** PUT /projects/:projectId/levels/:levelId — save tiles + entities + level config */
router.put("/:levelId", requireAuth, async (req, res, next) => {
  try {
    const { tiles, entities, name, levelType, cinematicUrl } = req.body;
    const level = await prisma.level.update({
      where: { id: param(req, "levelId") },
      data: {
        ...(tiles       && { tiles }),
        ...(entities    && { entities }),
        ...(name        && { name }),
        ...(levelType   !== undefined && { levelType }),
        // cinematicUrl can be set to null (to remove) or a URL string
        ...(cinematicUrl !== undefined && { cinematicUrl: cinematicUrl || null }),
      },
    });
    res.json(level);
  } catch (err) { next(err); }
});

/** DELETE /projects/:projectId/levels/:levelId */
router.delete("/:levelId", requireAuth, async (req, res, next) => {
  try {
    await prisma.level.delete({ where: { id: param(req, "levelId") } });
    res.status(204).end();
  } catch (err) { next(err); }
});

/** POST /projects/:projectId/levels/:levelId/ai-edit — AI instruction (uses Anthropic Claude) */
router.post("/:levelId/ai-edit", requireAuth, async (req, res, next) => {
  try {
    const { instruction } = req.body;
    if (!instruction) return res.status(400).json({ error: "instruction required" });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return res.status(503).json({ error: "AI not configured — add ANTHROPIC_API_KEY to .env" });

    const level = await prisma.level.findUnique({ where: { id: param(req, "levelId") } });
    if (!level || level.projectId !== param(req, "projectId")) return res.status(404).json({ error: "Not found" });

    const anthropic = new Anthropic({ apiKey });

    const response = await anthropic.messages.create({
      model: "claude-opus-4-5",
      max_tokens: 4096,
      system: `You are a level designer AI for a 2D platformer game.
Given a JSON tile grid and an instruction, return ONLY the modified tile grid as raw JSON.
Tile IDs: 0=empty, 1=solid ground, 2=platform (one-way), 3=hazard/spike, 4=exit/goal.
Entities are separate from tiles. Grid is a 2D array [row][col].
Rules:
- Always keep a solid ground row at the bottom (row ${(level.height as number) - 1})
- Never place tiles outside the grid bounds (${level.width}×${level.height})
- Return ONLY the raw JSON 2D array — absolutely no explanation, no markdown fences.`,
      messages: [{
        role: "user",
        content: `Current grid (${level.width} cols × ${level.height} rows):\n${JSON.stringify(level.tiles)}\n\nInstruction: ${instruction}`,
      }],
    });

    const raw = (response.content[0] as { text: string }).text ?? "[]";
    let tiles: number[][];
    try {
      const cleaned = raw.replace(/^```[a-z]*\n?/gm, "").replace(/^```\s*$/gm, "").trim();
      tiles = JSON.parse(cleaned);
      if (!Array.isArray(tiles) || !Array.isArray(tiles[0])) throw new Error("not a 2D array");
    } catch {
      return res.status(422).json({ error: "AI returned invalid JSON — try a simpler instruction." });
    }

    const updated = await prisma.level.update({ where: { id: level.id }, data: { tiles } });
    res.json(updated);
  } catch (err) { next(err); }
});

export { router as levelsRouter };
