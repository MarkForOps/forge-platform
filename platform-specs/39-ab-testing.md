# AGENT SPEC: A/B Testing
**Agent Name:** ab-testing-agent
**Reads:** existing platform UI + analytics + 22-live-content-updates.md
**Writes:** Experiment framework, variant assignment, results dashboard
**Depends On:** 17-analytics.md, 22-live-content-updates.md complete

---

## What This Builds

Simple server-side A/B testing for level difficulty, scoring config,
and game settings. A designer creates two variants, the system splits
players 50/50, and the dashboard shows which performs better.

---

## Step 1: Experiment Database Tables

Add to Prisma schema:

```prisma
model Experiment {
  id           String   @id @default(cuid())
  projectId    String
  name         String                       // "Level 5 difficulty test"
  description  String?
  status       String   @default("draft")  // draft | running | complete | stopped
  variantA     Json                         // Control content (subset of LiveContent)
  variantB     Json                         // Test content
  splitPercent Int      @default(50)        // % of players in variant B
  startedAt    DateTime?
  endedAt      DateTime?
  winnerVariant String?                     // "A" | "B" | null
  createdBy    String
  createdAt    DateTime @default(now())

  assignments  ExperimentAssignment[]

  @@index([projectId, status])
}

model ExperimentAssignment {
  id           String     @id @default(cuid())
  experimentId String
  experiment   Experiment @relation(fields: [experimentId], references: [id])
  playerId     String
  variant      String     // "A" | "B"
  assignedAt   DateTime   @default(now())

  @@unique([experimentId, playerId])
  @@index([experimentId, variant])
}
```

---

## Step 2: Variant Assignment Endpoint

Add to `apps/api/src/routes/experiments.routes.ts`:

```typescript
/**
 * GET /experiments/:projectId/assign?playerId=xxx
 * Returns the variant this player should see.
 * Assignment is sticky — same player always gets same variant.
 */
router.get("/:projectId/assign", async (req, res) => {
  const { playerId } = req.query as { playerId: string };

  const experiment = await prisma.experiment.findFirst({
    where: { projectId: req.params.projectId, status: "running" },
  });

  if (!experiment) return res.json({ variant: "A", experimentId: null });

  // Check existing assignment
  const existing = await prisma.experimentAssignment.findUnique({
    where: { experimentId_playerId: { experimentId: experiment.id, playerId } }
  });
  if (existing) return res.json({ variant: existing.variant, experimentId: experiment.id });

  // Assign new player — deterministic based on player ID hash
  const hash = Array.from(playerId).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const variant = (hash % 100) < experiment.splitPercent ? "B" : "A";

  await prisma.experimentAssignment.create({
    data: { experimentId: experiment.id, playerId, variant }
  });

  res.json({ variant, experimentId: experiment.id });
});

/**
 * GET /experiments/:projectId/results/:experimentId
 * Returns completion rates and score averages per variant.
 */
router.get("/:projectId/results/:experimentId", requireAuth, async (req, res, next) => {
  try {
    const [aCount, bCount, aCompletions, bCompletions] = await Promise.all([
      prisma.experimentAssignment.count({ where: { experimentId: req.params.experimentId, variant: "A" } }),
      prisma.experimentAssignment.count({ where: { experimentId: req.params.experimentId, variant: "B" } }),
      prisma.analyticsEvent.count({ where: {
        projectId: req.params.projectId,
        event: "level_complete",
        properties: { path: ["variant"], equals: "A" }
      }}),
      prisma.analyticsEvent.count({ where: {
        projectId: req.params.projectId,
        event: "level_complete",
        properties: { path: ["variant"], equals: "B" }
      }}),
    ]);

    res.json({
      variantA: {
        players: aCount,
        completions: aCompletions,
        completionRate: aCount > 0 ? Math.round((aCompletions / aCount) * 100) : 0,
      },
      variantB: {
        players: bCount,
        completions: bCompletions,
        completionRate: bCount > 0 ? Math.round((bCompletions / bCount) * 100) : 0,
      },
    });
  } catch (err) { next(err); }
});
```

---

## Step 3: Results Dashboard Component

Write `apps/web/src/components/experiments/ExperimentResults.tsx`:

```tsx
export function ExperimentResults({ projectId, experimentId }: {
  projectId: string;
  experimentId: string;
}) {
  const [results, setResults] = useState<any>(null);

  useEffect(() => {
    api.get(`/experiments/${projectId}/results/${experimentId}`)
      .then(r => setResults(r.data));
  }, []);

  if (!results) return null;

  const winner = results.variantB.completionRate > results.variantA.completionRate ? "B" : "A";
  const lift = results.variantA.completionRate > 0
    ? Math.round(((results.variantB.completionRate - results.variantA.completionRate) / results.variantA.completionRate) * 100)
    : 0;

  return (
    <div className="p-4 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {["A", "B"].map(v => {
          const data = v === "A" ? results.variantA : results.variantB;
          const isWinner = v === winner;
          return (
            <div key={v}
              className={`p-4 rounded-xl border text-center ${
                isWinner ? "border-green-700 bg-green-950" : "border-gray-700 bg-gray-900"
              }`}
            >
              <div className="text-xs text-gray-400 mb-1">Variant {v} {isWinner ? "🏆" : ""}</div>
              <div className="text-2xl font-bold font-mono">
                {data.completionRate}%
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {data.completions}/{data.players} completed
              </div>
            </div>
          );
        })}
      </div>
      {Math.abs(lift) > 0 && (
        <p className="text-sm text-center text-gray-400">
          Variant B {lift > 0 ? "outperforms" : "underperforms"} by{" "}
          <span className={lift > 0 ? "text-green-400" : "text-red-400"}>
            {Math.abs(lift)}%
          </span>
        </p>
      )}
    </div>
  );
}
```

---

## Completion Status

Write `ab-testing-agent-complete.json`:
```json
{
  "agent": "ab-testing-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["Experiment", "ExperimentAssignment"],
  "endpointsAdded": [
    "GET /experiments/:projectId/assign",
    "GET /experiments/:projectId/results/:experimentId"
  ],
  "assignmentMethod": "Deterministic hash of playerId — sticky assignment",
  "metrics": ["completion rate", "level fail rate", "session length"]
}
```
