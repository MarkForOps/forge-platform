import { RUNNER_SYSTEM_PROMPT,    RUNNER_SCAFFOLD    } from "./runner";
import { MATCH3_SYSTEM_PROMPT,    MATCH3_SCAFFOLD     } from "./match3";
import { PLATFORMER_SYSTEM_PROMPT, PLATFORMER_SCAFFOLD } from "./platformer";
import { IDLE_SYSTEM_PROMPT,      IDLE_SCAFFOLD       } from "./idle";
import { ARCADE_SYSTEM_PROMPT,    ARCADE_SCAFFOLD     } from "./arcade";
// Spec 44 — Additional genre engines
import { TOPDOWN_SYSTEM_PROMPT,   TOPDOWN_SCAFFOLD    } from "./topdown";
import { PUZZLE_SYSTEM_PROMPT,    PUZZLE_SCAFFOLD     } from "./puzzle";
import { CARD_SYSTEM_PROMPT,      CARD_SCAFFOLD       } from "./card";
import { TRIVIA_SYSTEM_PROMPT,    TRIVIA_SCAFFOLD     } from "./trivia";

export interface EngineTemplate {
  systemPrompt: string;
  scaffold:     string;
  engineName:   string;
}

/**
 * Returns the engine template that best matches the GDD genre string.
 * Falls back to the generic arcade template for unknown genres.
 * Spec 44 adds: top-down, puzzle/sokoban, card/memory, trivia/quiz.
 */
export function getEngineTemplate(genre: string): EngineTemplate {
  const g = (genre ?? "").toLowerCase().trim();

  if (g.includes("runner") || g.includes("endless") || g.includes("run"))
    return { systemPrompt: RUNNER_SYSTEM_PROMPT,     scaffold: RUNNER_SCAFFOLD,     engineName: "runner" };

  if (g.includes("platform") || g.includes("jump"))
    return { systemPrompt: PLATFORMER_SYSTEM_PROMPT, scaffold: PLATFORMER_SCAFFOLD, engineName: "platformer" };

  if (g.includes("idle") || g.includes("clicker") || g.includes("incremental"))
    return { systemPrompt: IDLE_SYSTEM_PROMPT,       scaffold: IDLE_SCAFFOLD,       engineName: "idle" };

  // Spec 44 — new genres (checked before generic "puzzle" / "match" fallback)
  if (g.includes("top-down") || g.includes("topdown") || g.includes("adventure") || g.includes("rpg"))
    return { systemPrompt: TOPDOWN_SYSTEM_PROMPT,    scaffold: TOPDOWN_SCAFFOLD,    engineName: "topdown" };

  if (g.includes("sokoban") || g.includes("sliding") || g.includes("ice-push"))
    return { systemPrompt: PUZZLE_SYSTEM_PROMPT,     scaffold: PUZZLE_SCAFFOLD,     engineName: "puzzle" };

  if (g.includes("card") || g.includes("memory") || g.includes("deck"))
    return { systemPrompt: CARD_SYSTEM_PROMPT,       scaffold: CARD_SCAFFOLD,       engineName: "card" };

  if (g.includes("trivia") || g.includes("quiz") || g.includes("educational"))
    return { systemPrompt: TRIVIA_SYSTEM_PROMPT,     scaffold: TRIVIA_SCAFFOLD,     engineName: "trivia" };

  if (g.includes("match") || g.includes("puzzle") || g.includes("match-3") || g.includes("match3"))
    return { systemPrompt: MATCH3_SYSTEM_PROMPT,     scaffold: MATCH3_SCAFFOLD,     engineName: "match3" };

  // Default: generic arcade
  return { systemPrompt: ARCADE_SYSTEM_PROMPT, scaffold: ARCADE_SCAFFOLD, engineName: "arcade" };
}
