import { useState, useEffect } from "react";
import { BarChart3, Users, Gamepad2, DollarSign, AlertTriangle, CheckCircle, Clock } from "lucide-react";
import { api } from "../lib/api";
import { useNavigate } from "react-router-dom";

interface Stats {
  users:       { total: number; newThisWeek: number };
  projects:    { total: number; published: number; active: number };
  revenue:     { totalUsd: string };
  support:     { openTickets: number };
  moderation:  { strikesLast90d: number };
  marketplace: { pendingApproval: number };
}

interface PendingTemplate { id: string; title: string; genre: string; creatorId: string; createdAt: string }

function StatCard({ icon: Icon, label, value, sub, color = "violet" }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; color?: string;
}) {
  const colors: Record<string, string> = { violet: "text-violet-400", green: "text-green-400", orange: "text-orange-400", blue: "text-blue-400", red: "text-red-400" };
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
      <div className="flex items-center gap-3 mb-3">
        <Icon className={`w-5 h-5 ${colors[color] ?? colors.violet}`} />
        <span className="text-xs text-gray-500 uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-2xl font-bold text-gray-100">{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

export function AdminDashboard() {
  const [stats,    setStats]    = useState<Stats | null>(null);
  const [pending,  setPending]  = useState<PendingTemplate[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState("");
  const navigate = useNavigate();

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true); setError("");
    try {
      const [sr, pr] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/marketplace"),
      ]);
      setStats(sr.data);
      setPending(pr.data.pending ?? []);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 403 || status === 401) {
        setError("Access denied — set ADMIN_EMAIL=your@email.com in apps/api/.env (must match your login email), then restart the API server.");
      } else {
        setError("Admin API unavailable — is the API server running?");
      }
    } finally { setLoading(false); }
  }

  async function approveTemplate(id: string, approved: boolean) {
    await api.patch(`/marketplace/${id}/approve`, { approved });
    load();
  }

  if (loading) return <div className="min-h-screen bg-gray-950 flex items-center justify-center text-gray-500">Loading admin dashboard…</div>;
  if (error)   return <div className="min-h-screen bg-gray-950 flex items-center justify-center text-red-400">{error}</div>;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-violet-400" />
            <h1 className="text-lg font-bold">Platform Admin</h1>
          </div>
          <button onClick={() => navigate("/dashboard")} className="text-sm text-gray-400 hover:text-gray-200">← Dashboard</button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-6">
        {stats?.users && (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard icon={Users}        label="Total Users"      value={stats.users.total}        sub={`+${stats.users.newThisWeek} this week`}          color="violet" />
            <StatCard icon={Gamepad2}     label="Published Games"  value={stats.projects.published} sub={`${stats.projects.total} total projects`}          color="green" />
            <StatCard icon={DollarSign}   label="Total Revenue"    value={`$${stats.revenue.totalUsd}`} sub="platform lifetime"                            color="blue" />
            <StatCard icon={AlertTriangle}label="Open Tickets"     value={stats.support.openTickets} sub="player support"                                  color="orange" />
            <StatCard icon={AlertTriangle}label="Strikes (90d)"    value={stats.moderation.strikesLast90d} sub="content moderation"                       color="red" />
            <StatCard icon={Clock}        label="Awaiting Review"  value={stats.marketplace.pendingApproval} sub="marketplace templates"                   color="orange" />
          </div>
        )}

        {/* Pending marketplace approvals */}
        {pending.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-300 mb-3">📦 Marketplace Templates Pending Approval</h2>
            <div className="space-y-2">
              {pending.map(t => (
                <div key={t.id} className="flex items-center gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-200">{t.title}</p>
                    <p className="text-xs text-gray-500">{t.genre} · submitted {new Date(t.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => approveTemplate(t.id, true)}
                      className="flex items-center gap-1 px-3 py-1 text-xs bg-green-800 hover:bg-green-700 rounded-lg text-green-200">
                      <CheckCircle className="w-3 h-3" /> Approve
                    </button>
                    <button onClick={() => approveTemplate(t.id, false)}
                      className="flex items-center gap-1 px-3 py-1 text-xs bg-red-900 hover:bg-red-800 rounded-lg text-red-300">
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
