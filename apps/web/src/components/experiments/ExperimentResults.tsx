import { useState, useEffect } from "react";
import { FlaskConical, Plus, Play, Square, Trophy } from "lucide-react";
import { api } from "../../lib/api";

interface Experiment {
  id: string; name: string; description?: string;
  status: string; splitPercent: number;
  variantA: object; variantB: object;
  winnerVariant?: string;
  startedAt?: string; endedAt?: string;
  _count?: { assignments: number };
}
interface Results { experiment: Experiment; aCount: number; bCount: number; total: number }

export function ExperimentResults({ projectId }: { projectId: string }) {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [selected,    setSelected]    = useState<Results | null>(null);
  const [loading,     setLoading]     = useState(true);
  const [showNew,     setShowNew]     = useState(false);
  const [form, setForm] = useState({ name: "", splitPercent: 50 });

  useEffect(() => { load(); }, [projectId]);

  async function load() {
    setLoading(true);
    try {
      const r = await api.get(`/experiments/${projectId}`);
      setExperiments(r.data.experiments);
    } finally { setLoading(false); }
  }

  async function createExperiment() {
    await api.post(`/experiments/${projectId}`, {
      name: form.name, splitPercent: form.splitPercent,
      variantA: { label: "Control" }, variantB: { label: "Test" },
    });
    setShowNew(false); setForm({ name: "", splitPercent: 50 }); load();
  }

  async function setStatus(exp: Experiment, status: string) {
    await api.patch(`/experiments/${projectId}/${exp.id}`, { status });
    load();
  }

  async function loadResults(exp: Experiment) {
    const r = await api.get(`/experiments/${projectId}/results/${exp.id}`);
    setSelected(r.data);
  }

  const badge = (status: string) => ({
    draft: "bg-gray-700 text-gray-300", running: "bg-green-800 text-green-300",
    complete: "bg-violet-800 text-violet-300", stopped: "bg-red-900 text-red-300",
  }[status] ?? "bg-gray-700 text-gray-300");

  if (loading) return <div className="text-gray-500 text-sm p-4">Loading experiments…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-violet-400" /> A/B Experiments
        </h3>
        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-violet-600 hover:bg-violet-500 rounded text-white">
          <Plus className="w-3 h-3" /> New
        </button>
      </div>

      {showNew && (
        <div className="bg-gray-800 rounded-lg p-3 space-y-2 border border-gray-700">
          <input placeholder="Experiment name" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          <label className="text-xs text-gray-400">
            Variant B split: {form.splitPercent}%
            <input type="range" min={10} max={90} value={form.splitPercent}
              onChange={e => setForm(f => ({ ...f, splitPercent: +e.target.value }))}
              className="w-full mt-1" />
          </label>
          <div className="flex gap-2">
            <button onClick={createExperiment} disabled={!form.name}
              className="px-3 py-1 text-xs bg-violet-600 rounded text-white disabled:opacity-40">Create</button>
            <button onClick={() => setShowNew(false)} className="px-3 py-1 text-xs bg-gray-700 rounded text-gray-300">Cancel</button>
          </div>
        </div>
      )}

      {experiments.length === 0 && !showNew && (
        <p className="text-xs text-gray-500 text-center py-6">No experiments yet.</p>
      )}

      {experiments.map(exp => (
        <div key={exp.id} className="bg-gray-800 rounded-lg p-3 border border-gray-700">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-gray-200 font-medium">{exp.name}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${badge(exp.status)}`}>{exp.status}</span>
          </div>
          <p className="text-xs text-gray-500 mb-2">{exp._count?.assignments ?? 0} players assigned · {exp.splitPercent}% → B</p>
          <div className="flex gap-2">
            {exp.status === "draft"    && <button onClick={() => setStatus(exp, "running")} className="flex items-center gap-1 px-2 py-1 text-xs bg-green-700 rounded text-white"><Play className="w-3 h-3" /> Start</button>}
            {exp.status === "running"  && <button onClick={() => setStatus(exp, "stopped")} className="flex items-center gap-1 px-2 py-1 text-xs bg-red-800 rounded text-white"><Square className="w-3 h-3" /> Stop</button>}
            {exp.status === "stopped"  && <button onClick={() => setStatus(exp, "complete")} className="flex items-center gap-1 px-2 py-1 text-xs bg-violet-700 rounded text-white"><Trophy className="w-3 h-3" /> Complete</button>}
            <button onClick={() => loadResults(exp)} className="px-2 py-1 text-xs bg-gray-700 rounded text-gray-300">Results</button>
          </div>
          {selected?.experiment.id === exp.id && (
            <div className="mt-3 pt-3 border-t border-gray-700">
              <p className="text-xs text-gray-400 mb-1">Assignment split (total: {selected.total})</p>
              <div className="flex gap-2 items-center">
                <div className="flex-1 bg-blue-900 rounded h-4 overflow-hidden">
                  <div className="bg-blue-500 h-4" style={{ width: `${selected.total ? (selected.aCount / selected.total) * 100 : 50}%` }} />
                </div>
                <span className="text-xs text-gray-400 w-20 text-right">A: {selected.aCount}</span>
              </div>
              <div className="flex gap-2 items-center mt-1">
                <div className="flex-1 bg-violet-900 rounded h-4 overflow-hidden">
                  <div className="bg-violet-500 h-4" style={{ width: `${selected.total ? (selected.bCount / selected.total) * 100 : 50}%` }} />
                </div>
                <span className="text-xs text-gray-400 w-20 text-right">B: {selected.bCount}</span>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
