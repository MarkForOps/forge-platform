/**
 * LiveOps Worker (Spec 38)
 *
 * Runs on a 1-minute interval; activates and deactivates LiveOpsEvents
 * based on their startsAt / endsAt windows.
 *
 * Call startLiveOpsWorker() once from app bootstrap.
 */

import { prisma } from "@forge/database";

let _timer: ReturnType<typeof setInterval> | null = null;

async function tick() {
  const now = new Date();
  try {
    // Activate events whose window has started and are not yet active
    const toActivate = await prisma.liveOpsEvent.findMany({
      where: { isActive: false, startsAt: { lte: now }, endsAt: { gt: now } },
    });
    if (toActivate.length > 0) {
      await prisma.liveOpsEvent.updateMany({
        where: { id: { in: toActivate.map(e => e.id) } },
        data:  { isActive: true },
      });
      console.log(`[LiveOps] activated ${toActivate.length} event(s):`, toActivate.map(e => e.name));
    }

    // Deactivate events whose window has ended
    const toDeactivate = await prisma.liveOpsEvent.findMany({
      where: { isActive: true, endsAt: { lte: now } },
    });
    if (toDeactivate.length > 0) {
      await prisma.liveOpsEvent.updateMany({
        where: { id: { in: toDeactivate.map(e => e.id) } },
        data:  { isActive: false },
      });
      console.log(`[LiveOps] deactivated ${toDeactivate.length} event(s):`, toDeactivate.map(e => e.name));
    }
  } catch (err) {
    console.error("[LiveOps] worker tick error:", err);
  }
}

export function startLiveOpsWorker() {
  if (_timer) return;
  console.log("[LiveOps] worker started (60s interval)");
  tick(); // immediate first run
  _timer = setInterval(tick, 60_000);
}

export function stopLiveOpsWorker() {
  if (_timer) { clearInterval(_timer); _timer = null; }
}
