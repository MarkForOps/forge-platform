import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, Gamepad2, Clock, CheckCircle2, AlertCircle, Loader2, Play, RefreshCw, Share2, Check } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ApiKeyModal } from "../components/ui/ApiKeyModal";
import { useProjects } from "../hooks/useProject";
import { useAuth } from "../hooks/useAuth";
import { api } from "../lib/api";
import type { Project } from "../lib/types";
import clsx from "clsx";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

const STATUS_ICONS: Record<string, React.ReactNode> = {
  PENDING:    <Clock className="w-4 h-4 text-gray-400" />,
  BUILDING:   <Loader2 className="w-4 h-4 text-violet-400 animate-spin" />,
  READY:      <CheckCircle2 className="w-4 h-4 text-green-400" />,
  PUBLISHED:  <CheckCircle2 className="w-4 h-4 text-blue-400" />,
  FAILED:     <AlertCircle className="w-4 h-4 text-red-400" />,
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending", BUILDING: "Building", READY: "Ready",
  PUBLISHING: "Publishing", PUBLISHED: "Live", FAILED: "Failed", ARCHIVED: "Archived",
};

function ProjectCard({ project }: { project: Project }) {
  const isReady    = project.status === "READY" || project.status === "PUBLISHED";
  const isBuilding = project.status === "BUILDING";
  const thumbUrl   = `${API_BASE}/projects/${project.id}/pipeline/thumbnail`;
  const [copied, setCopied] = useState(false);

  const copyShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const url = `${window.location.origin}/play/${project.id}`;
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  return (
    <Card className={clsx(
      "hover:border-gray-700 hover:bg-gray-800/50 transition-all group flex flex-col",
      isReady && "border-green-900/40",
    )}>
      {/* Thumbnail */}
      <div className="w-full h-32 bg-gray-900 rounded-lg mb-3 overflow-hidden flex-shrink-0 relative">
        <img
          src={thumbUrl}
          alt={project.title}
          className="w-full h-full object-cover"
          onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Gamepad2 className="w-8 h-8 text-gray-700" />
        </div>
      </div>

      <div className="flex items-start justify-between gap-4">
        <h3 className="font-semibold text-gray-100 group-hover:text-violet-300 transition-colors line-clamp-1 flex-1">
          {project.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-gray-400 flex-shrink-0">
          {STATUS_ICONS[project.status]}
          <span className={clsx(isReady && "text-green-400")}>{STATUS_LABEL[project.status]}</span>
        </div>
      </div>

      <p className="text-sm text-gray-500 mt-1 line-clamp-2 flex-1">{project.description}</p>

      {isBuilding && (
        <div className="mt-3">
          <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
            <div className="h-full bg-violet-500 rounded-full animate-pulse transition-all"
              style={{ width: `${Math.round((project.currentStage / 7) * 100)}%` }} />
          </div>
          <p className="text-xs text-gray-500 mt-1">Stage {project.currentStage} of 7…</p>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        {isReady ? (
          <>
            <a
              href={api.playUrl(project.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 hover:bg-green-400 text-black text-xs font-bold rounded-lg transition-colors"
              onClick={e => e.stopPropagation()}
            >
              <Play className="w-3 h-3" /> Play
            </a>
            <button
              onClick={copyShare}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-green-400" /> : <Share2 className="w-3 h-3" />}
              {copied ? "Copied!" : "Share"}
            </button>
          </>
        ) : (
          <Link
            to={`/studio/${project.id}`}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
          >
            {isBuilding ? <><RefreshCw className="w-3 h-3 animate-spin" /> Building…</> : "Open"}
          </Link>
        )}
        <span className="text-xs text-gray-600 ml-auto">{new Date(project.createdAt).toLocaleDateString()}</span>
      </div>
    </Card>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const { projects, isLoading } = useProjects();
  const active = projects.filter(p => p.status !== "ARCHIVED");
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);

  // Prompt for API key if none is configured
  useEffect(() => {
    api.getApiKeyStatus()
      .then(r => { if (r.status === 200 && !r.data.configured) setShowApiKeyModal(true); })
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      {showApiKeyModal && (
        <ApiKeyModal onClose={() => setShowApiKeyModal(false)} />
      )}
      <div className="p-8 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Dashboard</h1>
            <p className="text-gray-400 text-sm mt-1">
              {user?.creditsRemaining} credits remaining · {active.length} project{active.length !== 1 ? "s" : ""}
            </p>
          </div>
          <Link to="/studio">
            <Button size="md">
              <Plus className="w-4 h-4 mr-1.5" /> New Game
            </Button>
          </Link>
        </div>

        {/* Projects grid */}
        {isLoading ? (
          <div className="flex items-center justify-center h-48 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading projects...
          </div>
        ) : active.length === 0 ? (
          <Card className="text-center py-16">
            <Gamepad2 className="w-12 h-12 text-gray-700 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-300">No games yet</h3>
            <p className="text-sm text-gray-500 mt-1 mb-6">
              Describe your game idea and Forge will build it.
            </p>
            <Link to="/studio"><Button>Create your first game</Button></Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {active.map(p => <ProjectCard key={p.id} project={p} />)}
          </div>
        )}
      </div>
    </AppShell>
  );
}
