# AGENT SPEC: Game Retirement Flow
**Agent Name:** retirement-agent
**Reads:** existing platform UI + backend API + store publishing spec
**Writes:** Retirement UI, player notification, data archival, store removal flow
**Depends On:** 06-store-publishing.md, 17-analytics.md, 18-creator-payouts.md complete

---

## What This Builds

A graceful off-ramp when a designer wants to stop supporting a game.
Covers: player notification, active subscription handling, store removal
checklist, data archival, and GDPR-compliant data deletion.

---

## Step 1: Retirement State Machine

Add to Prisma schema:

```prisma
model ProjectRetirement {
  id              String    @id @default(cuid())
  projectId       String    @unique
  initiatedBy     String
  initiatedAt     DateTime  @default(now())
  notifiedAt      DateTime?
  removedFromStore DateTime?
  dataArchivedAt  DateTime?
  completedAt     DateTime?
  status          String    @default("initiated")
  // initiated → notifying → store-removal → archiving → complete
  playerNotice    String    @default("This game is being retired.")
  retireDate      DateTime  // When the game goes offline
}
```

---

## Step 2: Retirement API

Add to `apps/api/src/routes/projects.routes.ts`:

```typescript
/** POST /projects/:id/retire — initiate retirement */
router.post("/:id/retire", requireAuth, async (req, res, next) => {
  try {
    const { retireDate, playerNotice } = req.body;

    // Validate: at least 30 days notice for games with active players
    const recentPlayers = await prisma.analyticsEvent.count({
      where: {
        projectId: req.params.id,
        event: "level_start",
        timestamp: { gte: new Date(Date.now() - 30 * 86400000) }
      }
    });

    const minimumNoticeDays = recentPlayers > 100 ? 30 : 7;
    const retireDateParsed = new Date(retireDate);
    const noticeDays = (retireDateParsed.getTime() - Date.now()) / 86400000;

    if (noticeDays < minimumNoticeDays) {
      return res.status(400).json({
        error: `Games with ${recentPlayers} recent players require ${minimumNoticeDays} days notice`
      });
    }

    const retirement = await prisma.projectRetirement.create({
      data: {
        projectId: req.params.id,
        initiatedBy: req.userId!,
        retireDate: retireDateParsed,
        playerNotice: playerNotice ?? "This game is being retired.",
        status: "initiated",
      }
    });

    // Update project status
    await prisma.project.update({
      where: { id: req.params.id },
      data: { status: "RETIRING" }
    });

    res.json({ retirement, message: `Game will be retired on ${retireDate}` });
  } catch (err) { next(err); }
});

/** POST /projects/:id/retire/cancel — cancel retirement */
router.post("/:id/retire/cancel", requireAuth, async (req, res, next) => {
  try {
    await prisma.projectRetirement.deleteMany({ where: { projectId: req.params.id } });
    await prisma.project.update({
      where: { id: req.params.id },
      data: { status: "PUBLISHED" }
    });
    res.json({ message: "Retirement cancelled" });
  } catch (err) { next(err); }
});
```

---

## Step 3: Retirement Warning Banner in Game

The content system (spec 22) can push a retirement notice to players.
This shows automatically when a retirement is scheduled.

Add to `ContentLoader.ts` — merge retirement notice:

```typescript
// After loading content, check for scheduled retirement:
async checkRetirement(projectId: string): Promise<string | null> {
  try {
    const res = await fetch(`${CONTENT_API}/projects/${projectId}/retirement-status`);
    if (!res.ok) return null;
    const { retireDate, notice } = await res.json();
    return retireDate ? notice : null;
  } catch { return null; }
}
```

Show in game via `MenuScene`:
```typescript
const retirementNotice = await contentLoader.checkRetirement(PROJECT_ID);
if (retirementNotice) {
  this.showNotice = retirementNotice; // Renders orange banner on menu
}
```

---

## Step 4: Retirement Checklist UI

Write `apps/web/src/components/retirement/RetirementFlow.tsx`:

```tsx
const CHECKLIST_ITEMS = [
  { id: "notice",    label: "Player notice published in-game",       auto: true  },
  { id: "store",     label: "Removed from App Store / Play Store",   auto: false },
  { id: "subs",      label: "Active subscriptions cancelled",        auto: false },
  { id: "payouts",   label: "Final creator payout processed",        auto: true  },
  { id: "archive",   label: "Game data archived (90 days)",          auto: true  },
  { id: "gdpr",      label: "Player data deletion requests honored", auto: true  },
];

export function RetirementFlow({ projectId }: { projectId: string }) {
  const [step, setStep] = useState<"confirm" | "checklist" | "complete">("confirm");
  const [retireDate, setRetireDate] = useState("");
  const [notice, setNotice] = useState("This game is being retired. Thank you for playing!");
  const [checked, setChecked] = useState<Set<string>>(new Set());

  async function initiateRetirement() {
    await api.post(`/projects/${projectId}/retire`, { retireDate, playerNotice: notice });
    setStep("checklist");
  }

  if (step === "confirm") return (
    <div className="p-6 space-y-6">
      <div className="bg-red-950 border border-red-800 rounded-xl p-4">
        <h3 className="font-bold text-red-300 mb-2">⚠ Retiring a game is permanent</h3>
        <p className="text-red-400 text-sm">
          Players will see a notice. The game will be removed from stores.
          This cannot be undone without resubmitting to app stores.
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-sm text-gray-400 block mb-1">Retirement date</label>
          <input
            type="date"
            value={retireDate}
            min={new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]}
            onChange={e => setRetireDate(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm w-full outline-none"
          />
        </div>
        <div>
          <label className="text-sm text-gray-400 block mb-1">Message to players</label>
          <textarea
            value={notice}
            onChange={e => setNotice(e.target.value)}
            rows={3}
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm w-full outline-none resize-none"
          />
        </div>
      </div>

      <button
        onClick={initiateRetirement}
        disabled={!retireDate}
        className="w-full bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white py-3 rounded-xl font-semibold text-sm"
      >
        Begin Retirement Process
      </button>
    </div>
  );

  return (
    <div className="p-6 space-y-4">
      <h3 className="font-bold">Retirement Checklist</h3>
      {CHECKLIST_ITEMS.map(item => (
        <div key={item.id}
          className="flex items-center gap-3 p-3 bg-gray-900 border border-gray-800 rounded-lg">
          <div
            onClick={() => !item.auto && setChecked(prev => {
              const next = new Set(prev);
              next.has(item.id) ? next.delete(item.id) : next.add(item.id);
              return next;
            })}
            className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
              checked.has(item.id) || item.auto
                ? "bg-green-600 border-green-600 text-white"
                : "border-gray-600"
            }`}
          >
            {(checked.has(item.id) || item.auto) && "✓"}
          </div>
          <span className="text-sm flex-1">{item.label}</span>
          {item.auto && (
            <span className="text-xs text-gray-500">Automatic</span>
          )}
        </div>
      ))}
    </div>
  );
}
```

---

## Completion Status

Write `retirement-agent-complete.json`:
```json
{
  "agent": "retirement-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tableAdded": "ProjectRetirement",
  "minimumNoticeDays": { "smallGames": 7, "activeGames": 30 },
  "inGameNotice": true,
  "checklistUI": true,
  "dataArchival": "90 days after retirement date",
  "gdprCompliant": true
}
```
