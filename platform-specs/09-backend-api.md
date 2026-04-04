# AGENT SPEC: Backend API
**Agent Name:** backend-api-agent
**Reads:** This file + 00-MASTER.md + 10-database.md (schema)
**Writes:** `/apps/api/`
**Depends On:** 10-database.md complete (needs schema)
**Consumed By:** 08-platform-ui.md

---

## Your Job

Build the Node.js REST API that powers the platform. This handles auth, project management, pipeline orchestration, and webhook callbacks from the build system. Every endpoint the frontend calls goes through here.

---

## Step 1: Initialize the API

```bash
cd /apps/api
npm init -y
npm install express cors helmet morgan dotenv
npm install @prisma/client bcryptjs jsonwebtoken stripe
npm install bullmq ioredis
npm install -D typescript @types/express @types/node @types/bcryptjs @types/jsonwebtoken tsx nodemon
```

Project structure:
```
apps/api/src/
  index.ts              ← App entry point
  routes/
    auth.routes.ts
    projects.routes.ts
    pipeline.routes.ts
    billing.routes.ts
    webhooks.routes.ts
  middleware/
    auth.middleware.ts  ← JWT verification
    rateLimit.ts
    errorHandler.ts
  services/
    auth.service.ts
    project.service.ts
    pipeline.service.ts
    billing.service.ts
  workers/
    pipeline.worker.ts  ← BullMQ job processor
  lib/
    prisma.ts           ← Prisma client singleton
    redis.ts            ← Redis client singleton
    queue.ts            ← BullMQ queue definitions
```

---

## Step 2: Entry Point

Write `src/index.ts`:

```typescript
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";

import { authRouter } from "./routes/auth.routes";
import { projectsRouter } from "./routes/projects.routes";
import { pipelineRouter } from "./routes/pipeline.routes";
import { billingRouter } from "./routes/billing.routes";
import { webhooksRouter } from "./routes/webhooks.routes";
import { errorHandler } from "./middleware/errorHandler";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Webhooks need raw body — must be before json() middleware
app.use("/webhooks", express.raw({ type: "application/json" }));

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());
app.use(morgan("combined"));

// Routes
app.use("/auth", authRouter);
app.use("/projects", projectsRouter);
app.use("/projects", pipelineRouter);
app.use("/billing", billingRouter);
app.use("/webhooks", webhooksRouter);

app.get("/health", (_, res) => res.json({ status: "ok" }));

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`API running on port ${PORT}`);
});
```

---

## Step 3: Auth Routes

Write `src/routes/auth.routes.ts`:

```typescript
import { Router } from "express";
import { AuthService } from "../services/auth.service";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

/** POST /auth/signup */
router.post("/signup", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) throw new Error("Email and password required");
    if (password.length < 8) throw new Error("Password must be 8+ characters");

    const { user, token } = await AuthService.signup(email, password);
    res.cookie("token", token, { httpOnly: true, secure: true, sameSite: "strict" });
    res.status(201).json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signin */
router.post("/signin", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, token } = await AuthService.signin(email, password);
    res.cookie("token", token, { httpOnly: true, secure: true, sameSite: "strict" });
    res.json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signout */
router.post("/signout", (_, res) => {
  res.clearCookie("token");
  res.json({ success: true });
});

/** GET /auth/me */
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await AuthService.getUser(req.userId!);
    res.json({ user });
  } catch (err) { next(err); }
});

export { router as authRouter };
```

---

## Step 4: Projects Routes

Write `src/routes/projects.routes.ts`:

```typescript
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { ProjectService } from "../services/project.service";

const router = Router();

/** GET /projects — list user's projects */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const projects = await ProjectService.list(req.userId!);
    res.json({ projects });
  } catch (err) { next(err); }
});

/** POST /projects — create project from description */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { description } = req.body;
    if (!description || description.trim().length < 20) {
      throw new Error("Description must be at least 20 characters");
    }
    const project = await ProjectService.create(req.userId!, description.trim());
    res.status(201).json({ project });
  } catch (err) { next(err); }
});

/** GET /projects/:id */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const project = await ProjectService.get(req.userId!, req.params.id);
    if (!project) return res.status(404).json({ error: "Not found" });
    res.json({ project });
  } catch (err) { next(err); }
});

/** DELETE /projects/:id */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    await ProjectService.delete(req.userId!, req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

export { router as projectsRouter };
```

---

## Step 5: Pipeline Routes + Worker

Write `src/routes/pipeline.routes.ts`:

```typescript
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { PipelineService } from "../services/pipeline.service";

const router = Router();

/** POST /projects/:id/pipeline/start */
router.post("/:id/pipeline/start", requireAuth, async (req, res, next) => {
  try {
    const jobId = await PipelineService.start(req.userId!, req.params.id);
    res.json({ jobId, status: "queued" });
  } catch (err) { next(err); }
});

/** GET /projects/:id/pipeline/status — SSE stream for real-time updates */
router.get("/:id/pipeline/status", requireAuth, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (data: object) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Poll pipeline status every 2 seconds and stream to client
  const interval = setInterval(async () => {
    const status = await PipelineService.getStatus(req.params.id);
    send(status);
    if (status.stage === "complete" || status.stage === "error") {
      clearInterval(interval);
      res.end();
    }
  }, 2000);

  req.on("close", () => clearInterval(interval));
});

/** POST /projects/:id/publish */
router.post("/:id/publish", requireAuth, async (req, res, next) => {
  try {
    const { platform } = req.body;
    const jobId = await PipelineService.publish(req.userId!, req.params.id, platform);
    res.json({ jobId });
  } catch (err) { next(err); }
});

export { router as pipelineRouter };
```

Write `src/workers/pipeline.worker.ts`:

```typescript
import { Worker, Job } from "bullmq";
import { redis } from "../lib/redis";
import { prisma } from "../lib/prisma";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

/**
 * Pipeline worker processes game creation jobs.
 * Each job runs the full agent pipeline sequentially,
 * calling Claude to execute each spec file's instructions.
 */
const worker = new Worker(
  "pipeline",
  async (job: Job) => {
    const { projectId, description } = job.data;

    // Update project status
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "building", currentStage: 1 }
    });

    // Stage 1: Game Design
    await runAgent(projectId, "game-design", 1, `
      You are the game-design-agent. Read the spec at platform-specs/01-game-design.md.
      The user's game description is: "${description}"
      Execute every step in the spec file completely.
      Write all outputs to the project folder as specified.
    `);

    // Stage 2: Assets (can run while we check stage 1 output)
    await runAgent(projectId, "asset-pipeline", 2, `
      You are the asset-pipeline-agent. Read the spec at platform-specs/02-asset-pipeline.md.
      The GDD is at /projects/${projectId}/gdd.json.
      Execute every step in the spec file completely.
    `);

    // Stage 3: Game Engine
    await runAgent(projectId, "game-engine", 3, `
      You are the game-engine-agent. Read the spec at platform-specs/03-game-engine.md.
      The GDD is at /projects/${projectId}/gdd.json.
      The asset manifest is at /projects/${projectId}/assets/manifest.json.
      Execute every step in the spec file completely.
    `);

    // Stages 4 and 7 in parallel
    await Promise.all([
      runAgent(projectId, "qa", 4, `
        You are the qa-agent. Read platform-specs/04-qa-testing.md.
        Review the game at /projects/${projectId}/game/src/.
        Fix all P0 and P1 issues.
      `),
      runAgent(projectId, "monetization", 7, `
        You are the monetization-agent. Read platform-specs/07-monetization.md.
        The GDD is at /projects/${projectId}/gdd.json.
        The game source is at /projects/${projectId}/game/src/.
        Wire in all monetization as specified.
      `)
    ]);

    // Mark complete
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "ready", currentStage: 7 }
    });
  },
  { connection: redis }
);

async function runAgent(
  projectId: string,
  agentName: string,
  stageNumber: number,
  instruction: string
): Promise<void> {
  // Update stage in DB for SSE streaming
  await prisma.project.update({
    where: { id: projectId },
    data: { currentStage: stageNumber }
  });

  // Call Claude with the agent instruction
  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8000,
    messages: [{ role: "user", content: instruction }],
    system: `You are a specialized AI agent in a game development pipeline.
    Read the specified markdown file completely before taking any action.
    Execute every step as written. Write all output files as specified.
    Never skip steps. Never ask for clarification — make reasonable decisions.`
  });

  // Log the agent output
  await prisma.agentLog.create({
    data: {
      projectId,
      agentName,
      output: response.content[0].type === "text" ? response.content[0].text : "",
    }
  });
}

export { worker };
```

---

## Step 6: Billing Routes (Stripe)

Write `src/routes/billing.routes.ts`:

```typescript
import { Router } from "express";
import Stripe from "stripe";
import { requireAuth } from "../middleware/auth.middleware";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const router = Router();

const PLANS = {
  creator: process.env.STRIPE_CREATOR_PRICE_ID!, // $19/month
  pro: process.env.STRIPE_PRO_PRICE_ID!,         // $79/month
  studio: process.env.STRIPE_STUDIO_PRICE_ID!,   // $299/month
};

/** POST /billing/checkout — create Stripe checkout session */
router.post("/checkout", requireAuth, async (req, res, next) => {
  try {
    const { plan } = req.body;
    const priceId = PLANS[plan as keyof typeof PLANS];
    if (!priceId) throw new Error("Invalid plan");

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.FRONTEND_URL}/dashboard?upgraded=true`,
      cancel_url: `${process.env.FRONTEND_URL}/pricing`,
      metadata: { userId: req.userId! },
    });

    res.json({ url: session.url });
  } catch (err) { next(err); }
});

/** POST /billing/portal — Stripe customer portal for managing subscription */
router.post("/portal", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.stripeCustomerId) throw new Error("No subscription found");

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/settings`,
    });

    res.json({ url: session.url });
  } catch (err) { next(err); }
});

export { router as billingRouter };
```

---

## Step 7: Write Completion Status

Write `/apps/api/backend-api-agent-complete.json`:

```json
{
  "agent": "backend-api-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "endpoints": 14,
  "nextStep": "Start the server: npm run dev. Connect frontend from 08-platform-ui.md."
}
```
