import { useEffect, useState } from "react";
import { DollarSign, TrendingUp, Clock, ExternalLink, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { api } from "../lib/api";

interface ConnectStatus { connected: boolean; onboardingComplete: boolean; payoutsEnabled: boolean; }
interface Earnings { total: number; unpaid: number; paid: number; bySource: Record<string,number>; recent: any[]; }

function money(n: number) { return "$" + n.toFixed(2); }

export function EarningsDashboard() {
  const [status,   setStatus]   = useState<ConnectStatus | null>(null);
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [onboarding, setOnboarding] = useState(false);
  const [payingOut,  setPayingOut]  = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    Promise.all([
      api.getConnectStatus().then(r => setStatus(r.data)),
      api.getEarnings().then(r => setEarnings(r.data)),
    ]).finally(() => setLoading(false));
  }, []);

  const startOnboarding = async () => {
    setOnboarding(true);
    try {
      const r = await api.startConnectOnboarding();
      window.location.href = r.data.url;
    } catch (e: any) {
      setMsg(e.response?.data?.error ?? "Stripe not configured — add STRIPE_SECRET_KEY to your .env");
      setOnboarding(false);
    }
  };

  const requestPayout = async () => {
    setPayingOut(true); setMsg("");
    try {
      const r = await api.requestPayout();
      setMsg("Payout initiated! Transfer ID: " + r.data.transferId);
      const updated = await api.getEarnings();
      setEarnings(updated.data);
    } catch (e: any) {
      setMsg(e.response?.data?.error ?? "Payout failed");
    }
    setPayingOut(false);
  };

  if (loading) return (
    <div className="flex items-center gap-2 text-gray-500 py-6 text-sm">
      <Loader2 className="w-4 h-4 animate-spin" /> Loading earnings…
    </div>
  );

  const stripeReady = status?.onboardingComplete && status?.payoutsEnabled;

  return (
    <div className="space-y-6">
      {/* Connect status */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-gray-200 mb-4 flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-violet-400" /> Stripe Connect
        </h3>
        {stripeReady ? (
          <div className="flex items-center gap-2 text-green-400 text-sm">
            <CheckCircle2 className="w-4 h-4" /> Payouts enabled — you're all set
          </div>
        ) : status?.connected ? (
          <div className="flex items-center gap-2 text-amber-400 text-sm">
            <AlertCircle className="w-4 h-4" /> Onboarding incomplete
            <button onClick={startOnboarding} disabled={onboarding}
              className="ml-3 flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs rounded-lg transition-colors">
              {onboarding ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
              Continue
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-400">Connect your bank account to receive revenue from your games.</p>
            <p className="text-xs text-gray-500">Revenue share: you keep <strong className="text-gray-300">85%</strong> of net revenue after the store cut.</p>
            <button onClick={startOnboarding} disabled={onboarding}
              className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50">
              {onboarding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
              Connect with Stripe
            </button>
          </div>
        )}
      </div>

      {/* Earnings stats */}
      {earnings && (
        <>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Total Earned",  value: money(earnings.total),  icon: TrendingUp, color: "text-violet-400" },
              { label: "Pending Payout",value: money(earnings.unpaid), icon: Clock,       color: "text-amber-400" },
              { label: "Paid Out",      value: money(earnings.paid),   icon: CheckCircle2,color: "text-green-400" },
            ].map(s => (
              <div key={s.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                <s.icon className={`w-4 h-4 mb-2 ${s.color}`} />
                <div className="text-xl font-bold text-gray-100">{s.value}</div>
                <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Payout button */}
          {earnings.unpaid >= 1 && stripeReady && (
            <button onClick={requestPayout} disabled={payingOut}
              className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-500 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50">
              {payingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
              Request Payout ({money(earnings.unpaid)})
            </button>
          )}

          {/* By source */}
          {Object.keys(earnings.bySource).length > 0 && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
              <h4 className="text-sm font-semibold text-gray-300 mb-3">Revenue by Source</h4>
              <div className="space-y-2">
                {Object.entries(earnings.bySource).map(([src, amt]) => (
                  <div key={src} className="flex items-center justify-between text-sm">
                    <span className="text-gray-400 capitalize">{src}</span>
                    <span className="font-medium text-gray-200">{money(amt as number)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {earnings.total === 0 && (
            <p className="text-sm text-gray-500 text-center py-4">
              No revenue yet — publish a game and integrate in-app purchases to start earning.
            </p>
          )}
        </>
      )}

      {msg && (
        <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-xl px-4 py-3">{msg}</p>
      )}
    </div>
  );
}
