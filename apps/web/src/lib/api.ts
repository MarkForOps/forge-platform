import axios from "axios";
import type { Project, PipelineStatus } from "./types";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  withCredentials: true,
});

export const api = {
  // Auth
  signUp: (email: string, password: string) =>
    client.post<{ user: any }>("/auth/signup", { email, password }),
  signIn: (email: string, password: string) =>
    client.post<{ user: any }>("/auth/signin", { email, password }),
  signOut: () => client.post("/auth/signout"),
  me: () => client.get<{ user: any }>("/auth/me"),

  // Projects
  createProject: (description: string) =>
    client.post<{ project: Project }>("/projects", { description }),
  getProjects: () =>
    client.get<{ projects: Project[] }>("/projects"),
  getProject: (id: string) =>
    client.get<{ project: Project }>(`/projects/${id}`),
  deleteProject: (id: string) =>
    client.delete(`/projects/${id}`),

  // Pipeline
  startPipeline: (projectId: string) =>
    client.post<{ jobId: string }>(`/projects/${projectId}/pipeline/start`),
  getPipelineStatus: (projectId: string) =>
    client.get<PipelineStatus>(`/projects/${projectId}/pipeline/status`),

  // Publishing
  publishGame: (projectId: string, platform: "ios" | "android" | "both") =>
    client.post(`/projects/${projectId}/publish`, { platform }),

  // Billing
  checkout: (plan: string) =>
    client.post<{ url: string }>("/billing/checkout", { plan }),
  portal: () =>
    client.post<{ url: string }>("/billing/portal"),
};
