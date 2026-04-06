// ⚠️  env MUST be the absolute first import — loads DATABASE_URL etc.
// before Prisma or any adapter module is require()'d by CJS.
import "./env";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { authRouter } from "./routes/auth.routes";
import { projectsRouter } from "./routes/projects.routes";
import { pipelineRouter } from "./routes/pipeline.routes";
import { billingRouter } from "./routes/billing.routes";
import { webhooksRouter } from "./routes/webhooks.routes";
import { settingsRouter } from "./routes/settings.routes";
import { scoresRouter }    from "./routes/scores.routes";
import { analyticsRouter } from "./routes/analytics.routes";
import { gamesRouter }     from "./routes/games.routes";
import { levelsRouter }    from "./routes/levels.routes";
import { errorHandler } from "./middleware/errorHandler";
import { rateLimit } from "./middleware/rateLimit";

const app = express();
const PORT = process.env.PORT || 3000;

// Webhooks must receive the raw body before JSON parsing
app.use("/webhooks", express.raw({ type: "application/json" }));

app.use(helmet({
  // Relax CSP so the API can serve JSON without blocking browser tooling
  contentSecurityPolicy: process.env.NODE_ENV === "production"
    ? undefined   // use Helmet defaults in prod
    : false,      // disabled in dev — frontend has its own CSP via Vite
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());
app.use(morgan("combined"));
app.use(rateLimit(100, 60_000));

// On startup: load any saved API key from DB into process.env
import { prisma } from "./lib/prisma";
prisma.setting.findUnique({ where: { key: "openai_api_key" } })
  .then(s => { if (s?.value) process.env.OPENAI_API_KEY = s.value; })
  .catch(() => {});

// Routes
app.use("/auth", authRouter);
app.use("/projects", projectsRouter);
app.use("/projects", pipelineRouter);
app.use("/billing", billingRouter);
app.use("/webhooks", webhooksRouter);
app.use("/settings", settingsRouter);
app.use("/scores",     scoresRouter);
app.use("/analytics",  analyticsRouter);
app.use("/games",      gamesRouter);      // public — no auth
app.use("/projects/:projectId/levels", levelsRouter);

/** Health check — used by Railway/Render for liveness probes */
app.get("/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

/** Chrome DevTools workspace probe — silences 404 console noise */
app.get("/.well-known/appspecific/com.chrome.devtools.json", (_req, res) => res.json({}));
app.get("/.well-known/devtools.json", (_req, res) => res.json({}));

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 Forge API running on http://localhost:${PORT}`);
});

export { app };
