// ⚠️  env MUST be the absolute first import
import "./env";

// ── Startup env validation ────────────────────────────────────────────────────
const REQUIRED_VARS = ["DATABASE_URL", "JWT_SECRET"] as const;
const WARN_VARS     = ["FRONTEND_URL", "API_URL"] as const;
const missing = REQUIRED_VARS.filter(k => !process.env[k]);
if (missing.length) {
  console.error(`❌  Missing required env vars: ${missing.join(", ")}`);
  console.error("    Set them in .env (local) or in your Railway service variables.");
  process.exit(1);
}
for (const k of WARN_VARS) {
  if (!process.env[k]) console.warn(`⚠️   ${k} not set — defaults will be used (may break in production)`);
}

import morgan from "morgan";
import { createApp } from "./app";
import { prisma }    from "./lib/prisma";

const PORT = process.env.PORT || 3000;
const app  = createApp();

// Verbose request logging in dev
app.use(morgan("combined"));

// On startup: load saved OpenAI key from DB into process.env
prisma.setting.findUnique({ where: { key: "openai_api_key" } })
  .then(s => { if (s?.value) process.env.OPENAI_API_KEY = s.value; })
  .catch(() => {});

app.listen(PORT, () => {
  console.log(`🚀 Forge API running on http://localhost:${PORT}`);
});

export { app };
