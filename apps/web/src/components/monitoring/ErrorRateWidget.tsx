/**
 * ErrorRateWidget — Spec 33 (Production Error Reporting)
 *
 * Shows game health metrics in the Studio analytics panel:
 * error rate (proxy: low-FPS session %) + average FPS + worst devices.
 */
import { useState, useEffect } from "react";
import { api } from "../../lib/api";

interface MonitoringData {
  errorRate:    number;
  avgFps:       number;
  worstDevices: { model: string; p5Fps: number }[];
  hasData:      boolean;
}

export function ErrorRateWidget({ projectId }: { projectId: string }) {
  const [data, setData] = useState<MonitoringData | null>(null);

  useEffect(() => {
    api.getMonitoringData(projectId)
      .then(r => setData(r.data))
      .catch(() => {});
  }, [projectId]);

  if (!data) return (
    <div className="p-4 text-xs text-center" style={{ color: "var(--forge-text-3)" }}>
      Loading health data…
    </div>
  );

  if (!data.hasData) return (
    <div className="p-4 text-xs text-center" style={{ color: "var(--forge-text-3)" }}>
      No performance data yet — data appears after players run your game.
    </div>
  );

  const isHealthy = data.errorRate < 5;

  return (
    <div className="p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold" style={{ color: "var(--forge-text-1)" }}>
          Game Health
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
              style={{
                background: isHealthy ? "rgba(94,234,212,0.12)" : "rgba(239,68,68,0.12)",
                color: isHealthy ? "var(--forge-teal)" : "#f87171",
              }}>
          {isHealthy ? "Healthy" : "Issues Detected"}
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2">
        <StatBox
          value={`${data.errorRate.toFixed(1)}%`}
          label="Low-FPS sessions"
          bad={data.errorRate >= 5}
        />
        <StatBox
          value={`${data.avgFps}`}
          label="Avg FPS"
          bad={data.avgFps < 30}
          good={data.avgFps >= 55}
        />
      </div>

      {/* Worst devices */}
      {data.worstDevices.length > 0 && (
        <div>
          <p className="text-[10px] mb-1.5" style={{ color: "var(--forge-text-3)" }}>
            Devices with choppy performance
          </p>
          {data.worstDevices.map(d => (
            <div key={d.model}
                 className="flex justify-between text-xs py-1.5"
                 style={{ borderBottom: "1px solid var(--forge-border)" }}>
              <span className="truncate max-w-[160px]" style={{ color: "var(--forge-text-2)" }}>
                {d.model}
              </span>
              <span className="font-mono" style={{ color: "#f87171" }}>
                {d.p5Fps} fps p5
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatBox({ value, label, bad, good }: {
  value: string; label: string; bad?: boolean; good?: boolean;
}) {
  const color = bad ? "#f87171" : good ? "var(--forge-teal)" : "var(--forge-amber)";
  return (
    <div className="p-3 rounded-xl text-center"
         style={{ background: "var(--forge-surface-2)", border: "1px solid var(--forge-border)" }}>
      <div className="text-xl font-bold font-mono" style={{ color }}>{value}</div>
      <div className="text-[10px] mt-1" style={{ color: "var(--forge-text-3)" }}>{label}</div>
    </div>
  );
}
