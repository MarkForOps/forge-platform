import { useState, useEffect } from "react";
import { Key, User, CreditCard, DollarSign, Eye, Zap } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { ApiKeyModal } from "../components/ui/ApiKeyModal";
import { EarningsDashboard } from "../components/EarningsDashboard";
import { useAuth } from "../hooks/useAuth";
import { api } from "../lib/api";

const PLAN_LABELS = {
  FREE: { label: "Free", color: "text-gray-400", credits: "25 credits/month" },
  CREATOR: { label: "Creator", color: "text-blue-400", credits: "500 credits/month" },
  PRO: { label: "Pro", color: "text-violet-400", credits: "2,000 credits/month" },
  STUDIO: { label: "Studio", color: "text-amber-400", credits: "Unlimited" },
};

// ── Accessibility & Quality helpers (read/write game localStorage keys) ───────
const A11Y_KEY   = "forge_a11y";
const QTIER_KEY  = "forge_qtier";

function readA11y() {
  try { return { colorBlind: "none", reducedMotion: false, haptics: true, largeText: false, ...JSON.parse(localStorage.getItem(A11Y_KEY) || "{}") }; }
  catch { return { colorBlind: "none", reducedMotion: false, haptics: true, largeText: false }; }
}
function writeA11y(patch: object) {
  const cur = readA11y();
  localStorage.setItem(A11Y_KEY, JSON.stringify({ ...cur, ...patch }));
}
function readQTier(): string { return localStorage.getItem(QTIER_KEY) || "medium"; }

export function Settings() {
  const { user } = useAuth();
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  // Accessibility state (mirrors game localStorage)
  const [a11y, setA11yState] = useState(readA11y);
  const [qTier, setQTierState] = useState(readQTier);

  const patchA11y = (patch: object) => {
    writeA11y(patch);
    setA11yState(readA11y());
  };
  const setQuality = (t: string) => {
    localStorage.setItem(QTIER_KEY, t);
    setQTierState(t);
  };

  const planInfo = PLAN_LABELS[user?.plan ?? "FREE"];

  async function openBillingPortal() {
    setPortalLoading(true);
    try {
      const r = await api.portal();
      if (r.status === 200 && r.data.url) {
        window.location.href = r.data.url;
      }
    } catch {
      alert("Billing portal not available — Stripe not yet configured.");
    } finally {
      setPortalLoading(false);
    }
  }

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto px-6 py-6 w-full max-w-2xl">
        <h1 className="text-2xl font-bold text-gray-100 mb-2">Settings</h1>
        <p className="text-gray-400 text-sm mb-8">Manage your account and AI configuration</p>

        {/* Account */}
        <Card className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <User className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Account</h2>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Email</span>
            <span className="text-gray-200">{user?.email}</span>
          </div>
          <div className="flex items-center justify-between text-sm mt-3">
            <span className="text-gray-400">Plan</span>
            <span className={`font-semibold ${planInfo.color}`}>{planInfo.label} — {planInfo.credits}</span>
          </div>
          <div className="flex items-center justify-between text-sm mt-3">
            <span className="text-gray-400">Credits remaining</span>
            <span className="text-gray-200">{user?.creditsRemaining}</span>
          </div>
        </Card>

        {/* Billing */}
        <Card className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <CreditCard className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Billing</h2>
          </div>
          {user?.plan === "FREE" ? (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-400">Upgrade to get more credits and mobile publishing.</p>
              <Button size="sm" onClick={() => alert("Pricing page coming soon")}>Upgrade</Button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-400">Manage subscription, invoices, and payment method.</p>
              <Button size="sm" variant="secondary" isLoading={portalLoading} onClick={openBillingPortal}>
                Billing Portal
              </Button>
            </div>
          )}
        </Card>

        {/* OpenAI API Key */}
        <Card className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <Key className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">OpenAI API Key</h2>
          </div>
          <p className="text-sm text-gray-400 mb-4">
            Forge uses your own OpenAI key (GPT-4.1) to build games. Your key is stored encrypted in the database and never leaves your server.
          </p>
          <Button size="sm" variant="secondary" onClick={() => setShowApiKeyModal(true)}>
            <Key className="w-3.5 h-3.5 mr-1.5" /> Configure API Key
          </Button>
        </Card>

        {/* Earnings / Stripe Connect */}
        <Card className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <DollarSign className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Creator Earnings</h2>
          </div>
          <EarningsDashboard />
        </Card>

        {/* Accessibility — Spec 27 */}
        <Card className="mb-4">
          <div className="flex items-center gap-3 mb-4">
            <Eye className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Accessibility</h2>
          </div>

          {/* Color-blind mode */}
          <div className="mb-4">
            <label className="block text-xs text-gray-400 mb-1" htmlFor="colorblind-select">Color Blind Mode</label>
            <select
              id="colorblind-select"
              value={a11y.colorBlind}
              onChange={e => patchA11y({ colorBlind: e.target.value })}
              className="w-full text-sm bg-gray-800 text-gray-200 border border-gray-700 rounded px-2 py-1.5"
            >
              <option value="none">Off</option>
              <option value="protanopia">Protanopia (red-blind)</option>
              <option value="deuteranopia">Deuteranopia (green-blind)</option>
              <option value="tritanopia">Tritanopia (blue-blind)</option>
            </select>
          </div>

          {/* Toggles */}
          {([
            ["reducedMotion", "Reduce Motion", "Disables parallax and screen shake in games"],
            ["haptics",       "Haptic Feedback", "Vibration on collect, hurt, and win events"],
            ["largeText",     "Large Text",      "Increases text size by 10%"],
          ] as const).map(([key, label, desc]) => (
            <div key={key} className="flex items-center justify-between py-2 border-t border-gray-800">
              <div>
                <p className="text-sm text-gray-200">{label}</p>
                <p className="text-xs text-gray-500">{desc}</p>
              </div>
              <button
                role="switch"
                aria-checked={!!a11y[key]}
                onClick={() => patchA11y({ [key]: !a11y[key] })}
                className={`w-9 h-5 rounded-full transition-colors ${a11y[key] ? "bg-violet-600" : "bg-gray-700"}`}
              >
                <span className={`block w-4 h-4 rounded-full bg-white shadow transition-transform mx-0.5 ${a11y[key] ? "translate-x-4" : "translate-x-0"}`} />
              </button>
            </div>
          ))}
        </Card>

        {/* Controller & Keyboard — Spec 30 */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-gray-400 text-sm">🎮</span>
            <h2 className="font-semibold text-gray-100 text-sm">Controller & Keyboard</h2>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            Gamepad (Xbox/PS/generic) is detected automatically when connected.
            Keyboard defaults shown below — click any row to rebind.
          </p>
          <div className="space-y-1.5">
            {([
              ["move-left",  "Move Left",  "ArrowLeft / A"],
              ["move-right", "Move Right", "ArrowRight / D"],
              ["jump",       "Jump",       "Space / W / ↑"],
              ["slide",      "Slide",      "S / ↓"],
              ["pause",      "Pause",      "Escape / P"],
            ] as const).map(([action, label, defaultKey]) => (
              <div key={action} className="flex items-center justify-between py-1.5 border-b border-gray-800 last:border-0">
                <span className="text-sm text-gray-300">{label}</span>
                <span className="text-xs text-teal-400 bg-gray-800 px-2 py-0.5 rounded font-mono">{
                  (() => { try { const m = JSON.parse(localStorage.getItem("forge_keymap") || "{}"); return m[action]?.[0] ?? defaultKey; } catch { return defaultKey; } })()
                }</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => { localStorage.removeItem("forge_keymap"); window.location.reload(); }}
            className="mt-3 w-full text-xs py-1.5 rounded-lg border border-gray-700 text-gray-500 hover:text-gray-300 hover:border-gray-600 transition-colors">
            Reset to Defaults
          </button>
        </Card>

        {/* Language / Locale — Spec 28 */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-gray-400 text-sm">🌐</span>
            <h2 className="font-semibold text-gray-100 text-sm">Language</h2>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            Sets the language for all Forge games on this device. Games download translations at launch.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([
              ["en","🇺🇸","English"],["es","🇪🇸","Español"],["pt","🇧🇷","Português"],
              ["fr","🇫🇷","Français"],["de","🇩🇪","Deutsch"],["ja","🇯🇵","日本語"],
              ["ko","🇰🇷","한국어"],["zh","🇨🇳","中文"],["ar","🇸🇦","العربية"],
              ["ru","🇷🇺","Русский"],["hi","🇮🇳","हिन्दी"],
            ] as const).map(([code, flag, name]) => {
              const active = (localStorage.getItem("forge_locale") || "en") === code;
              return (
                <button key={code}
                  onClick={() => { localStorage.setItem("forge_locale", code); window.location.reload(); }}
                  className={`flex flex-col items-center py-2 px-1 rounded-lg border text-center transition-colors ${
                    active ? "border-violet-500 bg-violet-500/10 text-violet-300" : "border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600"}`}>
                  <span className="text-lg">{flag}</span>
                  <span className="text-[10px] mt-0.5">{name}</span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Quality Tier — Spec 50 */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <Zap className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Game Performance</h2>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            Sets the visual quality tier used by all Forge games on this device.
            "Auto" is set on first game launch via a 500 ms benchmark.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([
              ["low",    "Performance", "30 fps · no particles"],
              ["medium", "Balanced",    "60 fps · basic effects"],
              ["high",   "Quality",     "60 fps · all effects"],
            ] as const).map(([tier, label, sub]) => (
              <button
                key={tier}
                onClick={() => setQuality(tier)}
                className={`flex flex-col items-center py-3 px-2 rounded-lg border text-center transition-colors ${
                  qTier === tier
                    ? "border-violet-500 bg-violet-500/10 text-violet-300"
                    : "border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600"
                }`}
              >
                <span className="text-xs font-semibold">{label}</span>
                <span className="text-[10px] mt-0.5 opacity-70">{sub}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {showApiKeyModal && (
        <ApiKeyModal onClose={() => setShowApiKeyModal(false)} />
      )}
    </AppShell>
  );
}
