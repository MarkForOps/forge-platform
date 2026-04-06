import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Plus, Save, Trash2, Wand2, Loader2, RotateCcw } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { api } from "../lib/api";

// ── Tile definitions ─────────────────────────────────────────────────────────
const TILES = [
  { id: 0, label: "Empty",   color: "transparent", border: "#374151" },
  { id: 1, label: "Ground",  color: "#15803d",     border: "#166534" },
  { id: 2, label: "Platform",color: "#7c3aed",     border: "#6d28d9" },
  { id: 3, label: "Wall",    color: "#374151",     border: "#1f2937" },
  { id: 4, label: "Hazard",  color: "#dc2626",     border: "#b91c1c" },
  { id: 5, label: "Coin",    color: "#fbbf24",     border: "#d97706" },
  { id: 6, label: "Enemy",   color: "#f97316",     border: "#ea580c" },
  { id: 7, label: "Start",   color: "#22d3ee",     border: "#0891b2" },
  { id: 8, label: "Goal",    color: "#4ade80",     border: "#16a34a" },
] as const;

type TileId = (typeof TILES)[number]["id"];
interface LevelData { id: string; name: string; width: number; height: number; tileSize: number; tiles: TileId[][]; entities: any[]; }

const TS = 28; // display tile size in pixels

export function LevelEditor() {
  const { projectId, levelId: routeLevelId } = useParams<{ projectId: string; levelId?: string }>();
  const [levels, setLevels]       = useState<Pick<LevelData,"id"|"name">[]>([]);
  const [level, setLevel]         = useState<LevelData | null>(null);
  const [activeTile, setActive]   = useState<TileId>(1);
  const [painting, setPainting]   = useState(false);
  const [saving, setSaving]       = useState(false);
  const [aiInput, setAiInput]     = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [history, setHistory]     = useState<TileId[][][]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Load level list
  useEffect(() => {
    if (!projectId) return;
    api.getLevels(projectId).then(r => {
      setLevels(r.data);
      if (r.data.length > 0) loadLevel(r.data[0].id);
    });
  }, [projectId]);

  const loadLevel = (id: string) => {
    api.getLevel(projectId!, id).then(r => { setLevel(r.data); setHistory([]); });
  };

  // Draw canvas whenever level changes
  useEffect(() => {
    if (!level || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width  = level.width  * TS;
    canvas.height = level.height * TS;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let r = 0; r < level.height; r++) {
      for (let c = 0; c < level.width; c++) {
        const tid = level.tiles[r]?.[c] ?? 0;
        const t = TILES.find(t => t.id === tid) ?? TILES[0];
        ctx.fillStyle = t.color === "transparent" ? "#0f172a" : t.color;
        ctx.fillRect(c * TS, r * TS, TS - 1, TS - 1);
        if (tid === 0) { ctx.strokeStyle = "#1e293b"; ctx.strokeRect(c * TS, r * TS, TS - 1, TS - 1); }
      }
    }
  }, [level]);

  const paint = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!level || !painting) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const col  = Math.floor((e.clientX - rect.left) / TS);
    const row  = Math.floor((e.clientY - rect.top)  / TS);
    if (row < 0 || row >= level.height || col < 0 || col >= level.width) return;
    if (level.tiles[row][col] === activeTile) return;
    const next = level.tiles.map(r => [...r]);
    next[row][col] = activeTile;
    setLevel({ ...level, tiles: next });
  }, [level, painting, activeTile]);

  const startPaint = (e: React.MouseEvent<HTMLCanvasElement>) => { setPainting(true); paint(e); };

  const pushHistory = () => level && setHistory(h => [...h.slice(-30), level.tiles.map(r => [...r])]);

  const undo = () => {
    if (!history.length || !level) return;
    const prev = history[history.length - 1];
    setHistory(h => h.slice(0, -1));
    setLevel({ ...level, tiles: prev });
  };

  const save = async () => {
    if (!level || !projectId) return;
    setSaving(true);
    await api.saveLevel(projectId, level.id, { tiles: level.tiles, entities: level.entities });
    setSaving(false);
  };

  const newLevel = async () => {
    if (!projectId) return;
    const r = await api.createLevel(projectId, { name: `Level ${levels.length + 1}` });
    setLevels(l => [...l, { id: r.data.id, name: r.data.name }]);
    setLevel(r.data);
    setHistory([]);
  };

  const [aiError, setAiError] = useState<string | null>(null);

  const runAI = async () => {
    if (!level || !aiInput.trim() || !projectId) return;
    pushHistory();
    setAiLoading(true);
    setAiError(null);
    try {
      const r = await api.aiEditLevel(projectId, level.id, aiInput.trim());
      setLevel(r.data);
      setAiInput("");
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? err?.message ?? "AI edit failed";
      setAiError(msg);
    }
    setAiLoading(false);
  };

  return (
    <AppShell>
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800 bg-gray-900 flex-shrink-0">
          <div className="flex items-center gap-3">
            <Link to={`/studio/${projectId}`} className="text-gray-500 hover:text-gray-300"><ArrowLeft className="w-4 h-4" /></Link>
            <span className="font-semibold text-gray-200">Level Editor</span>
            <span className="text-gray-600 text-sm">{level?.name}</span>
          </div>
          <div className="flex items-center gap-2">
            {/* Live level count — game fetches these at runtime */}
            <span className="hidden sm:flex items-center gap-1.5 text-xs text-green-400 bg-green-500/10 px-2 py-1 rounded-lg border border-green-500/20">
              <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
              {levels.length} level{levels.length !== 1 ? "s" : ""} → live in game
            </span>
            {/* Open game in new tab to verify levels */}
            <a href={`${import.meta.env.VITE_API_URL || "http://localhost:3000"}/games/${projectId}`}
              target="_blank" rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 px-2 py-1 rounded-lg border border-violet-500/20 bg-violet-500/5 transition-colors">
              ▶ Preview game
            </a>
            <button onClick={undo} disabled={!history.length} className="p-1.5 text-gray-500 hover:text-gray-200 disabled:opacity-30"><RotateCcw className="w-4 h-4" /></button>
            <button onClick={save} disabled={saving || !level} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors">
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Save
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left: level list + tile palette */}
          <aside className="w-44 border-r border-gray-800 bg-gray-900 flex flex-col overflow-y-auto flex-shrink-0">
            <div className="p-3 border-b border-gray-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-500 uppercase">Levels</span>
                <button onClick={newLevel} className="text-violet-400 hover:text-violet-300"><Plus className="w-3.5 h-3.5" /></button>
              </div>
              {levels.map(l => (
                <button key={l.id} onClick={() => loadLevel(l.id)}
                  className={`w-full text-left text-xs px-2 py-1.5 rounded-lg mb-1 transition-colors ${level?.id === l.id ? "bg-violet-600/20 text-violet-300" : "text-gray-400 hover:bg-gray-800"}`}>
                  {l.name}
                </button>
              ))}
            </div>
            <div className="p-3">
              <span className="text-xs font-semibold text-gray-500 uppercase block mb-2">Tiles</span>
              <div className="space-y-1">
                {TILES.map(t => (
                  <button key={t.id} onClick={() => setActive(t.id as TileId)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors ${activeTile === t.id ? "bg-violet-600/20 text-violet-300 ring-1 ring-violet-500" : "text-gray-400 hover:bg-gray-800"}`}>
                    <span className="w-4 h-4 rounded flex-shrink-0 border" style={{ background: t.color === "transparent" ? "#0f172a" : t.color, borderColor: t.border }} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Canvas */}
          <div className="flex-1 overflow-auto bg-gray-950 flex items-start justify-start p-4">
            {level ? (
              <canvas ref={canvasRef} className="cursor-crosshair border border-gray-800 rounded-lg"
                onMouseDown={e => { pushHistory(); startPaint(e); }}
                onMouseMove={paint}
                onMouseUp={() => setPainting(false)}
                onMouseLeave={() => setPainting(false)} />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-gray-600">
                <span className="text-sm">No level loaded</span>
                <button onClick={newLevel} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm rounded-lg transition-colors">
                  <Plus className="w-4 h-4" /> New Level
                </button>
              </div>
            )}
          </div>
        </div>

        {/* AI bar */}
        <div className="border-t border-gray-800 bg-gray-900 flex-shrink-0">
          <div className="flex items-center gap-3 px-4 py-2.5">
            <Wand2 className="w-4 h-4 text-violet-400 flex-shrink-0" />
            <input
              value={aiInput}
              onChange={e => { setAiInput(e.target.value); setAiError(null); }}
              onKeyDown={e => e.key === "Enter" && runAI()}
              placeholder='e.g. "add a platform staircase on the right" or "place 5 coins above the ground"'
              className="flex-1 bg-transparent text-sm text-gray-200 placeholder-gray-600 outline-none"
            />
            <button onClick={runAI} disabled={!aiInput.trim() || aiLoading || !level}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors flex-shrink-0">
              {aiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : "Run AI"}
            </button>
          </div>
          {aiError && (
            <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-start gap-2">
              <span className="flex-shrink-0">⚠</span>
              <span>{aiError}</span>
              {aiError.includes("ANTHROPIC_API_KEY") && (
                <span className="text-gray-500 ml-1">— add it to your <code className="bg-gray-800 px-1 rounded">.env</code> file then restart the API.</span>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
