/**
 * ConsentGate — Spec 37 (GDPR / COPPA)
 *
 * Shown on first visit to EU / unknown-region players.
 * Blocks the app until the user makes a choice (accept or decline analytics).
 * Players can change their choice later in Settings.
 */
import { useState } from "react";
import { ConsentManager } from "../../lib/consentManager";

interface Props {
  onResolved: () => void;
}

export function ConsentGate({ onResolved }: Props) {
  const [showDetails, setShowDetails] = useState(false);

  function acceptAll() {
    ConsentManager.set({ analytics: true, personalization: true });
    onResolved();
  }

  function essentialOnly() {
    ConsentManager.set({ analytics: false, personalization: false });
    onResolved();
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-4"
         style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}>
      <div style={{
        background: "var(--forge-surface)",
        border: "1px solid var(--forge-border-mid)",
        borderRadius: "20px",
        maxWidth: "480px",
        width: "100%",
        padding: "28px",
      }}>
        {/* Header */}
        <div className="flex items-start gap-3 mb-4">
          <span className="text-2xl">🍪</span>
          <div>
            <h2 className="font-semibold text-base" style={{ color: "var(--forge-text-1)" }}>
              Your privacy, your choice
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--forge-text-2)" }}>
              We use analytics cookies to understand how the platform is used — never to
              identify you personally. You can change this any time in Settings.
            </p>
          </div>
        </div>

        {/* Expandable details */}
        <button
          onClick={() => setShowDetails(s => !s)}
          className="text-xs mb-4"
          style={{ color: "var(--forge-violet)" }}
        >
          {showDetails ? "Hide details ↑" : "What data do we collect? ↓"}
        </button>

        {showDetails && (
          <div className="text-xs mb-4 space-y-2 p-3 rounded-xl"
               style={{ background: "var(--forge-surface-2)", color: "var(--forge-text-2)" }}>
            <p><strong style={{ color: "var(--forge-text-1)" }}>Essential (always on):</strong> Session cookies for login, build status.</p>
            <p><strong style={{ color: "var(--forge-text-1)" }}>Analytics (optional):</strong> Page views, feature usage, error rates. No PII. Retained 90 days.</p>
            <p><strong style={{ color: "var(--forge-text-1)" }}>Personalization (optional):</strong> Remember your last project, preferred genre.</p>
            <p>You can request deletion of your data at any time via Settings → Privacy.</p>
          </div>
        )}

        {/* Buttons */}
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            onClick={acceptAll}
            className="flex-1 py-2.5 rounded-full text-sm font-semibold text-white"
            style={{ background: "var(--forge-violet)" }}
          >
            Accept all
          </button>
          <button
            onClick={essentialOnly}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
            style={{
              background: "var(--forge-surface-2)",
              border: "1px solid var(--forge-border-mid)",
              color: "var(--forge-text-2)",
            }}
          >
            Essential only
          </button>
        </div>

        <p className="text-center text-[10px] mt-3" style={{ color: "var(--forge-text-3)" }}>
          By continuing you agree to our{" "}
          <a href="/legal" className="underline" style={{ color: "var(--forge-text-3)" }}>
            Privacy Policy
          </a>
        </p>
      </div>
    </div>
  );
}
