/**
 * EmptyDashboard — Spec 31 (Designer Onboarding)
 *
 * Replaces the plain "No games yet" state with example prompts
 * and a clear CTA so new designers know exactly what to do.
 */
interface Props {
  onCreateGame: (prompt?: string) => void;
}

const EXAMPLE_PROMPTS = [
  "A fox that runs through a forest collecting acorns",
  "A match-3 puzzle game with a cozy autumn theme",
  "An idle farm where you grow magical glowing crops",
];

export function EmptyDashboard({ onCreateGame }: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
      {/* Illustration */}
      <div className="w-28 h-28 rounded-full flex items-center justify-center text-5xl mb-6"
           style={{ background: "var(--forge-surface-2)" }}>
        🦊
      </div>

      <h2 className="text-xl font-bold mb-2" style={{ color: "var(--forge-text-1)" }}>
        Your first game is waiting
      </h2>
      <p className="text-sm max-w-xs leading-relaxed mb-8" style={{ color: "var(--forge-text-2)" }}>
        Tell Forge what kind of game you want to make.
        One sentence is enough — the AI handles the rest.
      </p>

      {/* Example prompts */}
      <div className="space-y-2 mb-8 w-full max-w-sm text-left">
        <p className="text-[10px] uppercase tracking-widest mb-3"
           style={{ color: "var(--forge-text-3)" }}>
          Try one of these:
        </p>
        {EXAMPLE_PROMPTS.map(prompt => (
          <button
            key={prompt}
            onClick={() => onCreateGame(prompt)}
            className="w-full text-left px-4 py-3 rounded-xl text-sm transition-colors"
            style={{
              background: "var(--forge-surface-2)",
              border: "1px solid var(--forge-border)",
              color: "var(--forge-text-2)",
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.borderColor = "var(--forge-border-mid)";
              (e.currentTarget as HTMLElement).style.color = "var(--forge-text-1)";
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.borderColor = "var(--forge-border)";
              (e.currentTarget as HTMLElement).style.color = "var(--forge-text-2)";
            }}
          >
            "{prompt}"
          </button>
        ))}
      </div>

      {/* CTA */}
      <button
        onClick={() => onCreateGame()}
        className="px-8 py-3.5 rounded-full text-white text-sm font-semibold"
        style={{ background: "var(--forge-violet)", boxShadow: "0 4px 24px var(--forge-violet-glow)" }}
      >
        Start building →
      </button>
    </div>
  );
}
