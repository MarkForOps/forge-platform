# AGENT SPEC: Game Version Diff View
**Agent Name:** version-diff-agent
**Reads:** existing platform UI + 22-live-content-updates.md database schema
**Writes:** Version comparison UI, diff rendering, change summary generation
**Depends On:** 22-live-content-updates.md complete

---

## What This Builds

When a designer publishes an update — or when the AI modifies
levels — they need to see exactly what changed between versions.
This spec adds a diff view to the version history panel.

---

## Step 1: Backend Diff Endpoint

Add to `apps/api/src/routes/content.routes.ts`:

```typescript
/**
 * GET /content/:projectId/diff?from=N&to=M
 * Compares two content versions and returns a structured diff.
 */
router.get("/:projectId/diff", requireAuth, async (req, res, next) => {
  try {
    const { from, to } = req.query as { from: string; to: string };

    const [versionA, versionB] = await Promise.all([
      prisma.liveContent.findFirst({
        where: { projectId: req.params.projectId, version: parseInt(from) }
      }),
      prisma.liveContent.findFirst({
        where: { projectId: req.params.projectId, version: parseInt(to) }
      }),
    ]);

    if (!versionA || !versionB) {
      return res.status(404).json({ error: "Version not found" });
    }

    const diff = computeDiff(versionA, versionB);
    res.json({ diff, from: parseInt(from), to: parseInt(to) });
  } catch (err) { next(err); }
});

function computeDiff(a: any, b: any): ContentDiff {
  const levelsA: any[] = Array.isArray(a.levels) ? a.levels : [];
  const levelsB: any[] = Array.isArray(b.levels) ? b.levels : [];

  const levelChanges: LevelChange[] = [];

  const maxLen = Math.max(levelsA.length, levelsB.length);
  for (let i = 0; i < maxLen; i++) {
    const lvlA = levelsA[i];
    const lvlB = levelsB[i];

    if (!lvlA && lvlB) {
      levelChanges.push({ levelId: lvlB.id, type: "added", summary: "New level added" });
    } else if (lvlA && !lvlB) {
      levelChanges.push({ levelId: lvlA.id, type: "removed", summary: "Level removed" });
    } else if (lvlA && lvlB) {
      const tileChanges = countTileChanges(lvlA.tiles, lvlB.tiles);
      const entityChanges = countEntityChanges(lvlA.entities ?? [], lvlB.entities ?? []);

      if (tileChanges > 0 || entityChanges.added > 0 || entityChanges.removed > 0) {
        levelChanges.push({
          levelId: lvlA.id,
          type: "modified",
          summary: buildChangeSummary(tileChanges, entityChanges),
          tileChanges,
          entityChanges,
        });
      }
    }
  }

  // Config diff
  const configChanges = diffObjects(a.config ?? {}, b.config ?? {});

  // String changes
  const stringChanges = diffObjects(a.strings ?? {}, b.strings ?? {});

  return {
    levelChanges,
    configChanges,
    stringChanges,
    totalChanges: levelChanges.length + configChanges.length + stringChanges.length,
    summary: buildOverallSummary(levelChanges, configChanges),
  };
}

function countTileChanges(tilesA: number[][], tilesB: number[][]): number {
  let changes = 0;
  const rows = Math.max(tilesA?.length ?? 0, tilesB?.length ?? 0);
  for (let r = 0; r < rows; r++) {
    const rowA = tilesA?.[r] ?? [];
    const rowB = tilesB?.[r] ?? [];
    const cols = Math.max(rowA.length, rowB.length);
    for (let c = 0; c < cols; c++) {
      if ((rowA[c] ?? 0) !== (rowB[c] ?? 0)) changes++;
    }
  }
  return changes;
}

function countEntityChanges(entA: any[], entB: any[]) {
  const added = entB.filter(b => !entA.some(a => a.col === b.col && a.row === b.row));
  const removed = entA.filter(a => !entB.some(b => a.col === b.col && a.row === b.row));
  return { added: added.length, removed: removed.length };
}

function buildChangeSummary(tiles: number, entities: { added: number; removed: number }): string {
  const parts: string[] = [];
  if (tiles > 0) parts.push(`${tiles} tile${tiles !== 1 ? "s" : ""} changed`);
  if (entities.added > 0) parts.push(`${entities.added} added`);
  if (entities.removed > 0) parts.push(`${entities.removed} removed`);
  return parts.join(", ");
}

function diffObjects(a: Record<string, any>, b: Record<string, any>): string[] {
  const changes: string[] = [];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
      changes.push(key);
    }
  }
  return changes;
}

function buildOverallSummary(levelChanges: LevelChange[], configChanges: string[]): string {
  const parts: string[] = [];
  const modified = levelChanges.filter(l => l.type === "modified").length;
  const added = levelChanges.filter(l => l.type === "added").length;
  const removed = levelChanges.filter(l => l.type === "removed").length;
  if (modified > 0) parts.push(`${modified} level${modified !== 1 ? "s" : ""} modified`);
  if (added > 0) parts.push(`${added} level${added !== 1 ? "s" : ""} added`);
  if (removed > 0) parts.push(`${removed} level${removed !== 1 ? "s" : ""} removed`);
  if (configChanges.length > 0) parts.push(`${configChanges.length} settings changed`);
  return parts.length > 0 ? parts.join(" · ") : "No changes detected";
}

interface LevelChange {
  levelId: number;
  type: "added" | "removed" | "modified";
  summary: string;
  tileChanges?: number;
  entityChanges?: { added: number; removed: number };
}

interface ContentDiff {
  levelChanges: LevelChange[];
  configChanges: string[];
  stringChanges: string[];
  totalChanges: number;
  summary: string;
}
```

---

## Step 2: Diff UI Component

Write `apps/web/src/components/version/VersionDiff.tsx`:

```tsx
export function VersionDiff({ projectId, fromVersion, toVersion, onClose }: {
  projectId: string;
  fromVersion: number;
  toVersion: number;
  onClose: () => void;
}) {
  const [diff, setDiff] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/content/${projectId}/diff?from=${fromVersion}&to=${toVersion}`)
      .then(r => { setDiff(r.data.diff); setLoading(false); });
  }, [projectId, fromVersion, toVersion]);

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl
                      w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <div>
            <h3 className="font-bold">Version Comparison</h3>
            <p className="text-sm text-gray-400">
              v{fromVersion} → v{toVersion}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-xl">×</button>
        </div>

        {/* Summary bar */}
        {diff && (
          <div className="px-5 py-3 bg-gray-800/50 border-b border-gray-800">
            <p className="text-sm text-gray-300">{diff.summary}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {diff.totalChanges} total change{diff.totalChanges !== 1 ? "s" : ""}
            </p>
          </div>
        )}

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-3">
          {loading && (
            <div className="text-center text-gray-500 py-8">Comparing versions...</div>
          )}

          {diff && diff.levelChanges.map((change: any) => (
            <div key={change.levelId}
              className={`p-4 rounded-xl border ${
                change.type === "added"    ? "bg-green-950 border-green-800" :
                change.type === "removed"  ? "bg-red-950 border-red-800" :
                                             "bg-gray-800 border-gray-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full uppercase ${
                  change.type === "added"   ? "bg-green-700 text-green-200" :
                  change.type === "removed" ? "bg-red-700 text-red-200" :
                                             "bg-gray-700 text-gray-300"
                }`}>
                  {change.type}
                </span>
                <span className="font-medium text-sm">Level {change.levelId}</span>
              </div>
              <p className="text-gray-400 text-xs mt-2">{change.summary}</p>
            </div>
          ))}

          {diff && diff.configChanges.length > 0 && (
            <div className="p-4 rounded-xl border bg-amber-950 border-amber-800">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full
                                 uppercase bg-amber-700 text-amber-200">
                  Settings
                </span>
                <span className="font-medium text-sm">Game config changed</span>
              </div>
              <div className="space-y-1">
                {diff.configChanges.map((key: string) => (
                  <p key={key} className="text-amber-300/70 text-xs font-mono">{key}</p>
                ))}
              </div>
            </div>
          )}

          {diff && diff.totalChanges === 0 && (
            <div className="text-center text-gray-500 py-8">
              No differences found between these versions.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
```

---

## Completion Status

Write `version-diff-agent-complete.json`:

```json
{
  "agent": "version-diff-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "endpointAdded": "GET /content/:projectId/diff?from=N&to=M",
  "diffCapabilities": [
    "Level tile changes (count)",
    "Entity additions and removals",
    "Config key changes",
    "String/text changes",
    "Level additions and removals"
  ],
  "uiComponent": "VersionDiff.tsx — opens as modal from version history panel"
}
```
