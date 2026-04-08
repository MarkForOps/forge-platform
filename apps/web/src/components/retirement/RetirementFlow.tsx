import { useState } from "react";
import { AlertTriangle, XCircle } from "lucide-react";
import { api } from "../../lib/api";

interface RetirementStatus { retiring: boolean; retireDate?: string; notice?: string }

export function RetirementFlow({ projectId, status, onUpdate }: {
  projectId: string; status: string; onUpdate: () => void;
}) {
  const [showForm,    setShowForm]    = useState(false);
  const [retireDate,  setRetireDate]  = useState("");
  const [notice,      setNotice]      = useState("This game is being retired. Thank you for playing!");
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState("");

  const isRetiring = status === "RETIRING";

  async function initiateRetirement() {
    if (!retireDate) { setError("Please select a retirement date."); return; }
    setLoading(true); setError("");
    try {
      await api.post(`/projects/${projectId}/retire`, { retireDate, playerNotice: notice });
      setShowForm(false); onUpdate();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg ?? "Failed to schedule retirement.");
    } finally { setLoading(false); }
  }

  async function cancelRetirement() {
    setLoading(true);
    try { await api.post(`/projects/${projectId}/retire/cancel`); onUpdate(); }
    catch { setError("Failed to cancel retirement."); }
    finally { setLoading(false); }
  }

  // Minimum selectable date (7 days from today)
  const minDate = new Date(Date.now() + 7 * 86_400_000).toISOString().split("T")[0];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <AlertTriangle className="w-4 h-4 text-orange-400" />
        <h3 className="text-sm font-semibold text-gray-200">Game Retirement</h3>
      </div>

      {isRetiring ? (
        <div className="bg-orange-950 border border-orange-800 rounded-xl p-4 space-y-3">
          <p className="text-orange-300 text-sm font-medium">⚠️ Retirement Scheduled</p>
          <p className="text-gray-400 text-xs">
            Players see a retirement notice banner in the game. All player data will be exported
            before the retirement date.
          </p>
          <button onClick={cancelRetirement} disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-200 disabled:opacity-50">
            <XCircle className="w-3.5 h-3.5" /> Cancel Retirement
          </button>
        </div>
      ) : !showForm ? (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">
            Retiring a game removes it from new players and shows a notice to existing players.
            Player data is exported and preserved for 90 days.
          </p>
          <button onClick={() => setShowForm(true)}
            className="px-3 py-1.5 text-xs bg-orange-800 hover:bg-orange-700 rounded-lg text-orange-200">
            Schedule Retirement…
          </button>
        </div>
      ) : (
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-3">
          <div>
            <label className="text-xs text-gray-400 block mb-1">Retirement Date</label>
            <input type="date" min={minDate} value={retireDate}
              onChange={e => setRetireDate(e.target.value)}
              className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5" />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Player Notice Message</label>
            <textarea rows={3} value={notice} onChange={e => setNotice(e.target.value)}
              className="w-full text-sm bg-gray-900 text-gray-200 border border-gray-700 rounded px-2 py-1.5 resize-none" />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button onClick={initiateRetirement} disabled={loading || !retireDate}
              className="px-3 py-1.5 text-xs bg-orange-700 hover:bg-orange-600 rounded-lg text-white disabled:opacity-40">
              {loading ? "Scheduling…" : "Confirm Retirement"}
            </button>
            <button onClick={() => { setShowForm(false); setError(""); }}
              className="px-3 py-1.5 text-xs bg-gray-700 rounded-lg text-gray-300">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
