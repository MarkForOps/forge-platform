import { RUNNER_SYSTEM_PROMPT,    RUNNER_SCAFFOLD    } from "./runner";
import { MATCH3_SYSTEM_PROMPT,    MATCH3_SCAFFOLD     } from "./match3";
import { PLATFORMER_SYSTEM_PROMPT, PLATFORMER_SCAFFOLD } from "./platformer";
import { IDLE_SYSTEM_PROMPT,      IDLE_SCAFFOLD       } from "./idle";
import { ARCADE_SYSTEM_PROMPT,    ARCADE_SCAFFOLD     } from "./arcade";

export interface EngineTemplate {
  systemPrompt: string;
  scaffold:     string;
  engineName:   string;
}

/**
 * Returns the engine template that best matches the GDD genre string.
 * Falls back to the generic arcade template for unknown genres.
 */
export function getEngineTemplate(genre: string): EngineTemplate {
  const g = (genre ?? "").toLowerCase().trim();

  if (g.includes("runner") || g.includes("endless") || g.includes("run"))
    return { systemPrompt: RUNNER_SYSTEM_PROMPT,     scaffold: RUNNER_SCAFFOLD,     engineName: "runner" };

  if (g.includes("match") || g.includes("puzzle") || g.includes("match-3") || g.includes("match3"))
    return { systemPrompt: MATCH3_SYSTEM_PROMPT,     scaffold: MATCH3_SCAFFOLD,     engineName: "match3" };

  if (g.includes("platform") || g.includes("jump"))
    return { systemPrompt: PLATFORMER_SYSTEM_PROMPT, scaffold: PLATFORMER_SCAFFOLD, engineName: "platformer" };

  if (g.includes("idle") || g.includes("clicker") || g.includes("incremental"))
    return { systemPrompt: IDLE_SYSTEM_PROMPT,       scaffold: IDLE_SCAFFOLD,       engineName: "idle" };

  // Default: generic arcade
  return { systemPrompt: ARCADE_SYSTEM_PROMPT, scaffold: ARCADE_SCAFFOLD, engineName: "arcade" };
}
