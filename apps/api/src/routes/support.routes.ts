import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const supportRouter = Router();

/** POST /support/feedback — submitted from inside the game (no auth required) */
supportRouter.post("/feedback", async (req: Request, res: Response) => {
  try {
    const { projectId, type, message, levelId, deviceInfo } = req.body as {
      projectId?: string; type?: string; message?: string;
      levelId?: number; deviceInfo?: object;
    };
    if (!projectId || !message) {
      res.json({ message: "Feedback received" }); // fail silently to the game
      return;
    }
    const ticket = await prisma.supportTicket.create({
      data: {
        projectId,
        type: type ?? "other",
        message: String(message).slice(0, 2000),
        levelId: levelId ?? null,
        deviceInfo: (deviceInfo ?? {}) as never,
        status: "open",
      },
    });
    res.json({ ticketId: ticket.id, message: "Thanks for your feedback!" });
  } catch {
    res.json({ message: "Feedback received" });
  }
});

/** GET /support/:projectId/tickets — designer inbox */
supportRouter.get("/:projectId/tickets", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status } = req.query as { status?: string };
    const tickets = await prisma.supportTicket.findMany({
      where: {
        projectId: req.params.projectId as string,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ tickets });
  } catch (err) { next(err); }
});

/** PATCH /support/:projectId/tickets/:ticketId — update status */
supportRouter.patch("/:projectId/tickets/:ticketId", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status } = req.body as { status?: string };
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.ticketId as string },
      data: { status },
    });
    res.json({ ticket });
  } catch (err) { next(err); }
});
