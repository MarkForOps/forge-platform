import { Router, type Request, type Response } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const experimentsRouter = Router();

/** GET /experiments/:projectId — list all experiments for a project */
experimentsRouter.get("/:projectId", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const experiments = await prisma.experiment.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { assignments: true } } },
  });
  res.json({ experiments });
});

/** POST /experiments/:projectId — create a new experiment */
experimentsRouter.post("/:projectId", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { name, description, variantA, variantB, splitPercent } = req.body as {
    name: string; description?: string; variantA: object; variantB: object; splitPercent?: number;
  };
  const experiment = await prisma.experiment.create({
    data: {
      projectId, name, description,
      variantA: variantA as never, variantB: variantB as never,
      splitPercent: splitPercent ?? 50,
      createdBy: (req as Request & { user?: { id: string } }).user?.id ?? "unknown",
    },
  });
  res.status(201).json({ experiment });
});

/** PATCH /experiments/:projectId/:experimentId — update status / winner */
experimentsRouter.patch("/:projectId/:experimentId", requireAuth, async (req: Request, res: Response) => {
  const experimentId = req.params.experimentId as string;
  const { status, winnerVariant } = req.body as { status?: string; winnerVariant?: string };
  const experiment = await prisma.experiment.update({
    where: { id: experimentId },
    data: {
      status,
      winnerVariant,
      startedAt: status === "running" ? new Date() : undefined,
      endedAt: status === "complete" || status === "stopped" ? new Date() : undefined,
    },
  });
  res.json({ experiment });
});

/** GET /experiments/:projectId/assign — sticky variant assignment for a player */
experimentsRouter.get("/:projectId/assign", async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { playerId, experimentId } = req.query as { playerId?: string; experimentId?: string };
  if (!playerId || !experimentId) {
    res.status(400).json({ error: "playerId and experimentId are required" });
    return;
  }

  // Check for existing sticky assignment
  const existing = await prisma.experimentAssignment.findUnique({
    where: { experimentId_playerId: { experimentId, playerId } },
  });
  if (existing) { res.json({ variant: existing.variant, cached: true }); return; }

  // Assign deterministically: hash(playerId + experimentId) → A or B
  let hash = 0;
  for (const ch of playerId + experimentId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const experiment = await prisma.experiment.findFirst({
    where: { id: experimentId, projectId, status: "running" },
  });
  if (!experiment) { res.status(404).json({ error: "Experiment not found or not running" }); return; }

  const variant = (hash % 100) < experiment.splitPercent ? "B" : "A";
  const assignment = await prisma.experimentAssignment.create({
    data: { experimentId, playerId, variant },
  });
  res.json({ variant: assignment.variant, cached: false });
});

/** GET /experiments/:projectId/results/:experimentId — aggregated results */
experimentsRouter.get("/:projectId/results/:experimentId", requireAuth, async (req: Request, res: Response) => {
  const experimentId = req.params.experimentId as string;
  const [experiment, counts] = await Promise.all([
    prisma.experiment.findUnique({ where: { id: experimentId } }),
    prisma.experimentAssignment.groupBy({
      by: ["variant"],
      where: { experimentId },
      _count: true,
    }),
  ]);
  if (!experiment) { res.status(404).json({ error: "Experiment not found" }); return; }

  const aCount = counts.find(c => c.variant === "A")?._count ?? 0;
  const bCount = counts.find(c => c.variant === "B")?._count ?? 0;
  res.json({ experiment, aCount, bCount, total: aCount + bCount });
});
