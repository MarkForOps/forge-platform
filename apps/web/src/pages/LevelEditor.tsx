import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Plus, Save, Trash2, Wand2, Loader2, RotateCcw, ChevronUp, ChevronDown, Pencil, Check, X, Columns } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { api } from "../lib/api";

// ── Tile definitions ─────────────────────────────────────────────────────────
const TILES = [
  { id: 0, label: "Empty",    desc: "Open air — player falls through", color: "transparent", border: "#374151", symbol: ""   },
  { id: 1, label: "Ground",   desc: "Solid ground — player stands here",color: "#15803d",    border: "#166534", symbol: ""   },
  { id: 2, label: "Platform", desc: "Floating platform — jump through", color: "#7c3aed",    border: "#6d28d9", symbol: ""   },
  { id: 3, label: "Wall",     desc: "Solid wall — blocks all movement", color: "#374151",    border: "#1f2937", symbol: ""   },
  { id: 4, label: "Hazard",   desc: "Kills player on contact",          color: "#dc2626",    border: "#b91c1c", symbol: "☠"  },
  { id: 5, label: "Coin",     desc: "Collectible — earns points",       color: "#fbbf24",    border: "#d97706", symbol: "●"  },
  { id: 6, label: "Enemy",    desc: "Enemy spawn point",                color: "#f97316",    border: "#ea580c", symbol: "E"  },
  { id: 7, label: "Start",    desc: "Player spawn point (one per level)",color: "#22d3ee",   border: "#0891b2", symbol: "S"  },
  { id: 8, label: "Goal",     desc: "Level exit — completes the level", color: "#4ade80",    border: "#16a34a", symbol: "★"  },
] as const;

type TileId = (typeof TILES)[number]["id"];
interface LevelData { id: string; name: string; width: number; height: number; tileSize: number; tiles: TileId[][]; entities: any[]; }
interface LevelMeta  { id: string; name: string; }

const TS = 28; // display tile size in pixels

export function LevelEditor() {
  const { projectId, levelId: routeLevelId } = useParams<{ projectId: string; levelId?: string }>();
  const [levels, setLevels]         = useState<LevelMeta[]>([]);
  const [level, setLevel]           = useState<LevelData | null>(null);
  const [activeTile, setActive]     = useState<TileId>(1);
  const [painting, setPainting]     = useState(false);
  const [saving, setSaving]         = useState(false);
  const [aiInput, setAiInput]       = useState("");
  const [aiLoading, setAiLoading]   = useState(false);
  const [history, setHistory]       = useState<TileId[][][]>([]);
  const [editingName, setEditingName] = useState<string | null>(null); // levelId being renamed
  const [nameDraft, setNameDraft]     = useState("");
  const [deleting, setDeleting]       = useState<string | null>(null); // levelId awaiting confirm
  const [resizeW, setResizeW]         = useState<string>("");
  const [showResize, setShowResize]   = useState(false);
  const [hoverTile, setHoverTile]     = useState<{ x: number; y: number; tile: typeof TILES[number] } | null>(null);
  const [artUrls, setArtUrls]         = useState<{ char?: string; bg?: string; enemy?: string }>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Load level list + project art for the art preview strip
  useEffect(() => {
    if (!projectId) return;
    api.getLevels(projectId).then(r => {
      setLevels(r.data);
      const target = routeLevelId ?? (r.data.length > 0 ? r.data[0].id : null);
      if (target) loadLevel(target);
    });
    api.getProject(projectId).then(r => {
      const ca = (r.data as any).customAssets ?? {};
      setArtUrls({ char: ca.charUrl, bg: ca.bgUrl, enemy: ca.propUrl });
    }).catch(() => {});
  }, [projectId]);

  const loadLevel = (id: string) => {
    api.getLevel(projectId!, id).then(r => { setLevel(r.data); setHistory([]); });
  };

  // Draw canvas whenever level changes — includes symbol overlays for key tiles
  useEffect(() => {
    if (!level || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width  = level.width  * TS;
    canvas.height = level.height * TS;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold ${Math.floor(TS * 0.55)}px sans-serif`;
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    for (let r = 0; r < level.height; r++) {
      for (let c = 0; c < level.width; c++) {
        const tid = level.tiles[r]?.[c] ?? 0;
        const t = TILES.find(t => t.id === tid) ?? TILES[0];
        ctx.fillStyle = t.color === "transparent" ? "#0f172a" : t.color;
        ctx.fillRect(c * TS, r * TS, TS - 1, TS - 1);
        if (tid === 0) { ctx.strokeStyle = "#1e293b"; ctx.strokeRect(c * TS, r * TS, TS - 1, TS - 1); }
        // Symbol overlay — makes key tiles readable without consulting the palette
        if (t.symbol) {
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillText(t.symbol, c * TS + (TS - 1) / 2, r * TS + (TS - 1) / 2);
        }
      }
    }
  }, [level]);

  const getTileAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      col: Math.floor((e.clientX - rect.left) / TS),
      row: Math.floor((e.clientY - rect.top)  / TS),
    };
  };

  const paint = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!level) return;
    const { col, row } = getTileAt(e);
    // Update hover tooltip regardless of painting state
    if (row >= 0 && row < level.height && col >= 0 && col < level.width) {
      const tid = level.tiles[row]?.[col] ?? 0;
      setHoverTile({ x: e.clientX, y: e.clientY, tile: TILES.find(t => t.id === tid) ?? TILES[0] });
    } else {
      setHoverTile(null);
    }
    if (!painting) return;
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
    const r = await api.createLevel(projectId, { name: `Level ${levels.length + 1}`, width: 60, height: 15 });
    setLevels(l => [...l, { id: r.data.id, name: r.data.name }]);
    setLevel(r.data);
    setHistory([]);
  };

  const commitRename = async (levelId: string) => {
    const trimmed = nameDraft.trim();
    if (!trimmed || !projectId) { setEditingName(null); return; }
    await api.renameLevel(projectId, levelId, trimmed);
    setLevels(ls => ls.map(l => l.id === levelId ? { ...l, name: trimmed } : l));
    if (level?.id === levelId) setLevel(prev => prev ? { ...prev, name: trimmed } : prev);
    setEditingName(null);
  };

  const confirmDelete = async (levelId: string) => {
    if (!projectId) return;
    await api.deleteLevel(projectId, levelId);
    const next = levels.filter(l => l.id !== levelId);
    setLevels(next);
    setDeleting(null);
    if (level?.id === levelId) {
      if (next.length > 0) loadLevel(next[0].id);
      else setLevel(null);
    }
  };

  const moveLevel = async (idx: number, dir: -1 | 1) => {
    if (!projectId) return;
    const newOrder = [...levels];
    const target = idx + dir;
    if (target < 0 || target >= newOrder.length) return;
    [newOrder[idx], newOrder[target]] = [newOrder[target], newOrder[idx]];
    setLevels(newOrder);
    await api.reorderLevels(projectId, newOrder.map(l => l.id));
  };

  const resizeLevel = () => {
    const newW = parseInt(resizeW, 10);
    if (!level || isNaN(newW) || newW < 10 || newW > 200) return;
    const current = level.tiles;
    const newTiles = current.map(row => {
      if (newW > row.length) return [...row, ...Array(newW - row.length).fill(0)];
      return row.slice(0, newW);
    }) as TileId[][];
    setLevel({ ...level, width: newW, tiles: newTiles });
    setShowResize(false);
    setResizeW("");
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
          <aside className="w-52 border-r border-gray-800 bg-gray-900 flex flex-col overflow-y-auto flex-shrink-0">
            {/* Level list */}
            <div className="p-3 border-b border-gray-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-500 uppercase">Levels</span>
                <button onClick={newLevel} title="New level" className="text-violet-400 hover:text-violet-300"><Plus className="w-3.5 h-3.5" /></button>
              </div>
              {levels.map((l, idx) => (
                <div key={l.id} className={`group rounded-lg mb-1 ${level?.id === l.id ? "bg-violet-600/20 ring-1 ring-violet-500/40" : "hover:bg-gray-800"}`}>
                  {editingName === l.id ? (
                    <div className="flex items-center gap-1 px-2 py-1">
                      <input autoFocus value={nameDraft} onChange={e => setNameDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") commitRename(l.id); if (e.key === "Escape") setEditingName(null); }}
                        className="flex-1 bg-gray-800 text-xs text-gray-200 rounded px-1 py-0.5 outline-none min-w-0" />
                      <button onClick={() => commitRename(l.id)} className="text-green-400 hover:text-green-300"><Check className="w-3 h-3" /></button>
                      <button onClick={() => setEditingName(null)} className="text-gray-500 hover:text-gray-300"><X className="w-3 h-3" /></button>
                    </div>
                  ) : deleting === l.id ? (
                    <div className="px-2 py-1.5">
                      <p className="text-[10px] text-red-400 mb-1">Delete "{l.name}"?</p>
                      <div className="flex gap-1">
                        <button onClick={() => confirmDelete(l.id)} className="flex-1 text-[10px] bg-red-600 hover:bg-red-500 text-white rounded px-1 py-0.5">Delete</button>
                        <button onClick={() => setDeleting(null)} className="flex-1 text-[10px] bg-gray-700 hover:bg-gray-600 text-gray-300 rounded px-1 py-0.5">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-0.5 px-1 py-1">
                      <button onClick={() => loadLevel(l.id)} className={`flex-1 text-left text-xs px-1 truncate ${level?.id === l.id ? "text-violet-300" : "text-gray-400"}`}>{l.name}</button>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => moveLevel(idx, -1)} disabled={idx === 0} title="Move up" className="text-gray-600 hover:text-gray-300 disabled:opacity-20"><ChevronUp className="w-3 h-3" /></button>
                        <button onClick={() => moveLevel(idx, 1)} disabled={idx === levels.length - 1} title="Move down" className="text-gray-600 hover:text-gray-300 disabled:opacity-20"><ChevronDown className="w-3 h-3" /></button>
                        <button onClick={() => { setEditingName(l.id); setNameDraft(l.name); }} title="Rename" className="text-gray-600 hover:text-violet-400"><Pencil className="w-3 h-3" /></button>
                        <button onClick={() => setDeleting(l.id)} title="Delete" className="text-gray-600 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {/* Art reference strip — connects tile abstractions to actual game art */}
            {(artUrls.char || artUrls.bg || artUrls.enemy) && (
              <div className="p-3 border-b border-gray-800">
                <span className="text-xs font-semibold text-gray-500 uppercase block mb-2">Your Art</span>
                <div className="flex flex-col gap-1.5">
                  {artUrls.char && (
                    <div className="flex items-center gap-2">
                      <img src={artUrls.char} alt="Character (Start tile)" className="w-8 h-8 object-contain rounded bg-gray-800 border border-gray-700 flex-shrink-0" />
                      <div className="text-[10px] text-gray-500 leading-tight">
                        <div className="text-gray-300">Character</div>
                        <div>Spawns at <span className="text-cyan-400 font-mono">S</span> tiles</div>
                      </div>
                    </div>
                  )}
                  {artUrls.enemy && (
                    <div className="flex items-center gap-2">
                      <img src={artUrls.enemy} alt="Enemy (E tile)" className="w-8 h-8 object-contain rounded bg-gray-800 border border-gray-700 flex-shrink-0" />
                      <div className="text-[10px] text-gray-500 leading-tight">
                        <div className="text-gray-300">Enemy</div>
                        <div>Spawns at <span className="text-orange-400 font-mono">E</span> tiles</div>
                      </div>
                    </div>
                  )}
                  {artUrls.bg && (
                    <div className="flex items-center gap-2">
                      <img src={artUrls.bg} alt="Background" className="w-8 h-8 object-cover rounded bg-gray-800 border border-gray-700 flex-shrink-0" />
                      <div className="text-[10px] text-gray-500 leading-tight">
                        <div className="text-gray-300">Background</div>
                        <div>Fills empty sky</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tile palette */}
            <div className="p-3">
              <span className="text-xs font-semibold text-gray-500 uppercase block mb-2">Tiles</span>
              <div className="space-y-1">
                {TILES.map(t => (
                  <button key={t.id} onClick={() => setActive(t.id as TileId)}
                    title={t.desc}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors ${activeTile === t.id ? "bg-violet-600/20 text-violet-300 ring-1 ring-violet-500" : "text-gray-400 hover:bg-gray-800"}`}>
                    <span className="w-4 h-4 rounded flex-shrink-0 border flex items-center justify-center text-[8px] font-bold text-black/60"
                      style={{ background: t.color === "transparent" ? "#0f172a" : t.color, borderColor: t.border }}>
                      {t.symbol}
                    </span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Canvas area */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Canvas toolbar */}
            {level && (
              <div className="flex items-center gap-3 px-4 py-2 border-b border-gray-800 bg-gray-900/60 flex-shrink-0">
                <span className="text-xs text-gray-500">{level.width} × {level.height} tiles</span>
                <span className="text-xs text-gray-600">({level.width * TS}×{level.height * TS}px canvas)</span>
                <div className="flex-1" />
                {showResize ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">Width (cols):</span>
                    <input type="number" min={10} max={200} value={resizeW}
                      onChange={e => setResizeW(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && resizeLevel()}
                      placeholder={String(level.width)}
                      className="w-16 bg-gray-800 text-xs text-gray-200 rounded px-2 py-1 outline-none border border-gray-700 focus:border-violet-500" />
                    <button onClick={resizeLevel} className="text-xs bg-violet-600 hover:bg-violet-500 text-white px-2 py-1 rounded">Apply</button>
                    <button onClick={() => setShowResize(false)} className="text-gray-500 hover:text-gray-300"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <button onClick={() => { setShowResize(true); setResizeW(String(level.width)); }}
                    className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 px-2 py-1 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
                    <Columns className="w-3 h-3" /> Resize level
                  </button>
                )}
              </div>
            )}
            <div className="flex-1 overflow-auto bg-gray-950 p-4 relative">
              {/* Hover tooltip */}
              {hoverTile && (
                <div className="fixed z-50 pointer-events-none px-2 py-1 rounded-lg bg-gray-800 border border-gray-700 text-xs text-gray-200 shadow-lg"
                  style={{ left: hoverTile.x + 14, top: hoverTile.y + 14 }}>
                  <span className="font-semibold">{hoverTile.tile.label}</span>
                  {hoverTile.tile.symbol && <span className="ml-1.5 font-mono text-gray-400">{hoverTile.tile.symbol}</span>}
                  <div className="text-gray-500 text-[10px]">{hoverTile.tile.desc}</div>
                </div>
              )}
              {level ? (
                <canvas ref={canvasRef} className="cursor-crosshair border border-gray-800 rounded-lg"
                  onMouseDown={e => { pushHistory(); startPaint(e); }}
                  onMouseMove={paint}
                  onMouseUp={() => setPainting(false)}
                  onMouseLeave={() => { setPainting(false); setHoverTile(null); }} />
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
