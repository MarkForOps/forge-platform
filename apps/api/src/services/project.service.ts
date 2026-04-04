import { prisma } from "../lib/prisma";

/**
 * ProjectService — CRUD operations for user game projects.
 * All operations are scoped to userId to prevent cross-user access.
 */
export class ProjectService {
  /** List all projects belonging to a user, newest first. */
  static async list(userId: string) {
    return prisma.project.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, title: true, description: true, status: true,
        currentStage: true, genre: true, platform: true,
        publishStatus: true, createdAt: true, updatedAt: true,
      },
    });
  }

  /** Create a new project from a plain-language description. */
  static async create(userId: string, description: string) {
    // Deduct 1 credit for project creation
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Object.assign(new Error("User not found"), { status: 404 });
    if (user.creditsRemaining < 1) {
      throw Object.assign(new Error("Insufficient credits"), { status: 402 });
    }

    const [project] = await prisma.$transaction([
      prisma.project.create({
        data: { userId, description, title: description.slice(0, 50) },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { creditsRemaining: { decrement: 1 } },
      }),
      prisma.creditTransaction.create({
        data: {
          userId,
          amount: -1,
          type: "PIPELINE_CONSUME",
          description: "New project created",
        },
      }),
    ]);

    return project;
  }

  /** Get a single project — enforces ownership. */
  static async get(userId: string, projectId: string) {
    return prisma.project.findFirst({
      where: { id: projectId, userId },
      include: { pipelineJobs: { orderBy: { createdAt: "desc" }, take: 5 } },
    });
  }

  /** Soft delete (archive) a project. */
  static async delete(userId: string, projectId: string) {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
    if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });
    return prisma.project.update({
      where: { id: projectId },
      data: { status: "ARCHIVED" },
    });
  }
}
