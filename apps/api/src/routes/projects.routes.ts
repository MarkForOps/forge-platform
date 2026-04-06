import { Router, Request } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { ProjectService } from "../services/project.service";

const router = Router();
const param = (req: Request, key: string): string => req.params[key] as string;

/** GET /projects — list all projects for authenticated user */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const projects = await ProjectService.list(req.userId!);
    res.json({ projects });
  } catch (err) { next(err); }
});

/** POST /projects — create a new project from a description */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { description } = req.body;
    if (!description || description.trim().length < 20) {
      throw Object.assign(new Error("Description must be at least 20 characters"), { status: 400 });
    }
    const project = await ProjectService.create(req.userId!, description.trim());
    res.status(201).json({ project });
  } catch (err) { next(err); }
});

/** GET /projects/:id — get a single project */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const project = await ProjectService.get(req.userId!, param(req, "id"));
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ project });
  } catch (err) { next(err); }
});

/** DELETE /projects/:id — archive a project */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    await ProjectService.delete(req.userId!, param(req, "id"));
    res.json({ success: true });
  } catch (err) { next(err); }
});

export { router as projectsRouter };
