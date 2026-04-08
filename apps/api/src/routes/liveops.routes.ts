import { Router, type Request, type Response } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const liveopsRouter = Router({ mergeParams: true });

/** GET /projects/:projectId/liveops — list all events */
liveopsRouter.get("/", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const events = await prisma.liveOpsEvent.findMany({
    where: { projectId },
    orderBy: { startsAt: "asc" },
  });
  res.json({ events });
});

/** POST /projects/:projectId/liveops — create a new event */
liveopsRouter.post("/", requireAuth, async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { name, description, type, startsAt, endsAt, contentPatch } = req.body as {
    name: string; description?: string; type: string;
    startsAt: string; endsAt: string; contentPatch: object;
  };
  const event = await prisma.liveOpsEvent.create({
    data: {
      projectId, name, description, type,
      startsAt: new Date(startsAt),
      endsAt:   new Date(endsAt),
      contentPatch: contentPatch as never,
      createdBy: (req as Request & { user?: { id: string } }).user?.id ?? "unknown",
    },
  });
  res.status(201).json({ event });
});

/** PATCH /projects/:projectId/liveops/:eventId — update event */
liveopsRouter.patch("/:eventId", requireAuth, async (req: Request, res: Response) => {
  const eventId = req.params.eventId as string;
  const { name, description, type, startsAt, endsAt, contentPatch } = req.body as {
    name?: string; description?: string; type?: string;
    startsAt?: string; endsAt?: string; contentPatch?: object;
  };
  const event = await prisma.liveOpsEvent.update({
    where: { id: eventId },
    data: {
      name, description, type,
      startsAt: startsAt ? new Date(startsAt) : undefined,
      endsAt:   endsAt   ? new Date(endsAt)   : undefined,
      contentPatch: contentPatch as never,
    },
  });
  res.json({ event });
});

/** DELETE /projects/:projectId/liveops/:eventId — delete event */
liveopsRouter.delete("/:eventId", requireAuth, async (req: Request, res: Response) => {
  const eventId = req.params.eventId as string;
  await prisma.liveOpsEvent.delete({ where: { id: eventId } });
  res.json({ success: true });
});

/** POST /projects/:projectId/liveops/:eventId/activate — force-activate (admin/test) */
liveopsRouter.post("/:eventId/activate", requireAuth, async (req: Request, res: Response) => {
  const eventId = req.params.eventId as string;
  const event = await prisma.liveOpsEvent.update({
    where: { id: eventId },
    data: { isActive: true },
  });
  res.json({ event });
});
