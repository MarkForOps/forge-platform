import { prisma } from "../lib/prisma";
import { getPipelineQueue, getPublishQueue } from "../lib/queue";

/**
 * PipelineService — manages job queuing and status retrieval
 * for the game creation and publishing pipelines.
 */
export class PipelineService {
  /**
   * Enqueue a full game-creation pipeline job for a project.
   * Checks ownership and that project is in PENDING state.
   */
  static async start(userId: string, projectId: string): Promise<string> {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
    if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });
    if (project.status !== "PENDING") {
      throw Object.assign(new Error("Pipeline already started for this project"), { status: 409 });
    }

    const job = await getPipelineQueue().add("run-pipeline", {
      projectId,
      description: project.description,
    });

    // Record the job in DB
    await prisma.pipelineJob.create({
      data: {
        projectId,
        jobId: job.id!,
        status: "QUEUED",
        type: "build",
      },
    });

    return job.id!;
  }

  /**
   * Get the current pipeline status for SSE streaming.
   * Returns stage name, progress percentage, and any error.
   */
  static async getStatus(projectId: string) {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { status: true, currentStage: true },
    });

    const stageNames: Record<number, string> = {
      0: "pending", 1: "game-design", 2: "assets",
      3: "game-engine", 4: "qa", 5: "build", 6: "publish", 7: "complete",
    };

    return {
      stage: project?.status === "FAILED" ? "error" : stageNames[project?.currentStage ?? 0],
      currentStage: project?.currentStage ?? 0,
      totalStages: 7,
      status: project?.status ?? "PENDING",
    };
  }

  /**
   * Enqueue a store-publishing job for a completed project.
   * @param platform - "ios" | "android" | "both"
   */
  static async publish(userId: string, projectId: string, platform: string): Promise<string> {
    const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
    if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });
    if (project.status !== "READY") {
      throw Object.assign(new Error("Project must be READY before publishing"), { status: 400 });
    }

    const job = await getPublishQueue().add("publish-game", { projectId, platform });
    await prisma.pipelineJob.create({
      data: { projectId, jobId: job.id!, status: "QUEUED", type: "publish" },
    });
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "PUBLISHING", platform: [platform] },
    });

    return job.id!;
  }
}
