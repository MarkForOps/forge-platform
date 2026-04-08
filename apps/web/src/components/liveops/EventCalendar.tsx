import { useState, useEffect } from "react";
import { Calendar, Plus, Zap, Clock } from "lucide-react";
import { api } from "../../lib/api";

interface LiveOpsEvent {
  id: string; name: string; description?: string;
  type: string; startsAt: string; endsAt: string;
  isActive: boolean; createdAt: string;
}

const TYPE_COLORS: Record<string, string> = {
  seasonal:     "bg-orange-800 text-orange-300",
  challenge:    "bg-blue-800 text-blue-300",
  "limited-time": "bg-red-800 text-red-300",
};

export function EventCalendar({ projectId }: { projectId: string }) {
  const [events,   setEvents]   = useState<LiveOpsEvent[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [showNew,  setShowNew]  = useState(false);
  const [form, setForm] = useState({
    name: "", type: "seasonal", description: "",
    startsAt: "", endsAt: "",
  });

  useEffect(() => { load(); }, [projectId]);

  async function load() {
    setLoading(true);
    try {
      const r = await api.get(`/projects/${projectId}/liveops`);
      setEvents(r.data.events);
    } finally { setLoading(false); }
  }

  async function createEvent() {
    await api.post(`/projects/${projectId}/liveops`, {
      ...form, contentPatch: { eventName: form.name },
    });
    setShowNew(false); setForm({ name: "", type: "seasonal", description: "", startsAt: "", endsAt: "" });
    load();
  }

  async function deleteEvent(id: string) {
    await api.delete(`/projects/${projectId}/liveops/${id}`);
    load();
  }

  async function activate(id: string) {
    await api.post(`/projects/${projectId}/liveops/${id}/activate`);
    load();
  }

  const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const isActive = (e: LiveOpsEvent) => e.isActive;
  const isUpcoming = (e: LiveOpsEvent) => !e.isActive && new Date(e.startsAt) > new Date();
  const isPast = (e: LiveOpsEvent) => !e.isActive && new Date(e.endsAt) <= new Date();

  const section = (label: string, items: LiveOpsEvent[]) => items.length === 0 ? null : (
    <div key={label}>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{label}</h4>
      <div className="space-y-2 mb-4">
        {items.map(ev => (
          <div key={ev.id} className={`rounded-lg border p-3 ${ev.isActive ? "border-green-700 bg-green-950/40" : "border-gray-700 bg-gray-800"}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  {ev.isActive && <Zap className="w-3 h-3 text-green-400 flex-shrink-0" />}
                  <span className="text-sm font-medium text-gray-200 truncate">{ev.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold uppercase flex-shrink-0 ${TYPE_COLORS[ev.type] ?? "bg-gray-700 text-gray-300"}`}>{ev.type}</span>
                </div>
                {ev.description && <p className="text-xs text-gray-500 mb-1 truncate">{ev.description}</p>}
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {fmt(ev.startsAt)} → {fmt(ev.endsAt)}
                </p>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                {!ev.isActive && !isPast(ev) && (
                  <button onClick={() => activate(ev.id)}
                    className="px-2 py-1 text-[11px] bg-green-700 hover:bg-green-600 rounded text-white">Go Live</button>
                )}
                <button onClick={() => deleteEvent(ev.id)}
                  className="px-2 py-1 text-[11px] bg-gray-700 hover:bg-red-800 rounded text-gray-300">✕</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (loading) return <div className="text-gray-500 text-sm p-4">Loading events…</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-violet-400" /> LiveOps Events
        </h3>
        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-violet-600 hover:bg-violet-500 rounded text-white">
          <Plus className="w-3 h-3" /> New Event
        </button>
      </div>

      {showNew && (
        <div className="bg-gray-800 rounded-lg p-3 space-y-2 border border-gray-700">
          <input placeholder="Event name" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          <input placeholder="Description (optional)" value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
            className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5">
            <option value="seasonal">Seasonal</option>
            <option value="challenge">Challenge</option>
            <option value="limited-time">Limited-Time</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs text-gray-400">Starts</label>
              <input type="datetime-local" value={form.startsAt}
                onChange={e => setForm(f => ({ ...f, startsAt: e.target.value }))}
                className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" /></div>
            <div><label className="text-xs text-gray-400">Ends</label>
              <input type="datetime-local" value={form.endsAt}
                onChange={e => setForm(f => ({ ...f, endsAt: e.target.value }))}
                className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" /></div>
          </div>
          <div className="flex gap-2">
            <button onClick={createEvent} disabled={!form.name || !form.startsAt || !form.endsAt}
              className="px-3 py-1 text-xs bg-violet-600 rounded text-white disabled:opacity-40">Create</button>
            <button onClick={() => setShowNew(false)} className="px-3 py-1 text-xs bg-gray-700 rounded text-gray-300">Cancel</button>
          </div>
        </div>
      )}

      {events.length === 0 && !showNew && (
        <p className="text-xs text-gray-500 text-center py-6">No events scheduled yet.</p>
      )}

      {section("🟢 Active Now", events.filter(isActive))}
      {section("⏳ Upcoming", events.filter(isUpcoming))}
      {section("✓ Past", events.filter(isPast))}
    </div>
  );
}
