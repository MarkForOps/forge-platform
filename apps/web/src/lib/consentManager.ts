/**
 * ConsentManager — Spec 37 (GDPR / COPPA)
 *
 * Stores player consent in localStorage so analytics are only collected
 * after explicit opt-in from EU/unknown regions.
 * Non-EU players are auto-consented (still honour opt-out).
 */

const CONSENT_KEY = "forge_consent_v1";

export interface ConsentState {
  analytics:       boolean;
  personalization: boolean;
  ageVerified:     boolean;
  consentGivenAt:  string | null;
  region:          "eu" | "us" | "other" | "unknown";
}

const DEFAULT_CONSENT: ConsentState = {
  analytics:       false,
  personalization: false,
  ageVerified:     false,
  consentGivenAt:  null,
  region:          "unknown",
};

export const ConsentManager = {
  get(): ConsentState {
    try {
      const stored = localStorage.getItem(CONSENT_KEY);
      return stored ? { ...DEFAULT_CONSENT, ...JSON.parse(stored) } : DEFAULT_CONSENT;
    } catch {
      return DEFAULT_CONSENT;
    }
  },

  set(updates: Partial<ConsentState>): void {
    const current = this.get();
    const next: ConsentState = {
      ...current,
      ...updates,
      consentGivenAt: updates.consentGivenAt ?? new Date().toISOString(),
    };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
  },

  hasConsented(): boolean {
    return this.get().consentGivenAt !== null;
  },

  canCollectAnalytics(): boolean {
    return this.get().analytics;
  },

  /** Approximate region detection via browser timezone */
  detectRegion(): "eu" | "us" | "other" {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz.startsWith("Europe/")) return "eu";
      if (tz.startsWith("America/")) return "us";
      return "other";
    } catch {
      return "other";
    }
  },

  /** Withdraw all consent and stop analytics */
  withdrawAll(): void {
    this.set({ analytics: false, personalization: false });
    localStorage.setItem("forge_analytics_opted_out", "1");
  },

  /** Returns true if the consent gate should be shown */
  needsConsentGate(): boolean {
    if (this.hasConsented()) return false;
    const region = this.detectRegion();
    return region === "eu" || region === "other";
  },
};
