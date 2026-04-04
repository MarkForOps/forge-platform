# AGENT SPEC: Level Editor Component
**Agent Name:** level-editor-agent
**Reads:** This file + `gdd.json` + genre engine module
**Writes:** `apps/web/src/components/editor/LevelEditor.tsx` + supporting files
**Depends On:** 08-platform-ui.md complete, genre engine complete
**Integrates With:** Platform studio UI (appears as a panel within the main game editor)

---

## Your Job

Build the in-browser level editor React component. This is a canvas-based tile painter that a vibe game designer uses to modify AI-generated levels. It reads and writes `PlatformerLevel` (or equivalent) JSON. No code exposure to the user.

The prototype HTML file at `/mnt/user-data/outputs/level-editor.html` shows the exact target UX — reproduce this as a React component.

---

## Step 1: Level Editor File Structure

```
apps/web/src/components/editor/
  LevelEditor.tsx          ← Main component (canvas + panels)
  LevelCanvas.tsx          ← Canvas rendering + mouse handling
  TilePalette.tsx          ← Left panel: tile + entity picker
  LevelProperties.tsx      ← Right panel: settings + stats
  AILevelBar.tsx           ← Top AI instruction input
  useLevelEditor.ts        ← All state + history management
  levelEditor.types.ts     ← TypeScript types for editor state
```

---

## Step 2: Editor Types

Write `apps/web/src/components/editor/levelEditor.types.ts`:

```typescript
export type EditorTool = "paint" | "fill" | "erase" | "select";

export type EditorTileType = 0 | 1 | 2 | 3 | 4;
// 0=air, 1=solid, 2=platform(one-way), 3=hazard, 4=exit

export type EntityType = "player" | "enemy" | "acorn" | "gem" | "checkpoint";

export interface PlacedEntity {
  id: string;
  type: EntityType;
  col: number;
  row: number;
}

export interface EditorLevel {
  id: number;
  name: string;
  cols: number;
  rows: number;
  tileSize: number;       // logical pixels per tile (e.g. 32)
  tiles: EditorTileType[][];
  entities: PlacedEntity[];
  settings: {
    parTime: number;      // seconds
    lives: number;
    musicTrack: string;
  };
}

export interface EditorHistoryEntry {
  tiles: EditorTileType[][];
  entities: PlacedEntity[];
}

export interface LevelStats {
  solidTiles: number;
  enemies: number;
  collectibles: number;
  maxScore: number;
  difficultyPercent: number;
}
```

---

## Step 3: useLevelEditor Hook

Write `apps/web/src/components/editor/useLevelEditor.ts`:

```typescript
import { useState, useCallback, useRef } from "react";
import type { EditorLevel, EditorTool, EditorTileType, EntityType, PlacedEntity, LevelStats, EditorHistoryEntry } from "./levelEditor.types";
import { api } from "../../lib/api";
import scoringConfig from "../../../../projects/__TEMPLATE__/scoring-config.json";

const MAX_HISTORY = 50;

export function useLevelEditor(projectId: string, levelId: number) {
  const [level, setLevel] = useState<EditorLevel | null>(null);
  const [tool, setTool] = useState<EditorTool>("paint");
  const [selectedTile, setSelectedTile] = useState<EditorTileType>(1);
  const [selectedEntity, setSelectedEntity] = useState<EntityType | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const history = useRef<EditorHistoryEntry[]>([]);
  const historyIndex = useRef(-1);

  const loadLevel = useCallback(async (id: number) => {
    const { data } = await api.get(`/projects/${projectId}/levels/${id}`);
    const loaded: EditorLevel = data.level;
    setLevel(loaded);
    history.current = [{ tiles: loaded.tiles.map(r => [...r]), entities: [...loaded.entities] }];
    historyIndex.current = 0;
  }, [projectId]);

  const saveToHistory = useCallback((l: EditorLevel) => {
    const entry: EditorHistoryEntry = {
      tiles: l.tiles.map(r => [...r]),
      entities: [...l.entities],
    };
    history.current = history.current.slice(0, historyIndex.current + 1);
    history.current.push(entry);
    if (history.current.length > MAX_HISTORY) history.current.shift();
    historyIndex.current = history.current.length - 1;
  }, []);

  const paintTile = useCallback((col: number, row: number) => {
    setLevel(prev => {
      if (!prev) return prev;
      if (col < 0 || col >= prev.cols || row < 0 || row >= prev.rows) return prev;
      const newTiles = prev.tiles.map(r => [...r]);

      if (selectedEntity) {
        // Place entity — remove existing at cell, remove duplicate player
        const filtered = prev.entities.filter(e => {
          if (e.col === col && e.row === row) return false;
          if (selectedEntity === "player" && e.type === "player") return false;
          return true;
        });
        const newEntities = [...filtered, {
          id: `${selectedEntity}-${Date.now()}`,
          type: selectedEntity,
          col, row,
        }];
        const updated = { ...prev, entities: newEntities };
        saveToHistory(updated);
        return updated;
      } else {
        newTiles[row][col] = tool === "erase" ? 0 : selectedTile;
        const updated = { ...prev, tiles: newTiles };
        saveToHistory(updated);
        return updated;
      }
    });
  }, [selectedTile, selectedEntity, tool, saveToHistory]);

  const floodFill = useCallback((col: number, row: number) => {
    setLevel(prev => {
      if (!prev) return prev;
      const target = prev.tiles[row][col];
      if (target === selectedTile) return prev;
      const newTiles = prev.tiles.map(r => [...r]);

      const fill = (c: number, r: number) => {
        if (c < 0 || c >= prev.cols || r < 0 || r >= prev.rows) return;
        if (newTiles[r][c] !== target) return;
        newTiles[r][c] = selectedTile;
        fill(c + 1, r); fill(c - 1, r); fill(c, r + 1); fill(c, r - 1);
      };
      fill(col, row);
      const updated = { ...prev, tiles: newTiles };
      saveToHistory(updated);
      return updated;
    });
  }, [selectedTile, saveToHistory]);

  const undo = useCallback(() => {
    if (historyIndex.current <= 0) return;
    historyIndex.current--;
    const entry = history.current[historyIndex.current];
    setLevel(prev => prev ? { ...prev, tiles: entry.tiles.map(r => [...r]), entities: [...entry.entities] } : prev);
  }, []);

  const redo = useCallback(() => {
    if (historyIndex.current >= history.current.length - 1) return;
    historyIndex.current++;
    const entry = history.current[historyIndex.current];
    setLevel(prev => prev ? { ...prev, tiles: entry.tiles.map(r => [...r]), entities: [...entry.entities] } : prev);
  }, []);

  const saveLevel = useCallback(async () => {
    if (!level) return;
    setIsSaving(true);
    try {
      await api.put(`/projects/${projectId}/levels/${level.id}`, { level });
    } finally {
      setIsSaving(false);
    }
  }, [level, projectId]);

  const applyAI = useCallback(async (instruction: string) => {
    if (!level) return;
    setAiLoading(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/levels/${level.id}/ai-edit`, {
        instruction,
        currentLevel: level,
      });
      setLevel(data.updatedLevel);
      saveToHistory(data.updatedLevel);
    } finally {
      setAiLoading(false);
    }
  }, [level, projectId, saveToHistory]);

  const computeStats = useCallback((l: EditorLevel): LevelStats => {
    let solid = 0, enemies = 0, acorns = 0, gems = 0, hazards = 0;
    for (const row of l.tiles) for (const t of row) {
      if (t === 1 || t === 2) solid++;
      if (t === 3) hazards++;
    }
    for (const e of l.entities) {
      if (e.type === "enemy") enemies++;
      if (e.type === "acorn") acorns++;
      if (e.type === "gem") gems++;
    }
    const acornPts = scoringConfig?.collectiblePoints?.acorn ?? 10;
    const gemPts = scoringConfig?.collectiblePoints?.gem ?? 50;
    const maxScore = acorns * acornPts + gems * gemPts + (scoringConfig?.timeBonusMax ?? 500);
    const difficultyPercent = Math.min(100, enemies * 15 + hazards * 8);
    return { solidTiles: solid, enemies, collectibles: acorns + gems, maxScore, difficultyPercent };
  }, []);

  return {
    level, loadLevel, tool, setTool, selectedTile, setSelectedTile,
    selectedEntity, setSelectedEntity, zoom, setZoom,
    paintTile, floodFill, undo, redo, saveLevel, applyAI,
    isSaving, aiLoading, computeStats,
  };
}
```

---

## Step 4: LevelCanvas Component

Write `apps/web/src/components/editor/LevelCanvas.tsx`:

```tsx
import { useRef, useEffect, useCallback } from "react";
import type { EditorLevel, EditorTool, EntityType } from "./levelEditor.types";

const TILE_COLORS = ["transparent", "#4a6340", "#8B5E3C", "#cc3333", "#fbbf24"];
const TILE_TOP = ["transparent", "#6a8a55", "#a0714a", "#ff4444", "#ffd700"];
const ENTITY_ICONS: Record<EntityType, string> = {
  player: "🦊", enemy: "🦉", acorn: "🌰", gem: "💎", checkpoint: "🏁"
};

interface LevelCanvasProps {
  level: EditorLevel;
  tool: EditorTool;
  zoom: number;
  onPaint: (col: number, row: number) => void;
  onFloodFill: (col: number, row: number) => void;
  onCursorMove: (col: number, row: number) => void;
}

export function LevelCanvas({ level, tool, zoom, onPaint, onFloodFill, onCursorMove }: LevelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const ts = level.tileSize * zoom;

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = level.cols * ts;
    canvas.height = level.rows * ts;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Sky background
    ctx.fillStyle = "#1a3a5c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Tiles
    for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols; c++) {
        const t = level.tiles[r][c];
        if (!t) continue;
        const x = c * ts, y = r * ts;
        ctx.fillStyle = TILE_COLORS[t];
        if (t === 2) {
          ctx.fillRect(x, y, ts, ts * 0.25);
          ctx.fillStyle = TILE_TOP[t];
          ctx.fillRect(x, y, ts, ts * 0.1);
        } else {
          ctx.fillRect(x, y, ts, ts);
          const above = r > 0 && level.tiles[r - 1][c] !== 1;
          if (t === 1 && above) {
            ctx.fillStyle = TILE_TOP[t];
            ctx.fillRect(x, y, ts, ts * 0.12);
          }
        }
      }
    }

    // Grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 0.5;
    for (let c = 0; c <= level.cols; c++) {
      ctx.beginPath(); ctx.moveTo(c * ts, 0); ctx.lineTo(c * ts, canvas.height); ctx.stroke();
    }
    for (let r = 0; r <= level.rows; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * ts); ctx.lineTo(canvas.width, r * ts); ctx.stroke();
    }

    // Entities
    ctx.font = `${ts * 0.65}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const e of level.entities) {
      ctx.fillText(ENTITY_ICONS[e.type], e.col * ts + ts / 2, e.row * ts + ts / 2);
    }

    // Column numbers
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.font = `${ts * 0.25}px DM Mono, monospace`;
    for (let c = 0; c < level.cols; c += 5) {
      ctx.fillText(String(c), c * ts + ts / 2, ts * 0.3);
    }
  }, [level, ts]);

  useEffect(() => { render(); }, [render]);

  const getCell = (e: React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      col: Math.floor((e.clientX - rect.left) / (ts * (rect.width / (level.cols * ts)))),
      row: Math.floor((e.clientY - rect.top) / (ts * (rect.height / (level.rows * ts)))),
    };
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", cursor: tool === "erase" ? "cell" : "crosshair", imageRendering: "pixelated" }}
      onMouseDown={(e) => {
        isDrawing.current = true;
        const { col, row } = getCell(e);
        if (tool === "fill") onFloodFill(col, row);
        else onPaint(col, row);
      }}
      onMouseMove={(e) => {
        const { col, row } = getCell(e);
        onCursorMove(col, row);
        if (isDrawing.current && tool !== "fill") onPaint(col, row);
      }}
      onMouseUp={() => { isDrawing.current = false; }}
      onMouseLeave={() => { isDrawing.current = false; }}
      onContextMenu={(e) => { e.preventDefault(); isDrawing.current = true; onPaint(getCell(e).col, getCell(e).row); }}
    />
  );
}
```

---

## Step 5: AI Level Edit Backend Endpoint

Add to `apps/api/src/routes/levels.routes.ts`:

```typescript
/** POST /projects/:id/levels/:levelId/ai-edit */
router.post("/:id/levels/:levelId/ai-edit", requireAuth, async (req, res, next) => {
  try {
    const { instruction, currentLevel } = req.body;
    const Anthropic = require("@anthropic-ai/sdk");
    const client = new Anthropic.default();

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4000,
      system: `You are a level designer for a mobile platformer game.
You receive a level in JSON format and a plain-English instruction.
Return ONLY valid JSON matching the exact same schema as the input level.
Apply the requested change precisely. Do not add commentary.
Valid tile values: 0=air, 1=solid, 2=platform(one-way), 3=hazard, 4=exit.
Valid entity types: player, enemy, acorn, gem, checkpoint.`,
      messages: [{
        role: "user",
        content: `Current level:\n${JSON.stringify(currentLevel, null, 2)}\n\nInstruction: ${instruction}\n\nReturn the updated level JSON only.`
      }]
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";
    const jsonStr = text.replace(/```json\n?|```/g, "").trim();
    const updatedLevel = JSON.parse(jsonStr);

    res.json({ updatedLevel });
  } catch (err) { next(err); }
});
```

---

## Step 6: Write Completion Status

Write `apps/web/src/components/editor/level-editor-agent-complete.json`:
```json
{
  "agent": "level-editor-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "componentsBuilt": ["LevelEditor", "LevelCanvas", "TilePalette", "LevelProperties", "AILevelBar"],
  "hooksBuilt": ["useLevelEditor"],
  "backendEndpoint": "POST /projects/:id/levels/:levelId/ai-edit"
}
```
