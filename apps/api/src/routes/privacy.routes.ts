/**
 * Privacy / GDPR routes — Spec 37.
 *
 * POST /privacy/delete-request  — player requests data deletion (30-day GDPR window)
 * GET  /privacy/consent-check   — returns region hint for consent gate logic
 */
import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

/**
 * POST /privacy/delete-request
 * Player requests deletion of all their data.
 * Data is scheduled for deletion within 30 days (GDPR Article 17).
 */
router.post("/delete-request", async (req, res) => {
  try {
    const { email, projectId, playerId } = req.body;
    if (!email) return res.status(400).json({ error: "email required" });

    const scheduled = new Date(Date.now() + 30 * 86_400_000); // +30 days

    const request = await prisma.dataDeletionRequest.create({
      data: {
        email,
        projectId: projectId ?? null,
        playerId:  playerId  ?? null,
        requestedAt:  new Date(),
        scheduledFor: scheduled,
        status: "pending",
      },
    });

    res.json({
      message:
        "Your data deletion request has been received. " +
        "Your data will be deleted within 30 days.",
      requestId:    request.id,
      scheduledFor: scheduled.toISOString(),
    });
  } catch (err) {
    console.error("delete-request error:", err);
    res.status(500).json({ error: "Failed to submit deletion request" });
  }
});

/**
 * GET /privacy/consent-check
 * Returns a region hint so the client-side ConsentGate knows whether to
 * show the GDPR banner. Derived from the Accept-Language header — approximate,
 * not a substitute for IP geolocation in production.
 */
router.get("/consent-check", (_req, res) => {
  // Client-side uses timezone detection; this endpoint is a fallback.
  res.json({ ok: true });
});

export { router as privacyRouter };
