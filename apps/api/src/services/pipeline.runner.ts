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
import { exec } from "child_process";
import { promisify } from "util";
import { prisma } from "../lib/prisma";
import { getEngineTemplate } from "../engines/index";
import { getBuildsDir, gameHtmlPath, thumbPath, bgPath } from "../lib/storage";

const execAsync = promisify(exec);

/**
 * Absolute path to the Forge game template.
 * Works in both tsx dev mode (__dirname = apps/api/src/services)
 * and compiled mode  (__dirname = apps/api/dist/services).
 * Both are 4 directories below the repo root.
 */
const GAME_TEMPLATE_DIR = path.resolve(__dirname, "..", "..", "..", "..", "game-template");

/**
 * Copy the Vite template to a per-game directory, inject the generated game code,
 * run `npm install` (cached after first run), then `vite build`.
 *
 * Output: a self-contained dist/index.html (all JS inlined via vite-plugin-singlefile).
 * Returns the absolute path to dist/index.html, or null if the build fails.
 */
async function buildViteGame(
  projectId: string,
  title: string,
  ogTagsHtml: string,
  fullGameContent: string,
): Promise<string | null> {
  const gameDir = path.join(getBuildsDir(), "projects", projectId, "game");
  try {
    // Ensure src/ directory exists in the target location
    fs.mkdirSync(path.join(gameDir, "src"), { recursive: true });

    // Copy template files — excluding node_modules and dist (no need to copy them)
    if (!fs.existsSync(GAME_TEMPLATE_DIR)) {
      console.warn("[Forge] game-template not found at:", GAME_TEMPLATE_DIR);
      return null;
    }
    fs.cpSync(GAME_TEMPLATE_DIR, gameDir, {
      recursive: true,
      force: true,
      filter: (src: string) => {
        const rel = path.relative(GAME_TEMPLATE_DIR, src);
        return !rel.startsWith("node_modules") && !rel.startsWith("dist");
      },
    });

    // Patch index.html — replace FORGE_TITLE and FORGE_OG_TAGS placeholders
    const indexPath = path.join(gameDir, "index.html");
    const safeTitle = title.replace(/[<>"&]/g, (c: string) =>
      ({ "<": "&lt;", ">": "&gt;", '"': "&quot;", "&": "&amp;" } as Record<string, string>)[c] ?? c,
    );
    const patched = fs.readFileSync(indexPath, "utf-8")
      .replace("FORGE_TITLE", safeTitle)
      .replace("FORGE_OG_TAGS", ogTagsHtml);
    fs.writeFileSync(indexPath, patched, "utf-8");

    // Write generated game.ts — this is what Vite actually compiles
    fs.writeFileSync(
      path.join(gameDir, "src", "game.ts"),
      `// @ts-nocheck\n/* forge-generated — do not edit */\n\n${fullGameContent}`,
      "utf-8",
    );

    // Install deps only if node_modules is missing (cached on subsequent rebuilds)
    const nmPath = path.join(gameDir, "node_modules");
    if (!fs.existsSync(nmPath)) {
      console.log(`[Forge] Installing game-template deps for project ${projectId}…`);
      await execAsync("npm install --prefer-offline --no-audit --loglevel=error", {
        cwd: gameDir, timeout: 120_000,
      });
    }

    // Vite build → produces dist/index.html (self-contained via vite-plugin-singlefile)
    console.log(`[Forge] Running vite build for project ${projectId}…`);
    await execAsync("npm run build", { cwd: gameDir, timeout: 90_000 });

    const distPath = path.join(gameDir, "dist", "index.html");
    if (fs.existsSync(distPath)) {
      console.log(`[Forge] Vite build complete: ${distPath}`);
      return distPath;
    }
    return null;
  } catch (err: any) {
    console.error(`[Forge] Vite build failed for project ${projectId}:`, err?.message ?? err);
    return null;
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Reads API key from process.env, falling back to DB if env is empty. */
export async function getOpenAI(): Promise<OpenAI> {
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

    const imgUrl = response.data?.[0]?.url;
    if (!imgUrl) return;

    await downloadFile(imgUrl, thumbPath(projectId));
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

    const imgUrl = response.data?.[0]?.url;
    if (!imgUrl) return;

    await downloadFile(imgUrl, bgPath(projectId));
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
  userArtUrl?: string | null,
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
If FORGE_BG_URL is undefined or null, fall back to drawing a coloured rect as before.
${userArtUrl ? `
CHARACTER ART:
The user has uploaded their own character art. Load it in preload():
  this.load.image('player_sprite', '${userArtUrl}');
Then in create() draw the player as an image instead of a rectangle:
  this.playerImg = this.add.image(this.pX, this.pY, 'player_sprite').setDisplaySize(this.pW, this.pH);
Update this.playerImg.setPosition(this.pX, this.pY) every frame instead of drawing a rect.
The image URL is cross-origin — it will load correctly.` : ""}

GAME-OVER / LEADERBOARD:
When the game ends, call the global overlay instead of your own game-over scene:
  window.ForgeScore.show(score);              // shows overlay with score + top-10
  window.ForgeScore.onRestart(function(){     // called when player taps "Play Again"
    scene.scene.restart();                    // or scene.scene.start('Game');
  });
Do NOT build a custom GameOver scene — use ForgeScore.show() exclusively.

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
  let title       = "My Game";
  let description = "";
  try {
    const parsed = JSON.parse(gdd);
    title       = parsed.title    ?? title;
    description = parsed.tagline  ?? parsed.shortDescription ?? parsed.description ?? "";
  } catch {}

  const API_BASE = process.env.API_URL ?? "http://localhost:3000";
  const hasBg    = fs.existsSync(bgPath(projectId));
  const publicUrl  = `${API_BASE}/games/${projectId}`;
  const ogImageUrl = hasBg ? `${API_BASE}/projects/${projectId}/pipeline/background` : "";

  // ── Query customAssets + pacingConfig from DB ───────────────────────────────
  let forgeSprites: Record<string, Record<string, string>> = {};
  let forgeAudioJson = "{}";
  let forgePacingJson = "{}";
  try {
    const proj = await prisma.project.findUnique({
      where: { id: projectId },
      select: { customAssets: true, userArtUrl: true, pacingConfig: true },
    });
    // Extract pacing config (cinematicInterval + defaultCinematicUrl if set)
    if (proj?.pacingConfig) {
      const pc = proj.pacingConfig as Record<string, unknown>;
      forgePacingJson = JSON.stringify({
        cinematicInterval:  (pc.cinematicInterval  as number)  ?? 0,
        defaultCinematicUrl:(pc.defaultCinematicUrl as string) ?? "",
      });
    }
    const ca         = (proj?.customAssets as any) ?? {};
    const spriteData = (ca.sprites ?? {}) as Record<string, Record<string, { url: string }>>;
    for (const [entity, poses] of Object.entries(spriteData)) {
      forgeSprites[entity] = {};
      for (const [pose, info] of Object.entries(poses as Record<string, { url: string }>)) {
        if (info?.url) (forgeSprites[entity] as Record<string, string>)[pose] = info.url;
      }
    }
    if (!forgeSprites.player?.idle && proj?.userArtUrl) {
      forgeSprites.player = { ...(forgeSprites.player ?? {}), idle: proj.userArtUrl };
    }

    // Build FORGE_AUDIO: { music: url|null, sfx: { jump, coin, hurt, gameover } }
    const audioData = (ca.audio as any) ?? {};
    const sfxMap: Record<string, string> = {};
    const sfxData = (audioData.sfx as any) ?? {};
    for (const type of ["jump", "coin", "hurt", "gameover"]) {
      if (sfxData[type]?.url) sfxMap[type] = sfxData[type].url;
    }
    const forgeAudio = {
      music: audioData.music?.url ?? null,
      sfx: sfxMap,
    };
    forgeAudioJson = JSON.stringify(forgeAudio);
  } catch (e) {
    console.warn("[Forge] Could not load custom assets for project:", projectId, e);
  }

  const forgeGlobals = `
window.FORGE_BG_URL = ${hasBg ? `'${API_BASE}/projects/${projectId}/pipeline/background'` : "null"};
window.FORGE_SPRITES = ${JSON.stringify(forgeSprites)};
window.FORGE_AUDIO  = ${forgeAudioJson};
window.FORGE_LEVELS_URL = '${API_BASE}/games/${projectId}/levels';
window.FORGE_LEVEL_DATA = null;
window.FORGE_PACING_CONFIG = ${forgePacingJson};
// DeviceAdapter — ensure Phaser scale mode is set correctly
window.FORGE_SCALE_MODE = typeof Phaser !== 'undefined' ? Phaser.Scale.NONE : 0;
window.FORGE_VIRTUAL_W  = 480;
window.FORGE_VIRTUAL_H  = 800;
window.ForgeAnalytics = (function(){
  var API = '${API_BASE}/analytics/events';
  return { event: function(n,d){ fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:'${projectId}',event:n,data:d||{}})}).catch(function(){}); } };
})();
window.ForgeAnalytics.event('session_start',{ts:Date.now()});

// ── FORGE SCORE + LEADERBOARD OVERLAY ────────────────────────
(function(){
  var SCORE_API = '${API_BASE}/scores/${projectId}';
  var PUBLIC_URL = '${API_BASE.replace(":3000","").includes("localhost") ? `http://localhost:3000` : API_BASE}/games/${projectId}';

  /* ---- overlay styles (injected once) ---- */
  var style = document.createElement('style');
  style.textContent = [
    '#forge-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:9999;font-family:system-ui,sans-serif;align-items:center;justify-content:center;}',
    '#forge-overlay.show{display:flex;}',
    '#forge-box{background:#111827;border:1px solid #374151;border-radius:16px;padding:28px 32px;width:min(420px,92vw);color:#f9fafb;text-align:center;}',
    '#forge-box h2{margin:0 0 4px;font-size:26px;font-weight:800;}',
    '#forge-box .fg-score{font-size:42px;font-weight:900;color:#a78bfa;margin:8px 0 20px;}',
    '#forge-box input{width:100%;box-sizing:border-box;background:#1f2937;border:1px solid #374151;border-radius:8px;color:#fff;padding:10px 14px;font-size:15px;margin-bottom:14px;outline:none;}',
    '#forge-box input:focus{border-color:#7c3aed;}',
    '#forge-box .fg-btn{display:inline-block;padding:10px 22px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;border:none;margin:4px;}',
    '.fg-primary{background:#7c3aed;color:#fff;} .fg-primary:hover{background:#6d28d9;}',
    '.fg-secondary{background:#1f2937;color:#9ca3af;border:1px solid #374151 !important;} .fg-secondary:hover{color:#fff;}',
    '#forge-lb{margin-top:16px;text-align:left;max-height:220px;overflow-y:auto;}',
    '#forge-lb h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;margin:0 0 8px;}',
    '.fg-row{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #1f2937;font-size:13px;}',
    '.fg-rank{width:22px;color:#4b5563;font-weight:700;} .fg-name{flex:1;} .fg-pts{color:#a78bfa;font-weight:700;}',
    '.fg-you{background:#1e1b4b;border-radius:6px;padding:2px 6px;}',
    '#forge-share{margin-top:14px;font-size:12px;color:#6b7280;}',
    '#forge-share a{color:#7c3aed;text-decoration:none;} #forge-share a:hover{text-decoration:underline;}',
  ].join('');
  document.head.appendChild(style);

  /* ---- overlay DOM ---- */
  var overlay = document.createElement('div'); overlay.id = 'forge-overlay';
  overlay.innerHTML = '<div id="forge-box">'
    + '<h2 id="fg-title">Game Over</h2>'
    + '<div class="fg-score" id="fg-score">0</div>'
    + '<input id="fg-name" placeholder="Your name (optional)" maxlength="32"/>'
    + '<div><button class="fg-btn fg-primary" id="fg-submit">Submit Score</button>'
    + '<button class="fg-btn fg-secondary" id="fg-again">Play Again</button></div>'
    + '<div id="forge-lb"><h3>Top Scores</h3><div id="fg-rows">Loading…</div></div>'
    + '<div id="forge-share">Share this game: <a id="fg-link" href="' + PUBLIC_URL + '" target="_blank">' + PUBLIC_URL + '</a></div>'
    + '</div>';
  document.body.appendChild(overlay);

  var submitted = false;

  function loadBoard(myName) {
    fetch(SCORE_API).then(function(r){return r.json();}).then(function(rows){
      var html = '';
      rows.forEach(function(r,i){
        var you = myName && r.playerName === myName;
        html += '<div class="fg-row' + (you?' fg-you':'') + '">'
          + '<span class="fg-rank">' + (i+1) + '</span>'
          + '<span class="fg-name">' + r.playerName + '</span>'
          + '<span class="fg-pts">' + r.score.toLocaleString() + '</span>'
          + '</div>';
      });
      document.getElementById('fg-rows').innerHTML = html || '<div style="color:#4b5563;font-size:13px">No scores yet — be first!</div>';
    }).catch(function(){ document.getElementById('fg-rows').innerHTML = ''; });
  }

  document.getElementById('fg-submit').addEventListener('click', function(){
    if (submitted) return;
    var name = (document.getElementById('fg-name').value || 'Anonymous').trim();
    var score = parseInt(document.getElementById('fg-score').textContent.replace(/,/g,'')) || 0;
    submitted = true;
    this.textContent = 'Saved!';
    this.disabled = true;
    window.ForgeAnalytics.event('score_submit', {score: score});
    fetch(SCORE_API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerName:name,score:score})})
      .then(function(){ loadBoard(name); }).catch(function(){});
  });

  document.getElementById('fg-again').addEventListener('click', function(){
    overlay.classList.remove('show');
    if (window._forgeRestartFn) window._forgeRestartFn();
  });

  window.ForgeScore = {
    /** Call from game-over scene: ForgeScore.show(score, title?) */
    show: function(score, title) {
      submitted = false;
      document.getElementById('fg-score').textContent = (score||0).toLocaleString();
      document.getElementById('fg-title').textContent = title || 'Game Over';
      document.getElementById('fg-submit').textContent = 'Submit Score';
      document.getElementById('fg-submit').disabled = false;
      document.getElementById('fg-rows').textContent = 'Loading\u2026';
      document.getElementById('fg-name').value = '';
      overlay.classList.add('show');
      loadBoard(null);
      window.ForgeAnalytics.event('game_over', {score: score});
    },
    /** Legacy: submit without overlay */
    submit: function(name, score) {
      fetch(SCORE_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerName:name,score:score})}).catch(function(){});
    },
    load: function(cb) {
      fetch(SCORE_API).then(function(r){return r.json();}).then(cb).catch(function(){});
    },
    /** Register the game's restart function so "Play Again" works */
    onRestart: function(fn) { window._forgeRestartFn = fn; },
  };
})();
// ─────────────────────────────────────────────────────────────

// ── FORGE AUDIO (background music + SFX) ─────────────────────
window.ForgeAudio = (function() {
  var A = window.FORGE_AUDIO || {};
  var _music = null;
  var _started = false;
  var _sfx = {};
  function mkAudio(url) { var a = new Audio(url); a.crossOrigin = 'anonymous'; return a; }
  if (A.music) {
    _music = mkAudio(A.music);
    _music.loop = true;
    _music.volume = 0.35;
    var onInteract = function() {
      if (!_started) { _started = true; _music.play().catch(function(){}); }
    };
    document.addEventListener('click',      onInteract, { passive: true });
    document.addEventListener('touchstart', onInteract, { passive: true });
    document.addEventListener('keydown',    onInteract, { passive: true });
  }
  return {
    startMusic:  function() { if (_music && !_started) { _started = true; _music.play().catch(function(){}); } },
    stopMusic:   function() { if (_music) { _music.pause(); _music.currentTime = 0; _started = false; } },
    pauseMusic:  function() { if (_music) _music.pause(); },
    resumeMusic: function() { if (_music && _started) _music.play().catch(function(){}); },
    sfx: function(name) {
      var url = A.sfx && A.sfx[name];
      if (!url) return;
      try {
        if (!_sfx[name]) _sfx[name] = mkAudio(url);
        var s = _sfx[name].cloneNode(); s.volume = 0.65; s.play().catch(function(){});
      } catch(_e) {}
    },
  };
})();
// ─────────────────────────────────────────────────────────────
`;

  const virtualGamepad = `
// ── VIRTUAL GAMEPAD (touch devices only) ─────────────────────────────────────
window.__FORGE_PAD = { left: false, right: false, jump: false };
(function() {
  if (!('ontouchstart' in window)) return;
  var pad = window.__FORGE_PAD;
  var s = document.createElement('style');
  s.textContent = [
    '#fg-pad{position:fixed;bottom:0;left:0;right:0;height:130px;',
    'display:flex;justify-content:space-between;align-items:flex-end;',
    'padding:0 24px 24px;z-index:999;pointer-events:none;}',
    '#fg-pad-dirs{display:flex;gap:10px;}',
    '.fg-pad-btn{width:70px;height:70px;border-radius:50%;',
    'background:rgba(255,255,255,0.18);border:2.5px solid rgba(255,255,255,0.45);',
    'display:flex;align-items:center;justify-content:center;',
    'font-size:26px;color:rgba(255,255,255,0.85);',
    'pointer-events:all;touch-action:none;user-select:none;',
    '-webkit-tap-highlight-color:transparent;transition:background 0.08s;}',
    '.fg-pad-btn.active{background:rgba(255,255,255,0.38);}',
  ].join('');
  document.head.appendChild(s);
  var el = document.createElement('div');
  el.id = 'fg-pad';
  el.innerHTML = '<div id="fg-pad-dirs">'
    + '<div class="fg-pad-btn" id="fg-btn-left">&#9664;</div>'
    + '<div class="fg-pad-btn" id="fg-btn-right">&#9654;</div>'
    + '</div>'
    + '<div class="fg-pad-btn" id="fg-btn-jump">&#9650;</div>';
  document.body.appendChild(el);
  function bind(id, key) {
    var b = document.getElementById(id);
    function on(e) { e.preventDefault(); e.stopPropagation(); pad[key]=true;  b.classList.add('active'); }
    function off(e){ e.preventDefault(); e.stopPropagation(); pad[key]=false; b.classList.remove('active'); }
    b.addEventListener('touchstart',  on,  {passive:false});
    b.addEventListener('touchend',    off, {passive:false});
    b.addEventListener('touchcancel', off, {passive:false});
  }
  bind('fg-btn-left',  'left');
  bind('fg-btn-right', 'right');
  bind('fg-btn-jump',  'jump');
})();
// ─────────────────────────────────────────────────────────────────────────────
`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
  <title>${title}</title>
  ${description ? `<meta name="description" content="${description.replace(/"/g, '&quot;')}">` : ""}
  <!-- Open Graph -->
  <meta property="og:type"        content="website">
  <meta property="og:url"         content="${publicUrl}">
  <meta property="og:title"       content="${title.replace(/"/g, '&quot;')}">
  ${description ? `<meta property="og:description" content="${description.replace(/"/g, '&quot;')}">` : ""}
  ${ogImageUrl  ? `<meta property="og:image"       content="${ogImageUrl}">` : ""}
  <!-- Twitter Card -->
  <meta name="twitter:card"        content="${ogImageUrl ? "summary_large_image" : "summary"}">
  <meta name="twitter:title"       content="${title.replace(/"/g, '&quot;')}">
  ${description ? `<meta name="twitter:description" content="${description.replace(/"/g, '&quot;')}">` : ""}
  ${ogImageUrl  ? `<meta name="twitter:image"       content="${ogImageUrl}">` : ""}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; touch-action: none; }
    body { display: flex; justify-content: center; align-items: center; }
    canvas {
      display: block;
      width: min(100vw, calc(100vh * 480 / 800)) !important;
      height: min(100vh, calc(100vw * 800 / 480)) !important;
      image-rendering: crisp-edges;
    }
  </style>
</head>
<body>
  <script src="https://cdn.jsdelivr.net/npm/phaser@3.70.0/dist/phaser.min.js"></script>
  <!-- Forge globals: bg url, analytics, score overlay, levels url -->
  <script>${forgeGlobals}</script>
  <!-- Virtual gamepad: injects D-pad buttons on touch devices, sets window.__FORGE_PAD -->
  <script>${virtualGamepad}</script>
  <!-- Level pre-fetch (top-level await in ES module) then game code -->
  <script type="module">
if (window.FORGE_LEVELS_URL) {
  try {
    const _r = await fetch(window.FORGE_LEVELS_URL);
    const _lvls = await _r.json();
    window.FORGE_LEVEL_DATA = Array.isArray(_lvls) && _lvls.length > 0 ? _lvls : null;
  } catch(_e) { window.FORGE_LEVEL_DATA = null; }
}
${gameCode}
  </script>
</body>
</html>`;

  // ── Legacy HTML build (always produced as fallback) ─────────────────────────
  const outFile = gameHtmlPath(projectId);
  fs.writeFileSync(outFile, html, "utf-8");

  // Set gamePath to legacy HTML initially (overwritten below if Vite succeeds)
  await prisma.project.update({ where: { id: projectId }, data: { gamePath: outFile } });

  // ── Vite build (new architecture: Capacitor-ready, single-file) ──────────────
  // Build the OG tags block for the Vite index.html
  const ogTagsHtml = [
    description ? `<meta name="description" content="${description.replace(/"/g, '&quot;')}">` : "",
    `<meta property="og:type"  content="website">`,
    `<meta property="og:url"   content="${publicUrl}">`,
    `<meta property="og:title" content="${title.replace(/"/g, '&quot;')}">`,
    description ? `<meta property="og:description" content="${description.replace(/"/g, '&quot;')}">` : "",
    ogImageUrl  ? `<meta property="og:image"       content="${ogImageUrl}">` : "",
    `<meta name="twitter:card"  content="${ogImageUrl ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${title.replace(/"/g, '&quot;')}">`,
    description ? `<meta name="twitter:description" content="${description.replace(/"/g, '&quot;')}">` : "",
    ogImageUrl  ? `<meta name="twitter:image"       content="${ogImageUrl}">` : "",
  ].filter(Boolean).join("\n  ");

  // Wrap level pre-fetch + game code in an async IIFE (avoids top-level await in Vite output)
  const fullGameContent = [
    forgeGlobals,
    virtualGamepad,
    `;(async function() {`,
    `  if (window.FORGE_LEVELS_URL) {`,
    `    try {`,
    `      var _r = await fetch(window.FORGE_LEVELS_URL);`,
    `      var _lvls = await _r.json();`,
    `      window.FORGE_LEVEL_DATA = Array.isArray(_lvls) && _lvls.length > 0 ? _lvls : null;`,
    `    } catch(_e) { window.FORGE_LEVEL_DATA = null; }`,
    `  }`,
    gameCode,
    `})();`,
  ].join("\n");

  const vitePath = await buildViteGame(projectId, title, ogTagsHtml, fullGameContent);
  const finalPath = vitePath ?? outFile;
  const buildType = vitePath ? "vite" : "legacy-html";

  if (vitePath) {
    // Vite succeeded — update gamePath to the self-contained dist/index.html
    await prisma.project.update({ where: { id: projectId }, data: { gamePath: vitePath } });
  }

  // Log the build
  await prisma.agentLog.create({
    data: {
      projectId, userId, agentName: "build", stage: 5,
      output: `Game built (${buildType}): ${finalPath}`,
      tokensUsed: 0, durationMs: 0, success: true,
    },
  });

  return `Build complete [${buildType}]: ${finalPath}`;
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
    select: { userId: true, userArtUrl: true } as any,
  });
  if (!project) return;
  const { userId, userArtUrl } = project as any;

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
    const gameCode = await stage3_GameEngine(openai, projectId, userId, gdd, assets, userArtUrl);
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
