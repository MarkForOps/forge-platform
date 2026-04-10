import { Link, useNavigate } from "react-router-dom";
import { Gamepad2, LayoutDashboard, Settings, LogOut, Zap, BarChart2, ChevronRight } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import clsx from "clsx";

interface AppShellProps {
  children: React.ReactNode;
}

const PLAN_BADGE: Record<string, string> = {
  FREE:    "bg-white/[0.06] text-[#8a8a94]",
  CREATOR: "bg-blue-500/15   text-blue-300",
  PRO:     "bg-[#7b5cf0]/20  text-[#a78bf8]",
  STUDIO:  "bg-amber-500/15  text-amber-300",
};

export function AppShell({ children }: AppShellProps) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/signin");
  };

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "var(--forge-bg)" }}>
      {/* Sidebar — same bg as page, no dividing line; elevation comes from content contrast */}
      <aside className="w-56 flex-shrink-0 flex flex-col" style={{ background: "var(--forge-bg)" }}>

        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--forge-violet)" }}>
            <Gamepad2 className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight" style={{ color: "var(--forge-text-1)" }}>
            forge
          </span>
        </div>

        {/* Label */}
        <p className="px-5 mb-2 text-[10px] font-semibold uppercase tracking-widest"
          style={{ color: "var(--forge-text-3)" }}>
          Menu
        </p>

        {/* Nav */}
        <nav className="flex-1 px-3 flex flex-col gap-0.5">
          <NavLink to="/dashboard"  icon={<LayoutDashboard className="w-3.5 h-3.5" />}>Dashboard</NavLink>
          <NavLink to="/studio"     icon={<Zap className="w-3.5 h-3.5" />} exact>New Game</NavLink>
          <NavLink to="/analytics"  icon={<BarChart2 className="w-3.5 h-3.5" />}>Analytics</NavLink>
          <NavLink to="/settings"   icon={<Settings className="w-3.5 h-3.5" />}>Settings</NavLink>
        </nav>

        {/* User footer */}
        {user && (
          <div className="px-4 py-5 mx-3 mb-4 rounded-2xl" style={{ background: "var(--forge-surface)", border: "1px solid var(--forge-border)" }}>
            <div className="flex items-center justify-between mb-2">
              <span className={clsx("text-[10px] font-semibold px-2 py-0.5 rounded-full", PLAN_BADGE[user.plan])}>
                {user.plan}
              </span>
              <span className="text-[10px] tabular-nums" style={{ color: "var(--forge-text-3)" }}>
                {user.creditsRemaining} cr
              </span>
            </div>
            <div className="text-xs truncate mb-3" style={{ color: "var(--forge-text-3)" }}>
              {user.email}
            </div>
            <button onClick={handleSignOut}
              className="flex items-center gap-1.5 text-[11px] transition-colors group"
              style={{ color: "var(--forge-text-3)" }}>
              <LogOut className="w-3 h-3 group-hover:text-red-400 transition-colors" />
              <span className="group-hover:text-red-400 transition-colors">Sign out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Thin separator line — barely visible */}
      <div className="w-px flex-shrink-0" style={{ background: "var(--forge-border)" }} />

      {/* Main */}
      <main className="flex-1 overflow-hidden flex flex-col" style={{ background: "var(--forge-bg)" }}>
        {children}
      </main>
    </div>
  );
}

function NavLink({ to, icon, exact, children }: {
  to: string; icon: React.ReactNode; exact?: boolean; children: React.ReactNode;
}) {
  const isActive = exact
    ? window.location.pathname === to
    : window.location.pathname.startsWith(to);
  return (
    <Link to={to}
      className={clsx(
        "flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] transition-all",
        isActive
          ? "font-medium"
          : "hover:opacity-100 opacity-60 hover:bg-white/[0.04]"
      )}
      style={isActive ? {
        background: "var(--forge-violet-glow)",
        color: "#93c5fd",
        border: "none",
      } : { color: "var(--forge-text-2)" }}
    >
      <span className={clsx("flex-shrink-0 transition-colors", isActive ? "text-[#93c5fd]" : "")}>
        {icon}
      </span>
      <span className="flex-1">{children}</span>
      {isActive && <ChevronRight className="w-3 h-3 opacity-40" />}
    </Link>
  );
}
