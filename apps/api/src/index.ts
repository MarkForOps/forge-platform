import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import path from "node:path";

// Load .env from repo root
dotenv.config({ path: path.resolve(__dirname, "..", "..", "..", ".env") });

import { authRouter } from "./routes/auth.routes";
import { projectsRouter } from "./routes/projects.routes";
import { pipelineRouter } from "./routes/pipeline.routes";
import { billingRouter } from "./routes/billing.routes";
import { webhooksRouter } from "./routes/webhooks.routes";
import { errorHandler } from "./middleware/errorHandler";
import { rateLimit } from "./middleware/rateLimit";

const app = express();
const PORT = process.env.PORT || 3000;

// Webhooks must receive the raw body before JSON parsing
app.use("/webhooks", express.raw({ type: "application/json" }));

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());
app.use(morgan("combined"));
app.use(rateLimit(100, 60_000));

// Routes
app.use("/auth", authRouter);
app.use("/projects", projectsRouter);
app.use("/projects", pipelineRouter);
app.use("/billing", billingRouter);
app.use("/webhooks", webhooksRouter);

/** Health check — used by Railway/Render for liveness probes */
app.get("/health", (_req, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 Forge API running on http://localhost:${PORT}`);
});

export { app };
