import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Wand2, ChevronRight, CheckCircle2, Circle, Loader2, AlertCircle, PartyPopper, Gamepad2, Zap, Grid3x3, TrendingUp, MousePointerClick } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { usePipeline, STAGE_NAMES } from "../hooks/usePipeline";
import { api } from "../lib/api";
import type { LogEntry } from "../hooks/usePipeline";

const GENRES = [
  { id: "runner",    label: "Runner",    icon: Zap,              desc: "Endless side-scroller, jump obstacles" },
  { id: "platformer",label: "Platformer",icon: Gamepad2,         desc: "Physics movement, enemies, collectibles" },
  { id: "match-3",   label: "Match-3",   icon: Grid3x3,          desc: "Swap tiles, cascade combos" },
  { id: "idle",      label: "Idle",      icon: TrendingUp,       desc: "Tap to earn, buy producers, prestige" },
  { id: "arcade",    label: "Arcade",    icon: MousePointerClick, desc: "Dodge, shoot or collect — your call" },
] as const;
type GenreId = typeof GENRES[number]["id"] | "";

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
  const { startPipeline, project, currentStage, logs, phase, error } = usePipeline();
  const [description, setDescription] = useState("");
  const [genre, setGenre]             = useState<GenreId>("");
  const logsEndRef = useRef<HTMLDivElement>(null);

  const progress = Math.round((currentStage / 7) * 100);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const handleSubmit = () => {
    const trimmed = description.trim();
    if (trimmed.length < 10) return;
    // Prefix selected genre so Stage 1 always picks the right engine
    const full = genre ? `[Genre: ${genre}] ${trimmed}` : trimmed;
    startPipeline(full);
  };

  // ── STEP 1: Describe (or early error before project created) ─────────────
  if (phase === "idle" || (phase === "error" && !project)) {
    return (
      <AppShell>
        <div className="p-8 max-w-2xl mx-auto">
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
      <div className="p-8 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-100">
              {phase === "complete" ? "🎉 Build Complete!" : phase === "error" ? "Build Failed" : "Building Your Game..."}
            </h1>
            {project && <p className="text-gray-400 text-sm mt-1 line-clamp-1">{project.title || project.description}</p>}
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
                  </>
                )}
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
