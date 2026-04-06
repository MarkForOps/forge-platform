/**
 * Direct Pipeline Runner — no Redis/BullMQ required.
 * Runs OpenAI agent stages in-process and writes progress to the DB
 * so the SSE endpoint can stream it to the frontend.
 *
 * Stage map (matches frontend STAGE_NAMES order):
 *   1 Game Design   2 Asset Generation   3 Game Engine
 *   4 QA & Testing  5 Build              6 Publishing   7 Monetization
 */
import OpenAI from "openai";
import { prisma } from "../lib/prisma";

const STAGES = [
  { id: 1, name: "Game Design",       spec: "01-game-design.md" },
  { id: 2, name: "Asset Generation",  spec: "02-asset-pipeline.md" },
  { id: 3, name: "Game Engine",       spec: "03-game-engine.md" },
  { id: 4, name: "QA & Testing",      spec: "04-qa-testing.md" },
  { id: 5, name: "Build",             spec: "05-build.md" },
  { id: 6, name: "Publishing",        spec: "06-publishing.md" },
  { id: 7, name: "Monetization",      spec: "07-monetization.md" },
];

/** Reads API key from process.env, falling back to DB if env is empty (e.g. after server restart). */
async function getOpenAI(): Promise<OpenAI> {
  let apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const setting = await prisma.setting.findUnique({ where: { key: "openai_api_key" } });
    apiKey = setting?.value ?? undefined;
    if (apiKey) process.env.OPENAI_API_KEY = apiKey; // cache for future calls
  }
  if (!apiKey) throw new Error("OpenAI API key not configured — go to Settings and add it.");
  return new OpenAI({ apiKey });
}

async function runStage(
  openai: Awaited<ReturnType<typeof getOpenAI>>,
  projectId: string,
  userId: string,
  description: string,
  stage: typeof STAGES[number],
  previousOutput: string
): Promise<string> {
  const start = Date.now();

  const systemPrompt = `You are the ${stage.name} agent in an AI game development pipeline.
Your job: read the agent spec below and execute it for the described game.
Be specific and thorough. Output structured JSON or Markdown as the spec requires.
Previous stage output is provided for context.`;

  const userPrompt = `GAME DESCRIPTION: ${description}

PREVIOUS STAGE OUTPUT:
${previousOutput ? previousOutput.slice(0, 2000) : "(first stage)"}

Now execute the ${stage.name} stage (${stage.spec}) completely for this game.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    max_tokens: 4000,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const output = response.choices[0].message.content ?? "";
  const tokensUsed = response.usage
    ? response.usage.prompt_tokens + response.usage.completion_tokens
    : 0;

  await prisma.agentLog.create({
    data: {
      projectId,
      userId,
      agentName: stage.name.toLowerCase().replace(/\s+/g, "-"),
      stage: stage.id,
      output,
      tokensUsed,
      durationMs: Date.now() - start,
      success: true,
    },
  });

  return output;
}

/**
 * Run all 7 pipeline stages for a project.
 * Updates project.currentStage after each stage so SSE can stream progress.
 * Called in a fire-and-forget setImmediate so the HTTP response returns instantly.
 */
export async function runPipelineDirect(
  projectId: string,
  description: string
): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project) return;

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "BUILDING", currentStage: 0 },
  });

  try {
    const openai = await getOpenAI();
    let previousOutput = "";

    for (const stage of STAGES) {
      await prisma.project.update({
        where: { id: projectId },
        data: { currentStage: stage.id },
      });

      previousOutput = await runStage(
        openai,
        projectId,
        project.userId,
        description,
        stage,
        previousOutput
      );
    }

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "READY", currentStage: 7 },
    });
  } catch (err: any) {
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "FAILED" },
    });
    await prisma.agentLog.create({
      data: {
        projectId,
        userId: project.userId,
        agentName: "pipeline-runner",
        stage: -1,
        output: err?.message ?? "Unknown error",
        success: false,
      },
    });
    throw err;
  }
}
