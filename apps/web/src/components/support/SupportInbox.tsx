import { useState, useEffect } from "react";
import { MessageCircle, Check, Eye } from "lucide-react";
import { api } from "../../lib/api";

interface Ticket {
  id: string; type: string; message: string; levelId?: number;
  status: string; createdAt: string;
  deviceInfo?: { screen?: string; connection?: string; userAgent?: string };
}

const TYPE_COLORS: Record<string, string> = {
  bug:        "text-red-400 bg-red-950 border-red-800",
  suggestion: "text-blue-400 bg-blue-950 border-blue-800",
  other:      "text-gray-400 bg-gray-800 border-gray-700",
};

export function SupportInbox({ projectId }: { projectId: string }) {
  const [tickets,  setTickets]  = useState<Ticket[]>([]);
  const [filter,   setFilter]   = useState<string>("open");
  const [loading,  setLoading]  = useState(true);

  useEffect(() => { load(); }, [projectId, filter]);

  async function load() {
    setLoading(true);
    try {
      const r = await api.get(`/support/${projectId}/tickets${filter !== "all" ? `?status=${filter}` : ""}`);
      setTickets(r.data.tickets);
    } finally { setLoading(false); }
  }

  async function updateStatus(id: string, status: string) {
    await api.patch(`/support/${projectId}/tickets/${id}`, { status });
    load();
  }

  const openCount = tickets.filter(t => t.status === "open").length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-violet-400" />
          Player Feedback
          {openCount > 0 && (
            <span className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{openCount}</span>
          )}
        </h3>
        <div className="flex gap-1">
          {(["open", "acknowledged", "resolved", "all"] as const).map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-2 py-0.5 text-[11px] rounded transition-colors ${filter === s ? "bg-violet-600 text-white" : "bg-gray-800 text-gray-400 hover:text-gray-200"}`}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="text-gray-500 text-sm text-center py-4">Loading…</div>}

      {!loading && tickets.length === 0 && (
        <p className="text-xs text-gray-500 text-center py-6">No {filter !== "all" ? filter : ""} feedback yet.</p>
      )}

      {tickets.slice(0, 25).map(ticket => (
        <div key={ticket.id} className="bg-gray-800 rounded-lg border border-gray-700 p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className={`text-[11px] px-2 py-0.5 rounded-full border font-medium uppercase ${TYPE_COLORS[ticket.type] ?? TYPE_COLORS.other}`}>
              {ticket.type}
            </span>
            {ticket.levelId && <span className="text-xs text-gray-500">Level {ticket.levelId}</span>}
            <span className="text-xs text-gray-600 ml-auto">
              {new Date(ticket.createdAt).toLocaleDateString()}
            </span>
          </div>

          <p className="text-sm text-gray-300 leading-relaxed mb-2">{ticket.message}</p>

          <details className="mb-2">
            <summary className="text-xs text-gray-600 cursor-pointer hover:text-gray-400 select-none">Device info</summary>
            <p className="text-xs text-gray-600 mt-1 font-mono">
              {ticket.deviceInfo?.screen} · {ticket.deviceInfo?.connection}
            </p>
          </details>

          <div className="flex gap-1">
            {ticket.status === "open" && (
              <button onClick={() => updateStatus(ticket.id, "acknowledged")}
                className="flex items-center gap-1 px-2 py-1 text-[11px] bg-blue-800 hover:bg-blue-700 rounded text-blue-200">
                <Eye className="w-3 h-3" /> Acknowledge
              </button>
            )}
            {ticket.status !== "resolved" && (
              <button onClick={() => updateStatus(ticket.id, "resolved")}
                className="flex items-center gap-1 px-2 py-1 text-[11px] bg-green-800 hover:bg-green-700 rounded text-green-200">
                <Check className="w-3 h-3" /> Resolve
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
