/**
 * Spec 47 — Regional Pricing
 * GET /pricing/tiers           → full regional-pricing.json
 * GET /pricing/localized/:cc   → resolved prices for a given country code
 * GET /pricing/project/:id     → project's store items with localized prices
 */
import { Router } from "express";
import { prisma } from "../lib/prisma";
import pricingData from "../data/regional-pricing.json";

const router = Router();

/** Full pricing table */
router.get("/tiers", (_req, res) => res.json(pricingData));

/** Resolve prices for a specific country code (2-letter ISO) */
router.get("/localized/:cc", (req, res) => {
  const cc = (req.params.cc as string).toUpperCase();
  const result: Record<string, { productId: string; display: string; currency: string; amount: number }> = {};

  for (const [itemKey, item] of Object.entries(pricingData).filter(([k]) => k !== "_comment" && k !== "tiers")) {
    const { tier, productId } = item as { tier: string; productId: string };
    const tierData = (pricingData.tiers as Record<string, any>)[tier];
    const price = tierData?.prices?.[cc] ?? tierData?.prices?.["US"] ?? { display: `$${tierData?.usd ?? 0}`, currency:"USD", amount: tierData?.usd ?? 0 };
    result[itemKey] = { productId, ...price };
  }

  res.json({ country: cc, items: result });
});

/** Project store items with project-specific overrides merged */
router.get("/project/:id", async (req, res) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id as string },
      select: { id: true, scoringConfig: true },
    });
    if (!project) return res.status(404).json({ error: "Not found" });

    // Accept country via query or default to US
    const cc = ((req.query.cc as string) || "US").toUpperCase();
    const result: Record<string, { productId: string; display: string; currency: string; amount: number }> = {};

    for (const [itemKey, item] of Object.entries(pricingData).filter(([k]) => k !== "_comment" && k !== "tiers")) {
      const { tier, productId } = item as { tier: string; productId: string };
      const tierData = (pricingData.tiers as Record<string, any>)[tier];
      const price = tierData?.prices?.[cc] ?? tierData?.prices?.["US"];
      result[itemKey] = { productId, ...price };
    }

    res.json({ projectId: project.id, country: cc, items: result });
  } catch { res.status(500).json({ error: "Failed" }); }
});

export { router as pricingRouter };
