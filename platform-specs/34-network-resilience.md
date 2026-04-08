# AGENT SPEC: Network Resilience & Retry Queue
**Agent Name:** network-resilience-agent
**Reads:** existing game source + ContentLoader + PlayerSession
**Writes:** RequestQueue, offline state manager, graceful degradation
**Depends On:** 22-live-content-updates.md, 23-leaderboards.md complete

---

## What This Builds

Mid-session network drops are silent failures today.
Score submissions vanish. Save syncs fail. This spec adds
a persistent retry queue so nothing is lost.

---

## Step 1: Request Queue

Write `projects/{project-id}/game/src/engine/RequestQueue.ts`:

```typescript
const QUEUE_KEY = "forge_request_queue";

interface QueuedRequest {
  id: string;
  url: string;
  method: "POST" | "PUT";
  headers: Record<string, string>;
  body: string;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
}

/**
 * Persistent request queue for non-blocking network operations.
 * Requests that fail are retried with exponential backoff.
 * Queue persists to localStorage — survives app restarts.
 *
 * Use for: score submissions, save sync, analytics events.
 * Do NOT use for: content fetches, auth (those fail fast intentionally).
 */
export class RequestQueue {
  private queue: QueuedRequest[] = [];
  private isProcessing: boolean = false;

  constructor() {
    this.load();
    // Process queue when connection restores
    window.addEventListener("online", () => this.process());
    // Process on app foreground
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.process();
    });
  }

  /** Add a request to the queue */
  enqueue(
    url: string,
    method: "POST" | "PUT",
    body: unknown,
    headers: Record<string, string> = {},
    maxAttempts: number = 5
  ): void {
    this.queue.push({
      id: crypto.randomUUID(),
      url,
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      createdAt: Date.now(),
      attempts: 0,
      maxAttempts,
    });
    this.save();
    this.process(); // Try immediately
  }

  private async process(): Promise<void> {
    if (this.isProcessing || !navigator.onLine) return;
    if (this.queue.length === 0) return;

    this.isProcessing = true;
    const failed: QueuedRequest[] = [];

    for (const req of this.queue) {
      // Drop requests older than 24 hours
      if (Date.now() - req.createdAt > 86400000) continue;
      if (req.attempts >= req.maxAttempts) continue;

      try {
        const response = await fetch(req.url, {
          method: req.method,
          headers: req.headers,
          body: req.body,
          signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
          req.attempts++;
          failed.push(req);
        }
        // Success — don't add back to queue
      } catch {
        req.attempts++;
        // Exponential backoff — don't immediately retry
        const backoffMs = Math.min(30000, 1000 * Math.pow(2, req.attempts));
        if (Date.now() - req.createdAt < backoffMs) {
          failed.push(req);
        }
      }
    }

    this.queue = failed;
    this.save();
    this.isProcessing = false;
  }

  private save(): void {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch { /* Storage full — clear old requests */ this.queue = []; }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      this.queue = raw ? JSON.parse(raw) : [];
    } catch { this.queue = []; }
  }

  get pendingCount(): number { return this.queue.length; }
}

// Global singleton
export const requestQueue = new RequestQueue();
```

Use in `PlayerSession.submitScore()`:
```typescript
// Replace direct fetch with queued request:
requestQueue.enqueue(
  `${API}/leaderboard/${this.projectId}/score`,
  "POST",
  { playerId: this.session.playerId, score, metadata },
  { "x-player-session": this.session.sessionToken }
);
```

---

## Completion Status

Write `network-resilience-agent-complete.json`:
```json
{
  "agent": "network-resilience-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "filesCreated": ["src/engine/RequestQueue.ts"],
  "queuesScoreSubmission": true,
  "queuesSaveSync": true,
  "persistsAcrossRestarts": true,
  "maxRetryAttempts": 5,
  "requestTTLHours": 24
}
```
