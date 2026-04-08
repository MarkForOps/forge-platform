import { useState, useRef } from "react";
import { api } from "../lib/api";
import type { Project } from "../lib/types";

export const STAGE_NAMES = [
  "Game Design", "Asset Generation", "Game Engine",
  "QA & Testing", "Build", "Publishing", "Monetization",
];

export interface LogEntry {
  agentName: string;
  stage: number;
  success: boolean;
  durationMs: number;
  preview: string;
}

export type PipelinePhase = "idle" | "creating" | "running" | "complete" | "error";

/** Hook that manages the full game creation pipeline flow. */
export function usePipeline() {
  const [project, setProject] = useState<Project | null>(null);
  const [currentStage, setCurrentStage] = useState(0);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [phase, setPhase] = useState<PipelinePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  async function startPipeline(description: string) {
    setPhase("creating");
    setError(null);
    try {
      // 0. Verify API key is configured before spending a credit
      const keyStatus = await api.getApiKeyStatus();
      if (keyStatus.status === 200 && !keyStatus.data.configured) {
        setPhase("error");
        setError("OpenAI API key not configured — go to Settings to add it.");
        return;
      }

      // 1. Create project
      const createRes = await api.createProject(description);
      if (createRes.status !== 201) throw new Error((createRes.data as any)?.error || "Failed to create project");
      const newProject = createRes.data.project;
      setProject(newProject);

      // 2. Kick off pipeline
      setPhase("running");
      await api.startPipeline(newProject.id);

      // 3. Open SSE stream to receive live log updates
      const apiBase = import.meta.env.VITE_API_URL || "http://localhost:3000";
      const es = new EventSource(
        `${apiBase}/projects/${newProject.id}/pipeline/status`,
        { withCredentials: true }
      );
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        const data = JSON.parse(event.data);
        setCurrentStage(data.currentStage ?? 0);
        if (data.logs?.length) setLogs(prev => [...prev, ...data.logs]);
        if (data.stage === "complete") { setPhase("complete"); es.close(); }
        if (data.stage === "error")   { setPhase("error"); setError("Pipeline failed — check logs."); es.close(); }
      };
      es.onerror = () => { /* SSE reconnects automatically */ };

      return newProject.id;
    } catch (err: any) {
      setPhase("error");
      setError(err?.response?.data?.error ?? err?.message ?? "Something went wrong");
    }
  }

  return { startPipeline, project, currentStage, logs, phase, error };
}
