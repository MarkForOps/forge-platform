import { useState, useEffect, useRef } from "react";
import { ErrorRateWidget }      from "../components/monitoring/ErrorRateWidget";
import { ExperimentResults }    from "../components/experiments/ExperimentResults";
import { EventCalendar }        from "../components/liveops/EventCalendar";
import { AchievementsConfig }   from "../components/achievements/AchievementsConfig";
import { SupportInbox }         from "../components/support/SupportInbox";
import { CollabPresence }       from "../components/studio/CollabPresence";
import { VersionDiff }          from "../components/version/VersionDiff";
import { RetirementFlow }       from "../components/retirement/RetirementFlow";
import { Link, useParams } from "react-router-dom";
import { Wand2, ChevronRight, CheckCircle2, Circle, Loader2, AlertCircle, PartyPopper, Gamepad2, Zap, Grid3x3, TrendingUp, MousePointerClick, RefreshCw, Upload, X as XIcon, Monitor, Smartphone, Eye, EyeOff, ImageIcon, Music, Volume2, Download, Share2, Play, Settings, Sparkles } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { usePipeline, STAGE_NAMES } from "../hooks/usePipeline";
import { useProject } from "../hooks/useProject";
import { api } from "../lib/api";
import type { LogEntry } from "../hooks/usePipeline";

const GENRES = [
  { id: "runner",    label: "Runner",    icon: Zap,              desc: "Endless side-scroller, jump obstacles" },
  { id: "platformer",label: "Platformer",icon: Gamepad2,         desc: "Physics movement, enemies, collectibles" },
  { id: "match-3",   label: "Match-3",   icon: Grid3x3,          desc: "Swap tiles, cascade combos" },
  { id: "idle",      label: "Idle",      icon: TrendingUp,       desc: "Tap to earn, buy producers, prestige" },
  { id: "arcade",    label: "Arcade",    icon: MousePointerClick, desc: "Dodge, shoot or collect — your call" },
  // Spec 44 — additional genres
  { id: "top-down",  label: "Top-Down",  icon: Gamepad2,         desc: "4-dir exploration, NPCs, tiles" },
  { id: "sokoban",   label: "Puzzle",    icon: Grid3x3,          desc: "Push boxes to targets, slide & solve" },
  { id: "memory",    label: "Memory",    icon: Grid3x3,          desc: "Card flip & match pairs game" },
  { id: "trivia",    label: "Trivia",    icon: Zap,              desc: "Multiple-choice quiz with timer" },
] as const;
type GenreId = typeof GENRES[number]["id"] | "";

// ── Spec 35: Size Budget Warning card ────────────────────────────────────────
function SizeBudgetCard({ projectId }: { projectId: string }) {
  const [report, setReport]   = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function check() {
    setLoading(true);
    try { const r = await api.get(`/size/${projectId}/analysis`); setReport(r.data); }
    catch { setReport({ error: "Analysis unavailable (assets not built yet)" }); }
    finally { setLoading(false); }
  }

  if (!report) return (
    <div className="border border-gray-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-semibold text-gray-300">📦 App Size Budget</span>
        <button onClick={check} disabled={loading}
          className="text-xs px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-400 disabled:opacity-50">
          {loading ? "Analyzing…" : "Analyze Size"}
        </button>
      </div>
      <p className="text-xs text-gray-500">Check your game against APK/web size limits before publishing.</p>
    </div>
  );

  if (report.error) return (
    <div className="border border-gray-800 rounded-xl p-4 text-xs text-gray-500">{report.error}</div>
  );

  const hasError = report.overBudget?.length > 0;
  const hasWarn  = report.warnings?.length > 0;
  return (
    <div className={`border rounded-xl p-4 ${hasError ? "border-red-500/40 bg-red-500/5" : hasWarn ? "border-amber-500/30 bg-amber-500/5" : "border-green-500/30 bg-green-500/5"}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-gray-200">📦 App Size Budget</span>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${hasError ? "bg-red-800 text-red-200" : hasWarn ? "bg-amber-800 text-amber-200" : "bg-green-800 text-green-200"}`}>
          {hasError ? "Over Limit" : hasWarn ? "Caution" : "✓ OK"} — {report.total}MB total
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2 mb-2">
        {Object.entries(report.breakdown ?? {}).map(([k, v]) => (
          <div key={k} className="text-center"><p className="text-xs text-gray-500">{k}</p><p className="text-sm font-semibold text-gray-300">{String(v)}MB</p></div>
        ))}
      </div>
      {report.overBudget?.map((s: string) => <p key={s} className="text-xs text-red-400 mb-1">🔴 {s}</p>)}
      {report.warnings?.map((s: string)   => <p key={s} className="text-xs text-amber-400 mb-1">⚠️ {s}</p>)}
      {report.recommendations?.map((s: string) => <p key={s} className="text-xs text-gray-400 mb-1">💡 {s}</p>)}
      <button onClick={check} className="mt-2 text-xs text-gray-500 hover:text-gray-300">Re-analyze</button>
    </div>
  );
}

function StageIcon({ stageIdx, current }: { stageIdx: number; current: number }) {
  if (stageIdx + 1 < current)  return <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0" />;
  if (stageIdx + 1 === current) return <Loader2 className="w-5 h-5 text-violet-400 animate-spin flex-shrink-0" />;
  return <Circle className="w-5 h-5 text-gray-700 flex-shrink-0" />;
}

function LogLine({ entry }: { entry: LogEntry }) {
  const ms = entry.durationMs > 0 ? `${(entry.durationMs / 1000).toFixed(1)}s` : "";
  return (
    <div className="border-b border-gray-800 pb-2 mb-2 last:border-0 last:mb-0">
      <div className="flex items-center gap-2 mb-1">
        {entry.success
          ? <CheckCircle2 className="w-3 h-3 text-green-400 flex-shrink-0" />
          : <AlertCircle className="w-3 h-3 text-red-400 flex-shrink-0" />}
        <span className="text-violet-300 font-semibold">{entry.agentName}</span>
        {ms && <span className="text-gray-600 ml-auto">{ms}</span>}
      </div>
      <p className="text-gray-400 leading-relaxed line-clamp-3">{entry.preview}</p>
    </div>
  );
}

export function Studio() {
  const { id } = useParams<{ id?: string }>();

  // ── Existing project mode (/studio/:id) ────────────────────────────────────
  if (id) return <ExistingProjectStudio id={id} />;

  // ── New game mode (/studio) ────────────────────────────────────────────────
  return <NewGameStudio />;
}

// ── Game Preview ──────────────────────────────────────────────────────────────
function GamePreview({ projectId }: { projectId: string }) {
  const [show, setShow]     = useState(false);
  const [size, setSize]     = useState<"mobile" | "desktop">("mobile");
  const gameUrl = `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/games/${projectId}`;

  return (
    <div className="border border-gray-800 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-gray-900/60">
        <h2 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
          <Eye className="w-4 h-4 text-violet-400" /> Game Preview
        </h2>
        <div className="flex items-center gap-2">
          {show && (
            <>
              <button onClick={() => setSize("mobile")} title="Mobile"
                className={`p-1.5 rounded-lg transition-colors ${size === "mobile" ? "bg-violet-600 text-white" : "text-gray-500 hover:text-gray-300"}`}>
                <Smartphone className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setSize("desktop")} title="Desktop"
                className={`p-1.5 rounded-lg transition-colors ${size === "desktop" ? "bg-violet-600 text-white" : "text-gray-500 hover:text-gray-300"}`}>
                <Monitor className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button onClick={() => setShow(s => !s)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors">
            {show ? <><EyeOff className="w-3 h-3" /> Hide</> : <><Eye className="w-3 h-3" /> Show preview</>}
          </button>
          <a href={gameUrl} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white text-xs font-semibold rounded-lg transition-colors">
            <Gamepad2 className="w-3 h-3" /> Full screen
          </a>
        </div>
      </div>
      {show && (
        <div className={`bg-black flex items-center justify-center transition-all ${size === "mobile" ? "h-[600px]" : "h-[500px]"}`}>
          <iframe
            key={gameUrl}
            src={gameUrl}
            title="Game Preview"
            className={`border-0 bg-black ${size === "mobile" ? "w-[360px] h-[560px]" : "w-full h-full"}`}
            sandbox="allow-scripts allow-same-origin"
          />
        </div>
      )}
    </div>
  );
}

// ── Assets Manager ─────────────────────────────────────────────────────────────
type EntityDef = { id: string; label: string; icon: string; poses: string[]; corePoses?: string[] };

function getEntityDefs(genre: string | undefined): EntityDef[] {
  const g = (genre ?? "").toLowerCase();

  if (g.includes("match") || g.includes("match-3") || g.includes("match3"))
    return [
      { id: "gem1",       label: "Gem — Color 1",     icon: "💎", poses: ["default"] },
      { id: "gem2",       label: "Gem — Color 2",     icon: "🔵", poses: ["default"] },
      { id: "gem3",       label: "Gem — Color 3",     icon: "🟡", poses: ["default"] },
      { id: "gem4",       label: "Gem — Color 4",     icon: "🟢", poses: ["default"] },
      { id: "gem5",       label: "Gem — Color 5",     icon: "🟣", poses: ["default"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  if (g.includes("runner") || g.includes("endless"))
    return [
      { id: "player",     label: "Player / Hero",     icon: "🦸", poses: ["idle", "run", "jump", "fall", "death"], corePoses: ["idle", "run", "jump"] },
      { id: "obstacle1",  label: "Obstacle (type 1)", icon: "⚡", poses: ["default"] },
      { id: "obstacle2",  label: "Obstacle (type 2)", icon: "🪨", poses: ["default"] },
      { id: "collectible",label: "Collectible",       icon: "⭐", poses: ["default"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1", "layer2"] },
    ];

  if (g.includes("idle") || g.includes("clicker") || g.includes("incremental"))
    return [
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
      { id: "producer1",  label: "Producer 1 (icon)", icon: "🏭", poses: ["default"] },
      { id: "producer2",  label: "Producer 2 (icon)", icon: "⚙️", poses: ["default"] },
      { id: "producer3",  label: "Producer 3 (icon)", icon: "🤖", poses: ["default"] },
      { id: "producer4",  label: "Producer 4 (icon)", icon: "🚀", poses: ["default"] },
      { id: "producer5",  label: "Producer 5 (icon)", icon: "💰", poses: ["default"] },
    ];

  if (g.includes("arcade"))
    return [
      { id: "player",     label: "Player",            icon: "🚀", poses: ["idle", "hurt", "death"], corePoses: ["idle"] },
      { id: "enemy",      label: "Enemy / Obstacle",  icon: "👾", poses: ["default"] },
      { id: "collectible",label: "Collectible",       icon: "⭐", poses: ["default"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  if (g.includes("top-down") || g.includes("topdown") || g.includes("adventure") || g.includes("rpg"))
    return [
      { id: "player",     label: "Player",            icon: "🦸", poses: ["down", "up", "left", "right"], corePoses: ["down", "up"] },
      { id: "npc",        label: "NPC / Ally",        icon: "💬", poses: ["default"] },
      { id: "enemy",      label: "Enemy",             icon: "👾", poses: ["default"] },
      { id: "collectible",label: "Item / Collectible",icon: "⭐", poses: ["default"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  if (g.includes("sokoban") || g.includes("puzzle") || g.includes("sliding"))
    return [
      { id: "player",     label: "Player",            icon: "🦸", poses: ["down", "up", "left", "right"], corePoses: ["down", "up"] },
      { id: "box",        label: "Box / Crate",       icon: "📦", poses: ["default", "on-target"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  if (g.includes("memory") || g.includes("card"))
    return [
      { id: "cardback",   label: "Card Back",         icon: "🃏", poses: ["default"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  if (g.includes("trivia") || g.includes("quiz"))
    return [
      { id: "mascot",     label: "Mascot / Character",icon: "🦸", poses: ["idle", "correct", "wrong"], corePoses: ["idle"] },
      { id: "background", label: "Background Scene",  icon: "🌄", poses: ["layer1"] },
    ];

  // Default — platformer
  return [
    { id: "player",      label: "Player / Hero",     icon: "🦸", poses: ["idle", "walk", "jump", "fall", "attack", "hurt", "death"], corePoses: ["idle", "walk", "jump"] },
    { id: "enemy",       label: "Enemy (type 1)",     icon: "👾", poses: ["idle", "walk", "attack", "hurt", "death"] },
    { id: "enemy2",      label: "Enemy (type 2)",     icon: "🤖", poses: ["idle", "walk", "attack", "hurt"] },
    { id: "boss",        label: "Boss",               icon: "💀", poses: ["idle", "attack", "hurt", "death"] },
    { id: "collectible", label: "Collectible / Coin", icon: "⭐", poses: ["default", "spin"] },
    { id: "prop1",       label: "Prop / Item A",      icon: "📦", poses: ["default"] },
    { id: "prop2",       label: "Prop / Item B",      icon: "🧪", poses: ["default"] },
    { id: "hazard",      label: "Hazard / Obstacle",  icon: "⚡", poses: ["default"] },
    { id: "background",  label: "Background Scene",   icon: "🌄", poses: ["layer1", "layer2"] },
  ];
}

function SpriteSlot({ projectId, entity, pose, sprites, onUploaded }: {
  projectId: string; entity: string; pose: string;
  sprites: Record<string, Record<string, { url: string }>>; onUploaded: () => void;
}) {
  const [preview, setPreview]     = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Only build a URL if the sprite was actually saved to the DB.
  // Never eagerly hit the API for slots that haven't been uploaded yet —
  // that causes a flood of 404s on every Art-tab render.
  const storedUrl = sprites[entity]?.[pose]?.url ?? null;
  const legacyUrl =
    storedUrl ? null  // db url wins
    : entity === "background" && pose === "layer1"
      ? api.spriteUrl(projectId, "background", "layer1")
      : entity === "player" && pose === "idle"
        ? `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/projects/${projectId}/pipeline/user-art`
        : null;   // no upload yet — don't fire a request
  const currentUrl = storedUrl ?? legacyUrl;

  const handleFile = async (file: File) => {
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      // Also sync background layer1 to the legacy background endpoint
      if (entity === "background" && pose === "layer1") {
        await api.uploadAsset(projectId, "background", file);
      }
      await api.uploadSprite(projectId, entity, pose, file);
      onUploaded();
    } catch { alert("Upload failed — check file size/format (PNG/JPG, max 10 MB)"); setPreview(null); }
    setUploading(false);
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] text-gray-500 capitalize text-center">{pose}</span>
      <label className="relative cursor-pointer group"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        onDragOver={e => e.preventDefault()}>
        <div className="w-full h-20 rounded-lg border border-gray-700 bg-gray-950 overflow-hidden flex items-center justify-center group-hover:border-violet-500/60 transition-colors">
          {preview
            ? <img src={preview} alt={pose} className="w-full h-full object-contain" />
            : currentUrl
              ? <img src={currentUrl} alt={pose} className="w-full h-full object-contain"
                  onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
              : <span className="text-gray-700 text-[10px]">+ upload</span>}
          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 rounded-lg">
            {uploading
              ? <Loader2 className="w-4 h-4 text-white animate-spin" />
              : <><Upload className="w-3.5 h-3.5 text-white" /><span className="text-white text-[10px]">Upload</span></>}
          </div>
        </div>
        <input type="file" accept="image/*" className="sr-only"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      </label>
    </div>
  );
}

function getArtHint(genre: string | undefined): React.ReactNode {
  const g = (genre ?? "").toLowerCase();
  if (g.includes("match") || g.includes("match-3") || g.includes("match3"))
    return <span>Upload a PNG for each gem colour to replace the generated shapes. <strong className="text-gray-400">Transparent background recommended.</strong> The engine resizes tiles automatically to fit the grid.</span>;
  if (g.includes("idle") || g.includes("clicker"))
    return <span>Upload icons for each producer and a background scene. <strong className="text-gray-400">Square PNGs with transparent backgrounds</strong> work best for producer icons.</span>;
  if (g.includes("memory") || g.includes("card"))
    return <span>Upload a custom <strong className="text-gray-400">card back</strong> design. Card faces are generated from the theme automatically.</span>;
  if (g.includes("trivia") || g.includes("quiz"))
    return <span>Upload a mascot with <strong className="text-gray-400">idle</strong>, <strong className="text-gray-400">correct</strong>, and <strong className="text-gray-400">wrong</strong> reaction poses to bring your quiz to life.</span>;
  if (g.includes("top-down") || g.includes("topdown") || g.includes("sokoban") || g.includes("puzzle"))
    return <span>Upload sprites for each facing direction (<strong className="text-gray-400">down, up, left, right</strong>). <strong className="text-gray-400">Down</strong> is used as the default when others are missing.</span>;
  // runner / platformer / arcade / default — keep the full animation explainer
  return null;
}

function AssetsManager({ projectId, genre }: { projectId: string; genre?: string }) {
  const [sprites, setSprites]         = useState<Record<string, Record<string, { url: string }>>>({});
  const [expanded, setExpanded]       = useState<string>("");
  const [rebuildNeeded, setRebuildNeeded] = useState(false);

  const entityDefs = getEntityDefs(genre);

  useEffect(() => {
    setExpanded(entityDefs[0]?.id ?? "");
    api.getSprites(projectId).then(s => setSprites(s)).catch(() => {});
  }, [projectId, genre]);

  const handleUploaded = () => {
    setRebuildNeeded(true);
    api.getSprites(projectId).then(s => setSprites(s)).catch(() => {});
  };

  const customHint = getArtHint(genre);
  const showFullAnimationExplainer = !customHint;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 mb-1">
        <ImageIcon className="w-4 h-4 text-violet-400" />
        <h2 className="text-sm font-semibold text-gray-300">Character & Asset Art</h2>
      </div>

      {/* Genre-aware art hint */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl px-3 py-2.5 mb-1 space-y-2">
        {showFullAnimationExplainer ? (<>
          <p className="text-xs font-semibold text-gray-300">How animation works</p>
          <div className="space-y-1.5 text-[11px] text-gray-500 leading-relaxed">
            <div className="flex gap-2">
              <span className="text-violet-400 font-bold mt-px flex-shrink-0">1 frame</span>
              <span>The game uses your image as-is. It automatically applies <strong className="text-gray-400">squash & stretch</strong> transforms — idle breathing, a forward lean while running, a tall stretch in the air, and a wide squash on landing.</span>
            </div>
            <div className="flex gap-2">
              <span className="text-violet-400 font-bold mt-px flex-shrink-0">3 frames</span>
              <span>Upload <strong className="text-gray-400">idle</strong>, <strong className="text-gray-400">walk/run</strong>, and <strong className="text-gray-400">jump</strong> as separate PNGs for real pose changes with squash/stretch still applied on top.</span>
            </div>
            <div className="flex gap-2">
              <span className="text-violet-400 font-bold mt-px flex-shrink-0">All frames</span>
              <span>Fill every pose slot for full expressive coverage.</span>
            </div>
          </div>
          <p className="text-[10px] text-gray-600 border-t border-gray-800 pt-2 mt-1">
            PNG with transparent background. Face your character to the <strong>right</strong> — the engine mirrors it when moving left.
          </p>
        </>) : (
          <p className="text-[11px] text-gray-500 leading-relaxed">{customHint}</p>
        )}
      </div>

      {entityDefs.map(ent => {
        const isOpen = expanded === ent.id;
        const uploadedCount = Object.keys(sprites[ent.id] ?? {}).length;
        const core = ent.corePoses ?? [];
        const optional = ent.poses.filter(p => !core.includes(p));
        return (
          <div key={ent.id} className="border border-gray-800 rounded-xl overflow-hidden">
            <button onClick={() => setExpanded(isOpen ? "" : ent.id)}
              className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-900 hover:bg-gray-800 transition-colors">
              <div className="flex items-center gap-2">
                <span className="text-base">{ent.icon}</span>
                <span className="text-sm font-medium text-gray-200">{ent.label}</span>
                {uploadedCount > 0 && (
                  <span className="text-[10px] bg-violet-600/20 text-violet-400 border border-violet-500/20 px-1.5 py-0.5 rounded-full">
                    {uploadedCount}/{ent.poses.length} uploaded
                  </span>
                )}
              </div>
              <span className="text-gray-600 text-xs">{isOpen ? "▲" : "▼"}</span>
            </button>
            {isOpen && (
              <div className="p-3 bg-gray-900/30">
                {core.length > 0 && (
                  <div className="mb-2">
                    <p className="text-[10px] text-violet-400/80 font-semibold uppercase tracking-wide mb-1.5">
                      Core — upload these first
                    </p>
                    <div className="grid grid-cols-3 gap-2 mb-3">
                      {core.map(pose => (
                        <div key={pose} className="ring-1 ring-violet-500/40 rounded-lg overflow-hidden">
                          <SpriteSlot projectId={projectId} entity={ent.id} pose={pose}
                            sprites={sprites} onUploaded={handleUploaded} />
                        </div>
                      ))}
                    </div>
                    {optional.length > 0 && <p className="text-[10px] text-gray-600 mb-2 uppercase tracking-wide font-semibold">Optional poses</p>}
                  </div>
                )}
                <div className="grid grid-cols-4 gap-2">
                  {optional.map(pose => (
                    <SpriteSlot key={pose} projectId={projectId} entity={ent.id} pose={pose}
                      sprites={sprites} onUploaded={handleUploaded} />
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {rebuildNeeded && (
        <p className="mt-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
          ⚠ You uploaded new art — use <strong>Rebuild</strong> (in the Pipeline panel) to apply it to your game.
        </p>
      )}
      <AudioManager projectId={projectId} />
    </div>
  );
}

// ── Audio Manager ─────────────────────────────────────────────────────────────
const SFX_DEFS: { id: string; label: string; icon: string }[] = [
  { id: "jump",     label: "Jump",           icon: "↑" },
  { id: "coin",     label: "Coin / Pick-up", icon: "⭐" },
  { id: "hurt",     label: "Hurt / Hit",     icon: "💢" },
  { id: "gameover", label: "Game Over",      icon: "💀" },
];

function AudioSlot({ projectId, type, label, icon, isMusic, audioData, onUploaded }: {
  projectId: string; type: string; label: string; icon: string; isMusic: boolean;
  audioData: Record<string, any>; onUploaded: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [playing,   setPlaying]   = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const existingUrl = isMusic ? audioData.music?.url : audioData.sfx?.[type]?.url;

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      if (isMusic) await api.uploadMusic(projectId, file);
      else         await api.uploadSfx(projectId, type, file);
      onUploaded();
    } catch { alert("Upload failed — check file format (MP3/OGG/WAV, max 20 MB)"); }
    setUploading(false);
  };

  const togglePlay = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!existingUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(existingUrl);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) { audioRef.current.pause(); audioRef.current.currentTime = 0; setPlaying(false); }
    else         { audioRef.current.play().catch(() => {}); setPlaying(true); }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="text-[10px] text-gray-500 text-center truncate">{label}</div>
      <label className="relative cursor-pointer group"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        onDragOver={e => e.preventDefault()}>
        <div className={`w-full h-16 rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors
          ${existingUrl ? "border-violet-500/40 bg-violet-500/5" : "border-gray-700 bg-gray-950 hover:border-violet-500/40"}`}>
          {uploading ? <Loader2 className="w-4 h-4 text-violet-400 animate-spin" />
            : existingUrl
              ? <><span className="text-green-400 text-xs">✓ Uploaded</span><span className="text-[10px] text-gray-600">click to replace</span></>
              : <><span className="text-lg">{icon}</span><span className="text-[10px] text-gray-600">drop audio</span></>}
        </div>
        <input type="file" className="sr-only" accept="audio/*,.mp3,.ogg,.wav,.m4a"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      </label>
      {existingUrl && (
        <button onClick={togglePlay} className="text-[10px] text-violet-400 hover:text-violet-300 flex items-center justify-center gap-1">
          {playing ? "⏸ stop" : "▶ preview"}
        </button>
      )}
    </div>
  );
}

function AudioManager({ projectId }: { projectId: string }) {
  const [audioData, setAudioData]     = useState<Record<string, any>>({});
  const [rebuildNeeded, setRebuildNeeded] = useState(false);

  const refresh = () => api.getAudio(projectId).then(d => setAudioData(d)).catch(() => {});
  useEffect(() => { refresh(); }, [projectId]);

  const onUploaded = () => { setRebuildNeeded(true); refresh(); };

  return (
    <div className="flex flex-col gap-3 mt-4 pt-4 border-t border-gray-800">
      <div className="flex items-center gap-2">
        <Music className="w-4 h-4 text-violet-400" />
        <h2 className="text-sm font-semibold text-gray-300">Audio</h2>
        <span className="text-xs text-gray-600 font-normal">(MP3 / OGG / WAV, max 20 MB)</span>
      </div>
      <p className="text-xs text-gray-500">
        Upload background music (loops while playing) and sound effects for key events. Works great with Suno-generated tracks — download the MP3 and drop it here.
      </p>

      <div>
        <div className="text-[11px] text-gray-400 font-medium mb-2 flex items-center gap-1.5">
          <Music className="w-3 h-3" /> Background Music
        </div>
        <AudioSlot projectId={projectId} type="music" label="Loop track" icon="🎵"
          isMusic={true} audioData={audioData} onUploaded={onUploaded} />
      </div>

      <div>
        <div className="text-[11px] text-gray-400 font-medium mb-2 flex items-center gap-1.5">
          <Volume2 className="w-3 h-3" /> Sound Effects
        </div>
        <div className="grid grid-cols-4 gap-2">
          {SFX_DEFS.map(s => (
            <AudioSlot key={s.id} projectId={projectId} type={s.id} label={s.label} icon={s.icon}
              isMusic={false} audioData={audioData} onUploaded={onUploaded} />
          ))}
        </div>
      </div>

      {rebuildNeeded && (
        <p className="text-[11px] text-amber-400/80">⚠ Rebuild needed for audio to play in game.</p>
      )}
    </div>
  );
}

// ── Platform Preparation ──────────────────────────────────────────────────────
const PLATFORM_STEPS: Record<string, { icon: string; label: string; steps: { done: boolean; text: string }[] }> = {
  web: {
    icon: "🌐", label: "Web",
    steps: [
      { done: true,  text: "Game HTML generated — ready to share" },
      { done: true,  text: "Play link works on any browser" },
      { done: false, text: "Optional: set a custom domain in Vercel" },
    ],
  },
  android: {
    icon: "📱", label: "Android",
    steps: [
      { done: false, text: "Create a Google Play Console account ($25 one-time)" },
      { done: false, text: "Add GOOGLE_PLAY_PACKAGE_NAME to Railway env vars" },
      { done: false, text: "Upload a Google service-account JSON key for automated publishing" },
      { done: false, text: "Run: Deploy → Android build pipeline (coming soon)" },
    ],
  },
  ios: {
    icon: "🍎", label: "iOS",
    steps: [
      { done: false, text: "Enrol in Apple Developer Program ($99/yr)" },
      { done: false, text: "Set APPLE_TEAM_ID + APPLE_ID + ASC_KEY_ID + ASC_ISSUER_ID in env" },
      { done: false, text: "Add .p8 key file to Railway volume at ASC_KEY_PATH" },
      { done: false, text: "macOS build host required for Xcode code-signing" },
      { done: false, text: "Run: Deploy → iOS build pipeline (coming soon)" },
    ],
  },
};

function PlatformPreparation({ platforms, projectId }: { platforms: string[]; projectId: string }) {
  const active = platforms.length ? platforms : ["web"];
  const [exportReady, setExportReady] = useState<boolean | null>(null);
  const [downloading,  setDownloading]  = useState(false);

  useEffect(() => {
    api.getExportStatus(projectId)
      .then(r => setExportReady(r.data?.ready ?? false))
      .catch(() => setExportReady(false));
  }, [projectId]);

  const handleDownload = () => {
    setDownloading(true);
    // Opens the authenticated download URL — browser sends session cookie automatically.
    const a = document.createElement("a");
    a.href = api.nativeExportUrl(projectId);
    a.download = "";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => setDownloading(false), 2000);
  };

  const hasNative = active.includes("android") || active.includes("ios");

  return (
    <div>
      <h2 className="text-sm font-semibold text-gray-300 mb-3">Platform Preparation</h2>

      {/* ── Capacitor export card (Android + iOS) ── */}
      {hasNative && (
        <div className="border border-violet-500/30 bg-violet-500/5 rounded-xl p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-base">📦</span>
            <span className="text-sm font-semibold text-violet-300">Native App Package</span>
            <span className="ml-auto text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">Capacitor 6</span>
          </div>
          <p className="text-xs text-gray-400 mb-3 leading-relaxed">
            Download a pre-configured Capacitor project containing your built game.
            Run <code className="bg-gray-800 px-1 rounded text-violet-300">npm install</code> locally,
            then open in Android Studio or Xcode to sign and submit.
          </p>

          {exportReady === null && (
            <p className="text-xs text-gray-500">Checking build status…</p>
          )}
          {exportReady === false && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              ⚠ Build the game first — hit <strong>Rebuild</strong> in the header, then come back here.
            </p>
          )}
          {exportReady === true && (
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium transition-colors w-full justify-center"
            >
              {downloading
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Preparing download…</>
                : <><Download className="w-4 h-4" /> Download Native App Package (.zip)</>}
            </button>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { icon: "📱", label: "Android", detail: "Android Studio → Generate Signed AAB" },
              { icon: "🍎", label: "iOS", detail: "Xcode → Archive → App Store Connect" },
            ].map(p => (
              <div key={p.label} className="bg-gray-800/50 rounded-lg p-2.5">
                <div className="text-xs font-medium text-gray-300 mb-0.5">{p.icon} {p.label}</div>
                <div className="text-[10px] text-gray-500 leading-tight">{p.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Desktop Export card (Spec 26) ── */}
      {active.includes("desktop") && (
        <div className="border border-teal-500/30 bg-teal-500/5 rounded-xl p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-base">🖥️</span>
            <span className="text-sm font-semibold text-teal-300">Desktop App — Electron</span>
          </div>
          <p className="text-xs text-gray-400 mb-3 leading-relaxed">
            Wrap your game in an Electron shell and distribute as a Windows <code className="bg-gray-800 px-1 rounded text-teal-300">.exe</code>,
            Mac <code className="bg-gray-800 px-1 rounded text-teal-300">.dmg</code>,
            or Linux <code className="bg-gray-800 px-1 rounded text-teal-300">.AppImage</code> — no store cut, no review.
          </p>
          <div className="space-y-2 text-xs">
            {[
              ["1", "Download Electron config from the API", `GET /desktop/${projectId}/config`],
              ["2", "Download main.js template",             `GET /desktop/${projectId}/main-js`],
              ["3", "Run icon converter",                    "scripts/convert-icons-desktop.sh <id>"],
              ["4", "Build installer",                       "npm run electron:build:win/mac/linux"],
              ["5", "Publish to itch.io (optional)",        "scripts/publish-itchio.sh <id> user/slug"],
            ].map(([n, label, cmd]) => (
              <div key={n} className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-500/20 text-teal-300 flex items-center justify-center flex-shrink-0 text-[10px] font-bold">{n}</span>
                <div>
                  <span className="text-gray-300">{label}</span>
                  <code className="block text-teal-400 text-[10px] mt-0.5">{cmd}</code>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <a href={`${import.meta.env.VITE_API_URL || "http://localhost:3000"}/desktop/${projectId}/config`}
               target="_blank" rel="noreferrer"
               className="flex-1 text-center px-3 py-2 text-xs bg-teal-800/40 hover:bg-teal-700/40 text-teal-300 rounded-lg border border-teal-700/30 transition-colors">
              ⬇ Download Electron Config
            </a>
            <a href={`${import.meta.env.VITE_API_URL || "http://localhost:3000"}/desktop/${projectId}/main-js`}
               target="_blank" rel="noreferrer"
               className="flex-1 text-center px-3 py-2 text-xs bg-teal-800/40 hover:bg-teal-700/40 text-teal-300 rounded-lg border border-teal-700/30 transition-colors">
              ⬇ Download main.js
            </a>
          </div>
        </div>
      )}

      {/* ── Per-platform checklist ── */}
      <div className="flex flex-col gap-3">
        {active.map(p => {
          const cfg = PLATFORM_STEPS[p];
          if (!cfg) return null;
          const done = cfg.steps.filter(s => s.done).length;
          return (
            <div key={p} className="border border-gray-800 rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-200">{cfg.icon} {cfg.label}</span>
                <span className="text-xs text-gray-500">{done}/{cfg.steps.length} ready</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {cfg.steps.map((s, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    {s.done
                      ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 flex-shrink-0 mt-0.5" />
                      : <Circle className="w-3.5 h-3.5 text-gray-600 flex-shrink-0 mt-0.5" />}
                    <span className={s.done ? "text-gray-400" : "text-gray-500"}>{s.text}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Splash Page Editor ────────────────────────────────────────────────────────
function SplashEditor({ projectId, gameTitle }: { projectId: string; gameTitle: string }) {
  const [cfg, setCfg]         = useState({ title: gameTitle, subtitle: "Tap anywhere to play", bgColor: "#0d1b2a", textColor: "#ffffff", accentColor: "#7c3aed" });
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [imgUploading, setImgUploading] = useState(false);
  const splashImgUrl = api.splashImageUrl(projectId);

  useEffect(() => {
    api.getSplashConfig(projectId).then(r => {
      if (r.data && Object.keys(r.data).length) setCfg(prev => ({ ...prev, ...r.data }));
    }).catch(() => {});
  }, [projectId]);

  const handleSplashImage = async (file: File) => {
    setImgPreview(URL.createObjectURL(file));
    setImgUploading(true);
    try { await api.uploadSplashImage(projectId, file); }
    catch { alert("Image upload failed"); setImgPreview(null); }
    setImgUploading(false);
  };

  const save = async () => {
    setSaving(true);
    await api.saveSplashConfig(projectId, cfg);
    setSaved(true);
    setSaving(false);
    setTimeout(() => setSaved(false), 2000);
  };

  const field = (label: string, key: keyof typeof cfg, type: "text" | "color" = "text") => (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-gray-500">{label}</label>
      <input type={type} value={cfg[key]} onChange={e => setCfg(c => ({ ...c, [key]: e.target.value }))}
        className={`bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-200 outline-none focus:border-violet-500 px-3 py-1.5 ${type === "color" ? "h-9 w-full cursor-pointer" : ""}`} />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-gray-300 flex items-center gap-2">🎬 Splash / Menu Screen</h2>
      <p className="text-xs text-gray-500">Customise the menu/splash screen. Changes apply on next Rebuild.</p>

      {/* Logo / background image upload */}
      <div className="flex flex-col gap-1">
        <span className="text-xs text-gray-400">Logo or splash background image (PNG/JPG)</span>
        <label className="relative cursor-pointer group"
          onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleSplashImage(f); }}
          onDragOver={e => e.preventDefault()}>
          <div className="w-full h-24 rounded-xl border border-gray-700 bg-gray-950 overflow-hidden flex items-center justify-center group-hover:border-violet-500/60 transition-colors">
            {imgPreview
              ? <img src={imgPreview} alt="splash" className="h-full object-contain" />
              : <img src={splashImgUrl} alt="splash" className="h-full object-contain"
                  onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 rounded-xl">
              {imgUploading
                ? <Loader2 className="w-5 h-5 text-white animate-spin" />
                : <><Upload className="w-4 h-4 text-white" /><span className="text-white text-xs">Upload image</span></>}
            </div>
          </div>
          <input type="file" accept="image/*" className="sr-only"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleSplashImage(f); }} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {field("Game Title", "title")}
        {field("Subtitle / Tagline", "subtitle")}
        {field("Background Color", "bgColor", "color")}
        {field("Text Color", "textColor", "color")}
        {field("Accent / Button Color", "accentColor", "color")}
      </div>

      {/* Live preview */}
      <div className="rounded-xl overflow-hidden border border-gray-800 relative" style={{ background: cfg.bgColor, padding: "24px", textAlign: "center" }}>
        {(imgPreview || splashImgUrl) && (
          <img src={imgPreview || splashImgUrl} alt="bg"
            className="absolute inset-0 w-full h-full object-cover opacity-30"
            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
        )}
        <div className="relative z-10">
          <div style={{ fontSize: "22px", fontWeight: "bold", color: cfg.textColor, fontFamily: "Arial" }}>{cfg.title || "Game Title"}</div>
          <div style={{ fontSize: "13px", color: cfg.textColor, opacity: 0.7, marginTop: "8px", fontFamily: "Arial" }}>{cfg.subtitle}</div>
          <div style={{ marginTop: "16px", background: cfg.accentColor, color: "#fff", borderRadius: "8px", padding: "8px 24px", display: "inline-block", fontSize: "13px", fontFamily: "Arial" }}>Play</div>
        </div>
      </div>
      <p className="text-[10px] text-amber-400">⚠ Splash changes apply after <strong>Rebuild</strong>.</p>
      <button onClick={save} disabled={saving}
        className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold rounded-xl disabled:opacity-50 transition-colors self-start">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? "✓ Saved" : "Save splash config"}
      </button>
    </div>
  );
}

function ScoringDesigner({ projectId }: { projectId: string }) {
  const [cfg, setCfg]       = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);

  useEffect(() => {
    api.getScoringConfig(projectId).then(r => setCfg(r.data.scoringConfig)).catch(() => {});
  }, [projectId]);

  const save = async () => {
    if (!cfg) return;
    setSaving(true);
    try { await api.saveScoringConfig(projectId, cfg); setSaved(true); setTimeout(() => setSaved(false), 2000); }
    finally { setSaving(false); }
  };

  if (!cfg) return null;

  // Set a (possibly nested) value by dot-path: setPath(cfg, "collectiblePoints.coin", 10)
  const setPath = (obj: any, path: string, val: any): any => {
    const [head, ...rest] = path.split(".");
    if (!rest.length) return { ...obj, [head]: val };
    return { ...obj, [head]: setPath(obj[head] ?? {}, rest.join("."), val) };
  };
  const getPath = (obj: any, path: string): any =>
    path.split(".").reduce((o, k) => o?.[k], obj);

  const num = (field: string, label: string, min = 0, max = 9999) => (
    <div className="flex items-center justify-between gap-3">
      <label className="text-xs text-gray-400">{label}</label>
      <input type="number" min={min} max={max} value={getPath(cfg, field) ?? 0}
        onChange={e => setCfg((c: any) => setPath(c, field, Number(e.target.value)))}
        className="w-20 bg-gray-900 border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200 text-right outline-none focus:border-violet-500" />
    </div>
  );
  const toggle = (field: string, label: string) => (
    <div className="flex items-center justify-between gap-3">
      <label className="text-xs text-gray-400">{label}</label>
      <button onClick={() => setCfg((c: any) => setPath(c, field, !getPath(c, field)))}
        className={`w-10 h-5 rounded-full transition-colors relative ${getPath(cfg, field) ? "bg-violet-600" : "bg-gray-700"}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${getPath(cfg, field) ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-300">Scoring Rules</h2>
        <button onClick={save} disabled={saving}
          className="text-xs px-3 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded-lg disabled:opacity-50 transition-colors">
          {saving ? "Saving…" : saved ? "✓ Saved" : "Save"}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
        {num("collectiblePoints.coin",  "Coin points",        0, 1000)}
        {num("collectiblePoints.gem",   "Gem points",         0, 1000)}
        {num("collectiblePoints.star",  "Star points",        0, 1000)}
        {num("starThresholds.3",        "⭐⭐⭐ threshold",  0, 99999)}
        {num("starThresholds.2",        "⭐⭐ threshold",    0, 99999)}
        {toggle("timeBonusEnabled",     "Time bonus")}
        {getPath(cfg,"timeBonusEnabled") && num("timeBonusMax", "Max time bonus", 0, 9999)}
        {toggle("comboEnabled",         "Combo multiplier")}
        {getPath(cfg,"comboEnabled") && num("comboThreshold",  "Combo at N hits", 2, 20)}
        {getPath(cfg,"comboEnabled") && num("comboMultiplier", "Multiplier ×",    2, 10)}
        {toggle("showHighScore",        "Show high score")}
      </div>
    </div>
  );
}

// ── Slug Editor ──────────────────────────────────────────────────────────────
function SlugEditor({ projectId, currentSlug }: { projectId: string; currentSlug?: string }) {
  const WEB_BASE = window.location.origin;
  const [slug, setSlug]       = useState(currentSlug ?? "");
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied]   = useState(false);
  const shareUrl = slug ? `${WEB_BASE}/play/${slug}` : `${WEB_BASE}/play/${projectId}`;

  const save = async () => {
    if (!slug.trim() || saving) return;
    setSaving(true); setMsg(null);
    try {
      await api.setSlug(projectId, slug.trim());
      setMsg({ ok: true, text: "Saved! Share URL updated." });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.response?.data?.error ?? "Failed to save slug." });
    } finally { setSaving(false); }
  };

  const copy = () => {
    navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  return (
    <div className="mt-3 pt-3 border-t border-gray-800">
      <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1.5">Share URL</p>
      <div className="flex items-center gap-1.5 mb-2">
        <code className="flex-1 text-[11px] bg-gray-950 border border-gray-800 rounded-lg px-2 py-1.5 text-violet-300 truncate">
          {shareUrl}
        </code>
        <button onClick={copy} className="px-2 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors flex-shrink-0">
          {copied ? "✓" : "Copy"}
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-gray-600">/play/</span>
        <input
          value={slug}
          onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 50))}
          onKeyDown={e => e.key === "Enter" && save()}
          placeholder="my-cool-game"
          className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200 outline-none focus:border-violet-500 min-w-0"
        />
        <button onClick={save} disabled={saving || !slug.trim()}
          className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs rounded-lg transition-colors flex-shrink-0">
          {saving ? "…" : "Set"}
        </button>
      </div>
      {msg && <p className={`text-[11px] mt-1 ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}

// ── Publish Content Button (Spec 22) ─────────────────────────────────────────
function PublishContentButton({ projectId }: { projectId: string }) {
  const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";
  const [status, setStatus] = useState<{ version: number; publishedAt: string } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/content/${projectId}/status`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.live) setStatus(d.live); })
      .catch(() => {});
  }, [projectId]);

  const publish = async () => {
    setPublishing(true); setMsg(null);
    try {
      const r = await fetch(`${API_BASE}/content/${projectId}/publish-current`, {
        method: "POST", credentials: "include",
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Failed");
      setStatus({ version: d.version, publishedAt: d.publishedAt });
      setMsg({ ok: true, text: `v${d.version} published! Players get this on next launch.` });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally { setPublishing(false); }
  };

  return (
    <div className="mt-3 pt-3 border-t border-gray-800">
      <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1.5">Live Content</p>
      {status && (
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-[11px] text-gray-500">
            Current: <span className="text-green-400">v{status.version}</span> &mdash; {new Date(status.publishedAt).toLocaleDateString()}
          </p>
          {status.version > 1 && (
            <button
              onClick={() => setDiffVersions({ from: status.version - 1, to: status.version })}
              className="text-[11px] text-violet-400 hover:text-violet-300 underline-offset-2 hover:underline"
            >
              diff ↗
            </button>
          )}
        </div>
      )}
      <button onClick={publish} disabled={publishing}
        className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white rounded-xl text-xs transition-colors">
        {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "📡"}
        {publishing ? "Publishing…" : status ? "Republish Current State" : "Publish for the First Time"}
      </button>
      {msg && <p className={`text-[11px] mt-1 ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}

function ExistingProjectStudio({ id }: { id: string }) {
  const { project, isLoading } = useProject(id);
  const [rebuilding, setRebuilding]         = useState(false);
  const [editingTitle, setEditingTitle]     = useState(false);
  const [titleDraft, setTitleDraft]         = useState("");
  const [editingDesc, setEditingDesc]       = useState(false);
  const [descDraft, setDescDraft]           = useState("");
  const [rightTab, setRightTab]             = useState<"assets" | "levels" | "pacing" | "platforms" | "scoring" | "splash" | "store" | "leaderboard" | "health" | "experiments" | "liveops" | "achievements" | "support" | "retire">("assets");
  const [diffVersions, setDiffVersions]     = useState<{ from: number; to: number } | null>(null);

  const handleRebuild = async () => {
    if (!project || rebuilding) return;
    setRebuilding(true);
    try {
      await api.rebuildPipeline(project.id);
      window.location.reload();
    } catch {
      setRebuilding(false);
    }
  };

  if (isLoading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-64 text-gray-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading project…
        </div>
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell>
        <div className="px-6 py-6 max-w-2xl">
          <div className="flex items-center gap-2 text-red-400">
            <AlertCircle className="w-5 h-5" /> Project not found.
          </div>
          <Link to="/dashboard" className="text-violet-400 text-sm mt-4 inline-block hover:text-violet-300">← Back to Dashboard</Link>
        </div>
      </AppShell>
    );
  }

  const isReady    = project.status === "READY" || project.status === "PUBLISHED";
  const isBuilding = project.status === "BUILDING" || project.status === "PENDING";
  const isFailed   = project.status === "FAILED";
  const phase      = isReady ? "complete" : isFailed ? "error" : "running";
  const currentStage = project.currentStage ?? 0;
  const progress     = Math.round((currentStage / 7) * 100);

  const g = (project.genre ?? "").toLowerCase();
  const hasLevels = ["platformer", "top-down", "topdown", "sokoban", "puzzle", "arcade"].some(k => g.includes(k));

  // Icon-only tool rail — maps to key tab groups
  const TOOL_ITEMS: { tab: typeof rightTab; Icon: React.ElementType }[] = [
    { tab: "assets",    Icon: ImageIcon  },
    { tab: "pacing",    Icon: Zap        },
    { tab: "splash",    Icon: Monitor    },
    { tab: "store",     Icon: Smartphone },
    { tab: "support",   Icon: Settings   },
  ];

  const NAV_ITEMS: { tab: typeof rightTab; icon: string; label: string }[] = [
    { tab: "assets",       icon: "🎨", label: "Art"          },
    ...(hasLevels ? [{ tab: "levels" as typeof rightTab, icon: "🗺", label: "Levels" }] : []),
    { tab: "pacing",       icon: "⚡", label: "Pacing"       },
    { tab: "splash",       icon: "🎬", label: "Splash"       },
    { tab: "scoring",      icon: "⭐", label: "Scoring"      },
    { tab: "store",        icon: "📸", label: "Store"        },
    { tab: "platforms",    icon: "📱", label: "Platforms"    },
    { tab: "leaderboard",  icon: "🏆", label: "Leaderboard"  },
    { tab: "health",       icon: "❤️",  label: "Health"      },
    { tab: "experiments",  icon: "🧪", label: "A/B Tests"    },
    { tab: "liveops",      icon: "📅", label: "Live Ops"     },
    { tab: "achievements", icon: "🏅", label: "Achievements" },
    { tab: "support",      icon: "🎫", label: "Support"      },
    { tab: "retire",       icon: "🏚", label: "Retire"       },
  ];

  return (
    <AppShell>
      <div className="flex-1 min-h-0 grid overflow-hidden" style={{ gridTemplateColumns: "84px 280px 1fr 330px" }}>

        {/* ── Col 1: Tool rail ────────────────────────────────────── */}
        <aside className="flex flex-col items-center justify-between p-4 overflow-hidden"
          style={{ background: "#0c0e12", borderRight: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 rounded-2xl"
              style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)" }}>
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col gap-2 pt-2">
              {TOOL_ITEMS.map(({ tab, Icon }) => {
                const active = rightTab === tab;
                return (
                  <button key={tab} onClick={() => setRightTab(tab)}
                    className="flex items-center justify-center w-11 h-11 rounded-2xl transition-all"
                    style={active
                      ? { border: "1px solid rgba(59,130,246,0.4)", background: "rgba(59,130,246,0.14)", color: "white" }
                      : { border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.03)", color: "#94a3b8" }}>
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>
          <button className="flex items-center justify-center w-11 h-11 rounded-2xl"
            style={{ border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.03)", color: "#64748b" }}>
            <Monitor className="w-4 h-4" />
          </button>
        </aside>

        {/* ── Col 2: Project panel ─────────────────────────────────── */}
        <aside className="flex flex-col overflow-y-auto p-5"
          style={{ background: "#121419", borderRight: "1px solid rgba(255,255,255,0.06)" }}>

          {/* Forge brand block */}
          <div className="flex items-center gap-3 mb-7">
            <div className="flex items-center justify-center w-11 h-11 rounded-2xl text-white flex-shrink-0"
              style={{ background: "linear-gradient(135deg,rgba(59,130,246,0.9),rgba(20,184,166,0.9))", boxShadow: "0 4px 20px rgba(59,130,246,0.18)" }}>
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Forge Studio</div>
              <div className="text-xs uppercase tracking-[0.2em]" style={{ color: "#64748b" }}>Creative workspace</div>
            </div>
          </div>

          {/* Project info */}
          <div className="mb-7">
            <div className="text-[11px] uppercase tracking-[0.22em] mb-2" style={{ color: "#64748b" }}>Project</div>
            {editingTitle ? (
              <input autoFocus value={titleDraft} onChange={e => setTitleDraft(e.target.value)}
                onBlur={async () => { setEditingTitle(false); if (titleDraft.trim() && titleDraft !== project.title) await api.updateProject(project.id, { title: titleDraft.trim() }); }}
                onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditingTitle(false); }}
                className="mt-1 w-full bg-transparent border-b text-2xl font-semibold tracking-tight text-white outline-none pb-0.5"
                style={{ borderColor: "#3b82f6" }} />
            ) : (
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => { setTitleDraft(project.title || ""); setEditingTitle(true); }}>
                {project.title || project.description.slice(0, 30)}
              </h1>
            )}
            {editingDesc ? (
              <textarea autoFocus rows={3} value={descDraft} onChange={e => setDescDraft(e.target.value)}
                onBlur={async () => { setEditingDesc(false); if (descDraft.trim() && descDraft !== project.description) await api.updateProject(project.id, { description: descDraft.trim() }); }}
                onKeyDown={e => { if (e.key === "Escape") setEditingDesc(false); }}
                className="mt-1 w-full bg-transparent border rounded px-1.5 py-1 text-sm outline-none resize-none leading-6"
                style={{ border: "1px solid rgba(255,255,255,0.08)", color: "#94a3b8" }} />
            ) : (
              <p className="mt-1 text-sm leading-6 cursor-pointer hover:opacity-80 transition-opacity"
                style={{ color: "#94a3b8" }} onClick={() => { setDescDraft(project.description); setEditingDesc(true); }}>
                {project.description}
              </p>
            )}
            {project.genre && (
              <span className="mt-2 inline-block text-[11px] px-2.5 py-0.5 rounded-full font-semibold capitalize"
                style={{ border: "1px solid rgba(59,130,246,0.3)", background: "rgba(59,130,246,0.12)", color: "#93c5fd" }}>
                {project.genre}
              </span>
            )}
          </div>

          {/* Nav */}
          <nav className="flex flex-col gap-1.5 mb-7">
            {NAV_ITEMS.map(({ tab, icon, label }) => {
              const active = rightTab === tab;
              return (
                <button key={tab} onClick={() => setRightTab(tab)}
                  className="flex items-center gap-3 w-full rounded-2xl border px-3 py-2.5 text-sm font-medium text-left transition-all"
                  style={active
                    ? { border: "1px solid rgba(59,130,246,0.3)", background: "rgba(59,130,246,0.12)", color: "white" }
                    : { border: "1px solid transparent", color: "#94a3b8" }}>
                  <span className="text-base leading-none w-4 text-center">{icon}</span>
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Build readiness card */}
          <div className="rounded-[26px] p-4 mb-4" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
            <div className="text-sm font-semibold text-white mb-0.5">Build readiness</div>
            <div className="text-xs mb-4" style={{ color: "#64748b" }}>Professional, compact, and easy to scan.</div>
            <div className="mb-3">
              <div className="flex justify-between text-[11px] mb-1" style={{ color: "#64748b" }}>
                <span>{isReady ? "All done" : STAGE_NAMES[currentStage - 1] ?? "Starting…"}</span>
                <span>{isReady ? 100 : progress}%</span>
              </div>
              <div className="h-1 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${isReady ? 100 : progress}%`, background: "#3b82f6" }} />
              </div>
            </div>
            {[
              { label: "Art direction",  value: "Approved" },
              { label: "Asset pass",     value: `${Math.max(0, currentStage - 1) * 4} linked` },
              { label: "Preview status", value: isReady ? "Stable" : isBuilding ? "Building…" : isFailed ? "Failed" : "Pending" },
              { label: "Publish target", value: ((project as any).targetPlatforms?.[0] ?? "Private") as string },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between rounded-2xl px-3 py-2.5 mt-2"
                style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#111318" }}>
                <span className="text-sm" style={{ color: "#94a3b8" }}>{label}</span>
                <span className="text-sm font-medium text-white">{value}</span>
              </div>
            ))}
          </div>

          {/* Accent use card */}
          <div className="rounded-[26px] p-4" style={{ border: "1px solid rgba(20,184,166,0.2)", background: "rgba(20,184,166,0.1)" }}>
            <div className="text-[11px] uppercase tracking-[0.22em] mb-2" style={{ color: "#99f6e4" }}>Accent use</div>
            <div className="text-lg font-semibold tracking-tight text-white mb-2">Blue for action.<br />Teal for polish.</div>
            <p className="text-sm leading-6" style={{ color: "#cbd5e1" }}>The color system stays restrained so the interface reads as premium and professional, not playful or loud.</p>
          </div>
        </aside>

        {/* ── Col 3: Main workspace ────────────────────────────────── */}
        <main className="overflow-y-auto p-6" style={{ background: "#14171c" }}>
          <div className="max-w-[1180px] mx-auto">

            {/* Workspace header */}
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {project.genre && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize"
                      style={{ border: "1px solid rgba(59,130,246,0.2)", background: "rgba(59,130,246,0.12)", color: "#93c5fd" }}>
                      {project.genre}
                    </span>
                  )}
                  {((project as any).targetPlatforms ?? ["web"]).map((p: string) => (
                    <span key={p} className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize"
                      style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", color: "#cbd5e1" }}>{p}</span>
                  ))}
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                    style={{
                      border:      isReady ? "1px solid rgba(20,184,166,0.3)"  : isBuilding ? "1px solid rgba(59,130,246,0.3)"  : "1px solid rgba(239,68,68,0.3)",
                      background:  isReady ? "rgba(20,184,166,0.12)"           : isBuilding ? "rgba(59,130,246,0.12)"           : "rgba(239,68,68,0.12)",
                      color:       isReady ? "#99f6e4"                         : isBuilding ? "#93c5fd"                         : "#f87171",
                    }}>
                    {isReady ? "Stable" : isBuilding ? "Building…" : "Build failed"}
                  </span>
                </div>
                <h2 className="text-4xl font-semibold tracking-tight text-white mb-2">Designer workspace</h2>
                <p className="text-base leading-7" style={{ color: "#94a3b8" }}>
                  {project.title ? `${project.title} — ` : ""}{project.description}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button onClick={() => navigator.clipboard.writeText(api.playUrl(project.id))}
                  className="flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-medium transition-all hover:bg-white/[0.04]"
                  style={{ border: "1px solid rgba(255,255,255,0.10)", color: "#e2e8f0" }}>
                  <Share2 className="w-4 h-4" /> Share preview
                </button>
                <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white transition-colors"
                  style={{ background: isReady ? "#3b82f6" : "rgba(255,255,255,0.05)", opacity: isReady ? 1 : 0.5, pointerEvents: isReady ? "auto" : "none" }}>
                  <Play className="w-4 h-4" /> Launch preview
                </a>
              </div>
            </div>

            {/* Metric cards */}
            <div className="grid gap-4 grid-cols-3 mb-6">
              {[
                { label: "Stages complete", value: isReady ? "7 / 7" : `${Math.max(0, currentStage - 1)} / 7`, note: isReady ? "All pipeline stages done" : `Running: ${STAGE_NAMES[currentStage - 1] ?? "Starting…"}`,           dot: isReady ? "#4ade80" : "#3b82f6" },
                { label: "Build progress",  value: (isReady ? "100" : progress) + "%",                          note: isReady ? "Strong visual system with room to refine" : isBuilding ? "Compiling assets…" : "Awaiting build",  dot: isReady ? "#14b8a6" : isBuilding ? "#3b82f6" : "#64748b" },
                { label: "Release state",   value: isReady ? "Stable" : isFailed ? "Failed" : "Pending",        note: isReady ? "Ready for internal review and handoff"    : isFailed ? "Fix required before publish" : "Complete build to continue", dot: isReady ? "#94a3b8" : isFailed ? "#f87171" : "#64748b" },
              ].map(({ label, value, note, dot }) => (
                <div key={label} className="rounded-[26px] p-5" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.22em]" style={{ color: "#64748b" }}>{label}</div>
                      <div className="mt-3 text-3xl font-semibold tracking-tight text-white">{value}</div>
                      <div className="mt-1 text-sm" style={{ color: "#94a3b8" }}>{note}</div>
                    </div>
                    <div className="w-3 h-3 rounded-full flex-shrink-0 mt-1" style={{ background: dot }} />
                  </div>
                </div>
              ))}
            </div>

            {isFailed && (
              <div className="rounded-2xl px-4 py-3 mb-5 text-sm flex items-center gap-2"
                style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", color: "#f87171" }}>
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                Build failed{currentStage > 0 ? ` at stage ${currentStage} (${STAGE_NAMES[currentStage - 1] ?? "Unknown"})` : ""} — use Retry Build in the inspector.
              </div>
            )}

            {/* Preview canvas + Creative notes */}
            {isReady && (
              <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr] mb-6">
                <div className="rounded-[30px] overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
                  <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
                    <div>
                      <div className="text-xl font-semibold text-white">Preview canvas</div>
                      <div className="text-sm mt-0.5" style={{ color: "#64748b" }}>Large, central, and visually quiet so the work stands out.</div>
                    </div>
                  </div>
                  <div className="p-5">
                    <div className="overflow-hidden rounded-[24px]" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#0f1115" }}>
                      <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ background: "rgba(239,68,68,0.8)" }} />
                          <div className="w-2.5 h-2.5 rounded-full" style={{ background: "rgba(245,158,11,0.8)" }} />
                          <div className="w-2.5 h-2.5 rounded-full" style={{ background: "rgba(16,185,129,0.8)" }} />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs px-2.5 py-0.5 rounded-full" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", color: "#94a3b8" }}>480 × 800</span>
                          <span className="text-xs px-2.5 py-0.5 rounded-full" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", color: "#94a3b8" }}>Live preview</span>
                        </div>
                      </div>
                      <GamePreview projectId={project.id} />
                    </div>
                  </div>
                </div>
                <div className="rounded-[30px] p-5" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
                  <div className="text-xl font-semibold text-white mb-1">Creative notes</div>
                  <div className="text-sm mb-4" style={{ color: "#64748b" }}>A professional look with design-led details.</div>
                  <div className="flex flex-col gap-3">
                    {[
                      { title: "Material hierarchy",    body: "Use three dark surface levels so the interface feels layered and polished without relying on too much decoration." },
                      { title: "Controlled accents",    body: "Blue drives primary actions and focus. Teal highlights polish, premium touches, and secondary emphasis." },
                      { title: "Creative-tool posture", body: "The interface should feel like software for designers, not a general admin dashboard or a casual game site." },
                    ].map(({ title, body }) => (
                      <div key={title} className="rounded-[22px] p-4" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#14171c" }}>
                        <div className="text-sm font-medium text-white mb-2">{title}</div>
                        <p className="text-sm leading-6" style={{ color: "#94a3b8" }}>{body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Active panel */}
            <div className="rounded-[30px] overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
              <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "rgba(255,255,255,0.06)", background: "#1c1f25" }}>
                <div>
                  <div className="text-xl font-semibold text-white">{NAV_ITEMS.find(n => n.tab === rightTab)?.icon} {NAV_ITEMS.find(n => n.tab === rightTab)?.label}</div>
                  <div className="text-sm mt-0.5" style={{ color: "#64748b" }}>
                    {rightTab === "assets" ? "Organized like a creative app, not a long upload form." : rightTab === "pacing" ? "Control difficulty curves and session length." : rightTab === "splash" ? "Design your brand splash screen and onboarding." : rightTab === "scoring" ? "Configure point systems and combo multipliers." : rightTab === "store" ? "App-store screenshots and metadata." : rightTab === "platforms" ? "Target platforms and size budgets." : "Configure this section of your project."}
                  </div>
                </div>
                {isBuilding && <div className="flex items-center gap-1.5 text-sm" style={{ color: "#3b82f6" }}><Loader2 className="w-4 h-4 animate-spin" /> Building…</div>}
              </div>
              <div className="p-5">
                {rightTab === "assets"       && <AssetsManager projectId={project.id} genre={project.genre} />}
                {rightTab === "levels"       && <LevelsPanel projectId={project.id} />}
                {rightTab === "pacing"       && <PacingDesigner projectId={project.id} />}
                {rightTab === "platforms"    && <div className="space-y-4"><PlatformPreparation platforms={(project as any).targetPlatforms ?? ["web"]} projectId={project.id} /><SizeBudgetCard projectId={project.id} /></div>}
                {rightTab === "splash"       && <SplashEditor projectId={project.id} gameTitle={project.title} />}
                {rightTab === "scoring"      && <ScoringDesigner projectId={project.id} />}
                {rightTab === "store"        && <StoreAssets projectId={project.id} />}
                {rightTab === "leaderboard"  && <LeaderboardPanel projectId={project.id} />}
                {rightTab === "health"       && <ErrorRateWidget projectId={project.id} />}
                {rightTab === "experiments"  && <ExperimentResults projectId={project.id} />}
                {rightTab === "liveops"      && <EventCalendar projectId={project.id} />}
                {rightTab === "achievements" && <AchievementsConfig projectId={project.id} />}
                {rightTab === "support"      && <SupportInbox projectId={project.id} />}
                {rightTab === "retire"       && <RetirementFlow projectId={project.id} status={project.status} onUpdate={() => window.location.reload()} />}
                {diffVersions && <VersionDiff projectId={project.id} fromVersion={diffVersions.from} toVersion={diffVersions.to} onClose={() => setDiffVersions(null)} />}
              </div>
            </div>
          </div>
        </main>

        {/* ── Col 4: Inspector ─────────────────────────────────────── */}
        <aside className="overflow-y-auto p-5" style={{ background: "#121419", borderLeft: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="text-[11px] uppercase tracking-[0.22em] mb-1" style={{ color: "#64748b" }}>Inspector</div>
          <h3 className="text-xl font-semibold tracking-tight text-white mb-1">Properties</h3>
          <p className="text-sm leading-6 mb-6" style={{ color: "#94a3b8" }}>A right-side panel for contextual controls keeps the main workspace clean and focused.</p>

          {/* Pipeline */}
          <div className="rounded-[24px] p-4 mb-4" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
            <div className="text-sm font-medium text-white mb-3">Pipeline</div>
            <div className="flex flex-col gap-2">
              {STAGE_NAMES.map((name, i) => (
                <div key={i} className="flex items-center gap-2">
                  <StageIcon stageIdx={i} current={isReady ? 8 : currentStage} />
                  <span className="text-[11px]" style={{ color: (isReady || i + 1 < currentStage) ? "#4ade80" : i + 1 === currentStage ? "#3b82f6" : "#64748b", fontWeight: i + 1 === currentStage && !isReady ? 600 : 400 }}>{name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="rounded-[24px] p-4 mb-4" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
            <div className="text-sm font-medium text-white mb-3">Actions</div>
            <div className="flex flex-col gap-2">
              {isReady && <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-2xl text-sm font-semibold text-white" style={{ background: "#3b82f6" }}><Gamepad2 className="w-4 h-4" /> Play Game</a>}
              {isReady && hasLevels && <Link to={`/studio/${project.id}/levels`} className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-2xl text-sm" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", color: "#94a3b8" }}><Wand2 className="w-3.5 h-3.5" /> Level Editor</Link>}
              <button onClick={handleRebuild} disabled={rebuilding || isBuilding} className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-2xl text-sm transition-colors disabled:opacity-50"
                style={{ background: (isFailed && !isReady) ? "#3b82f6" : "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", color: (isFailed && !isReady) ? "white" : "#94a3b8" }}>
                {rebuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {isBuilding ? "Building…" : isFailed ? "Retry Build" : "Rebuild"}
              </button>
            </div>
          </div>

          {/* Style tokens */}
          <div className="rounded-[24px] p-4 mb-4" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#17191d" }}>
            <div className="text-sm font-medium text-white mb-3">Style tokens</div>
            {[
              { label: "Primary accent",  value: "Blue",     color: "#93c5fd" },
              { label: "Secondary accent",value: "Teal",     color: "#99f6e4" },
              { label: "Surface mode",    value: "Graphite", color: "white"   },
            ].map(({ label, value, color }, i) => (
              <div key={label} className="flex items-center justify-between rounded-2xl px-3 py-2.5" style={{ border: "1px solid rgba(255,255,255,0.08)", background: "#101216", marginTop: i > 0 ? 8 : 0 }}>
                <span className="text-sm" style={{ color: "#94a3b8" }}>{label}</span>
                <span className="text-sm font-medium" style={{ color }}>{value}</span>
              </div>
            ))}
          </div>

          {/* Professional direction */}
          <div className="rounded-[24px] p-4 mb-4" style={{ border: "1px solid rgba(59,130,246,0.2)", background: "rgba(59,130,246,0.10)" }}>
            <div className="text-sm font-medium text-white mb-2">Professional direction</div>
            <p className="text-sm leading-6" style={{ color: "#cbd5e1" }}>Keep the layout disciplined, let typography and spacing do most of the work, and reserve stronger color for key focus points.</p>
          </div>

          <SlugEditor projectId={project.id} currentSlug={(project as any).slug} />
          <PublishContentButton projectId={project.id} />
        </aside>

      </div>
    </AppShell>
  );



        {/* ── Col 2 project panel old content starts here ── */}
          <div className="px-4 pt-5 pb-4" style={{ borderBottom: "1px solid var(--forge-border)" }}>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
              style={{ color: "var(--forge-text-3)" }}>Project</p>
            {editingTitle ? (
              <input autoFocus value={titleDraft}
                onChange={e => setTitleDraft(e.target.value)}
                onBlur={async () => { setEditingTitle(false); if (titleDraft.trim() && titleDraft !== project.title) await api.updateProject(project.id, { title: titleDraft.trim() }); }}
                onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditingTitle(false); }}
                className="bg-transparent border-b w-full text-sm font-semibold outline-none pb-0.5"
                style={{ color: "var(--forge-text-1)", borderColor: "var(--forge-violet)" }} />
            ) : (
              <button onClick={() => { setTitleDraft(project.title || project.description.slice(0, 50)); setEditingTitle(true); }}
                className="text-left w-full text-sm font-semibold leading-snug hover:opacity-80 transition-opacity"
                style={{ color: "var(--forge-text-1)" }}>
                {project.title || project.description.slice(0, 50)}
              </button>
            )}
            {editingDesc ? (
              <textarea autoFocus rows={3} value={descDraft}
                onChange={e => setDescDraft(e.target.value)}
                onBlur={async () => { setEditingDesc(false); if (descDraft.trim() && descDraft !== project.description) await api.updateProject(project.id, { description: descDraft.trim() }); }}
                onKeyDown={e => { if (e.key === "Escape") setEditingDesc(false); }}
                className="mt-1.5 bg-transparent border rounded px-1.5 py-1 w-full text-[11px] outline-none resize-none"
                style={{ color: "var(--forge-text-2)", borderColor: "var(--forge-border-mid)" }} />
            ) : (
              <button onClick={() => { setDescDraft(project.description); setEditingDesc(true); }}
                className="mt-1.5 text-left w-full text-[11px] line-clamp-3 hover:opacity-80 transition-opacity"
                style={{ color: "var(--forge-text-2)" }}>
                {project.description}
              </button>
            )}
            {project.genre && (
              <span className="mt-2.5 inline-block text-[10px] px-2 py-0.5 rounded-full font-semibold capitalize"
                style={{ background: "var(--forge-violet-glow)", color: "var(--forge-text-1)" }}>
                {project.genre}
              </span>
            )}
          </div>

          {/* Nav */}
          <nav className="flex-1 px-2 py-3 flex flex-col gap-0.5">
            {NAV_ITEMS.map(({ tab, icon, label }) => {
              const active = rightTab === tab;
              return (
                <button key={tab} onClick={() => setRightTab(tab)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-left transition-all ${active ? "font-medium" : "opacity-60 hover:opacity-100 hover:bg-white/[0.04]"}`}
                  style={active ? { background: "var(--forge-violet-glow)", color: "var(--forge-text-1)" } : { color: "var(--forge-text-2)" }}>
                  <span className="w-4 text-center leading-none text-sm">{icon}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Build readiness card */}
          <div className="m-3 rounded-xl p-3" style={{ background: "var(--forge-bg)", border: "1px solid var(--forge-border)" }}>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-2.5"
              style={{ color: "var(--forge-text-3)" }}>Build readiness</p>
            <div className="mb-2.5">
              <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--forge-text-3)" }}>
                <span>{isReady ? "All stages done" : STAGE_NAMES[currentStage - 1] ?? "Starting…"}</span>
                <span>{isReady ? "100" : progress}%</span>
              </div>
              <div className="h-1 rounded-full overflow-hidden" style={{ background: "var(--forge-border-strong)" }}>
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: isReady ? "100%" : `${progress}%`, background: "var(--forge-violet)" }} />
              </div>
            </div>
            {[
              { label: "Art direction",  value: "Approved",                                                                  ok: true     },
              { label: "Preview",        value: isReady ? "Stable" : isBuilding ? "Building…" : "Failed",                   ok: isReady  },
              { label: "Publish target", value: ((project as any).targetPlatforms?.[0] ?? "web") as string,                 ok: true     },
            ].map(({ label, value, ok }) => (
              <div key={label} className="flex items-center justify-between mt-1">
                <span className="text-[11px]" style={{ color: "var(--forge-text-3)" }}>{label}</span>
                <span className="text-[11px] font-medium" style={{ color: ok ? "var(--forge-text-2)" : "#fbbf24" }}>{value}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* ── Main content ─────────────────────────────────────────── */}
        <main className="flex-1 min-w-0 overflow-y-auto px-6 py-6" style={{ background: "var(--forge-bg)" }}>

          {/* Workspace header */}
          <div className="mb-6">
            {/* Tag pills */}
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              {project.genre && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border capitalize"
                  style={{ borderColor: "var(--forge-border-mid)", color: "var(--forge-text-2)", background: "var(--forge-surface)" }}>
                  {project.genre}
                </span>
              )}
              {((project as any).targetPlatforms ?? ["web"]).map((p: string) => (
                <span key={p} className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border capitalize"
                  style={{ borderColor: "var(--forge-border-mid)", color: "var(--forge-text-2)", background: "var(--forge-surface)" }}>
                  {p}
                </span>
              ))}
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
                style={{
                  borderColor: isReady ? "rgba(74,222,128,0.3)" : isBuilding ? "rgba(59,130,246,0.3)" : "rgba(239,68,68,0.3)",
                  color:       isReady ? "#4ade80"              : isBuilding ? "#93c5fd"               : "#f87171",
                  background:  isReady ? "rgba(74,222,128,0.08)": isBuilding ? "rgba(59,130,246,0.08)" : "rgba(239,68,68,0.08)",
                }}>
                {isReady ? "Stable" : isBuilding ? "Building…" : "Build failed"}
              </span>
            </div>

            {/* Title + subtitle */}
            <h1 className="text-2xl font-bold tracking-tight mb-1" style={{ color: "var(--forge-text-1)" }}>
              Designer workspace
            </h1>
            <p className="text-sm mb-4 max-w-xl" style={{ color: "var(--forge-text-2)" }}>
              {project.title ? `${project.title} — ` : ""}{project.description}
            </p>

            {/* Action buttons */}
            <div className="flex items-center gap-3 mb-6">
              <button
                onClick={() => { navigator.clipboard.writeText(api.playUrl(project.id)); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors hover:bg-white/[0.04]"
                style={{ borderColor: "var(--forge-border-mid)", color: "var(--forge-text-2)" }}>
                <Share2 className="w-3.5 h-3.5" /> Share preview
              </button>
              <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors"
                style={{ background: isReady ? "var(--forge-violet)" : "var(--forge-surface-2)", opacity: isReady ? 1 : 0.5, pointerEvents: isReady ? "auto" : "none" }}>
                <Play className="w-3.5 h-3.5" /> Launch preview
              </a>
            </div>

            {/* Metric cards */}
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  label: "STAGES COMPLETE",
                  value: isReady ? "7 / 7" : `${Math.max(0, currentStage - 1)} / 7`,
                  sub:   isReady ? "All pipeline stages done" : `Current: ${STAGE_NAMES[currentStage - 1] ?? "Starting…"}`,
                  dot:   isReady ? "#4ade80" : "var(--forge-violet)",
                },
                {
                  label: "BUILD PROGRESS",
                  value: (isReady ? "100" : progress) + "%",
                  sub:   isReady ? "Strong visual system with room to refine" : isBuilding ? "Compiling…" : "Awaiting build",
                  dot:   isReady ? "#4ade80" : isBuilding ? "var(--forge-violet)" : "#6b7280",
                },
                {
                  label: "RELEASE STATE",
                  value: isReady ? "Stable" : isFailed ? "Failed" : "Pending",
                  sub:   isReady ? "Ready for internal review and handoff" : isFailed ? "Fix required before publish" : "Complete build to continue",
                  dot:   isReady ? "#4ade80" : isFailed ? "#f87171" : "#6b7280",
                },
              ].map(({ label, value, sub, dot }) => (
                <div key={label} className="rounded-xl px-4 py-3.5" style={{ background: "var(--forge-surface)", border: "1px solid var(--forge-border)" }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: "var(--forge-text-3)" }}>{label}</span>
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: dot }} />
                  </div>
                  <p className="text-xl font-bold mb-0.5" style={{ color: "var(--forge-text-1)" }}>{value}</p>
                  <p className="text-[11px] leading-snug" style={{ color: "var(--forge-text-3)" }}>{sub}</p>
                </div>
              ))}
            </div>
          </div>

          {isFailed && (
            <div className="rounded-xl px-4 py-3 mb-5 text-sm flex items-center gap-2"
              style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", color: "#f87171" }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              Build failed{currentStage > 0 ? ` at stage ${currentStage} (${STAGE_NAMES[currentStage - 1] ?? "Unknown"})` : ""} — use Retry Build in the inspector.
            </div>
          )}
          {isReady && <div className="mb-5"><GamePreview projectId={project.id} /></div>}

          {/* Active panel */}
          <div className="rounded-2xl overflow-hidden" style={{ background: "var(--forge-surface)", border: "1px solid var(--forge-border)" }}>
            {/* Panel header bar */}
            <div className="flex items-center justify-between px-5 py-3"
              style={{ borderBottom: "1px solid var(--forge-border)", background: "var(--forge-surface-2)" }}>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest mb-0.5" style={{ color: "var(--forge-text-3)" }}>
                  {NAV_ITEMS.find(n => n.tab === rightTab)?.icon} {NAV_ITEMS.find(n => n.tab === rightTab)?.label}
                </p>
              </div>
              {isBuilding && (
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--forge-violet)" }}>
                  <Loader2 className="w-3 h-3 animate-spin" /> Building…
                </div>
              )}
            </div>
            <div className="p-5">
            {rightTab === "assets"      && <AssetsManager projectId={project.id} genre={project.genre} />}
            {rightTab === "levels"      && <LevelsPanel projectId={project.id} />}
            {rightTab === "pacing"      && <PacingDesigner projectId={project.id} />}
            {rightTab === "platforms"   && <div className="space-y-4"><PlatformPreparation platforms={(project as any).targetPlatforms ?? ["web"]} projectId={project.id} /><SizeBudgetCard projectId={project.id} /></div>}
            {rightTab === "splash"      && <SplashEditor projectId={project.id} gameTitle={project.title} />}
            {rightTab === "scoring"     && <ScoringDesigner projectId={project.id} />}
            {rightTab === "store"       && <StoreAssets projectId={project.id} />}
            {rightTab === "leaderboard" && <LeaderboardPanel    projectId={project.id} />}
            {rightTab === "health"      && <ErrorRateWidget     projectId={project.id} />}
            {rightTab === "experiments" && <ExperimentResults   projectId={project.id} />}
            {rightTab === "liveops"     && <EventCalendar        projectId={project.id} />}
            {rightTab === "achievements"&& <AchievementsConfig   projectId={project.id} />}
            {rightTab === "support"     && <SupportInbox         projectId={project.id} />}
            {rightTab === "retire"      && <RetirementFlow projectId={project.id} status={project.status} onUpdate={() => window.location.reload()} />}
            {diffVersions && <VersionDiff projectId={project.id} fromVersion={diffVersions.from} toVersion={diffVersions.to} onClose={() => setDiffVersions(null)} />}
            </div>{/* /p-5 */}
          </div>
        </main>

        {/* ── Right inspector ───────────────────────────────────────── */}
        <aside className="w-56 flex-shrink-0 overflow-y-auto px-4 py-5"
          style={{ background: "var(--forge-surface)", borderLeft: "1px solid var(--forge-border)" }}>
          <p className="text-[10px] font-semibold uppercase tracking-widest mb-4"
            style={{ color: "var(--forge-text-3)" }}>Inspector</p>

          {/* Pipeline stages */}
          <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
            style={{ color: "var(--forge-text-3)" }}>Pipeline</p>
          <div className="flex flex-col gap-2 mb-5">
            {STAGE_NAMES.map((name, i) => (
              <div key={i} className="flex items-center gap-2">
                <StageIcon stageIdx={i} current={isReady ? 8 : currentStage} />
                <span className="text-[11px] transition-colors" style={{
                  color: (isReady || i + 1 < currentStage) ? "#4ade80"
                       : i + 1 === currentStage ? "var(--forge-violet)"
                       : "var(--forge-text-3)",
                  fontWeight: i + 1 === currentStage && !isReady ? 600 : 400,
                }}>{name}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
            style={{ color: "var(--forge-text-3)" }}>Actions</p>
          <div className="flex flex-col gap-2">
            {isReady && (
              <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl text-sm font-semibold text-white transition-colors"
                style={{ background: "var(--forge-violet)" }}>
                <Gamepad2 className="w-4 h-4" /> Play Game
              </a>
            )}
            {isReady && hasLevels && (
              <Link to={`/studio/${project.id}/levels`}
                className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl text-[13px] transition-colors"
                style={{ background: "var(--forge-surface-2)", color: "var(--forge-text-2)" }}>
                <Wand2 className="w-3.5 h-3.5" /> Level Editor
              </Link>
            )}
            <button onClick={handleRebuild} disabled={rebuilding || isBuilding}
              className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl text-[13px] transition-colors disabled:opacity-50"
              style={{
                background: (isFailed && !isReady) ? "var(--forge-violet)" : "var(--forge-surface-2)",
                color:      (isFailed && !isReady) ? "#fff" : "var(--forge-text-2)",
              }}>
              {rebuilding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {isBuilding ? "Building…" : isFailed ? "Retry Build" : "Rebuild"}
            </button>
          </div>

          {/* Style tokens */}
          <div className="mt-5 mb-4">
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
              style={{ color: "var(--forge-text-3)" }}>Style tokens</p>
            <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--forge-border)" }}>
              {[
                { label: "Primary accent",   value: "Blue",     swatch: "#3b82f6" },
                { label: "Secondary accent",  value: "Teal",     swatch: "#14b8a6" },
                { label: "Surface mode",      value: "Graphite", swatch: "#1c1c20" },
              ].map(({ label, value, swatch }, i, arr) => (
                <div key={label} className="flex items-center justify-between px-3 py-2"
                  style={{ borderBottom: i < arr.length - 1 ? "1px solid var(--forge-border)" : "none", background: "var(--forge-bg)" }}>
                  <span className="text-[11px]" style={{ color: "var(--forge-text-3)" }}>{label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: swatch }} />
                    <span className="text-[11px] font-semibold" style={{ color: "var(--forge-text-1)" }}>{value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Selected panel context */}
          <div className="rounded-xl p-3" style={{ background: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.20)" }}>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-1" style={{ color: "#93c5fd" }}>Active panel</p>
            <p className="text-xs font-semibold capitalize mb-0.5" style={{ color: "var(--forge-text-1)" }}>
              {NAV_ITEMS.find(n => n.tab === rightTab)?.label ?? rightTab}
            </p>
            <p className="text-[11px] leading-snug" style={{ color: "var(--forge-text-3)" }}>
              {rightTab === "assets"      ? "Upload art, manage sprite sheets and audio." :
               rightTab === "pacing"     ? "Control difficulty curves and session length." :
               rightTab === "splash"     ? "Design your brand splash screen and onboarding." :
               rightTab === "scoring"    ? "Configure point systems and combo multipliers." :
               rightTab === "store"      ? "Set up app-store screenshots and metadata." :
               rightTab === "platforms"  ? "Target platforms and size budgets." :
               rightTab === "leaderboard"? "Global and friend leaderboard settings." :
               rightTab === "health"     ? "Error rates, session health and crash tracking." :
               rightTab === "experiments"? "A/B test variants and conversion metrics." :
               rightTab === "liveops"    ? "Seasonal events, daily challenges, calendars." :
               rightTab === "achievements"? "Badges, milestones and unlock conditions." :
               rightTab === "support"    ? "Player support inbox and ticket history." :
               rightTab === "retire"     ? "Archive or sunset this project." :
                                          "Configure this section of your project."}
            </p>
          </div>

          <SlugEditor projectId={project.id} currentSlug={(project as any).slug} />
          <PublishContentButton projectId={project.id} />
}

// ── Levels Panel ─────────────────────────────────────────────────────────────
function LevelsPanel({ projectId }: { projectId: string }) {
  const [levels, setLevels]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [drafts, setDrafts]   = useState<Record<string, { levelType: string; cinematicUrl: string }>>({});
  const [saving, setSaving]   = useState<string | null>(null);

  useEffect(() => {
    api.getLevels(projectId)
      .then(r => {
        const lvs = r.data ?? [];
        setLevels(lvs);
        // Initialise draft state from server values
        const init: Record<string, { levelType: string; cinematicUrl: string }> = {};
        for (const lv of lvs) init[lv.id] = { levelType: lv.levelType ?? "normal", cinematicUrl: lv.cinematicUrl ?? "" };
        setDrafts(init);
      })
      .catch(() => setLevels([]))
      .finally(() => setLoading(false));
  }, [projectId]);

  const toggleExpand = (id: string) => setExpanded(prev => prev === id ? null : id);
  const setDraft = (id: string, key: string, val: string) =>
    setDrafts(prev => ({ ...prev, [id]: { ...(prev[id] ?? {}), [key]: val } }));

  const saveConfig = async (id: string) => {
    const d = drafts[id];
    if (!d) return;
    setSaving(id);
    try {
      await api.saveLevelConfig(projectId, id, {
        levelType: d.levelType,
        cinematicUrl: d.cinematicUrl || null,
      });
      setLevels(prev => prev.map(lv => lv.id === id ? { ...lv, levelType: d.levelType, cinematicUrl: d.cinematicUrl || null } : lv));
    } finally { setSaving(null); }
  };

  const editorUrl = `/studio/${projectId}/levels`;

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-violet-950/40 border border-violet-800/50 rounded-xl px-4 py-3 flex items-start gap-3">
        <span className="text-2xl leading-none mt-0.5">🗺</span>
        <div>
          <p className="text-sm font-medium text-violet-200">Visual Level Editor</p>
          <p className="text-xs text-violet-400/70 mt-0.5">
            Paint tiles, place enemies, set spawn points — changes apply when you rebuild.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-gray-600" /></div>
      ) : levels.length === 0 ? (
        <div className="text-center py-8 text-gray-600 text-sm">
          No levels yet — the AI generates them during the build.<br/>
          <span className="text-gray-700">You can edit them after the build completes.</span>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
            {levels.length} Level{levels.length !== 1 ? "s" : ""}
          </h3>
          {levels.slice(0, 8).map((lv: any, i: number) => {
            const draft = drafts[lv.id] ?? { levelType: lv.levelType ?? "normal", cinematicUrl: lv.cinematicUrl ?? "" };
            const isBoss = draft.levelType === "boss";
            const hasCinematic = !!(lv.cinematicUrl);
            const isExpanded = expanded === lv.id;
            return (
              <div key={lv.id} className="rounded-lg bg-gray-900 overflow-hidden">
                {/* Row header */}
                <div className="flex items-center gap-3 px-3 py-2.5 group">
                  <span className="text-xs font-mono text-gray-600 w-5 text-center flex-shrink-0">{i + 1}</span>
                  <Link to={`${editorUrl}/${lv.id}`}
                    className="flex-1 text-sm text-gray-200 hover:text-violet-300 transition-colors truncate min-w-0">
                    {lv.name || `Level ${i + 1}`}
                  </Link>
                  {/* Badges */}
                  {isBoss && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-900/50 text-red-300 flex-shrink-0">💀 Boss</span>
                  )}
                  {hasCinematic && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-900/50 text-indigo-300 flex-shrink-0">🎬</span>
                  )}
                  <span className="text-xs text-gray-600 flex-shrink-0">{lv.width}×{lv.height}</span>
                  <button onClick={() => toggleExpand(lv.id)}
                    title={isExpanded ? "Collapse" : "Configure boss/cinematic"}
                    className="p-1 rounded text-gray-600 hover:text-violet-400 transition-colors flex-shrink-0">
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                  </button>
                </div>
                {/* Inline config panel */}
                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 border-t border-gray-800 flex flex-col gap-3">
                    {/* Level type toggle */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-gray-600 mb-1.5">Level type</p>
                      <div className="flex gap-2">
                        {(["normal", "boss"] as const).map(t => (
                          <button key={t} onClick={() => setDraft(lv.id, "levelType", t)}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-medium capitalize border transition-colors ${
                              draft.levelType === t
                                ? t === "boss" ? "border-red-500 bg-red-500/10 text-red-300" : "border-violet-500 bg-violet-500/10 text-violet-300"
                                : "border-gray-700 bg-gray-800 text-gray-500 hover:border-gray-600"
                            }`}>
                            {t === "boss" ? "💀 Boss" : "⚔️ Normal"}
                          </button>
                        ))}
                      </div>
                      {draft.levelType === "boss" && (
                        <p className="text-[10px] text-gray-600 mt-1">
                          Boss levels skip the goal tile — the level ends when all boss entities are defeated.
                        </p>
                      )}
                    </div>
                    {/* Cinematic URL */}
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-gray-600 mb-1.5">Post-level cinematic URL</p>
                      <input type="url" placeholder="https://…/cutscene.mp4"
                        value={draft.cinematicUrl}
                        onChange={e => setDraft(lv.id, "cinematicUrl", e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 placeholder-gray-600 outline-none focus:border-violet-500 transition-colors"
                      />
                      <p className="text-[10px] text-gray-600 mt-1">
                        MP4 or WebM. Plays after this level is beaten, before the "Level Complete" screen.
                      </p>
                    </div>
                    <button onClick={() => saveConfig(lv.id)} disabled={saving === lv.id}
                      className="self-start flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors">
                      {saving === lv.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                      {saving === lv.id ? "Saving…" : "Save"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {levels.length > 8 && (
            <p className="text-xs text-gray-600 text-center">+{levels.length - 8} more</p>
          )}
        </div>
      )}

      <Link to={editorUrl}
        className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold rounded-xl text-sm transition-colors">
        Open Level Editor →
      </Link>
    </div>
  );
}

// ── Pacing Designer ───────────────────────────────────────────────────────────
const PACING_DEFAULTS: Record<string, object> = {
  runner:    { startSpeed: 280, maxSpeed: 700, speedIncrement: 6,   difficultyRamp: "medium" },
  platformer:{ gravity: 1600,  jumpForce: 700, walkSpeed: 220,     difficultyRamp: "medium" },
  "match-3": { startMoves: 40,  minMoves: 15,  movesDecayRate: 25,  difficultyRamp: "medium" },
  idle:      { costMultiplier: 1.15, prestigeThreshold: 1000000,   tickIntervalMs: 1000 },
  arcade:    { startSpeed: 200, maxSpeed: 600, spawnRateMs: 2000,   difficultyRamp: "medium" },
};

const RAMP_OPTIONS = ["gentle", "medium", "steep"] as const;

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-gray-400">{label}</span>
        <span className="font-mono text-violet-300">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-violet-500 cursor-pointer h-1.5 rounded-full bg-gray-700" />
      <div className="flex justify-between text-[10px] text-gray-700">
        <span>{min}{unit}</span><span>{max}{unit}</span>
      </div>
    </div>
  );
}

function PacingDesigner({ projectId }: { projectId: string }) {
  const [cfg, setCfg]       = useState<any>(null);
  const [genre, setGenre]   = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved,  setSaved]  = useState(false);

  useEffect(() => {
    api.getPacingConfig(projectId).then(r => {
      setGenre(r.data.genre ?? "runner");
      const defaults = PACING_DEFAULTS[r.data.genre ?? "runner"] ?? PACING_DEFAULTS.runner;
      setCfg({ ...defaults, ...(r.data.pacingConfig ?? {}) });
    }).catch(() => {});
  }, [projectId]);

  const set = (key: string, val: any) => setCfg((prev: any) => ({ ...prev, [key]: val }));

  const save = async () => {
    setSaving(true);
    try { await api.savePacingConfig(projectId, cfg); setSaved(true); setTimeout(() => setSaved(false), 2000); }
    finally { setSaving(false); }
  };

  if (!cfg) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-gray-600" /></div>;

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-amber-950/30 border border-amber-800/40 rounded-xl px-3 py-2.5 text-xs text-amber-300/80 flex items-start gap-2">
        <span>⚡</span>
        <span>These values are injected into your game on the <strong>next rebuild</strong>. Use Retry Build to apply.</span>
      </div>

      {/* Difficulty Ramp — shown for all genres except idle */}
      {genre !== "idle" && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-gray-400">Difficulty ramp</span>
          <div className="flex gap-2">
            {RAMP_OPTIONS.map(r => (
              <button key={r} onClick={() => set("difficultyRamp", r)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium capitalize border transition-colors ${cfg.difficultyRamp === r ? "border-violet-500 bg-violet-500/10 text-violet-300" : "border-gray-700 bg-gray-900 text-gray-500 hover:border-gray-600"}`}>
                {r === "gentle" ? "🌱 Gentle" : r === "medium" ? "⚡ Medium" : "🔥 Steep"}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-gray-600 mt-0.5">
            {cfg.difficultyRamp === "gentle" ? "Slower ramp — casual audience, young players." :
             cfg.difficultyRamp === "medium"  ? "Balanced ramp — suits most games." :
             "Fast ramp — for expert / hardcore audiences."}
          </p>
        </div>
      )}

      {/* Runner & Arcade */}
      {(genre === "runner" || genre === "arcade") && (<>
        <Slider label="Start speed (px/s)" value={cfg.startSpeed} min={100} max={400} step={10} unit="px/s" onChange={v => set("startSpeed", v)} />
        <Slider label="Max speed (px/s)" value={cfg.maxSpeed} min={300} max={1200} step={25} unit="px/s" onChange={v => set("maxSpeed", v)} />
        <Slider label="Speed increment (/s²)" value={cfg.speedIncrement} min={1} max={20} step={0.5} onChange={v => set("speedIncrement", v)} />
      </>)}

      {/* Platformer */}
      {genre === "platformer" && (<>
        <Slider label="Gravity (px/s²)" value={cfg.gravity} min={400} max={3000} step={50} unit="px/s²" onChange={v => set("gravity", v)} />
        <Slider label="Jump force (px/s)" value={cfg.jumpForce} min={300} max={1200} step={25} unit="px/s" onChange={v => set("jumpForce", v)} />
        <Slider label="Walk speed (px/s)" value={cfg.walkSpeed} min={80} max={500} step={10} unit="px/s" onChange={v => set("walkSpeed", v)} />
      </>)}

      {/* Match-3 */}
      {genre === "match-3" && (<>
        <Slider label="Starting moves (level 1)" value={cfg.startMoves} min={15} max={80} step={1} onChange={v => set("startMoves", v)} />
        <Slider label="Minimum moves (hardest)" value={cfg.minMoves} min={5} max={30} step={1} onChange={v => set("minMoves", v)} />
        <Slider label="Move reduction per level" value={cfg.movesDecayRate} min={0} max={50} step={1} onChange={v => set("movesDecayRate", v)} />
      </>)}

      {/* Idle */}
      {genre === "idle" && (<>
        <Slider label="Cost multiplier per purchase" value={cfg.costMultiplier} min={1.05} max={2.0} step={0.01} onChange={v => set("costMultiplier", v)} />
        <Slider label="Prestige threshold (M resources)" value={Math.round(cfg.prestigeThreshold / 1e6)} min={1} max={100} step={1} unit="M" onChange={v => set("prestigeThreshold", v * 1e6)} />
        <Slider label="Tick interval (ms)" value={cfg.tickIntervalMs} min={250} max={5000} step={250} unit="ms" onChange={v => set("tickIntervalMs", v)} />
      </>)}

      {/* Cinematic / cut-scene settings — platformer + match-3 genres */}
      {(genre === "platformer" || genre === "match-3") && (
        <div className="flex flex-col gap-3 pt-1 border-t border-gray-800">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">🎬 Cinematics</p>
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Cinematic interval</span>
              <span className="font-mono text-violet-300">
                {cfg.cinematicInterval > 0 ? `every ${cfg.cinematicInterval} levels` : "off"}
              </span>
            </div>
            <input type="range" min={0} max={10} step={1}
              value={cfg.cinematicInterval ?? 0}
              onChange={e => set("cinematicInterval", Number(e.target.value))}
              className="w-full accent-violet-500 cursor-pointer h-1.5 rounded-full bg-gray-700" />
            <p className="text-[10px] text-gray-600">
              0 = off. 3 = play a video after levels 3, 6, 9, … (unless that level has its own cinematic URL set in the Levels tab).
            </p>
          </div>
          {(cfg.cinematicInterval ?? 0) > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-gray-400">Default cinematic URL</span>
              <input type="url" placeholder="https://…/cutscene.mp4"
                value={cfg.defaultCinematicUrl ?? ""}
                onChange={e => set("defaultCinematicUrl", e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-100 placeholder-gray-600 outline-none focus:border-violet-500 transition-colors"
              />
              <p className="text-[10px] text-gray-600">
                MP4 or WebM. Used for interval-triggered cinematics when no level-specific URL is set.
              </p>
            </div>
          )}
        </div>
      )}

      <button onClick={save} disabled={saving}
        className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-50">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <CheckCircle2 className="w-4 h-4 text-green-400" /> : null}
        {saved ? "Saved!" : saving ? "Saving…" : "Save Pacing Config"}
      </button>
    </div>
  );
}

// ── Leaderboard Panel ────────────────────────────────────────────────────────
function LeaderboardPanel({ projectId }: { projectId: string }) {
  const [stats, setStats]     = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const load = () => {
    setLoading(true); setError(null);
    api.getLeaderboardStats(projectId)
      .then(r => setStats(r.data))
      .catch(() => setError("Failed to load leaderboard"))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [projectId]);

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-gray-600" /></div>;
  if (error)   return <div className="text-red-400 text-sm py-6 text-center">{error}</div>;
  if (!stats)  return null;

  const { uniquePlayers, totalEntries, topScore, activationThreshold, isActive, board } = stats;
  const progress = Math.min(100, Math.round((uniquePlayers / activationThreshold) * 100));

  return (
    <div className="flex flex-col gap-4">
      {/* Status badge */}
      {isActive ? (
        <div className="bg-green-950 border border-green-800 rounded-xl px-3 py-2 text-xs text-green-300 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5" /> Leaderboard active — {uniquePlayers} players on the board
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-xl px-3 py-3 space-y-2">
          <div className="flex justify-between text-xs text-gray-400">
            <span>Activates at {activationThreshold} players</span>
            <span className="font-mono">{uniquePlayers} / {activationThreshold}</span>
          </div>
          <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div className="h-full bg-orange-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-gray-600">
            Leaderboard stays hidden until enough players have played — prevents an empty list from feeling dead.
          </p>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Unique players", value: uniquePlayers.toLocaleString() },
          { label: "Total entries",  value: totalEntries.toLocaleString() },
          { label: "Top score",      value: topScore.toLocaleString() },
        ].map(s => (
          <div key={s.label} className="bg-gray-900 rounded-xl p-3 text-center">
            <div className="text-lg font-bold text-gray-100">{s.value}</div>
            <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Top-10 table */}
      {board.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Top Players</h3>
          {board.map((e: any) => (
            <div key={e.rank} className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 transition-colors">
              <span className={`w-6 text-xs font-bold ${e.rank <= 3 ? ["text-yellow-400","text-gray-300","text-orange-400"][e.rank-1] : "text-gray-600"}`}>
                #{e.rank}
              </span>
              <span className="flex-1 text-sm text-gray-200 truncate mx-2">{e.playerName}</span>
              <span className="text-sm font-mono text-violet-300">{e.score.toLocaleString()}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 text-gray-600 text-sm">
          No scores yet — share your game to get players on the board!
        </div>
      )}

      <button onClick={load} className="flex items-center justify-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors">
        <RefreshCw className="w-3 h-3" /> Refresh
      </button>
    </div>
  );
}

// ── Store Assets (Spec 24) ───────────────────────────────────────────────────
const SS_SIZE_GROUPS = [
  { label: "iPhone 6.9\"",  key: "iphone_6_9" },
  { label: "iPhone 6.5\"",  key: "iphone_6_5" },
  { label: "Android Phone", key: "android_phone" },
  { label: "Feature Graphic", key: "android_feature" },
] as const;

function StoreAssets({ projectId }: { projectId: string }) {
  const [generating, setGenerating] = useState(false);
  const [screenshots, setScreenshots] = useState<{ filename: string; url: string }[]>([]);
  const [icons, setIcons] = useState<{ filename: string; url: string }[]>([]);
  const [generated, setGenerated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () =>
    api.getStoreStatus(projectId)
      .then(r => {
        setGenerated(r.data.generated);
        setScreenshots(r.data.screenshots ?? []);
        setIcons(r.data.icons ?? []);
      })
      .catch(() => {});

  useEffect(() => { refresh(); }, [projectId]);

  const generate = async () => {
    setGenerating(true); setError(null);
    try {
      await api.generateStoreAssets(projectId);
      await refresh();
    } catch (e: any) {
      setError(e?.response?.data?.error ?? e?.message ?? "Generation failed");
    }
    setGenerating(false);
  };

  // Group screenshots by slot number
  const slots = [1,2,3,4,5].map(slot => ({
    slot,
    items: screenshots.filter(s => s.filename.startsWith(`slot${slot}_`)),
  }));

  // Key icon sizes to preview
  const previewIcons = icons.filter(i => ["icon-1024.png","icon-180.png","icon-57.png","icon-512.png","icon-192.png"].includes(i.filename));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <span className="text-lg">📸</span>
        <h2 className="text-sm font-semibold text-gray-300">Store Marketing Assets</h2>
      </div>
      <p className="text-xs text-gray-500">
        Generates App Store and Play Store marketing screenshots (5 slots × 4 device sizes) and icon size variants from your uploaded background art + GDD.
      </p>

      <button onClick={generate} disabled={generating}
        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-medium transition-colors">
        {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating screenshots…</> : <><RefreshCw className="w-4 h-4" /> {generated ? "Re-generate" : "Generate Store Assets"}</>}
      </button>
      {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

      {generated && (
        <>
          {/* Screenshot slots */}
          {slots.filter(s => s.items.length > 0).map(({ slot, items }) => (
            <div key={slot} className="border border-gray-800 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-gray-900 text-xs font-medium text-gray-300">
                Screenshot {slot} of 5
              </div>
              <div className="p-3 grid grid-cols-2 gap-2 bg-gray-900/30">
                {items.slice(0, 4).map(item => (
                  <a key={item.filename} href={item.url} target="_blank" rel="noreferrer"
                    className="block rounded-lg overflow-hidden border border-gray-700 hover:border-violet-500/60 transition-colors">
                    <img src={item.url} alt={item.filename}
                      className="w-full object-cover aspect-[9/19]" style={{ maxHeight: 140 }}
                      onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    <p className="text-[9px] text-gray-600 text-center py-1 truncate px-1">{item.filename}</p>
                  </a>
                ))}
              </div>
            </div>
          ))}

          {/* Icon preview */}
          {previewIcons.length > 0 && (
            <div className="border border-gray-800 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-gray-900 text-xs font-medium text-gray-300">App Icon Sizes</div>
              <div className="p-3 flex items-end gap-3 flex-wrap bg-gray-900/30">
                {previewIcons.map(icon => {
                  const sz = parseInt(icon.filename.replace("icon-","").replace(".png",""));
                  const px = Math.max(20, Math.min(80, Math.round(sz * 0.07)));
                  return (
                    <a key={icon.filename} href={icon.url} target="_blank" rel="noreferrer"
                      className="flex flex-col items-center gap-1 hover:opacity-80 transition-opacity">
                      <img src={icon.url} alt={icon.filename} className="rounded-lg border border-gray-700"
                        style={{ width: px, height: px }}
                        onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      <span className="text-[9px] text-gray-600">{sz}px</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-600 text-center">
            Click any image to open at full size · All sizes available — {screenshots.length} screenshots, {icons.length} icon sizes
          </p>
        </>
      )}
    </div>
  );
}

const PLATFORMS = [
  { id: "web",     icon: "🌐", label: "Web",     sub: "Share a link instantly" },
  { id: "android", icon: "📱", label: "Android", sub: "$25 to publish on Play Store" },
  { id: "ios",     icon: "🍎", label: "iOS",     sub: "$99/yr · Requires Mac to publish" },
  { id: "desktop", icon: "🖥️", label: "Desktop", sub: "Windows / Mac / Linux — no store cut" },
] as const;
type PlatformId = "web" | "android" | "ios" | "desktop";

function NewGameStudio() {
  const { startPipeline, project, currentStage, logs, phase, error } = usePipeline();
  const [description, setDescription] = useState("");
  const [genre, setGenre]             = useState<GenreId>("");
  const [platforms, setPlatforms]     = useState<PlatformId[]>(["web"]);
  const [artFile, setArtFile]         = useState<File | null>(null);
  const [artPreview, setArtPreview]   = useState<string | null>(null);
  const [rebuilding, setRebuilding]   = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft]     = useState("");

  const handleArtDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) { setArtFile(file); setArtPreview(URL.createObjectURL(file)); }
  };
  const handleArtPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setArtFile(file); setArtPreview(URL.createObjectURL(file)); }
  };
  const togglePlatform = (p: PlatformId) =>
    setPlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const progress = Math.round((currentStage / 7) * 100);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const handleSubmit = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 10) return;
    const full = genre ? `[Genre: ${genre}] [Platforms: ${platforms.join(",")}] ${trimmed}` : trimmed;
    const projectId = await startPipeline(full);

    // Upload art if provided (after project is created)
    if (artFile && projectId) {
      try {
        const form = new FormData();
        form.append("art", artFile);
        await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:3000"}/projects/${projectId}/pipeline/upload-art`, {
          method: "POST", body: form, credentials: "include",
        });
      } catch { /* non-fatal */ }
    }
  };

  const handleRebuild = async () => {
    if (!project || rebuilding) return;
    setRebuilding(true);
    try {
      await api.rebuildPipeline(project.id);
      window.location.reload();
    } catch {
      setRebuilding(false);
    }
  };

  // ── STEP 1: Describe (or early error before project created) ─────────────
  if (phase === "idle" || (phase === "error" && !project)) {
    return (
      <AppShell>
        <div className="px-6 py-6 max-w-2xl">
          <h1 className="text-2xl font-bold text-gray-100 mb-1">New Game</h1>
          <p className="text-gray-400 text-sm mb-8">Describe your game and Forge builds it with AI — design, assets, engine, and all.</p>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 mb-6 flex items-center justify-between gap-4 text-sm text-red-400">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
              </div>
              {error.includes("API key") && (
                <Link to="/settings" className="text-violet-400 hover:text-violet-300 whitespace-nowrap font-medium">
                  Open Settings →
                </Link>
              )}
            </div>
          )}

          <Card>
            {/* Genre picker */}
            <label className="text-sm font-medium text-gray-300 mb-3 block">Choose a genre</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-6">
              {GENRES.map(g => {
                const Icon = g.icon;
                const selected = genre === g.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => setGenre(selected ? "" : g.id)}
                    className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-all ${
                      selected
                        ? "border-violet-500 bg-violet-500/10 text-violet-300"
                        : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-600 hover:text-gray-200"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-medium text-sm">
                      <Icon className="w-4 h-4" /> {g.label}
                    </div>
                    <span className="text-xs text-gray-500 leading-tight">{g.desc}</span>
                  </button>
                );
              })}
            </div>

            {/* Platform targeting */}
            <div className="mb-5">
              <label className="text-sm font-medium text-gray-300 mb-2 block">Where will players play?</label>
              <div className="flex gap-2">
                {PLATFORMS.map(p => (
                  <button key={p.id} type="button" onClick={() => togglePlatform(p.id)}
                    className={`flex-1 flex flex-col items-center gap-1 px-3 py-2.5 rounded-xl border text-xs transition-all ${platforms.includes(p.id) ? "border-violet-500 bg-violet-500/10 text-violet-300" : "border-gray-700 bg-gray-900 text-gray-500 hover:border-gray-600"}`}>
                    <span className="text-lg">{p.icon}</span>
                    <span className="font-semibold">{p.label}</span>
                    <span className="text-gray-600 text-[10px] text-center leading-tight hidden sm:block">{p.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Art upload (optional) */}
            <div className="mb-5">
              <label className="text-sm font-medium text-gray-300 mb-2 block">Upload your character art <span className="text-gray-600 font-normal">(optional)</span></label>
              {artPreview ? (
                <div className="relative inline-block">
                  <img src={artPreview} alt="Character art" className="h-24 w-24 object-contain rounded-xl border border-gray-700 bg-gray-900" />
                  <button onClick={() => { setArtFile(null); setArtPreview(null); }}
                    className="absolute -top-2 -right-2 p-0.5 bg-gray-800 border border-gray-700 rounded-full text-gray-400 hover:text-red-400">
                    <XIcon className="w-3.5 h-3.5" />
                  </button>
                  <p className="text-xs text-green-400 mt-1.5 flex items-center gap-1">✓ {artFile?.name}</p>
                </div>
              ) : (
                <label onDrop={handleArtDrop} onDragOver={e => e.preventDefault()}
                  className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-700 hover:border-violet-500/60 rounded-xl px-6 py-5 cursor-pointer transition-colors group">
                  <Upload className="w-5 h-5 text-gray-600 group-hover:text-violet-400 transition-colors" />
                  <span className="text-xs text-gray-500 group-hover:text-gray-400">Drop image or <span className="text-violet-400">browse</span></span>
                  <span className="text-[10px] text-gray-600">PNG, JPG, GIF up to 10MB</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={handleArtPick} />
                </label>
              )}
            </div>

            {/* Description */}
            <label className="text-sm font-medium text-gray-300 mb-2 block">Describe your game</label>
            <textarea
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 text-sm resize-none focus:outline-none focus:border-violet-500 transition-colors"
              rows={5}
              placeholder={
                genre === "runner"    ? "e.g. A fox dashes through a neon forest, jumping logs and collecting runes…" :
                genre === "platformer"? "e.g. A gnome jumps across mushroom platforms, stomping slimes…" :
                genre === "match-3"   ? "e.g. A jewel puzzle set underwater with cascading wave combos…" :
                genre === "idle"      ? "e.g. Start a space colony — tap to mine, buy droids, prestige across galaxies…" :
                genre === "arcade"    ? "e.g. Pilot a ship dodging asteroid fields while collecting fuel pods…" :
                genre === "top-down"  ? "e.g. A Zelda-style dungeon explorer — uncover rooms, push crates, fight goblins…" :
                genre === "sokoban"   ? "e.g. An ice wizard pushes crystals onto glowing floor targets to unlock gates…" :
                genre === "memory"    ? "e.g. A space-themed memory game — match alien creatures before the clock runs out…" :
                genre === "trivia"    ? "e.g. A dinosaur trivia challenge — answer facts about prehistoric creatures…" :
                "e.g. A fast-paced runner where you play as a fox sprinting through a magical forest…"
              }
              value={description}
              onChange={e => setDescription(e.target.value.slice(0, 1000))}
              onKeyDown={e => e.key === "Enter" && e.metaKey && handleSubmit()}
            />
            <div className="flex items-center justify-between mt-4">
              <span className="text-xs text-gray-600">{description.length}/1000 · ⌘↵ to submit</span>
              <Button onClick={handleSubmit} disabled={description.trim().length < 10} size="lg">
                <Wand2 className="w-4 h-4 mr-2" /> Build Game <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </Card>
        </div>
      </AppShell>
    );
  }

  // ── STEP 2: Pipeline running / done ──────────────────────────────────────
  return (
    <AppShell>
      <div className="px-6 py-6 w-full">

        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="min-w-0 flex-1 mr-4">
            <h1 className="text-2xl font-bold text-gray-100">
              {phase === "complete" ? "🎉 Build Complete!" : phase === "error" ? "Build Failed" : "Building Your Game..."}
            </h1>
            {project && (
              <div className="flex items-center gap-2 mt-1 group">
                {editingTitle ? (
                  <input
                    autoFocus
                    value={titleDraft}
                    onChange={e => setTitleDraft(e.target.value)}
                    onBlur={async () => {
                      setEditingTitle(false);
                      if (titleDraft.trim() && titleDraft !== project.title) {
                        await api.updateProject(project.id, { title: titleDraft.trim() });
                      }
                    }}
                    onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setEditingTitle(false); } }}
                    className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-0.5 text-sm text-gray-200 outline-none focus:border-violet-500 w-64"
                  />
                ) : (
                  <button
                    onClick={() => { setTitleDraft(project.title || project.description.slice(0, 50)); setEditingTitle(true); }}
                    className="text-gray-400 text-sm line-clamp-1 hover:text-gray-200 transition-colors text-left"
                    title="Click to rename"
                  >
                    {project.title || project.description.slice(0, 50)}
                    <span className="ml-1.5 opacity-0 group-hover:opacity-100 text-gray-600 text-xs transition-opacity">✏</span>
                  </button>
                )}
              </div>
            )}
          </div>
          {phase === "complete" && (
            <Link to="/dashboard"><Button variant="secondary" size="sm">Back to Dashboard</Button></Link>
          )}
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 mb-6 flex items-center justify-between gap-4 text-sm text-red-400">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
            </div>
            {error.includes("API key") && (
              <Link to="/settings" className="text-violet-400 hover:text-violet-300 whitespace-nowrap font-medium">
                Open Settings →
              </Link>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Stage tracker */}
          <Card>
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Pipeline Stages</h2>
            <div className="flex flex-col gap-3">
              {STAGE_NAMES.map((name, i) => (
                <div key={i} className="flex items-center gap-3">
                  <StageIcon stageIdx={i} current={currentStage} />
                  <span className={`text-sm transition-colors ${
                    i + 1 < currentStage ? "text-green-300" :
                    i + 1 === currentStage ? "text-violet-300 font-semibold" : "text-gray-600"
                  }`}>{name}</span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                <span>{phase === "creating" ? "Creating project..." : STAGE_NAMES[currentStage - 1] ?? "Starting..."}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full transition-all duration-700"
                     style={{ width: `${progress}%` }} />
              </div>
            </div>

            {phase === "complete" && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                  <PartyPopper className="w-4 h-4" /> All stages done!
                </div>
                {project && (
                  <>
                    <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-green-500 hover:bg-green-400 text-black font-semibold rounded-xl text-sm transition-colors">
                      <Gamepad2 className="w-4 h-4" /> Play Your Game
                    </a>
                    <Link to={`/studio/${project.id}/levels`}
                      className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm transition-colors">
                      <Wand2 className="w-4 h-4" /> Open Level Editor
                    </Link>
                    <button onClick={handleRebuild} disabled={rebuilding}
                      className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-gray-900 hover:bg-gray-800 text-gray-500 rounded-xl text-xs transition-colors disabled:opacity-50">
                      {rebuilding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Rebuild
                    </button>
                  </>
                )}
              </div>
            )}

            {phase === "error" && project && (
              <div className="mt-4 space-y-2">
                <div className="flex items-start gap-2 text-red-400 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Build failed — {error || "an unexpected error occurred."}</span>
                </div>
                <button onClick={handleRebuild} disabled={rebuilding}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-50">
                  {rebuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Retry Build
                </button>
              </div>
            )}
          </Card>

          {/* Live log */}
          <Card className="lg:col-span-2">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Live Build Log</h2>
            <div className="bg-gray-950 rounded-xl p-4 text-xs h-80 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="flex items-center gap-2 text-gray-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {phase === "creating" ? "Creating project..." : "Waiting for first agent..."}
                </div>
              ) : (
                logs.map((log, i) => <LogLine key={i} entry={log} />)
              )}
              <div ref={logsEndRef} />
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
