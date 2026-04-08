import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const teamsRouter = Router();

type AuthReq = Request & { user?: { id: string }; userId?: string };

/** POST /teams — create a new team */
teamsRouter.post("/", requireAuth, async (req: AuthReq, res: Response, next: NextFunction) => {
  try {
    const { name } = req.body as { name?: string };
    if (!name) { res.status(400).json({ error: "name is required" }); return; }
    const userId = req.userId!;
    const team = await prisma.team.create({
      data: { name, ownerId: userId, members: { create: { userId, role: "owner", invitedBy: userId } } },
      include: { members: true },
    });
    res.status(201).json({ team });
  } catch (err) { next(err); }
});

/** GET /teams/:id — get team + members */
teamsRouter.get("/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const team = await prisma.team.findUnique({
      where: { id: req.params.id as string },
      include: { members: true },
    });
    if (!team) { res.status(404).json({ error: "Team not found" }); return; }
    res.json({ team });
  } catch (err) { next(err); }
});

/** POST /teams/:id/invite — send email invite */
teamsRouter.post("/:id/invite", requireAuth, async (req: AuthReq, res: Response, next: NextFunction) => {
  try {
    const teamId = req.params.id as string;
    const { email, role = "editor" } = req.body as { email?: string; role?: string };
    if (!email) { res.status(400).json({ error: "email is required" }); return; }

    const member = await prisma.teamMember.findFirst({ where: { teamId, userId: req.userId! } });
    if (!["owner", "admin"].includes(member?.role ?? "")) {
      res.status(403).json({ error: "Only admins can invite members" }); return;
    }
    const memberCount = await prisma.teamMember.count({ where: { teamId } });
    if (memberCount >= 5) {
      res.status(400).json({ error: "Team at capacity (5 seats). Upgrade for more." }); return;
    }

    const invite = await prisma.teamInvite.create({
      data: { teamId, email, role, expiresAt: new Date(Date.now() + 7 * 86400000), invitedBy: req.userId! },
    });
    const inviteUrl = `${process.env.FRONTEND_URL ?? "http://localhost:5173"}/join?token=${invite.token}`;
    // TODO: send actual email via nodemailer/Resend — for now return URL
    res.json({ message: `Invite created for ${email}`, inviteUrl, token: invite.token });
  } catch (err) { next(err); }
});

/** GET /teams/join/:token — accept invite (redirects to frontend) */
teamsRouter.get("/join/:token", async (req: Request, res: Response) => {
  const invite = await prisma.teamInvite.findUnique({ where: { token: req.params.token as string } });
  if (!invite || invite.expiresAt < new Date() || invite.usedAt) {
    res.status(400).json({ error: "Invite expired or already used" }); return;
  }
  const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:5173";
  res.redirect(`${frontendUrl}/signup?invite=${invite.token}&email=${encodeURIComponent(invite.email)}`);
});

/** POST /teams/join/accept — mark invite used and add member */
teamsRouter.post("/join/accept", requireAuth, async (req: AuthReq, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body as { token?: string };
    if (!token) { res.status(400).json({ error: "token is required" }); return; }
    const invite = await prisma.teamInvite.findUnique({ where: { token } });
    if (!invite || invite.expiresAt < new Date() || invite.usedAt) {
      res.status(400).json({ error: "Invite expired or already used" }); return;
    }
    const [, member] = await prisma.$transaction([
      prisma.teamInvite.update({ where: { token }, data: { usedAt: new Date() } }),
      prisma.teamMember.create({ data: { teamId: invite.teamId, userId: req.userId!, role: invite.role, invitedBy: invite.invitedBy } }),
    ]);
    res.json({ member });
  } catch (err) { next(err); }
});

/** PATCH /teams/:id/members/:userId — change role */
teamsRouter.patch("/:id/members/:userId", requireAuth, async (req: AuthReq, res: Response, next: NextFunction) => {
  try {
    const { role } = req.body as { role?: string };
    const member = await prisma.teamMember.updateMany({
      where: { teamId: req.params.id as string, userId: req.params.userId as string },
      data: { role },
    });
    res.json({ member });
  } catch (err) { next(err); }
});

/** DELETE /teams/:id/members/:userId — remove member */
teamsRouter.delete("/:id/members/:userId", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.teamMember.deleteMany({
      where: { teamId: req.params.id as string, userId: req.params.userId as string },
    });
    res.json({ success: true });
  } catch (err) { next(err); }
});
