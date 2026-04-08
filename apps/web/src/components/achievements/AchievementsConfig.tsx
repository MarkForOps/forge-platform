import { useState, useEffect } from "react";
import { Trophy, Plus, Trash2 } from "lucide-react";
import { api } from "../../lib/api";

interface Achievement {
  id: string; name: string; description: string; icon: string;
  condition: string; threshold: number; points: number; earnCount?: number;
}

const CONDITIONS = [
  { value: "score_gte",  label: "Score ≥ threshold" },
  { value: "coins_gte",  label: "Coins collected ≥ threshold" },
  { value: "levels_gte", label: "Levels completed ≥ threshold" },
];

export function AchievementsConfig({ projectId }: { projectId: string }) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [showNew,      setShowNew]      = useState(false);
  const [form, setForm] = useState({ name: "", description: "", icon: "🏆", condition: "score_gte", threshold: 100, points: 10 });

  useEffect(() => { load(); }, [projectId]);

  async function load() {
    setLoading(true);
    try {
      const r = await api.get(`/achievements/${projectId}/stats`);
      setAchievements(r.data.achievements);
    } finally { setLoading(false); }
  }

  async function create() {
    await api.post(`/achievements/${projectId}`, form);
    setShowNew(false);
    setForm({ name: "", description: "", icon: "🏆", condition: "score_gte", threshold: 100, points: 10 });
    load();
  }

  async function remove(id: string) {
    await api.delete(`/achievements/${projectId}/${id}`);
    load();
  }

  const pf = (k: string, v: unknown) => setForm(f => ({ ...f, [k]: v }));

  if (loading) return <div className="text-gray-500 text-sm p-4">Loading achievements…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
          <Trophy className="w-4 h-4 text-yellow-400" /> Achievements
        </h3>
        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-violet-600 hover:bg-violet-500 rounded text-white">
          <Plus className="w-3 h-3" /> New
        </button>
      </div>

      {showNew && (
        <div className="bg-gray-800 rounded-lg p-3 space-y-2 border border-gray-700">
          <div className="flex gap-2">
            <input placeholder="Icon" value={form.icon} onChange={e => pf("icon", e.target.value)}
              className="w-12 text-center text-lg bg-gray-900 border border-gray-700 rounded px-1 py-1" />
            <input placeholder="Achievement name" value={form.name} onChange={e => pf("name", e.target.value)}
              className="flex-1 text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          </div>
          <input placeholder="Description shown to player" value={form.description} onChange={e => pf("description", e.target.value)}
            className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="text-xs text-gray-400">Condition</label>
              <select value={form.condition} onChange={e => pf("condition", e.target.value)}
                className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5">
                {CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-400">Threshold</label>
              <input type="number" value={form.threshold} onChange={e => pf("threshold", +e.target.value)}
                className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-400">Points awarded: {form.points}</label>
            <input type="range" min={5} max={100} step={5} value={form.points} onChange={e => pf("points", +e.target.value)} className="w-full mt-1" />
          </div>
          <div className="flex gap-2">
            <button onClick={create} disabled={!form.name || !form.description}
              className="px-3 py-1 text-xs bg-violet-600 rounded text-white disabled:opacity-40">Create</button>
            <button onClick={() => setShowNew(false)} className="px-3 py-1 text-xs bg-gray-700 rounded text-gray-300">Cancel</button>
          </div>
        </div>
      )}

      {achievements.length === 0 && !showNew && (
        <p className="text-xs text-gray-500 text-center py-6">No achievements yet. Add one to motivate players!</p>
      )}

      {achievements.map(a => (
        <div key={a.id} className="flex items-center gap-3 bg-gray-800 rounded-lg p-3 border border-gray-700">
          <span className="text-2xl">{a.icon}</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-200">{a.name}
              <span className="ml-2 text-xs text-yellow-500">{a.points} pts</span>
            </p>
            <p className="text-xs text-gray-500 truncate">{a.description}</p>
            <p className="text-[10px] text-gray-600 mt-0.5">
              {CONDITIONS.find(c => c.value === a.condition)?.label ?? a.condition} · ≥{a.threshold}
              {a.earnCount !== undefined && <span className="ml-2 text-violet-400">{a.earnCount} unlocks</span>}
            </p>
          </div>
          <button onClick={() => remove(a.id)} className="p-1.5 text-gray-600 hover:text-red-400 rounded">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
