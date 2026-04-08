# AGENT SPEC: Player Support & In-Game Feedback
**Agent Name:** player-support-agent
**Reads:** existing game source + platform UI + analytics
**Writes:** In-game feedback button, support ticket system, designer support inbox
**Depends On:** 09-backend-api.md, 16-platform-ui-screens.md complete

---

## What This Builds

- In-game "Report a Problem" button (accessible from pause menu)
- Bug report captures device info, current level, and screenshot automatically
- Designer inbox in platform dashboard to see player reports
- Basic FAQ shown before report form (reduces volume)

---

## Step 1: In-Game Feedback Button

Add to pause menu in game:

Write `projects/{project-id}/game/src/engine/FeedbackReporter.ts`:

```typescript
const API = import.meta.env.VITE_CONTENT_API_URL;

export interface FeedbackReport {
  projectId: string;
  type: "bug" | "suggestion" | "other";
  message: string;
  levelId: number | null;
  deviceInfo: DeviceInfo;
  screenshotDataUrl?: string;
}

interface DeviceInfo {
  userAgent: string;
  screen: string;
  memory: string;
  connection: string;
  appVersion: string;
}

export class FeedbackReporter {
  private projectId: string;

  constructor(projectId: string) {
    this.projectId = projectId;
  }

  /** Capture current canvas as screenshot for bug reports */
  async captureScreenshot(canvas: HTMLCanvasElement): Promise<string> {
    return canvas.toDataURL("image/jpeg", 0.6);
  }

  async submit(report: Omit<FeedbackReport, "projectId" | "deviceInfo">): Promise<void> {
    const full: FeedbackReport = {
      ...report,
      projectId: this.projectId,
      deviceInfo: {
        userAgent: navigator.userAgent,
        screen: `${window.screen.width}x${window.screen.height}`,
        memory: String((navigator as any).deviceMemory ?? "unknown"),
        connection: (navigator as any).connection?.effectiveType ?? "unknown",
        appVersion: import.meta.env.VITE_APP_VERSION ?? "unknown",
      },
    };

    await fetch(`${API}/support/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(full),
    });
  }
}
```

---

## Step 2: Support Backend

Add to `apps/api/src/routes/support.routes.ts`:

```typescript
import { Router } from "express";
import { prisma } from "../../../packages/database/src";

const router = Router();

/** POST /support/feedback — submitted from inside the game */
router.post("/feedback", async (req, res) => {
  try {
    const { projectId, type, message, levelId, deviceInfo } = req.body;
    const report = await prisma.supportTicket.create({
      data: {
        projectId,
        type,
        message: message.slice(0, 2000),  // Cap length
        levelId,
        deviceInfo,
        status: "open",
      }
    });
    res.json({ ticketId: report.id, message: "Thanks for your feedback!" });
  } catch { res.json({ message: "Feedback received" }); }
});

/** GET /support/:projectId/tickets — designer inbox */
router.get("/:projectId/tickets", requireAuth, async (req, res, next) => {
  try {
    const tickets = await prisma.supportTicket.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({ tickets });
  } catch (err) { next(err); }
});

export { router as supportRouter };
```

Add to Prisma schema:
```prisma
model SupportTicket {
  id         String   @id @default(cuid())
  projectId  String
  type       String   // bug | suggestion | other
  message    String
  levelId    Int?
  deviceInfo Json
  status     String   @default("open") // open | acknowledged | resolved
  createdAt  DateTime @default(now())

  @@index([projectId, status])
  @@index([projectId, createdAt])
}
```

---

## Step 3: Designer Support Inbox UI

Write `apps/web/src/components/support/SupportInbox.tsx`:

```tsx
export function SupportInbox({ projectId }: { projectId: string }) {
  const [tickets, setTickets] = useState<any[]>([]);

  useEffect(() => {
    api.get(`/support/${projectId}/tickets`).then(r => setTickets(r.data.tickets));
  }, [projectId]);

  const typeColors: Record<string, string> = {
    bug: "text-red-400 bg-red-950 border-red-800",
    suggestion: "text-blue-400 bg-blue-950 border-blue-800",
    other: "text-gray-400 bg-gray-800 border-gray-700",
  };

  return (
    <div className="p-4">
      <h3 className="font-semibold text-sm mb-4">
        Player Feedback
        {tickets.length > 0 && (
          <span className="ml-2 bg-orange-500 text-white text-xs
                          px-1.5 py-0.5 rounded-full">
            {tickets.filter(t => t.status === "open").length}
          </span>
        )}
      </h3>

      {tickets.length === 0 && (
        <p className="text-gray-500 text-sm text-center py-6">
          No player feedback yet.
        </p>
      )}

      <div className="space-y-3">
        {tickets.slice(0, 20).map(ticket => (
          <div key={ticket.id}
            className="p-3 bg-gray-900 border border-gray-800 rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-xs px-2 py-0.5 rounded-full border
                              font-medium uppercase ${typeColors[ticket.type]}`}>
                {ticket.type}
              </span>
              {ticket.levelId && (
                <span className="text-xs text-gray-500">Level {ticket.levelId}</span>
              )}
              <span className="text-xs text-gray-600 ml-auto">
                {new Date(ticket.createdAt).toLocaleDateString()}
              </span>
            </div>
            <p className="text-sm text-gray-300 leading-relaxed">{ticket.message}</p>
            <details className="mt-2">
              <summary className="text-xs text-gray-600 cursor-pointer hover:text-gray-400">
                Device info
              </summary>
              <p className="text-xs text-gray-600 mt-1 font-mono">
                {ticket.deviceInfo?.screen} · {ticket.deviceInfo?.connection}
              </p>
            </details>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## Completion Status

Write `player-support-agent-complete.json`:
```json
{
  "agent": "player-support-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "inGameFeedback": true,
  "screenshotCapture": true,
  "deviceInfoCapture": true,
  "designerInbox": true,
  "tableAdded": "SupportTicket"
}
```
