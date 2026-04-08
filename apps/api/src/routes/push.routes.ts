import { Router, type Request, type Response } from "express";
import { prisma } from "@forge/database";
import { PushService } from "../services/PushService";

export const pushRouter = Router();

/** POST /push/token — register or refresh a device FCM token */
pushRouter.post("/token", async (req: Request, res: Response) => {
  const { playerId, token } = req.body as { playerId?: string; token?: string };
  if (!playerId || !token) {
    res.status(400).json({ error: "playerId and token are required" });
    return;
  }
  await prisma.playerAccount.updateMany({
    where: { id: playerId },
    data: { fcmToken: token },
  });
  res.json({ success: true });
});

/** POST /push/send — send a push to a single player (internal / admin use) */
pushRouter.post("/send", async (req: Request, res: Response) => {
  const { playerId, title, body, data } = req.body as {
    playerId?: string; title?: string; body?: string; data?: Record<string, string>;
  };
  if (!playerId || !title || !body) {
    res.status(400).json({ error: "playerId, title and body are required" });
    return;
  }
  const player = await prisma.playerAccount.findUnique({ where: { id: playerId } });
  if (!player?.fcmToken) { res.status(404).json({ error: "No FCM token for player" }); return; }
  const ok = await PushService.send(player.fcmToken, title, body, data);
  res.json({ success: ok });
});

/** POST /push/broadcast/:projectId — send to all players of a project */
pushRouter.post("/broadcast/:projectId", async (req: Request, res: Response) => {
  const projectId = req.params.projectId as string;
  const { title, body, data } = req.body as {
    title?: string; body?: string; data?: Record<string, string>;
  };
  if (!title || !body) { res.status(400).json({ error: "title and body are required" }); return; }

  const players = await prisma.playerAccount.findMany({
    where: { projectId, fcmToken: { not: null } },
    select: { fcmToken: true },
  });
  const tokens = players.map(p => p.fcmToken!).filter(Boolean);
  const results = await PushService.broadcast(tokens, title, body, data);
  res.json({ sent: results.success, failed: results.failure });
});
