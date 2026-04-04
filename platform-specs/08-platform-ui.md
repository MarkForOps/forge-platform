# AGENT SPEC: Platform Frontend (The Studio UI)
**Agent Name:** platform-ui-agent
**Reads:** This file + 00-MASTER.md for tech stack
**Writes:** `/apps/web/`
**Depends On:** Nothing — runs in parallel with game pipeline
**Works With:** 09-backend-api.md (consume its endpoints)

---

## Your Job

Build the web studio — the interface where users describe their game, watch it being built, manage their projects, and publish. This is a React + TypeScript + Tailwind app. It is clean, fast, and intuitive. Non-technical users must be able to use it without instructions.

---

## Step 1: Initialize the React App

```bash
cd /apps/web
npm create vite@latest . -- --template react-ts
npm install
npm install tailwindcss @tailwindcss/vite
npm install @tanstack/react-query axios react-router-dom
npm install @radix-ui/react-dialog @radix-ui/react-progress lucide-react
```

---

## Step 2: App Structure

```
apps/web/src/
  pages/
    Landing.tsx         ← Marketing page + sign up CTA
    Dashboard.tsx       ← User's game projects list
    Studio.tsx          ← The game creation interface (MAIN PAGE)
    Game.tsx            ← Game preview + publish controls
    Pricing.tsx         ← Subscription plans
    Settings.tsx        ← Account + billing
  components/
    layout/
      Header.tsx
      Sidebar.tsx
      Footer.tsx
    studio/
      PromptInput.tsx   ← The text area where users describe their game
      PipelineStatus.tsx ← Real-time progress of each agent (01–07)
      GamePreview.tsx   ← Embedded iframe showing the game running
      AssetGallery.tsx  ← Grid showing generated assets
      GDDViewer.tsx     ← Shows the game design document
    dashboard/
      ProjectCard.tsx
      EmptyState.tsx
    ui/
      Button.tsx
      Badge.tsx
      ProgressBar.tsx
      Modal.tsx
      Spinner.tsx
  hooks/
    useProject.ts
    usePipeline.ts
    useAuth.ts
  lib/
    api.ts              ← Axios instance + all API calls
    types.ts            ← Frontend TypeScript types
```

---

## Step 3: The Studio Page (Most Important)

Write `src/pages/Studio.tsx` — this is the core of the product:

```tsx
import { useState } from "react";
import { PromptInput } from "@/components/studio/PromptInput";
import { PipelineStatus } from "@/components/studio/PipelineStatus";
import { GamePreview } from "@/components/studio/GamePreview";
import { AssetGallery } from "@/components/studio/AssetGallery";
import { usePipeline } from "@/hooks/usePipeline";

export function Studio() {
  const [stage, setStage] = useState<"input" | "building" | "preview">("input");
  const { startPipeline, pipelineStatus, project } = usePipeline();

  async function handleSubmit(description: string) {
    setStage("building");
    await startPipeline(description);
    setStage("preview");
  }

  return (
    <div className="flex h-screen bg-gray-950 text-white">
      {/* Left Panel — Input or Pipeline Status */}
      <div className="w-96 border-r border-gray-800 flex flex-col">
        {stage === "input" && (
          <PromptInput onSubmit={handleSubmit} />
        )}
        {stage !== "input" && (
          <PipelineStatus status={pipelineStatus} />
        )}
      </div>

      {/* Right Panel — Game Preview or Asset Gallery */}
      <div className="flex-1 flex flex-col">
        {stage === "preview" && project && (
          <>
            <GamePreview projectId={project.id} />
            <AssetGallery assets={project.assets} />
          </>
        )}
        {stage === "building" && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="text-6xl mb-4">🎮</div>
              <p className="text-xl text-gray-300">Building your game...</p>
              <p className="text-gray-500 mt-2">This takes about 3–5 minutes</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
```

Write `src/components/studio/PromptInput.tsx`:

```tsx
interface PromptInputProps {
  onSubmit: (description: string) => void;
}

export function PromptInput({ onSubmit }: PromptInputProps) {
  const [value, setValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const examples = [
    "A relaxing puzzle game where you match ancient runes to open temple doors",
    "A cozy idle game where you grow a magical garden with rare glowing plants",
    "A fast endless runner where you surf on waves through tropical islands",
  ];

  return (
    <div className="flex flex-col h-full p-6">
      <h2 className="text-xl font-semibold mb-2">Describe Your Game</h2>
      <p className="text-gray-400 text-sm mb-6">
        Describe what you want in plain language. Genre, theme, feel — anything helps.
      </p>

      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="I want a puzzle game where..."
        className="flex-1 bg-gray-900 border border-gray-700 rounded-xl p-4 
                   text-white placeholder-gray-500 resize-none focus:outline-none 
                   focus:border-purple-500 transition-colors"
        rows={8}
      />

      {/* Example prompts */}
      <div className="mt-4 space-y-2">
        <p className="text-xs text-gray-500 uppercase tracking-wide">Examples</p>
        {examples.map((ex, i) => (
          <button
            key={i}
            onClick={() => setValue(ex)}
            className="w-full text-left text-sm text-gray-400 hover:text-white 
                       bg-gray-900 hover:bg-gray-800 rounded-lg p-3 transition-colors"
          >
            "{ex}"
          </button>
        ))}
      </div>

      <button
        onClick={() => { setIsLoading(true); onSubmit(value); }}
        disabled={value.trim().length < 20 || isLoading}
        className="mt-4 w-full py-4 bg-purple-600 hover:bg-purple-500 
                   disabled:opacity-50 disabled:cursor-not-allowed
                   rounded-xl font-semibold text-lg transition-colors"
      >
        {isLoading ? "Starting..." : "Build My Game →"}
      </button>
    </div>
  );
}
```

Write `src/components/studio/PipelineStatus.tsx`:

```tsx
interface PipelineStatusProps {
  status: {
    stage: number; // 1–7
    stageName: string;
    progress: number; // 0–100
    logs: string[];
    stages: {
      id: number;
      name: string;
      status: "pending" | "running" | "complete" | "error";
    }[];
  };
}

export function PipelineStatus({ status }: PipelineStatusProps) {
  const stageIcons = ["📋", "🎨", "⚙️", "🔍", "📦", "🚀", "💰"];

  return (
    <div className="flex flex-col h-full p-6">
      <h2 className="text-xl font-semibold mb-6">Building Your Game</h2>

      {/* Stage list */}
      <div className="space-y-3 mb-6">
        {status.stages.map((stage) => (
          <div key={stage.id} className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm
              ${stage.status === "complete" ? "bg-green-500" : ""}
              ${stage.status === "running" ? "bg-purple-500 animate-pulse" : ""}
              ${stage.status === "pending" ? "bg-gray-800" : ""}
              ${stage.status === "error" ? "bg-red-500" : ""}
            `}>
              {stage.status === "complete" ? "✓" : stageIcons[stage.id - 1]}
            </div>
            <span className={`text-sm ${
              stage.status === "running" ? "text-white" :
              stage.status === "complete" ? "text-green-400" :
              "text-gray-500"
            }`}>
              {stage.name}
            </span>
            {stage.status === "running" && (
              <span className="ml-auto text-xs text-purple-400">Running...</span>
            )}
          </div>
        ))}
      </div>

      {/* Live log feed */}
      <div className="flex-1 bg-gray-900 rounded-xl p-4 overflow-y-auto">
        <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">Live Log</p>
        {status.logs.map((log, i) => (
          <p key={i} className="text-xs text-gray-400 font-mono mb-1">{log}</p>
        ))}
      </div>
    </div>
  );
}
```

---

## Step 4: Dashboard Page

Write `src/pages/Dashboard.tsx`:

```tsx
export function Dashboard() {
  const { projects, isLoading } = useProjects();

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-6xl mx-auto px-6 py-12">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold">My Games</h1>
          <Link to="/studio">
            <button className="px-6 py-3 bg-purple-600 hover:bg-purple-500 rounded-xl font-semibold">
              + New Game
            </button>
          </Link>
        </div>

        {projects.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map(p => <ProjectCard key={p.id} project={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
```

---

## Step 5: Implement All API Calls

Write `src/lib/api.ts`:

```typescript
import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  withCredentials: true,
});

export const api = {
  // Auth
  signUp: (email: string, password: string) =>
    client.post("/auth/signup", { email, password }),
  signIn: (email: string, password: string) =>
    client.post("/auth/signin", { email, password }),
  signOut: () => client.post("/auth/signout"),

  // Projects
  createProject: (description: string) =>
    client.post<Project>("/projects", { description }),
  getProjects: () =>
    client.get<Project[]>("/projects"),
  getProject: (id: string) =>
    client.get<Project>(`/projects/${id}`),

  // Pipeline
  startPipeline: (projectId: string) =>
    client.post(`/projects/${projectId}/pipeline/start`),
  getPipelineStatus: (projectId: string) =>
    client.get<PipelineStatus>(`/projects/${projectId}/pipeline/status`),

  // Publishing
  publishGame: (projectId: string, platform: "ios" | "android" | "both") =>
    client.post(`/projects/${projectId}/publish`, { platform }),
};
```

---

## Step 6: Write Completion Status

Write `/apps/web/platform-ui-agent-complete.json`:

```json
{
  "agent": "platform-ui-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "pagesBuilt": ["Landing", "Dashboard", "Studio", "Pricing", "Settings"],
  "componentsBuilt": 18,
  "nextStep": "Connect to backend API from 09-backend-api.md"
}
```
