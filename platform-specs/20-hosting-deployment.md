# AGENT SPEC: Hosting & Deployment
**Agent Name:** hosting-agent
**Writes:** Railway/Render config, environment setup, domain config, monitoring
**Depends On:** All backend specs complete

---

## Architecture

```
Cloudflare (DNS + CDN)
    ├── apps/web → Vercel (static React app)
    ├── apps/api → Railway (Node.js API + Redis + workers)
    ├── packages/database → Neon (serverless PostgreSQL)
    └── play.yourplatform.com → Vercel (published game hosting)
```

All free/cheap tiers handle initial load. Upgrade as revenue grows.

---

## Step 1: Vercel — Frontend Deployment

Write `apps/web/vercel.json`:

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }],
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    }
  ]
}
```

Deploy command: `vercel --prod`

---

## Step 2: Railway — Backend API

Write `apps/api/railway.toml`:

```toml
[build]
builder = "nixpacks"
buildCommand = "npm install && npx prisma generate && npm run build"

[deploy]
startCommand = "npm start"
healthcheckPath = "/health"
healthcheckTimeout = 30
restartPolicyType = "on_failure"
```

Write `apps/api/Procfile`:
```
web: node dist/index.js
worker: node dist/workers/pipeline.worker.js
```

Railway environment variables to set (in Railway dashboard):
```
DATABASE_URL=          # from Neon
REDIS_URL=             # Railway Redis plugin
ANTHROPIC_API_KEY=
FAL_API_KEY=
SUNO_API_KEY=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
FRONTEND_URL=https://yourplatform.com
PORT=3000
NODE_ENV=production
```

---

## Step 3: Neon — PostgreSQL

```bash
# In Neon dashboard: create project "forge-platform"
# Copy connection string → set as DATABASE_URL in Railway

# Run migrations on deploy (add to Railway start command):
npx prisma migrate deploy && node dist/index.js
```

---

## Step 4: Published Game Hosting

Every published game needs a URL: `play.yourplatform.com/{project-id}`

Write `apps/web/src/GameHosting.tsx` — a separate Vercel deployment that serves game builds:

```
/apps/game-host/
  vercel.json         ← routes /[projectId] to game files
  public/             ← game builds stored here (or served from S3)
```

Write `apps/game-host/vercel.json`:
```json
{
  "rewrites": [
    { "source": "/:projectId", "destination": "/api/serve?id=:projectId" }
  ]
}
```

Write `apps/game-host/api/serve.ts` (Vercel serverless function):
```typescript
import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { id } = req.query;
  // Fetch game index.html from S3 and return it
  const response = await fetch(
    `https://${process.env.AWS_S3_BUCKET}.s3.amazonaws.com/games/${id}/index.html`
  );
  if (!response.ok) return res.status(404).send("Game not found");
  const html = await response.text();
  res.setHeader("Content-Type", "text/html");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(html);
}
```

---

## Step 5: Stripe Webhook

Register webhook in Stripe dashboard:
- URL: `https://api.yourplatform.com/webhooks/stripe`
- Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`

Write `apps/api/src/routes/webhooks.routes.ts`:
```typescript
import { Router } from "express";
import Stripe from "stripe";
import { prisma } from "../../../packages/database/src";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const router = Router();

router.post("/stripe", async (req, res) => {
  const sig = req.headers["stripe-signature"]!;
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return res.status(400).send("Webhook signature failed");
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.userId;
      if (userId && session.subscription) {
        await prisma.user.update({
          where: { id: userId },
          data: { stripeSubId: session.subscription as string }
        });
      }
      break;
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId;
      if (userId) {
        const plan = getPlanFromPrice(sub.items.data[0].price.id);
        await prisma.user.update({ where: { id: userId }, data: { plan } });
      }
      break;
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId;
      if (userId) {
        await prisma.user.update({ where: { id: userId }, data: { plan: "FREE" } });
      }
      break;
    }
  }

  res.json({ received: true });
});

function getPlanFromPrice(priceId: string): "FREE" | "CREATOR" | "PRO" | "STUDIO" {
  const map: Record<string, "CREATOR" | "PRO" | "STUDIO"> = {
    [process.env.STRIPE_CREATOR_PRICE_ID!]: "CREATOR",
    [process.env.STRIPE_PRO_PRICE_ID!]: "PRO",
    [process.env.STRIPE_STUDIO_PRICE_ID!]: "STUDIO",
  };
  return map[priceId] ?? "FREE";
}

export { router as webhooksRouter };
```

---

## Step 6: Monitoring (Free Tier)

```bash
# Add to apps/api/src/index.ts
import { createServer } from "http";

// Basic uptime check — Railway health check hits this
app.get("/health", (_, res) => res.json({
  status: "ok",
  timestamp: new Date().toISOString(),
  version: process.env.npm_package_version
}));
```

Use Railway's built-in metrics for CPU/memory.
Use Sentry free tier for error tracking — add to `apps/api/src/index.ts`:

```typescript
import * as Sentry from "@sentry/node";
Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV });
app.use(Sentry.Handlers.requestHandler());
// ... routes ...
app.use(Sentry.Handlers.errorHandler());
```
