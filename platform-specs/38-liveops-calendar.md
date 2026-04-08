# AGENT SPEC: LiveOps Event Calendar
**Agent Name:** liveops-agent
**Reads:** existing platform UI + 22-live-content-updates.md
**Writes:** Event calendar UI, scheduled content activation, event templates
**Depends On:** 22-live-content-updates.md complete

---

## What This Builds

Seasonal events (Halloween levels, Christmas skins, limited-time challenges)
are one of the highest-leverage retention tools in mobile gaming.
This spec adds a visual event calendar to the platform where designers
schedule content to go live and expire automatically.

---

## Step 1: Event Database Tables

Add to Prisma schema:

```prisma
model LiveOpsEvent {
  id           String   @id @default(cuid())
  projectId    String
  name         String                         // "Halloween Update"
  description  String?
  type         String                         // "seasonal" | "challenge" | "limited-time"
  startsAt     DateTime
  endsAt       DateTime
  contentPatch Json                           // Partial LiveContent to merge during event
  isActive     Boolean  @default(false)
  createdBy    String
  createdAt    DateTime @default(now())

  @@index([projectId, startsAt])
  @@index([projectId, isActive])
}
```

---

## Step 2: Event Activation Worker

Add to `apps/api/src/workers/liveops.worker.ts`:

```typescript
/**
 * Runs every 5 minutes via cron.
 * Activates events that should be live, deactivates events that have expired.
 * When an event is active, its contentPatch is merged into the live content.
 */
export async function processLiveOpsEvents(): Promise<void> {
  const now = new Date();

  // Find events that should activate
  const toActivate = await prisma.liveOpsEvent.findMany({
    where: {
      isActive: false,
      startsAt: { lte: now },
      endsAt: { gt: now },
    }
  });

  for (const event of toActivate) {
    // Merge event content patch into live content
    const liveContent = await prisma.liveContent.findFirst({
      where: { projectId: event.projectId, isActive: true },
      orderBy: { version: "desc" },
    });

    if (liveContent) {
      const merged = deepMerge(liveContent, event.contentPatch as object);
      const current = await prisma.liveContent.findFirst({
        where: { projectId: event.projectId },
        orderBy: { version: "desc" },
      });

      await prisma.liveContent.updateMany({
        where: { projectId: event.projectId, isActive: true },
        data: { isActive: false },
      });

      await prisma.liveContent.create({
        data: {
          ...merged,
          id: undefined,
          version: (current?.version ?? 0) + 1,
          publishedBy: "liveops-system",
          publishedAt: now,
          isActive: true,
        }
      });
    }

    await prisma.liveOpsEvent.update({
      where: { id: event.id },
      data: { isActive: true },
    });

    console.log(`Activated LiveOps event: ${event.name} for project ${event.projectId}`);
  }

  // Deactivate expired events
  const toDeactivate = await prisma.liveOpsEvent.findMany({
    where: { isActive: true, endsAt: { lte: now } }
  });

  for (const event of toDeactivate) {
    // Revert to most recent non-event content
    // (implementation: republish last draft or previous version)
    await prisma.liveOpsEvent.update({
      where: { id: event.id },
      data: { isActive: false },
    });
    console.log(`Expired LiveOps event: ${event.name}`);
  }
}

function deepMerge(target: object, source: object): object {
  const result = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      (result as any)[key] = deepMerge((result as any)[key] ?? {}, value);
    } else {
      (result as any)[key] = value;
    }
  }
  return result;
}
```

---

## Step 3: Event Calendar UI

Write `apps/web/src/components/liveops/EventCalendar.tsx`:

```tsx
export function EventCalendar({ projectId }: { projectId: string }) {
  const [events, setEvents] = useState<LiveOpsEvent[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    api.get(`/projects/${projectId}/liveops`).then(r => setEvents(r.data.events));
  }, [projectId]);

  const EVENT_TEMPLATES = [
    { name: "Halloween", emoji: "🎃", color: "orange", durationDays: 14 },
    { name: "Christmas", emoji: "🎄", color: "green",  durationDays: 21 },
    { name: "New Year",  emoji: "🎆", color: "blue",   durationDays: 7  },
    { name: "Spring",    emoji: "🌸", color: "pink",   durationDays: 14 },
    { name: "Custom",    emoji: "⭐", color: "gray",   durationDays: 7  },
  ];

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">LiveOps Events</h3>
        <button
          onClick={() => setShowCreate(true)}
          className="text-xs bg-orange-500 text-white px-3 py-1.5 rounded-lg"
        >
          + New Event
        </button>
      </div>

      {events.length === 0 && (
        <div className="text-center py-8 text-gray-500 text-sm">
          <div className="text-3xl mb-2">📅</div>
          No events scheduled yet.
          Add a seasonal event to boost player retention.
        </div>
      )}

      {events.map(event => {
        const now = new Date();
        const starts = new Date(event.startsAt);
        const ends = new Date(event.endsAt);
        const isLive = event.isActive;
        const isPast = ends < now;
        const isUpcoming = starts > now;

        return (
          <div key={event.id}
            className={`p-3 rounded-xl border ${
              isLive     ? "bg-green-950 border-green-700" :
              isUpcoming ? "bg-gray-800 border-gray-700" :
                           "bg-gray-900 border-gray-800 opacity-60"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm">{event.name}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${
                isLive     ? "bg-green-700 text-green-200" :
                isUpcoming ? "bg-gray-700 text-gray-300" :
                             "bg-gray-800 text-gray-500"
              }`}>
                {isLive ? "LIVE" : isUpcoming ? "SCHEDULED" : "ENDED"}
              </span>
            </div>
            <div className="text-xs text-gray-400 mt-1">
              {starts.toLocaleDateString()} → {ends.toLocaleDateString()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

---

## Completion Status

Write `liveops-agent-complete.json`:
```json
{
  "agent": "liveops-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["LiveOpsEvent"],
  "workerAdded": "liveops.worker.ts — runs every 5 minutes",
  "uiComponent": "EventCalendar.tsx",
  "eventTemplates": ["Halloween", "Christmas", "New Year", "Spring", "Custom"],
  "autoActivation": true,
  "autoExpiry": true
}
```
