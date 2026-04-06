/**
 * Generates the GDD for the Fox Forest Run sample project.
 * Run: npx tsx src/run-sample.ts (from packages/game-design-agent)
 */
import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(__dirname, "../../..", ".env") });
import { runGameDesignAgent } from "./index";
import * as path from "node:path";

const PROJECT_ID = "fox-forest-run-20260404-121816";
const DESCRIPTION =
  "A fast-paced endless runner where you play as a fox sprinting through a magical forest, " +
  "collecting glowing runes while dodging roots and logs. Pixel art style, " +
  "mobile-friendly with one-tap jump controls. Power-ups let you dash through " +
  "obstacles or fly briefly. Compete on a leaderboard.";

runGameDesignAgent({
  projectId: PROJECT_ID,
  description: DESCRIPTION,
  outputDir: path.resolve(__dirname, "../../../projects", PROJECT_ID),
})
  .then(({ gddPath, summaryPath }) => {
    console.log("✅ GDD generated:");
    console.log("   ", gddPath);
    console.log("   ", summaryPath);
  })
  .catch(console.error);
