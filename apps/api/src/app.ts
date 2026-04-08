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
import { contentRouter }     from "./routes/content.routes";
import { leaderboardRouter } from "./routes/leaderboard.routes";
import { storeRouter }       from "./routes/store.routes";
import { exportRouter }      from "./routes/export.routes";
import { privacyRouter }      from "./routes/privacy.routes";
import { experimentsRouter }  from "./routes/experiments.routes";
import { liveopsRouter }      from "./routes/liveops.routes";
import { pushRouter }         from "./routes/push.routes";
import { achievementsRouter }  from "./routes/achievements.routes";
import { supportRouter }       from "./routes/support.routes";
import { teamsRouter }         from "./routes/teams.routes";
import { marketplaceRouter }   from "./routes/marketplace.routes";
import { adminRouter }         from "./routes/admin.routes";
import { desktopRouter }       from "./routes/desktop.routes";
import { sizeRouter }          from "./routes/size.routes";
import { pricingRouter }       from "./routes/pricing.routes";
import { errorHandler }   from "./middleware/errorHandler";
import { rateLimit }      from "./middleware/rateLimit";
import { startLiveOpsWorker } from "./workers/liveops.worker";

export function createApp() {
  const app = express();

  app.use("/webhooks", express.raw({ type: "application/json" }));
  app.use(helmet({
    contentSecurityPolicy:      false,   // handled by Vercel headers on the frontend
    crossOriginEmbedderPolicy:  false,   // allow embedding in iframes (game play page)
    crossOriginResourcePolicy:  { policy: "cross-origin" }, // allow frontend to load API images
    crossOriginOpenerPolicy:    { policy: "same-origin-allow-popups" },
  }));

  // Allow requests from the configured frontend origin (Vercel in prod, localhost in dev).
  // The "none" SameSite cookie requires credentials:true + an explicit origin (not "*").
  const allowedOrigins = [
    process.env.FRONTEND_URL || "http://localhost:5173",
    "http://localhost:5173",
    "http://localhost:4173",
  ].filter(Boolean);

  app.use(cors({
    origin: (origin, cb) => {
      // Allow requests with no origin (Postman, curl, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
    exposedHeaders: ["Set-Cookie"],
  }));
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
  app.use("/content",     contentRouter);
  app.use("/leaderboard", leaderboardRouter);
  app.use("/projects",    storeRouter);
  app.use("/projects",    exportRouter);
  app.use("/privacy",        privacyRouter);
  app.use("/experiments",    experimentsRouter);
  app.use("/projects/:projectId/liveops", liveopsRouter);
  app.use("/push",           pushRouter);
  app.use("/achievements",   achievementsRouter);
  app.use("/support",        supportRouter);
  app.use("/teams",          teamsRouter);
  app.use("/marketplace",    marketplaceRouter);
  app.use("/admin",          adminRouter);
  app.use("/desktop",        desktopRouter);
  app.use("/size",           sizeRouter);
  app.use("/pricing",        pricingRouter);

  // Start background workers
  startLiveOpsWorker();

  app.get("/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));
  app.get("/.well-known/appspecific/com.chrome.devtools.json", (_req, res) => res.json({}));

  app.use(errorHandler);
  return app;
}
