import { Router, Request } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";
import { getOpenAI } from "../services/pipeline.runner";

const router = Router({ mergeParams: true }); // mounted at /projects/:projectId/levels
const param = (req: Request, key: string): string => req.params[key] as string;

function emptyGrid(w: number, h: number) {
  return Array.from({ length: h }, () => Array(w).fill(0));
}

/** GET /projects/:projectId/levels */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const levels = await prisma.level.findMany({
      where: { projectId: param(req, "projectId") },
      select: { id: true, name: true, width: true, height: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    res.json(levels);
  } catch (err) { next(err); }
});

/** POST /projects/:projectId/levels — create a blank level */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { name = "Level 1", width = 20, height = 15, tileSize = 32 } = req.body;
    const level = await prisma.level.create({
      data: {
        projectId: param(req, "projectId"),
        name, width, height, tileSize,
        tiles: emptyGrid(width, height),
        entities: [],
      },
    });
    res.status(201).json(level);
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

/** PUT /projects/:projectId/levels/:levelId — save tiles + entities */
router.put("/:levelId", requireAuth, async (req, res, next) => {
  try {
    const { tiles, entities, name } = req.body;
    const level = await prisma.level.update({
      where: { id: param(req, "levelId") },
      data: { ...(tiles && { tiles }), ...(entities && { entities }), ...(name && { name }) },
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

/** POST /projects/:projectId/levels/:levelId/ai-edit — AI instruction */
router.post("/:levelId/ai-edit", requireAuth, async (req, res, next) => {
  try {
    const { instruction } = req.body;
    if (!instruction) return res.status(400).json({ error: "instruction required" });

    const level = await prisma.level.findUnique({ where: { id: param(req, "levelId") } });
    if (!level || level.projectId !== param(req, "projectId")) return res.status(404).json({ error: "Not found" });

    const openai = await getOpenAI();
    const response = await openai.chat.completions.create({
      model: "gpt-4.1",
      max_tokens: 3000,
      messages: [
        {
          role: "system",
          content: `You are a level designer AI. Given a JSON tile grid and an instruction, return ONLY a modified JSON tile grid.
Tile IDs: 0=empty, 1=ground, 2=platform, 3=wall, 4=spike/hazard, 5=coin, 6=enemy, 7=player-start, 8=goal.
Grid is a 2D array [row][col]. Return ONLY the raw JSON array — no explanation.`,
        },
        {
          role: "user",
          content: `Current grid (${level.width}×${level.height}):\n${JSON.stringify(level.tiles)}\n\nInstruction: ${instruction}`,
        },
      ],
    });

    const raw = response.choices[0].message.content ?? "[]";
    let tiles: number[][];
    try {
      const cleaned = raw.replace(/^```[a-z]*\n?/gm, "").replace(/^```\s*$/gm, "").trim();
      tiles = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({ error: "AI returned invalid JSON — try a simpler instruction." });
    }

    const updated = await prisma.level.update({ where: { id: level.id }, data: { tiles } });
    res.json(updated);
  } catch (err) { next(err); }
});

export { router as levelsRouter };
