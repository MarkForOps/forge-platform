import { useState, useEffect } from "react";
import { Users } from "lucide-react";
import { api } from "../../lib/api";

interface ActiveMember { userId: string; displayName: string; color: string; lastSeen: string }

// Deterministic color from userId string
function userColor(id: string): string {
  const PALETTE = ["#7b5cf0","#5eead4","#f59e0b","#ec4899","#3b82f6","#10b981","#f97316"];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/**
 * CollabPresence — polls /projects/:id/active-members every 30 s.
 * Shows avatar stack when >1 editor is online.
 * Also heartbeats own presence to that endpoint.
 */
export function CollabPresence({ projectId }: { projectId: string }) {
  const [members, setMembers] = useState<ActiveMember[]>([]);

  useEffect(() => {
    let live = true;
    const poll = async () => {
      try {
        const { data } = await api.get(`/projects/${projectId}/active-members`);
        if (live) setMembers(data.members ?? []);
      } catch { /* ignore — non-critical */ }
    };
    poll();
    const iv = setInterval(poll, 30_000);
    return () => { live = false; clearInterval(iv); };
  }, [projectId]);

  if (members.length <= 1) return null;

  return (
    <div className="flex items-center gap-2">
      <Users className="w-3.5 h-3.5 text-gray-500" />
      <div className="flex -space-x-1.5">
        {members.slice(0, 4).map(m => (
          <div
            key={m.userId}
            title={`${m.displayName} — active`}
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 border-gray-900 flex-shrink-0"
            style={{ backgroundColor: userColor(m.userId) }}
          >
            {m.displayName.charAt(0).toUpperCase()}
          </div>
        ))}
        {members.length > 4 && (
          <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-[10px] text-gray-300 border-2 border-gray-900">
            +{members.length - 4}
          </div>
        )}
      </div>
      <span className="text-xs text-gray-500">{members.length} online</span>
    </div>
  );
}
