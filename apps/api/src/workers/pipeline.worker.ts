import { Worker, Job } from "bullmq";
import { createRedis } from "../lib/redis";
import { prisma } from "../lib/prisma";
import OpenAI from "openai";

function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set — configure it in Settings.");
  return new OpenAI({ apiKey });
}

/**
 * Pipeline worker — processes game creation jobs from the "pipeline" queue.
 * Runs each agent stage sequentially (with stages 4 + 7 in parallel),
 * calling Claude Sonnet to execute each spec file's instructions.
 */
const worker = new Worker(
  "pipeline",
  async (job: Job) => {
    const { projectId, description } = job.data;

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "BUILDING", currentStage: 1 },
    });

    // Stage 1: Game Design
    await runAgent(projectId, "game-design", 1,
      `You are the game-design-agent. Read platform-specs/01-game-design.md completely.
       The user's game description: "${description}"
       Execute every step in the spec. Write all outputs to the project folder.`
    );

    // Stage 2: Asset Pipeline
    await runAgent(projectId, "asset-pipeline", 2,
      `You are the asset-pipeline-agent. Read platform-specs/02-asset-pipeline.md.
       The GDD is at /projects/${projectId}/gdd.json.
       Execute every step. Generate all art and audio assets as specified.`
    );

    // Stage 3: Game Engine
    await runAgent(projectId, "game-engine", 3,
      `You are the game-engine-agent. Read platform-specs/03-game-engine.md.
       GDD: /projects/${projectId}/gdd.json
       Assets: /projects/${projectId}/assets/manifest.json
       Execute every step. Build the complete playable game.`
    );

    // Stages 4 (QA) and 7 (Monetization) run in parallel
    await Promise.all([
      runAgent(projectId, "qa", 4,
        `You are the qa-agent. Read platform-specs/04-qa-testing.md.
         Review game source at /projects/${projectId}/game/src/. Fix all P0 and P1 issues.`
      ),
      runAgent(projectId, "monetization", 7,
        `You are the monetization-agent. Read platform-specs/07-monetization.md.
         GDD: /projects/${projectId}/gdd.json
         Game source: /projects/${projectId}/game/src/
         Wire in all ads and IAP as specified.`
      ),
    ]);

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "READY", currentStage: 7 },
    });
  },
  { connection: createRedis() }
);

/**
 * Call Claude with an agent instruction and log the result.
 * Updates the project's currentStage before each call for SSE streaming.
 */
async function runAgent(
  projectId: string,
  agentName: string,
  stage: number,
  instruction: string
): Promise<void> {
  await prisma.project.update({ where: { id: projectId }, data: { currentStage: stage } });

  const start = Date.now();
  const openai = getOpenAI();
  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    max_tokens: 8000,
    messages: [
      {
        role: "system",
        content: `You are a specialized AI agent in a game development pipeline.
Read the specified markdown file completely before taking any action.
Execute every step as written. Write all output files as specified.
Never skip steps. Never ask for clarification — make reasonable decisions and document them.`,
      },
      { role: "user", content: instruction },
    ],
  });

  const output = response.choices[0].message.content ?? "";
  const tokensUsed = response.usage ? response.usage.prompt_tokens + response.usage.completion_tokens : 0;

  await prisma.agentLog.create({
    data: {
      projectId,
      userId: (await prisma.project.findUnique({ where: { id: projectId }, select: { userId: true } }))!.userId,
      agentName,
      stage,
      output,
      tokensUsed,
      durationMs: Date.now() - start,
      success: true,
    },
  });
}

worker.on("failed", async (job, err) => {
  if (job) {
    await prisma.project.update({
      where: { id: job.data.projectId },
      data: { status: "FAILED" },
    }).catch(() => {});
  }
  console.error(`Pipeline job ${job?.id} failed:`, err.message);
});

export { worker };
