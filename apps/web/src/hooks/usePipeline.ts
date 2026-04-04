import { useState, useRef } from "react";
import { api } from "../lib/api";
import type { Project, PipelineStage } from "../lib/types";

const STAGE_NAMES = [
  "Game Design", "Asset Generation", "Game Engine",
  "QA & Testing", "Build", "Publishing", "Monetization",
];

/** Hook that manages the full game creation pipeline flow. */
export function usePipeline() {
  const [project, setProject] = useState<Project | null>(null);
  const [currentStage, setCurrentStage] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const eventSourceRef = useRef<EventSource | null>(null);

  const stages: PipelineStage[] = STAGE_NAMES.map((name, i) => ({
    id: i + 1,
    name,
    status:
      i + 1 < currentStage ? "complete" :
      i + 1 === currentStage ? "running" : "pending",
  }));

  async function startPipeline(description: string) {
    // 1. Create the project
    const { data } = await api.createProject(description);
    setProject(data.project);

    // 2. Start the pipeline
    await api.startPipeline(data.project.id);

    // 3. Stream SSE updates
    const apiBase = import.meta.env.VITE_API_URL || "http://localhost:3000";
    const es = new EventSource(
      `${apiBase}/projects/${data.project.id}/pipeline/status`,
      { withCredentials: true }
    );
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      const status = JSON.parse(event.data);
      setCurrentStage(status.currentStage);
      setLogs(prev => [...prev,
        `[Stage ${status.currentStage}] ${status.stage} — ${status.status}`
      ]);
      if (status.stage === "complete" || status.stage === "error") {
        es.close();
      }
    };

    es.onerror = () => es.close();
  }

  const pipelineStatus = {
    stage: currentStage,
    stageName: STAGE_NAMES[currentStage - 1] ?? "Starting...",
    progress: Math.round((currentStage / 7) * 100),
    logs,
    stages,
  };

  return { startPipeline, pipelineStatus, project };
}
