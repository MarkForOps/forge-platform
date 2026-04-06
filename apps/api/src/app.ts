/**
 * Express app factory — separated from the server entry-point so tests
 * can import `createApp()` without starting a TCP listener.
 */
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { authRouter }     from "./routes/auth.routes";
import { projectsRouter } from "./routes/projects.routes";
import { pipelineRouter } from "./routes/pipeline.routes";
import { billingRouter }  from "./routes/billing.routes";
import { webhooksRouter } from "./routes/webhooks.routes";
import { settingsRouter } from "./routes/settings.routes";
import { scoresRouter }   from "./routes/scores.routes";
import { analyticsRouter }from "./routes/analytics.routes";
import { gamesRouter }    from "./routes/games.routes";
import { levelsRouter }   from "./routes/levels.routes";
import { errorHandler }   from "./middleware/errorHandler";
import { rateLimit }      from "./middleware/rateLimit";

export function createApp() {
  const app = express();

  app.use("/webhooks", express.raw({ type: "application/json" }));
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173", credentials: true }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(rateLimit(100, 60_000));

  app.use("/auth",      authRouter);
  app.use("/projects",  projectsRouter);
  app.use("/projects",  pipelineRouter);
  app.use("/billing",   billingRouter);
  app.use("/webhooks",  webhooksRouter);
  app.use("/settings",  settingsRouter);
  app.use("/scores",    scoresRouter);
  app.use("/analytics", analyticsRouter);
  app.use("/games",     gamesRouter);
  app.use("/projects/:projectId/levels", levelsRouter);

  app.get("/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));
  app.get("/.well-known/appspecific/com.chrome.devtools.json", (_req, res) => res.json({}));

  app.use(errorHandler);
  return app;
}
