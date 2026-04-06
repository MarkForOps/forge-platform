import { useState } from "react";
import { Key, User, CreditCard, DollarSign } from "lucide-react";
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

export function Settings() {
  const { user } = useAuth();
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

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
      <div className="flex-1 overflow-y-auto p-8 max-w-2xl mx-auto w-full">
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
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <DollarSign className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-100 text-sm">Creator Earnings</h2>
          </div>
          <EarningsDashboard />
        </Card>
      </div>

      {showApiKeyModal && (
        <ApiKeyModal onClose={() => setShowApiKeyModal(false)} />
      )}
    </AppShell>
  );
}
