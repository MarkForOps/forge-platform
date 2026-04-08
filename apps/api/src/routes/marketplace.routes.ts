import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma } from "@forge/database";
import { requireAuth } from "../middleware/auth.middleware";

export const marketplaceRouter = Router();
const PAGE_SIZE = 20;

/** GET /marketplace — browse published templates */
marketplaceRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { genre, maxPrice, sort = "downloads", page = "1" } = req.query as Record<string, string>;
    const templates = await prisma.marketplaceTemplate.findMany({
      where: {
        isPublished: true, isApproved: true,
        ...(genre && genre !== "all" ? { genre } : {}),
        ...(maxPrice ? { price: { lte: parseFloat(maxPrice) } } : {}),
      },
      orderBy: sort === "newest" ? { publishedAt: "desc" }
             : sort === "price"  ? { price:       "asc"  }
             :                     { downloads:   "desc" },
      skip: (parseInt(page) - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, title: true, description: true, genre: true, price: true, currency: true, downloads: true, rating: true, ratingCount: true, previewImages: true, tags: true, creatorId: true },
    });
    res.json({ templates });
  } catch (err) { next(err); }
});

/** GET /marketplace/:id — single template detail */
marketplaceRouter.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const template = await prisma.marketplaceTemplate.findUnique({
      where: { id: req.params.id as string },
      select: { id: true, title: true, description: true, genre: true, price: true, currency: true, downloads: true, rating: true, ratingCount: true, previewImages: true, tags: true, creatorId: true, isApproved: true, isPublished: true },
    });
    if (!template || (!template.isPublished && !template.isApproved)) {
      res.status(404).json({ error: "Template not found" }); return;
    }
    res.json({ template });
  } catch (err) { next(err); }
});

/** POST /marketplace/submit — creator submits game as template */
marketplaceRouter.post("/submit", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, title, description, price, tags } = req.body as {
      projectId?: string; title?: string; description?: string; price?: string; tags?: string[];
    };
    if (!projectId || !title || !description) {
      res.status(400).json({ error: "projectId, title and description are required" }); return;
    }
    const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId! } });
    if (!project) { res.status(404).json({ error: "Project not found" }); return; }

    // Package: levels + config from live content
    const liveContent = await (prisma.liveContent.findFirst as (o: object) => Promise<object | null>)({
      where: { projectId, isActive: true }, orderBy: { version: "desc" },
    });
    const templateContent = { genre: project.genre, gdd: project.description, liveContent };

    const template = await prisma.marketplaceTemplate.create({
      data: {
        projectId, creatorId: req.userId!, title, description,
        genre: project.genre ?? "platformer",
        price: parseFloat(price ?? "0") || 0,
        tags: tags ?? [],
        templateContent: templateContent as never,
        isApproved: false, isPublished: false,
      },
    });
    res.json({ template, message: "Template submitted for review — typically approved within 48 hours." });
  } catch (err) { next(err); }
});

/** POST /marketplace/:id/purchase — free clone or paid template */
marketplaceRouter.post("/:id/purchase", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const template = await prisma.marketplaceTemplate.findUnique({ where: { id: req.params.id as string } });
    if (!template || !template.isPublished) { res.status(404).json({ error: "Template not found" }); return; }

    if (template.price > 0) {
      // Payment required — return stub (Stripe payment intent would go here)
      res.json({ requiresPayment: true, price: template.price, currency: template.currency });
      return;
    }

    // Free template — clone into a new project for the buyer
    const newProject = await prisma.project.create({
      data: {
        userId:      req.userId!,
        title:       `${template.title} (copy)`,
        description: template.description,
        genre:       template.genre,
        status:      "READY",
      },
    });
    await Promise.all([
      prisma.marketplaceTemplate.update({ where: { id: template.id }, data: { downloads: { increment: 1 } } }),
      prisma.templatePurchase.create({ data: { templateId: template.id, buyerId: req.userId!, amount: 0, creatorEarned: 0, newProjectId: newProject.id } }),
    ]);
    res.json({ newProjectId: newProject.id, message: "Template cloned to your dashboard" });
  } catch (err) { next(err); }
});

/** PATCH /marketplace/:id/approve — platform admin approves/publishes */
marketplaceRouter.patch("/:id/approve", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { approved } = req.body as { approved?: boolean };
    const template = await prisma.marketplaceTemplate.update({
      where: { id: req.params.id as string },
      data: { isApproved: approved, isPublished: approved, publishedAt: approved ? new Date() : null },
    });
    res.json({ template });
  } catch (err) { next(err); }
});
