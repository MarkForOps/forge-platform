import { useState, useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { Wand2, ChevronRight, CheckCircle2, Circle, Loader2, AlertCircle, PartyPopper, Gamepad2, Zap, Grid3x3, TrendingUp, MousePointerClick, RefreshCw } from "lucide-react";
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
  const { id } = useParams<{ id?: string }>();

  // ── Existing project mode (/studio/:id) ────────────────────────────────────
  if (id) return <ExistingProjectStudio id={id} />;

  // ── New game mode (/studio) ────────────────────────────────────────────────
  return <NewGameStudio />;
}

function ExistingProjectStudio({ id }: { id: string }) {
  const { project, isLoading } = useProject(id);
  const [rebuilding, setRebuilding] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft]     = useState("");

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
        <div className="p-8 max-w-2xl mx-auto">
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

  return (
    <AppShell>
      <div className="p-8 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="min-w-0 flex-1 mr-4">
            <h1 className="text-2xl font-bold text-gray-100">
              {isReady ? "🎉 Build Complete!" : isFailed ? "Build Failed" : "Building Your Game..."}
            </h1>
            <div className="flex items-center gap-2 mt-1 group">
              {editingTitle ? (
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={e => setTitleDraft(e.target.value)}
                  onBlur={async () => {
                    setEditingTitle(false);
                    if (titleDraft.trim() && titleDraft !== project.title)
                      await api.updateProject(project.id, { title: titleDraft.trim() });
                  }}
                  onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditingTitle(false); }}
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
          </div>
          <Link to="/dashboard"><Button variant="secondary" size="sm">← Dashboard</Button></Link>
        </div>

        {isFailed && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 mb-6 text-sm text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> Build failed — use Retry Build to try again.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Stage tracker */}
          <Card>
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Pipeline Stages</h2>
            <div className="flex flex-col gap-3">
              {STAGE_NAMES.map((name, i) => (
                <div key={i} className="flex items-center gap-3">
                  <StageIcon stageIdx={i} current={isReady ? 8 : currentStage} />
                  <span className={`text-sm transition-colors ${
                    (isReady || i + 1 < currentStage) ? "text-green-300" :
                    i + 1 === currentStage ? "text-violet-300 font-semibold" : "text-gray-600"
                  }`}>{name}</span>
                </div>
              ))}
            </div>
            <div className="mt-6">
              <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                <span>{isReady ? "All done!" : STAGE_NAMES[currentStage - 1] ?? "Starting…"}</span>
                <span>{isReady ? "100" : progress}%</span>
              </div>
              <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full transition-all duration-700"
                     style={{ width: isReady ? "100%" : `${progress}%` }} />
              </div>
            </div>

            {isReady && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                  <PartyPopper className="w-4 h-4" /> All stages done!
                </div>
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
                  Rebuild from scratch
                </button>
              </div>
            )}
            {(isFailed || isBuilding) && (
              <div className="mt-4 space-y-2">
                <button onClick={handleRebuild} disabled={rebuilding || isBuilding}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-semibold rounded-xl text-sm transition-colors">
                  {rebuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  {isBuilding ? "Building…" : "Retry Build"}
                </button>
              </div>
            )}
          </Card>

          {/* Description / info panel */}
          <Card className="lg:col-span-2">
            <h2 className="text-sm font-semibold text-gray-300 mb-4">Game Description</h2>
            <p className="text-sm text-gray-400 leading-relaxed whitespace-pre-wrap">{project.description}</p>
            {isBuilding && (
              <div className="mt-6 flex items-center gap-2 text-violet-400 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Build in progress — this page updates automatically.
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

function NewGameStudio() {
  const { startPipeline, project, currentStage, logs, phase, error } = usePipeline();
  const [description, setDescription] = useState("");
  const [genre, setGenre]             = useState<GenreId>("");
  const [rebuilding, setRebuilding]   = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft]     = useState("");
  const logsEndRef = useRef<HTMLDivElement>(null);

  const progress = Math.round((currentStage / 7) * 100);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const handleSubmit = () => {
    const trimmed = description.trim();
    if (trimmed.length < 10) return;
    const full = genre ? `[Genre: ${genre}] ${trimmed}` : trimmed;
    startPipeline(full);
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
                      Rebuild from scratch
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
