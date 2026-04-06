/**
 * Direct Pipeline Runner — no Redis/BullMQ required.
 * Runs OpenAI agent stages in-process and writes progress to the DB.
 *
 * Stage map:
 *   1 Game Design   → structured GDD JSON
 *   2 Asset Gen     → asset descriptions (placeholder)
 *   3 Game Engine   → actual Phaser.js game code
 *   4 QA & Testing  → code review notes
 *   5 Build         → writes playable index.html to disk
 *   6 Publishing    → store listing copy
 *   7 Monetization  → monetization plan
 */
import OpenAI from "openai";
import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import * as http from "http";
import { prisma } from "../lib/prisma";
import { getEngineTemplate } from "../engines/index";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Reads API key from process.env, falling back to DB if env is empty. */
async function getOpenAI(): Promise<OpenAI> {
  let apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const setting = await prisma.setting.findUnique({ where: { key: "openai_api_key" } });
    apiKey = setting?.value ?? undefined;
    if (apiKey) process.env.OPENAI_API_KEY = apiKey;
  }
  if (!apiKey) throw new Error("OpenAI API key not configured — go to Settings and add it.");
  return new OpenAI({ apiKey });
}

/** Strip markdown code fences from GPT output. */
function stripCodeFences(text: string): string {
  return text
    .replace(/^```[a-zA-Z]*\n?/gm, "")
    .replace(/^```\s*$/gm, "")
    .trim();
}

/** Call GPT and log the result to AgentLog. */
async function callGPT(
  openai: OpenAI,
  projectId: string,
  userId: string,
  agentName: string,
  stageId: number,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 4000,
): Promise<string> {
  const start = Date.now();
  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user",   content: userPrompt },
    ],
  });
  const output = response.choices[0].message.content ?? "";
  const tokensUsed = response.usage
    ? response.usage.prompt_tokens + response.usage.completion_tokens : 0;

  await prisma.agentLog.create({
    data: {
      projectId, userId, agentName, stage: stageId,
      output, tokensUsed, durationMs: Date.now() - start, success: true,
    },
  });
  return output;
}

// ─── Thumbnail helper ─────────────────────────────────────────────────────────

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith("https") ? https : http;
    const file = fs.createWriteStream(dest);
    proto.get(url, res => {
      res.pipe(file);
      file.on("finish", () => { file.close(); resolve(); });
    }).on("error", err => { fs.unlink(dest, () => {}); reject(err); });
  });
}

/** Generate a DALL-E 3 preview thumbnail and save it to disk. */
async function generateThumbnail(
  openai: OpenAI, projectId: string, gdd: string,
): Promise<void> {
  try {
    let title = "a mobile game", theme = "vibrant, colorful";
    try { const g = JSON.parse(gdd); title = g.title ?? title; theme = g.theme ?? theme; } catch {}

    const response = await openai.images.generate({
      model:   "dall-e-3",
      prompt:  `Game cover art thumbnail for a mobile game titled "${title}". Theme: ${theme}. Style: bold graphic design, vibrant colours, no text, square format, eye-catching app icon style.`,
      n: 1, size: "1024x1024", quality: "standard",
    });

    const imgUrl = response.data[0]?.url;
    if (!imgUrl) return;

    const outDir = path.resolve(process.cwd(), "..", "..", "game-builds");
    fs.mkdirSync(outDir, { recursive: true });
    await downloadFile(imgUrl, path.join(outDir, `${projectId}-thumb.png`));
    console.log(`[pipeline] Thumbnail saved for ${projectId}`);
  } catch (err: any) {
    console.warn(`[pipeline] Thumbnail skipped: ${err.message}`);
  }
}

/** Generate a DALL-E 3 background scene image and save it to disk. */
async function generateBackground(
  openai: OpenAI, projectId: string, gdd: string,
): Promise<void> {
  try {
    let theme = "vibrant fantasy landscape", genre = "arcade", artStyle = "colorful";
    try {
      const g = JSON.parse(gdd);
      theme    = g.theme    ?? theme;
      genre    = g.genre    ?? genre;
      artStyle = g.artStyle ?? artStyle;
    } catch {}

    const orientHint = ["runner","platformer"].includes(genre)
      ? "wide horizontal scrolling landscape panorama"
      : "portrait mobile game background scene";

    const response = await openai.images.generate({
      model:   "dall-e-3",
      prompt:  `${orientHint} for a "${genre}" mobile game. Theme: ${theme}. Art style: ${artStyle}. No UI, no text, no characters — environment only. Vivid, colourful, stylised game art.`,
      n: 1, size: "1024x1024", quality: "standard",
    });

    const imgUrl = response.data[0]?.url;
    if (!imgUrl) return;

    const outDir = path.resolve(process.cwd(), "..", "..", "game-builds");
    fs.mkdirSync(outDir, { recursive: true });
    await downloadFile(imgUrl, path.join(outDir, `${projectId}-bg.png`));
    console.log(`[pipeline] Background image saved for ${projectId}`);
  } catch (err: any) {
    console.warn(`[pipeline] Background generation skipped: ${err.message}`);
  }
}

// ─── Stage implementations ────────────────────────────────────────────────────

/** Stage 1: Generate a structured GDD as JSON. */
async function stage1_GameDesign(
  openai: OpenAI, projectId: string, userId: string, description: string,
): Promise<string> {
  return callGPT(openai, projectId, userId, "game-design", 1,
    `You are a senior game designer. Given a user's game concept, produce a concise Game Design Document as valid JSON.
Return ONLY the raw JSON object — no markdown fences, no explanation.`,
    `USER DESCRIPTION: ${description}

Output a JSON object with these fields:
{
  "title": "catchy game title",
  "genre": "runner|platformer|arcade|puzzle|idle|match-3|tower-defense",
  "theme": "brief visual/narrative theme",
  "coreLoop": "one sentence: what the player repeatedly does",
  "mechanics": ["mechanic1", "mechanic2", "mechanic3"],
  "playerCharacter": "brief description",
  "obstacles": ["obstacle type 1", "obstacle type 2"],
  "collectibles": ["collectible type"],
  "artStyle": "brief art direction (colors, shapes)",
  "winCondition": "how does the player win / what is the goal",
  "difficultyProgression": "how difficulty increases over time"
}`,
  );
}

/** Stage 2: Generate asset manifest (no real image generation yet). */
async function stage2_Assets(
  openai: OpenAI, projectId: string, userId: string, gdd: string,
): Promise<string> {
  return callGPT(openai, projectId, userId, "asset-generation", 2,
    `You are an art director. Given the GDD, describe the visual assets needed as a JSON asset manifest.
Return ONLY the raw JSON — no markdown, no explanation.`,
    `GDD: ${gdd}

Return JSON:
{
  "backgroundColor": "#hexcolor",
  "playerColor": "#hexcolor",
  "obstacleColor": "#hexcolor",
  "collectibleColor": "#hexcolor",
  "groundColor": "#hexcolor",
  "backgroundColors": ["#hex1", "#hex2"],
  "fontColor": "#hexcolor",
  "palette": ["#hex1","#hex2","#hex3","#hex4"]
}`,
  );
}

/** Stage 3: Generate actual Phaser.js game code using a genre-specific scaffold. */
async function stage3_GameEngine(
  openai: OpenAI, projectId: string, userId: string, gdd: string, assets: string,
): Promise<string> {
  let genre = "arcade";
  try { genre = JSON.parse(gdd).genre ?? "arcade"; } catch {}
  const tpl = getEngineTemplate(genre);
  console.log(`[pipeline] Stage 3 using engine template: ${tpl.engineName} (genre: "${genre}")`);

  const raw = await callGPT(openai, projectId, userId, "game-engine", 3,
    `${tpl.systemPrompt}

GDD JSON:
${gdd.slice(0, 900)}

ASSET COLOUR PALETTE:
${assets.slice(0, 400)}

BACKGROUND TEXTURE:
A pre-generated background image is available. In your preload() scene, load it with:
  this.load.image('bg', window.FORGE_BG_URL);
Then in create(), place it as the lowest layer:
  this.add.image(W/2, H/2, 'bg').setDisplaySize(W, H).setDepth(-10);
If FORGE_BG_URL is undefined, fall back to drawing a coloured rect as before.

SCAFFOLD TO COMPLETE (fill every TODO, do NOT remove any existing code):
${tpl.scaffold}`,
    `Complete the scaffold above now. Output ONLY the finished JavaScript — nothing else.`,
    10000,
  );
  return stripCodeFences(raw);
}

/** Stage 4: QA review of the game code. */
async function stage4_QA(
  openai: OpenAI, projectId: string, userId: string, gdd: string, gameCode: string,
): Promise<string> {
  return callGPT(openai, projectId, userId, "qa-testing", 4,
    `You are a QA engineer reviewing HTML5 game code. Identify any obvious bugs or issues.`,
    `GDD: ${gdd.slice(0, 400)}
GAME CODE (first 1500 chars): ${gameCode.slice(0, 1500)}

List any critical issues found. If the code looks functional, say "QA PASS".`,
  );
}

/** Stage 5: Bundle game code into a playable HTML file and save to disk. */
async function stage5_Build(
  projectId: string, userId: string, gdd: string, gameCode: string,
): Promise<string> {
  let title = "My Game";
  try { title = JSON.parse(gdd).title ?? title; } catch {}

  const API_BASE = process.env.API_URL ?? "http://localhost:3000";
  const hasBg    = fs.existsSync(path.join(
    path.resolve(process.cwd(), "..", "..", "game-builds"), `${projectId}-bg.png`
  ));

  const forgeGlobals = `
// ── FORGE PLATFORM GLOBALS ───────────────────────────────────
window.FORGE_BG_URL   = ${hasBg ? `'${API_BASE}/projects/${projectId}/pipeline/background'` : "null"};
window.ForgeScore = (function() {
  var API = '${API_BASE}/scores/${projectId}';
  return {
    submit: function(name, score) {
      fetch(API, { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ playerName: name, score: score }) }).catch(function(){});
    },
    load: function(cb) {
      fetch(API).then(function(r){ return r.json(); }).then(cb).catch(function(){});
    },
  };
})();
window.ForgeAnalytics = (function() {
  var API = '${API_BASE}/analytics/events';
  return {
    event: function(name, data) {
      fetch(API, { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ projectId:'${projectId}', event:name, data:data||{} }) }).catch(function(){});
    },
  };
})();
window.ForgeAnalytics.event('session_start', { ts: Date.now() });
// ─────────────────────────────────────────────────────────────
`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; display: flex; justify-content: center; align-items: center; min-height: 100vh; overflow: hidden; }
    canvas { display: block; max-width: 100vw; max-height: 100vh; }
  </style>
</head>
<body>
  <script src="https://cdn.jsdelivr.net/npm/phaser@3.70.0/dist/phaser.min.js"></script>
  <script>${forgeGlobals}
${gameCode}
  </script>
</body>
</html>`;

  // Ensure output directory exists
  const outDir = path.resolve(process.cwd(), "..", "..", "game-builds");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${projectId}.html`);
  fs.writeFileSync(outFile, html, "utf-8");

  // Store path in DB
  await prisma.project.update({
    where: { id: projectId },
    data: { gamePath: outFile },
  });

  // Log the build
  await prisma.agentLog.create({
    data: {
      projectId, userId, agentName: "build", stage: 5,
      output: `Game HTML written to ${outFile}`,
      tokensUsed: 0, durationMs: 0, success: true,
    },
  });

  return `Build complete: ${outFile}`;
}

/** Stages 6 & 7: Documentation-only stages. */
async function stageDoc(
  openai: OpenAI, projectId: string, userId: string,
  stageId: number, agentName: string, stageName: string, gdd: string,
): Promise<string> {
  return callGPT(openai, projectId, userId, agentName, stageId,
    `You are the ${stageName} agent for a mobile game. Write a brief, actionable ${stageName} plan.`,
    `GDD: ${gdd.slice(0, 600)}\n\nWrite the ${stageName} plan as Markdown (max 400 words).`,
    1000,
  );
}

// ─── Main orchestrator ────────────────────────────────────────────────────────

/**
 * Run all 7 pipeline stages for a project.
 * Stage 1 → GDD JSON, Stage 3 → Phaser.js code, Stage 5 → playable HTML file.
 * Updates project.currentStage after each stage so the SSE stream shows progress.
 */
export async function runPipelineDirect(
  projectId: string,
  description: string,
): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project) return;
  const { userId } = project;

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "BUILDING", currentStage: 0 },
  });

  try {
    const openai = await getOpenAI();

    // Stage 1 — Game Design Document (structured JSON)
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 1 } });
    const gdd = await stage1_GameDesign(openai, projectId, userId, description);
    console.log(`[pipeline] Stage 1 complete for ${projectId}`);

    // Stage 2 — Asset manifest + thumbnail + background (all parallel)
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 2 } });
    const [assets] = await Promise.all([
      stage2_Assets(openai, projectId, userId, gdd),
      generateThumbnail(openai, projectId, gdd),
      generateBackground(openai, projectId, gdd),
    ]);
    console.log(`[pipeline] Stage 2 complete for ${projectId}`);

    // Stage 3 — Phaser.js game code
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 3 } });
    const gameCode = await stage3_GameEngine(openai, projectId, userId, gdd, assets);
    console.log(`[pipeline] Stage 3 complete for ${projectId} (${gameCode.length} chars of JS)`);

    // Stage 4 — QA review
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 4 } });
    await stage4_QA(openai, projectId, userId, gdd, gameCode);
    console.log(`[pipeline] Stage 4 complete for ${projectId}`);

    // Stage 5 — Build (writes HTML file to disk)
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 5 } });
    await stage5_Build(projectId, userId, gdd, gameCode);
    console.log(`[pipeline] Stage 5 complete — game file written for ${projectId}`);

    // Stage 6 — Publishing plan
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 6 } });
    await stageDoc(openai, projectId, userId, 6, "publishing", "Publishing", gdd);
    console.log(`[pipeline] Stage 6 complete for ${projectId}`);

    // Stage 7 — Monetization plan
    await prisma.project.update({ where: { id: projectId }, data: { currentStage: 7 } });
    await stageDoc(openai, projectId, userId, 7, "monetization", "Monetization", gdd);
    console.log(`[pipeline] Stage 7 complete for ${projectId}`);

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "READY", currentStage: 7 },
    });
    console.log(`[pipeline] Pipeline COMPLETE for ${projectId}`);

  } catch (err: any) {
    console.error(`[pipeline] FAILED for ${projectId}:`, err.message);
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "FAILED" },
    });
    await prisma.agentLog.create({
      data: {
        projectId, userId, agentName: "pipeline-runner", stage: -1,
        output: err?.message ?? "Unknown error", success: false,
      },
    });
    throw err;
  }
}
