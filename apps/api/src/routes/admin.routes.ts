/**
 * Platform Admin Dashboard API (Spec 49)
 * Protected by checking ADMIN_EMAIL env var.
 */
import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const adminRouter = Router();

// Simple admin guard — looks up the authenticated user's email and compares
// it to ADMIN_EMAIL in .env (requireAuth must run first to set req.userId).
async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (!adminEmail) {
    res.status(403).json({ error: "ADMIN_EMAIL not configured on the server" }); return;
  }
  const userId = (req as any).userId as string | undefined;
  if (!userId) {
    res.status(403).json({ error: "Admin access required" }); return;
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user || user.email !== adminEmail) {
      res.status(403).json({ error: "Admin access required" }); return;
    }
    next();
  } catch {
    res.status(500).json({ error: "Admin check failed" });
  }
}

/** GET /admin/stats — platform-wide aggregate metrics */
adminRouter.get("/stats", requireAuth, requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      totalUsers, totalProjects, publishedProjects,
      totalRevenue, recentSignups, activeGames,
      openTickets, recentStrikes, templatesAwaitingApproval,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.project.count(),
      prisma.project.count({ where: { status: "PUBLISHED" } }),
      prisma.revenueEvent.aggregate({ _sum: { grossAmount: true } }),
      prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } } }),
      prisma.project.count({ where: { status: { in: ["PUBLISHED", "READY"] } } }),
      prisma.supportTicket.count({ where: { status: "open" } }),
      prisma.contentStrike.count({ where: { issuedAt: { gte: new Date(Date.now() - 90 * 86_400_000) } } }),
      prisma.marketplaceTemplate.count({ where: { isApproved: false, isPublished: false } }),
    ]);

    res.json({
      users:       { total: totalUsers, newThisWeek: recentSignups },
      projects:    { total: totalProjects, published: publishedProjects, active: activeGames },
      revenue:     { totalUsd: revenueEvent(totalRevenue._sum.grossAmount) },
      support:     { openTickets },
      moderation:  { strikesLast90d: recentStrikes },
      marketplace: { pendingApproval: templatesAwaitingApproval },
    });
  } catch (err) { next(err); }
});

function revenueEvent(v: number | null): string {
  return ((v ?? 0) / 100).toFixed(2);
}

/** GET /admin/projects — all projects with owner info */
adminRouter.get("/projects", requireAuth, requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, page = "1" } = req.query as { status?: string; page?: string };
    const projects = await prisma.project.findMany({
      where: status ? { status: status as never } : {},
      include: { user: { select: { email: true, plan: true } }, _count: { select: { scoreEntries: true } } },
      orderBy: { createdAt: "desc" },
      skip: (parseInt(page) - 1) * 25,
      take: 25,
    });
    res.json({ projects });
  } catch (err) { next(err); }
});

/** GET /admin/strikes — recent content strikes */
adminRouter.get("/strikes", requireAuth, requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const strikes = await prisma.contentStrike.findMany({
      orderBy: { issuedAt: "desc" },
      take: 50,
    });
    res.json({ strikes });
  } catch (err) { next(err); }
});

/** GET /admin/marketplace — templates pending approval */
adminRouter.get("/marketplace", requireAuth, requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const pending = await prisma.marketplaceTemplate.findMany({
      where: { isApproved: false },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    res.json({ pending });
  } catch (err) { next(err); }
});
