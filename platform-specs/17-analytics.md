# AGENT SPEC: Analytics — Player + Platform
**Agent Name:** analytics-agent
**Writes:** `packages/analytics/` + embedded analytics in game builds + dashboard in `apps/web/`
**Depends On:** 09-backend-api.md, 10-database.md complete

---

## Part A: In-Game Analytics (embedded in every published game)

Write `packages/analytics/src/GameAnalytics.ts`:

```typescript
/**
 * Lightweight analytics SDK embedded in every game.
 * Sends events to platform API. No third-party tracking.
 * Batches events and sends every 30 seconds or on app background.
 */
export class GameAnalytics {
  private projectId: string;
  private sessionId: string;
  private queue: AnalyticsEvent[] = [];
  private flushInterval: number;

  constructor(projectId: string) {
    this.projectId = projectId;
    this.sessionId = crypto.randomUUID();
    this.flushInterval = window.setInterval(() => this.flush(), 30000);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.flush();
    });
  }

  track(event: string, properties: Record<string, unknown> = {}): void {
    this.queue.push({
      event,
      projectId: this.projectId,
      sessionId: this.sessionId,
      properties,
      timestamp: new Date().toISOString(),
    });
  }

  // Standard game events — call these from game code:
  levelStart(levelId: number): void { this.track("level_start", { levelId }); }
  levelComplete(levelId: number, score: number, timeMs: number): void {
    this.track("level_complete", { levelId, score, timeMs });
  }
  levelFail(levelId: number, reason: string): void {
    this.track("level_fail", { levelId, reason });
  }
  adWatched(placement: string): void { this.track("ad_watched", { placement }); }
  iapPurchased(productId: string, price: number): void {
    this.track("iap_purchased", { productId, price });
  }

  private async flush(): Promise<void> {
    if (!this.queue.length) return;
    const batch = this.queue.splice(0);
    try {
      await fetch(`/api/analytics/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      });
    } catch { this.queue.unshift(...batch); } // re-queue on failure
  }

  destroy(): void { clearInterval(this.flushInterval); this.flush(); }
}

interface AnalyticsEvent {
  event: string;
  projectId: string;
  sessionId: string;
  properties: Record<string, unknown>;
  timestamp: string;
}
```

---

## Part B: Analytics Database Tables

Add to Prisma schema (`packages/database/prisma/schema.prisma`):

```prisma
model AnalyticsEvent {
  id          String   @id @default(cuid())
  projectId   String
  sessionId   String
  event       String
  properties  Json
  timestamp   DateTime
  createdAt   DateTime @default(now())

  @@index([projectId, event])
  @@index([projectId, timestamp])
}

model DailyMetrics {
  id            String   @id @default(cuid())
  projectId     String
  date          DateTime @db.Date
  sessions      Int      @default(0)
  levelsStarted Int      @default(0)
  levelsCompleted Int    @default(0)
  adsWatched    Int      @default(0)
  revenue       Float    @default(0)
  updatedAt     DateTime @updatedAt

  @@unique([projectId, date])
  @@index([projectId])
}
```

Run: `npx prisma migrate dev --name add-analytics`

---

## Part C: Analytics API Endpoint

Add to `apps/api/src/routes/`:

Write `analytics.routes.ts`:
```typescript
import { Router } from "express";
import { prisma } from "../../../packages/database/src";

const router = Router();

/** POST /api/analytics/events — receives batches from games */
router.post("/events", async (req, res) => {
  try {
    const { events } = req.body;
    await prisma.analyticsEvent.createMany({
      data: events.map((e: any) => ({
        projectId: e.projectId,
        sessionId: e.sessionId,
        event: e.event,
        properties: e.properties,
        timestamp: new Date(e.timestamp),
      })),
      skipDuplicates: true,
    });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Failed to record events" }); }
});

/** GET /api/projects/:id/analytics — dashboard data */
router.get("/projects/:id/analytics", async (req, res) => {
  const { id } = req.params;
  const days = parseInt(req.query.days as string) || 30;
  const since = new Date(Date.now() - days * 86400000);

  const [sessions, completions, fails, revenue] = await Promise.all([
    prisma.analyticsEvent.count({ where: { projectId: id, event: "level_start", timestamp: { gte: since } } }),
    prisma.analyticsEvent.count({ where: { projectId: id, event: "level_complete", timestamp: { gte: since } } }),
    prisma.analyticsEvent.count({ where: { projectId: id, event: "level_fail", timestamp: { gte: since } } }),
    prisma.analyticsEvent.findMany({ where: { projectId: id, event: "iap_purchased", timestamp: { gte: since } }, select: { properties: true } }),
  ]);

  const totalRevenue = (revenue as any[]).reduce((sum, e) => sum + ((e.properties as any).price ?? 0), 0);
  const completionRate = sessions > 0 ? Math.round((completions / sessions) * 100) : 0;

  res.json({ sessions, completions, fails, completionRate, totalRevenue, days });
});

export { router as analyticsRouter };
```

---

## Part D: Analytics Dashboard Component

Write `apps/web/src/components/analytics/AnalyticsDashboard.tsx`:

```tsx
export function AnalyticsDashboard({ projectId }: { projectId: string }) {
  const [data, setData] = useState<any>(null);
  const [days, setDays] = useState(7);

  useEffect(() => {
    api.get(`/projects/${projectId}/analytics?days=${days}`)
      .then(r => setData(r.data));
  }, [projectId, days]);

  if (!data) return <div className="text-gray-500 text-sm p-4">Loading analytics...</div>;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Analytics</h3>
        <select value={days} onChange={e => setDays(Number(e.target.value))}
          className="bg-gray-800 border border-gray-700 rounded text-xs p-1 text-gray-300">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {[
          { label: "Sessions", value: data.sessions, color: "text-blue-400" },
          { label: "Completion", value: `${data.completionRate}%`, color: "text-green-400" },
          { label: "Fails", value: data.fails, color: "text-red-400" },
          { label: "Revenue", value: `$${data.totalRevenue.toFixed(2)}`, color: "text-yellow-400" },
        ].map(m => (
          <div key={m.label} className="bg-gray-900 border border-gray-800 rounded-lg p-3 text-center">
            <div className={`text-xl font-bold font-mono ${m.color}`}>{m.value}</div>
            <div className="text-xs text-gray-500 mt-1">{m.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
```
