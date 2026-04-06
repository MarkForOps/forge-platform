import { useEffect, useState } from "react";
import { BarChart2, CheckCircle2, XCircle, Loader2, Zap, Clock, Cpu, Trophy } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Card } from "../components/ui/Card";
import { api } from "../lib/api";

interface StageStat { stage: number; name: string; avgDurationMs: number; avgTokens: number; runs: number; }
interface Summary {
  total: number; ready: number; building: number; failed: number;
  totalTokens: number; stageStats: StageStat[];
  recentBuilds: { id: string; title: string; builtAt: string }[];
}

function StatCard({ icon: Icon, label, value, sub, color = "violet" }: {
  icon: any; label: string; value: string | number; sub?: string; color?: string;
}) {
  const c = color === "green" ? "text-green-400 bg-green-400/10" :
            color === "red"   ? "text-red-400 bg-red-400/10" :
            color === "amber" ? "text-amber-400 bg-amber-400/10" :
                                "text-violet-400 bg-violet-400/10";
  return (
    <Card>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${c}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-2xl font-bold text-gray-100">{value}</div>
      <div className="text-sm text-gray-400 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-gray-600 mt-1">{sub}</div>}
    </Card>
  );
}

function msToSecs(ms: number) { return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`; }
function fmtTokens(n: number) { return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n); }

const STAGE_LABELS: Record<number, string> = {
  1: "Game Design", 2: "Assets", 3: "Game Engine", 4: "QA",
  5: "Build", 6: "Publishing", 7: "Monetization",
};

export function Analytics() {
  const [data, setData]     = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState("");

  useEffect(() => {
    api.getAnalyticsSummary()
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error ?? "Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto p-8 max-w-4xl mx-auto w-full">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 bg-violet-600/20 rounded-xl flex items-center justify-center">
            <BarChart2 className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Analytics</h1>
            <p className="text-sm text-gray-500">Pipeline performance and build history</p>
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-violet-400 animate-spin" />
          </div>
        )}

        {error && (
          <Card><p className="text-red-400 text-sm">{error}</p></Card>
        )}

        {data && (
          <div className="space-y-8">
            {/* Summary stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard icon={Cpu}          label="Total Builds"    value={data.total}   color="violet" />
              <StatCard icon={CheckCircle2} label="Games Ready"     value={data.ready}   color="green"
                sub={data.total ? `${Math.round((data.ready / data.total) * 100)}% success rate` : undefined} />
              <StatCard icon={XCircle}      label="Failed"          value={data.failed}  color="red" />
              <StatCard icon={Zap}          label="Total Tokens"    value={fmtTokens(data.totalTokens)} color="amber"
                sub="across all builds" />
            </div>

            {/* Per-stage performance */}
            {data.stageStats.length > 0 && (
              <Card>
                <h2 className="text-base font-semibold text-gray-200 mb-4 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-violet-400" /> Stage Performance
                </h2>
                <div className="space-y-3">
                  {data.stageStats.map(s => {
                    const maxMs = Math.max(...data.stageStats.map(x => x.avgDurationMs));
                    const pct   = maxMs > 0 ? (s.avgDurationMs / maxMs) * 100 : 0;
                    return (
                      <div key={s.stage}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-300">
                            <span className="text-gray-600 mr-2">#{s.stage}</span>
                            {STAGE_LABELS[s.stage] ?? s.name}
                          </span>
                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span>{msToSecs(s.avgDurationMs)} avg</span>
                            <span>{fmtTokens(s.avgTokens)} tokens</span>
                            <span className="text-gray-600">{s.runs} runs</span>
                          </div>
                        </div>
                        <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-violet-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Recent builds */}
            {data.recentBuilds.length > 0 && (
              <Card>
                <h2 className="text-base font-semibold text-gray-200 mb-4 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" /> Recent Completed Builds
                </h2>
                <div className="divide-y divide-gray-800">
                  {data.recentBuilds.map(b => (
                    <div key={b.id} className="flex items-center justify-between py-2.5">
                      <div className="flex items-center gap-3">
                        <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                        <span className="text-sm text-gray-200 truncate max-w-xs">{b.title}</span>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-xs text-gray-500">
                          {new Date(b.builtAt).toLocaleDateString()}
                        </span>
                        <a
                          href={api.playUrl(b.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
                        >
                          Play →
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {data.total === 0 && (
              <Card>
                <p className="text-gray-500 text-sm text-center py-6">
                  No builds yet — go to <strong className="text-gray-300">New Game</strong> to start your first pipeline run.
                </p>
              </Card>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
