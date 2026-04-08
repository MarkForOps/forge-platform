/**
 * WelcomeModal — Spec 31 (Designer Onboarding)
 *
 * Shown to first-time designers on the Dashboard.
 * 3-step preview → CTA → skip link.
 */
interface Props {
  onStart: () => void;
  onSkip:  () => void;
}

export function WelcomeModal({ onStart, onSkip }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6"
         style={{ background: "rgba(0,0,0,0.72)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-md p-8 text-center"
           style={{
             background: "var(--forge-surface)",
             border: "1px solid var(--forge-border-mid)",
             borderRadius: "24px",
           }}>
        {/* Icon */}
        <div className="text-5xl mb-4">🎮</div>

        {/* Headline */}
        <h2 className="text-xl font-bold mb-2" style={{ color: "var(--forge-text-1)" }}>
          Welcome to Forge
        </h2>
        <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--forge-text-2)" }}>
          Let's make your first game in about 5 minutes.
          You describe it — we build it. No code. No team. No experience needed.
        </p>

        {/* 3-step preview */}
        <div className="flex gap-3 mb-8">
          {[
            { icon: "💬", label: "Describe it" },
            { icon: "⚡", label: "We build it" },
            { icon: "📱", label: "You play it" },
          ].map(s => (
            <div key={s.label}
                 className="flex-1 rounded-xl p-3 text-center"
                 style={{ background: "var(--forge-surface-2)" }}>
              <div className="text-2xl mb-1">{s.icon}</div>
              <div className="text-xs" style={{ color: "var(--forge-text-2)" }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <button
          onClick={onStart}
          className="w-full py-3.5 rounded-full text-white text-sm font-semibold mb-3"
          style={{ background: "var(--forge-violet)", boxShadow: "0 4px 24px var(--forge-violet-glow)" }}
        >
          Build my first game →
        </button>
        <button
          onClick={onSkip}
          className="text-xs"
          style={{ color: "var(--forge-text-3)" }}
        >
          Skip intro — take me to the dashboard
        </button>
      </div>
    </div>
  );
}
