/**
 * Game Design Agent
 * Spec: platform-specs/01-game-design.md
 *
 * Takes a plain-language game description, calls Claude to produce a
 * complete GDD, validates it, then writes:
 *   - /projects/{id}/gdd.json
 *   - /projects/{id}/gdd-summary.md
 *   - game-design-agent-complete.json
 */

import OpenAI from "openai";
import * as fs from "node:fs";
import * as path from "node:path";
import { GDD } from "@forge/shared-types";

const SPEC = fs.readFileSync(
  path.resolve(__dirname, "../../../platform-specs/01-game-design.md"),
  "utf-8"
);

export interface GameDesignAgentInput {
  projectId: string;
  description: string;
  outputDir: string; // e.g. "./projects/my-project-id"
}

export interface GameDesignAgentOutput {
  gdd: GDD;
  gddPath: string;
  summaryPath: string;
}

/** Validate a generated GDD against the spec rules */
function validateGDD(gdd: GDD): string[] {
  const errors: string[] = [];
  if (!gdd.coreLoop.primaryVerb || gdd.coreLoop.primaryVerb.includes(" ")) {
    errors.push("coreLoop.primaryVerb must be a single word");
  }
  if (gdd.levels.totalCount < 20 || gdd.levels.totalCount > 200) {
    errors.push(`levels.totalCount must be 20–200 (got ${gdd.levels.totalCount})`);
  }
  if (gdd.monetization.iapItems.length < 2) {
    errors.push("monetization.iapItems must have at least 2 items");
  }
  if (gdd.artStyle.referenceGames.length < 2 || gdd.artStyle.referenceGames.length > 3) {
    errors.push("artStyle.referenceGames must have 2–3 entries");
  }
  if (gdd.storePresence.keywords.length !== 10) {
    errors.push(`storePresence.keywords must have exactly 10 entries (got ${gdd.storePresence.keywords.length})`);
  }
  if (gdd.technicalSpec.estimatedBuildTimeHours < 20 || gdd.technicalSpec.estimatedBuildTimeHours > 80) {
    errors.push(`technicalSpec.estimatedBuildTimeHours must be 20–80 (got ${gdd.technicalSpec.estimatedBuildTimeHours})`);
  }
  return errors;
}

export async function runGameDesignAgent(
  input: GameDesignAgentInput
): Promise<GameDesignAgentOutput> {
  const { projectId, description, outputDir } = input;

  fs.mkdirSync(outputDir, { recursive: true });

  const prompt = `You are the game-design-agent. Below is your full spec:\n\n${SPEC}\n\n---\n\nThe user's game description:\n"${description}"\n\nProject ID: ${projectId}\n\nFollow every step in the spec. Output ONLY a JSON object matching the GDD interface. Do not include markdown code fences — just the raw JSON.`;

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    max_tokens: 8000,
    response_format: { type: "json_object" },
    messages: [{ role: "user", content: prompt }],
  });

  const rawText = response.choices[0].message.content ?? "";

  // Strip possible markdown fences
  const jsonText = rawText.replace(/^```[a-z]*\n?/m, "").replace(/```$/m, "").trim();

  const gdd: GDD = JSON.parse(jsonText);

  // Inject projectId and timestamp
  gdd.meta.projectId = projectId;
  gdd.meta.createdAt = new Date().toISOString();

  // Validate
  const errors = validateGDD(gdd);
  if (errors.length > 0) {
    console.warn("⚠️  GDD validation warnings:", errors);
  }

  // Write gdd.json
  const gddPath = path.join(outputDir, "gdd.json");
  fs.writeFileSync(gddPath, JSON.stringify(gdd, null, 2));

  // Generate summary via a quick follow-up prompt
  const summaryPrompt = `Based on this GDD, write a concise human-readable Markdown summary with:
- Game title and one-line pitch
- Core loop in plain English
- Art style with reference games
- Monetization strategy
- Level structure

GDD: ${JSON.stringify(gdd.meta)} | ${JSON.stringify(gdd.coreLoop)} | ${JSON.stringify(gdd.artStyle)}`;

  const summaryRes = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    max_tokens: 1000,
    messages: [{ role: "user", content: summaryPrompt }],
  });

  const summary = summaryRes.choices[0].message.content ?? "";
  const summaryPath = path.join(outputDir, "gdd-summary.md");
  fs.writeFileSync(summaryPath, summary);

  // Write completion status
  const completionPath = path.join(outputDir, "game-design-agent-complete.json");
  fs.writeFileSync(completionPath, JSON.stringify({
    agent: "game-design-agent",
    status: "complete",
    timestamp: new Date().toISOString(),
    outputFiles: [gddPath, summaryPath],
    creativeDecisions: errors,
    nextAgent: "02-asset-pipeline.md",
  }, null, 2));

  return { gdd, gddPath, summaryPath };
}
