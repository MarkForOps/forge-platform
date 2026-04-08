import { useState, useEffect } from "react";
import { api } from "../../lib/api";

interface LevelChange {
  levelId: number; type: "added" | "removed" | "modified";
  summary: string;
}
interface Diff {
  levelChanges: LevelChange[]; configChanges: string[];
  stringChanges: string[]; totalChanges: number; summary: string;
}

export function VersionDiff({ projectId, fromVersion, toVersion, onClose }: {
  projectId: string; fromVersion: number; toVersion: number; onClose: () => void;
}) {
  const [diff,    setDiff]    = useState<Diff | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/content/${projectId}/diff?from=${fromVersion}&to=${toVersion}`)
      .then(r => { setDiff(r.data.diff); setLoading(false); })
      .catch(() => setLoading(false));
  }, [projectId, fromVersion, toVersion]);

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">

        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <div>
            <h3 className="font-bold text-gray-100">Version Comparison</h3>
            <p className="text-sm text-gray-400">v{fromVersion} → v{toVersion}</p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        {diff && (
          <div className="px-5 py-3 bg-gray-800/50 border-b border-gray-800">
            <p className="text-sm text-gray-300">{diff.summary}</p>
            <p className="text-xs text-gray-500 mt-0.5">{diff.totalChanges} total change{diff.totalChanges !== 1 ? "s" : ""}</p>
          </div>
        )}

        <div className="overflow-y-auto flex-1 p-5 space-y-3">
          {loading && <div className="text-center text-gray-500 py-8">Comparing versions…</div>}

          {diff && diff.levelChanges.map(change => (
            <div key={change.levelId} className={`p-4 rounded-xl border ${
              change.type === "added"   ? "bg-green-950 border-green-800" :
              change.type === "removed" ? "bg-red-950 border-red-800" :
                                         "bg-gray-800 border-gray-700"
            }`}>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full uppercase ${
                  change.type === "added"   ? "bg-green-700 text-green-200" :
                  change.type === "removed" ? "bg-red-700 text-red-200" :
                                             "bg-gray-700 text-gray-300"
                }`}>{change.type}</span>
                <span className="font-medium text-sm text-gray-200">Level {change.levelId}</span>
              </div>
              <p className="text-gray-400 text-xs mt-2">{change.summary}</p>
            </div>
          ))}

          {diff && diff.configChanges.length > 0 && (
            <div className="p-4 rounded-xl border bg-amber-950 border-amber-800">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full uppercase bg-amber-700 text-amber-200">Settings</span>
                <span className="font-medium text-sm text-gray-200">Game config changed</span>
              </div>
              {diff.configChanges.map(key => (
                <p key={key} className="text-amber-300/70 text-xs font-mono">{key}</p>
              ))}
            </div>
          )}

          {diff && diff.stringChanges.length > 0 && (
            <div className="p-4 rounded-xl border bg-blue-950 border-blue-800">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full uppercase bg-blue-700 text-blue-200">Text</span>
                <span className="font-medium text-sm text-gray-200">String changes</span>
              </div>
              {diff.stringChanges.map(key => (
                <p key={key} className="text-blue-300/70 text-xs font-mono">{key}</p>
              ))}
            </div>
          )}

          {diff && diff.totalChanges === 0 && (
            <div className="text-center text-gray-500 py-8">No differences found between these versions.</div>
          )}
        </div>
      </div>
    </div>
  );
}
