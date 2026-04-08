import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Gamepad2, Clock, CheckCircle2, AlertCircle, Loader2, Play, RefreshCw, Share2, Check, Trash2, X } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ApiKeyModal } from "../components/ui/ApiKeyModal";
import { WelcomeModal } from "../components/onboarding/WelcomeModal";
import { EmptyDashboard } from "../components/onboarding/EmptyDashboard";
import { useOnboarding } from "../hooks/useOnboarding";
import { useProjects } from "../hooks/useProject";
import { useAuth } from "../hooks/useAuth";
import { api } from "../lib/api";
import type { Project } from "../lib/types";
import clsx from "clsx";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

type StatusKey = "PENDING" | "BUILDING" | "READY" | "PUBLISHED" | "FAILED" | "ARCHIVED" | "PUBLISHING";

const STATUS_PILL: Record<StatusKey, { label: string; cls: string }> = {
  PENDING:    { label: "Pending",   cls: "bg-white/[0.06] text-[#8a8a94]" },
  BUILDING:   { label: "Building",  cls: "bg-[#7b5cf0]/20 text-[#a78bf8]" },
  READY:      { label: "Ready",     cls: "bg-[#5eead4]/15 text-[#5eead4]" },
  PUBLISHED:  { label: "Live",      cls: "bg-[#5eead4]/15 text-[#5eead4]" },
  FAILED:     { label: "Failed",    cls: "bg-red-500/15   text-red-300"   },
  ARCHIVED:   { label: "Archived",  cls: "bg-white/[0.06] text-[#8a8a94]" },
  PUBLISHING: { label: "Publishing",cls: "bg-[#7b5cf0]/20 text-[#a78bf8]" },
};

function DeleteConfirmModal({ title, onConfirm, onCancel, isDeleting }: {
  title: string; onConfirm: () => void; onCancel: () => void; isDeleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <div className="w-80 p-6 rounded-2xl shadow-2xl" onClick={e => e.stopPropagation()}
        style={{ background: "var(--forge-surface)", border: "1px solid var(--forge-border-mid)" }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[14px] font-semibold" style={{ color: "var(--forge-text-1)" }}>Delete game?</h3>
          <button onClick={onCancel} className="transition-colors" style={{ color: "var(--forge-text-3)" }}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[13px] mb-6 leading-relaxed" style={{ color: "var(--forge-text-2)" }}>
          <span className="font-medium" style={{ color: "var(--forge-text-1)" }}>"{title}"</span> will be permanently removed.
        </p>
        <div className="flex gap-3">
          <button onClick={onCancel}
            className="flex-1 px-4 py-2 rounded-xl text-[13px] transition-all"
            style={{ background: "var(--forge-surface-2)", border: "1px solid var(--forge-border-mid)", color: "var(--forge-text-2)" }}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={isDeleting}
            className="flex-1 px-4 py-2 rounded-xl text-[13px] font-medium text-white transition-all disabled:opacity-40 bg-red-600 hover:bg-red-500">
            {isDeleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProjectCard({ project, onDelete }: { project: Project; onDelete: (id: string) => void }) {
  const navigate = useNavigate();
  const isReady    = project.status === "READY" || project.status === "PUBLISHED";
  const isBuilding = project.status === "BUILDING";
  // Only attempt to load a thumbnail for projects that have completed a build.
  // Other statuses won't have a thumbnail on disk yet, causing noisy 404s.
  const [thumbErr, setThumbErr]  = useState(false);
  const thumbUrl = isReady && !thumbErr
    ? `${API_BASE}/projects/${project.id}/pipeline/thumbnail`
    : null;
  const [copied, setCopied] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCardClick = () => navigate(`/studio/${project.id}`);

  const copyShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const url = `${window.location.origin}/play/${project.id}`;
    navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);
    try {
      await api.deleteProject(project.id);
      onDelete(project.id);
    } catch {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  return (
    <>
      {showDeleteModal && (
        <DeleteConfirmModal
          title={project.title}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setShowDeleteModal(false)}
          isDeleting={isDeleting}
        />
      )}

      <div
        className="group flex flex-col cursor-pointer relative transition-all duration-200"
        style={{
          background: "var(--forge-surface)",
          border: "1px solid var(--forge-border)",
          borderRadius: "20px",
          padding: "16px",
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = "var(--forge-border-mid)")}
        onMouseLeave={e => (e.currentTarget.style.borderColor = "var(--forge-border)")}
        onClick={handleCardClick}
      >
        {/* ── Card header: icon circle + title + status pill ─────────── */}
        <div className="flex items-start gap-2.5 mb-3">
          {/* Game icon thumbnail */}
          <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center"
            style={{ background: "var(--forge-surface-2)", border: "1px solid var(--forge-border)" }}>
            {thumbUrl && (
              <img src={thumbUrl} alt="" className="w-full h-full object-cover"
                onError={() => setThumbErr(true)} />
            )}
            <Gamepad2 className="w-4 h-4 absolute opacity-30" style={{ color: "var(--forge-text-3)" }} />
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="text-[13px] font-semibold leading-snug line-clamp-1 transition-colors"
              style={{ color: "var(--forge-text-1)" }}>
              {project.title}
            </h3>
            <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: "var(--forge-text-3)" }}>
              {new Date(project.createdAt).toLocaleDateString()}
            </p>
          </div>

          {/* Status pill (top-right, mount style) */}
          <span className={clsx(
            "flex-shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full",
            STATUS_PILL[project.status as StatusKey]?.cls ?? "bg-white/[0.06] text-[#8a8a94]"
          )}>
            {isBuilding && <Loader2 className="w-2.5 h-2.5 inline mr-1 animate-spin" />}
            {STATUS_PILL[project.status as StatusKey]?.label ?? project.status}
          </span>
        </div>

        {/* ── Full thumbnail strip ─────────────────────────────────────── */}
        <div className="w-full h-28 rounded-xl overflow-hidden mb-3 relative"
          style={{ background: "var(--forge-surface-2)" }}>
          {thumbUrl && (
            <img src={thumbUrl} alt={project.title} className="w-full h-full object-cover"
              onError={() => setThumbErr(true)} />
          )}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Gamepad2 className="w-7 h-7 opacity-10" />
          </div>
          {/* Hover overlay */}
          <div className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
            style={{ background: "rgba(123,92,240,0.25)" }}>
            <span className="text-[11px] font-semibold text-white/90 tracking-wide">Open in Studio</span>
          </div>
        </div>

        {/* Description */}
        <p className="text-[12px] line-clamp-2 mb-3 leading-relaxed" style={{ color: "var(--forge-text-3)" }}>
          {project.description}
        </p>

        {/* Build progress bar */}
        {isBuilding && (
          <div className="mb-3">
            <div className="h-1 rounded-full overflow-hidden" style={{ background: "var(--forge-surface-2)" }}>
              <div className="h-full rounded-full transition-all"
                style={{ width: `${Math.round((project.currentStage / 7) * 100)}%`, background: "var(--forge-violet)" }} />
            </div>
            <p className="text-[10px] mt-1" style={{ color: "var(--forge-text-3)" }}>
              Stage {project.currentStage} of 7…
            </p>
          </div>
        )}

        {/* ── Action row ──────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 pt-2" style={{ borderTop: "1px solid var(--forge-border)" }}>
          {isReady && (<>
            <a href={api.playUrl(project.id)} target="_blank" rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all"
              style={{ background: "var(--forge-teal)", color: "#0d2622" }}>
              <Play className="w-2.5 h-2.5" /> Play
            </a>
            <button onClick={copyShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] transition-all"
              style={{ background: "var(--forge-surface-2)", border: "1px solid var(--forge-border-mid)", color: "var(--forge-text-2)" }}>
              {copied ? <Check className="w-2.5 h-2.5" style={{ color: "var(--forge-teal)" }} /> : <Share2 className="w-2.5 h-2.5" />}
              {copied ? "Copied!" : "Share"}
            </button>
          </>)}
          {isBuilding && (
            <span className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--forge-text-3)" }}>
              <RefreshCw className="w-3 h-3 animate-spin" /> Building…
            </span>
          )}
          {/* Delete — ghost, far right */}
          <button onClick={e => { e.stopPropagation(); setShowDeleteModal(true); }}
            className="ml-auto p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all hover:text-red-400"
            style={{ color: "var(--forge-text-3)" }} title="Delete">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const { projects: rawProjects, isLoading } = useProjects();
  const [localProjects, setLocalProjects] = useState<Project[]>([]);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const { isFirstVisit, isComplete, skip: skipOnboarding } = useOnboarding();
  const navigate = useNavigate();

  // Sync from hook into local state so we can remove cards immediately on delete
  useEffect(() => { setLocalProjects(rawProjects); }, [rawProjects]);

  const handleDelete = (id: string) =>
    setLocalProjects(prev => prev.filter(p => p.id !== id));

  const active = localProjects.filter(p => p.status !== "ARCHIVED");

  // Navigate to studio with optional pre-filled prompt
  const handleCreateGame = (prompt?: string) => {
    if (prompt) {
      sessionStorage.setItem("forge_prefill_prompt", prompt);
    }
    navigate("/studio");
  };

  // Prompt for API key if none is configured
  useEffect(() => {
    api.getApiKeyStatus()
      .then(r => { if (r.status === 200 && !r.data.configured) setShowApiKeyModal(true); })
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      {/* Welcome modal for first-time designers */}
      {isFirstVisit && !isLoading && isComplete === false && (
        <WelcomeModal
          onStart={() => handleCreateGame()}
          onSkip={skipOnboarding}
        />
      )}

      {showApiKeyModal && (
        <ApiKeyModal onClose={() => setShowApiKeyModal(false)} />
      )}
      <div className="flex-1 overflow-y-auto px-6 py-6 w-full">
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
          /* Spec 31 — rich empty state with example prompts */
          <EmptyDashboard onCreateGame={handleCreateGame} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {active.map(p => <ProjectCard key={p.id} project={p} onDelete={handleDelete} />)}
          </div>
        )}
      </div>
    </AppShell>
  );
}
