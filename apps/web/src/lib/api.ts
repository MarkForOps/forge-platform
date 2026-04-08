import axios from "axios";
import type { Project, PipelineStatus } from "./types";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  withCredentials: true,
  // Don't throw on 401 — unauthenticated checks are expected and handled by callers
  validateStatus: (status) => status < 500,
});

// Spec 34 — Network Resilience: retry on transient network errors and 503/504
// Retries up to 3 times with exponential back-off (500ms, 1s, 2s).
// Does NOT retry auth endpoints (sign-in/up errors are intentional).
client.interceptors.response.use(
  (res) => res,
  async (err) => {
    const config = err.config as typeof err.config & { _retries?: number };
    if (!config) return Promise.reject(err);
    const status = err.response?.status as number | undefined;
    const isNetworkErr = !err.response && err.code === "ERR_NETWORK";
    const isRetryable = isNetworkErr || status === 503 || status === 504;
    const isAuthRoute = config.url?.includes("/auth/");
    if (!isRetryable || isAuthRoute) return Promise.reject(err);
    config._retries = (config._retries ?? 0) + 1;
    if (config._retries > 3) return Promise.reject(err);
    const delay = Math.min(8000, 500 * Math.pow(2, config._retries - 1));
    await new Promise((r) => setTimeout(r, delay));
    return client(config);
  }
);

export const api = {
  // Auth
  signUp: (email: string, password: string) =>
    client.post<{ user: any }>("/auth/signup", { email, password }),
  signIn: (email: string, password: string) =>
    client.post<{ user: any }>("/auth/signin", { email, password }),
  signOut: () => client.post("/auth/signout"),
  me: () => client.get<{ user: any }>("/auth/me"),

  // Settings
  getApiKeyStatus: () => client.get<{ configured: boolean; hint: string | null }>("/settings/api-key"),
  saveApiKey: (apiKey: string) => client.put<{ success: boolean; hint: string }>("/settings/api-key", { apiKey }),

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
  rebuildPipeline: (projectId: string) =>
    client.post(`/projects/${projectId}/pipeline/rebuild`),
  updateProject: (projectId: string, data: { title?: string; description?: string }) =>
    client.patch(`/projects/${projectId}`, data),
  setSlug: (projectId: string, slug: string) =>
    client.put<{ ok: boolean; slug: string }>(`/projects/${projectId}/slug`, { slug }),
  getPipelineStatus: (projectId: string) =>
    client.get<PipelineStatus>(`/projects/${projectId}/pipeline/status`),
  getPlayUrl: (projectId: string) =>
    client.get<{ ready: boolean; url: string | null }>(`/projects/${projectId}/pipeline/play-url`),

  // Analytics
  getAnalyticsSummary: () => client.get("/analytics/summary"),

  // Performance monitoring — Spec 33
  getMonitoringData: (projectId: string) =>
    client.get(`/analytics/monitoring/${projectId}`),

  // Privacy / GDPR — Spec 37
  requestDataDeletion: (email: string, projectId?: string) =>
    client.post("/privacy/delete-request", { email, projectId }),

  // Billing / Stripe Connect
  getConnectStatus:       () => client.get("/billing/connect/status"),
  startConnectOnboarding: () => client.post("/billing/connect/onboard"),
  getEarnings:            () => client.get("/billing/earnings"),
  requestPayout:          () => client.post("/billing/payout"),

  // Pacing / difficulty config
  getPacingConfig: (projectId: string) =>
    client.get(`/projects/${projectId}/pacing-config`),
  savePacingConfig: (projectId: string, pacingConfig: object) =>
    client.put(`/projects/${projectId}/pacing-config`, { pacingConfig }),

  // Leaderboard stats (Studio dashboard)
  getLeaderboardStats: (projectId: string) =>
    client.get(`/projects/${projectId}/leaderboard-stats`),
  // Public leaderboard (top-10, used by games via /scores/:id)
  getPublicScores: (projectId: string) =>
    client.get(`/scores/${projectId}`),

  // Scoring config
  getScoringConfig: (projectId: string) => client.get(`/projects/${projectId}/scoring`),
  saveScoringConfig: (projectId: string, scoringConfig: object) =>
    client.put(`/projects/${projectId}/scoring`, { scoringConfig }),

  // Asset uploads (legacy 3-slot)
  uploadAsset: (projectId: string, type: "character" | "background" | "prop", file: File) => {
    const form = new FormData();
    form.append("asset", file);
    return client.post(`/projects/${projectId}/pipeline/upload-asset?type=${type}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  // Per-entity sprite management
  uploadSprite: (projectId: string, entity: string, pose: string, file: File) => {
    const form = new FormData();
    form.append("sprite", file);
    return client.post(
      `/projects/${projectId}/pipeline/upload-sprite?entity=${encodeURIComponent(entity)}&pose=${encodeURIComponent(pose)}`,
      form,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
  },
  spriteUrl: (projectId: string, entity: string, pose: string) => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:3000";
    return `${base}/projects/${projectId}/pipeline/sprite/${encodeURIComponent(entity)}/${encodeURIComponent(pose)}`;
  },
  getSprites: (projectId: string) => client.get(`/projects/${projectId}`).then(r => (r.data?.customAssets?.sprites ?? {})),

  // Audio uploads (music + SFX)
  uploadMusic: (projectId: string, file: File) => {
    const form = new FormData(); form.append("music", file);
    return client.post(`/projects/${projectId}/pipeline/upload-music`, form, { headers: { "Content-Type": "multipart/form-data" } });
  },
  uploadSfx: (projectId: string, type: string, file: File) => {
    const form = new FormData(); form.append("sfx", file);
    return client.post(`/projects/${projectId}/pipeline/upload-sfx?type=${type}`, form, { headers: { "Content-Type": "multipart/form-data" } });
  },
  musicUrl: (projectId: string) => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:3000";
    return `${base}/projects/${projectId}/pipeline/music`;
  },
  sfxUrl: (projectId: string, type: string) => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:3000";
    return `${base}/projects/${projectId}/pipeline/sfx/${type}`;
  },
  getAudio: (projectId: string) => client.get(`/projects/${projectId}`).then(r => (r.data?.customAssets?.audio ?? {})),

  // Store assets (Spec 24)
  generateStoreAssets: (projectId: string) =>
    client.post(`/projects/${projectId}/store/generate`),
  getStoreStatus: (projectId: string) =>
    client.get(`/projects/${projectId}/store/status`),

  // Native export — Capacitor scaffold ZIP (Spec 26)
  getExportStatus: (projectId: string) =>
    client.get<{ ready: boolean }>(`/projects/${projectId}/export/status`),
  /** Direct download URL — opens as file download in a new tab. */
  nativeExportUrl: (projectId: string) => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:3000";
    return `${base}/projects/${projectId}/export/native`;
  },

  // Splash image
  uploadSplashImage: (projectId: string, file: File) => {
    const form = new FormData();
    form.append("image", file);
    return client.post(`/projects/${projectId}/pipeline/upload-splash-image`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  splashImageUrl: (projectId: string) => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:3000";
    return `${base}/projects/${projectId}/pipeline/splash-image`;
  },

  // Level editor
  getLevels:    (projectId: string) => client.get(`/projects/${projectId}/levels`),
  getLevel:     (projectId: string, levelId: string) => client.get(`/projects/${projectId}/levels/${levelId}`),
  createLevel:  (projectId: string, data: { name?: string; width?: number; height?: number }) =>
    client.post(`/projects/${projectId}/levels`, data),
  saveLevel:    (projectId: string, levelId: string, data: { tiles: number[][]; entities: any[]; name?: string }) =>
    client.put(`/projects/${projectId}/levels/${levelId}`, data),
  renameLevel:  (projectId: string, levelId: string, name: string) =>
    client.put(`/projects/${projectId}/levels/${levelId}`, { name }),
  deleteLevel:  (projectId: string, levelId: string) =>
    client.delete(`/projects/${projectId}/levels/${levelId}`),
  reorderLevels:(projectId: string, order: string[]) =>
    client.patch(`/projects/${projectId}/levels/reorder`, { order }),
  aiEditLevel:  (projectId: string, levelId: string, instruction: string) =>
    client.post(`/projects/${projectId}/levels/${levelId}/ai-edit`, { instruction }),
  saveLevelConfig: (projectId: string, levelId: string, cfg: { levelType?: string; cinematicUrl?: string | null }) =>
    client.put(`/projects/${projectId}/levels/${levelId}`, cfg),

  // Splash config
  getSplashConfig: (projectId: string) => client.get(`/projects/${projectId}/pipeline/splash-config`),
  saveSplashConfig: (projectId: string, cfg: object) => client.put(`/projects/${projectId}/pipeline/splash-config`, cfg),
  /** Direct URL to open the game in a new tab (uses cookie auth via same origin). */
  playUrl: (projectId: string) =>
    `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/projects/${projectId}/pipeline/play`,

  // Publishing
  publishGame: (projectId: string, platform: "ios" | "android" | "both") =>
    client.post(`/projects/${projectId}/publish`, { platform }),

  // Billing
  checkout: (plan: string) =>
    client.post<{ url: string }>("/billing/checkout", { plan }),
  portal: () =>
    client.post<{ url: string }>("/billing/portal"),

  // ── Generic HTTP pass-throughs ───────────────────────────────────────────
  // Allows components to call api.get(url) / api.post(url, body) etc.
  // without needing to add a typed wrapper for every ad-hoc endpoint.
  get:    <T = any>(url: string, config?: object) => client.get<T>(url, config),
  post:   <T = any>(url: string, data?: any, config?: object) => client.post<T>(url, data, config),
  patch:  <T = any>(url: string, data?: any, config?: object) => client.patch<T>(url, data, config),
  put:    <T = any>(url: string, data?: any, config?: object) => client.put<T>(url, data, config),
  delete: <T = any>(url: string, config?: object) => client.delete<T>(url, config),
};
