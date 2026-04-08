# AGENT SPEC: Production Error Reporting & Performance Monitoring
**Agent Name:** monitoring-agent
**Reads:** existing game source + apps/api source
**Writes:** Sentry integration in game WebView, performance monitoring, device-model telemetry
**Depends On:** 20-hosting-deployment.md complete

---

## What This Builds

- Sentry error tracking inside the game WebView (catches JS errors on player devices)
- Frame rate monitoring per device model
- Load time tracking
- Crash-free session rate dashboard
- Alerts when error rate spikes after a publish

---

## Step 1: Sentry in the Game WebView

Write `projects/{project-id}/game/src/engine/ErrorReporter.ts`:

```typescript
import * as Sentry from "@sentry/browser";

/**
 * Initializes error reporting for the game.
 * Captures JS exceptions, promise rejections, and manual error reports.
 * Tags each error with device model and game version for triage.
 */
export class ErrorReporter {
  static init(projectId: string): void {
    if (!import.meta.env.VITE_SENTRY_DSN) return;

    Sentry.init({
      dsn: import.meta.env.VITE_SENTRY_DSN,
      environment: import.meta.env.MODE,
      release: `${projectId}@${import.meta.env.VITE_APP_VERSION ?? "1.0.0"}`,
      tracesSampleRate: 0.1,    // 10% of sessions — enough signal without cost
      beforeSend(event) {
        // Strip PII — no user identifiers in error reports
        delete event.user;
        return event;
      },
    });

    // Tag every event with device context
    Sentry.setContext("device", {
      model: this.getDeviceModel(),
      screen: `${window.screen.width}x${window.screen.height}`,
      dpr: window.devicePixelRatio,
      memory: (navigator as any).deviceMemory ?? "unknown",
      connection: (navigator as any).connection?.effectiveType ?? "unknown",
    });

    Sentry.setTag("project_id", projectId);
    Sentry.setTag("platform", this.getPlatform());
  }

  /** Manually report a non-fatal error — use for caught errors you want visibility on */
  static report(error: Error, context?: Record<string, unknown>): void {
    Sentry.withScope(scope => {
      if (context) scope.setContext("extra", context);
      Sentry.captureException(error);
    });
  }

  /** Report a game-specific event (not an error, but worth tracking) */
  static event(name: string, data?: Record<string, unknown>): void {
    Sentry.addBreadcrumb({
      category: "game",
      message: name,
      data,
      level: "info",
    });
  }

  private static getDeviceModel(): string {
    const ua = navigator.userAgent;
    // Extract model from user agent — rough but useful for triage
    const match = ua.match(/\(([^)]+)\)/);
    return match?.[1]?.split(";")[0]?.trim() ?? "unknown";
  }

  private static getPlatform(): string {
    if (/android/i.test(navigator.userAgent)) return "android";
    if (/iphone|ipad/i.test(navigator.userAgent)) return "ios";
    if (window.matchMedia("(display-mode: standalone)").matches) return "pwa";
    return "web";
  }
}
```

Initialize in `main.ts`:
```typescript
ErrorReporter.init(import.meta.env.VITE_PROJECT_ID);
```

---

## Step 2: Frame Rate Monitor

Write `projects/{project-id}/game/src/engine/PerformanceMonitor.ts`:

```typescript
/**
 * Monitors frame rate and reports performance issues.
 * Samples FPS every 5 seconds and sends aggregates every 60 seconds.
 * Identifies devices where the game runs poorly.
 */
export class PerformanceMonitor {
  private samples: number[] = [];
  private lastFrameTime: number = performance.now();
  private lastReportTime: number = performance.now();
  private projectId: string;

  constructor(projectId: string) {
    this.projectId = projectId;
  }

  /** Call at the START of each game loop iteration */
  tick(): void {
    const now = performance.now();
    const delta = now - this.lastFrameTime;
    this.lastFrameTime = now;

    if (delta > 0 && delta < 1000) {
      this.samples.push(1000 / delta);
    }

    // Report every 60 seconds
    if (now - this.lastReportTime > 60000 && this.samples.length > 0) {
      this.report();
      this.lastReportTime = now;
    }
  }

  private report(): void {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)];
    const p5  = sorted[Math.floor(sorted.length * 0.05)]; // Low-end FPS
    const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;

    const report = {
      projectId: this.projectId,
      avgFps: Math.round(avg),
      p50Fps: Math.round(p50),
      p5Fps:  Math.round(p5),       // Low 5% — worst frames
      sampleCount: this.samples.length,
      deviceModel: navigator.userAgent.match(/\(([^)]+)\)/)?.[1]?.split(";")[0]?.trim(),
      timestamp: new Date().toISOString(),
    };

    // Flag poor performance
    if (p5 < 20) {
      ErrorReporter.report(
        new Error(`Low FPS detected: p5=${Math.round(p5)}fps`),
        { performanceReport: report }
      );
    }

    // Send to analytics
    fetch(`/api/analytics/performance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {}); // Non-blocking

    this.samples = [];
  }

  get currentFPS(): number {
    if (this.samples.length === 0) return 60;
    return Math.round(this.samples[this.samples.length - 1]);
  }
}
```

---

## Step 3: Performance Analytics Endpoint

Add to `apps/api/src/routes/analytics.routes.ts`:

```typescript
/** POST /api/analytics/performance */
router.post("/performance", async (req, res) => {
  try {
    const { projectId, avgFps, p5Fps, deviceModel, sampleCount } = req.body;
    await prisma.performanceReport.create({
      data: {
        projectId,
        avgFps: Math.round(avgFps),
        p5Fps: Math.round(p5Fps),
        deviceModel: deviceModel ?? "unknown",
        sampleCount,
        reportedAt: new Date(),
      }
    });
    res.json({ ok: true });
  } catch { res.json({ ok: false }); }
});
```

Add to Prisma schema:
```prisma
model PerformanceReport {
  id           String   @id @default(cuid())
  projectId    String
  avgFps       Int
  p5Fps        Int      // Low 5% frame rate — captures worst case
  deviceModel  String
  sampleCount  Int
  reportedAt   DateTime @default(now())

  @@index([projectId, reportedAt])
  @@index([projectId, p5Fps])
}
```

---

## Step 4: Platform Dashboard — Error Rate Widget

Add to the Studio analytics panel:

```tsx
export function ErrorRateWidget({ projectId }: { projectId: string }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api.get(`/projects/${projectId}/monitoring`).then(r => setData(r.data));
  }, [projectId]);

  if (!data) return null;

  const isHealthy = data.errorRate < 1.0; // Less than 1% error rate

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Game Health</h3>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
          isHealthy ? "bg-green-900 text-green-300" : "bg-red-900 text-red-300"
        }`}>
          {isHealthy ? "Healthy" : "Issues Detected"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3 text-center">
          <div className={`text-xl font-bold font-mono ${
            data.errorRate < 1 ? "text-green-400" : "text-red-400"
          }`}>
            {data.errorRate.toFixed(2)}%
          </div>
          <div className="text-xs text-gray-500 mt-1">Error rate</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3 text-center">
          <div className={`text-xl font-bold font-mono ${
            data.avgFps >= 55 ? "text-green-400" :
            data.avgFps >= 30 ? "text-yellow-400" : "text-red-400"
          }`}>
            {data.avgFps}
          </div>
          <div className="text-xs text-gray-500 mt-1">Avg FPS</div>
        </div>
      </div>

      {data.worstDevices?.length > 0 && (
        <div>
          <p className="text-xs text-gray-500 mb-2">Struggling devices</p>
          {data.worstDevices.slice(0, 3).map((d: any) => (
            <div key={d.model}
              className="flex justify-between text-xs py-1.5
                         border-b border-gray-800 last:border-0">
              <span className="text-gray-400 truncate max-w-[160px]">{d.model}</span>
              <span className="text-red-400 font-mono">{d.p5Fps} fps</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

## New Environment Variable

Add to `.env.example`:
```
VITE_SENTRY_DSN=    # sentry.io → Project → Settings → Client Keys (DSN)
                    # Free tier covers up to 5,000 errors/month
```

---

## Completion Status

Write `monitoring-agent-complete.json`:

```json
{
  "agent": "monitoring-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": [
    "src/engine/ErrorReporter.ts",
    "src/engine/PerformanceMonitor.ts"
  ],
  "sentryIntegrated": true,
  "fpsMonitoring": true,
  "deviceTelemetry": true,
  "alertThreshold": "p5 FPS < 20 triggers Sentry error",
  "dashboardWidget": "ErrorRateWidget added to Studio analytics panel"
}
```
