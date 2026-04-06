// ⚠️  env MUST be the absolute first import
import "./env";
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
