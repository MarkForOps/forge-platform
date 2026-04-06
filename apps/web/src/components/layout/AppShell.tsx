import { Link, useNavigate } from "react-router-dom";
import { Gamepad2, LayoutDashboard, Settings, LogOut, Zap, BarChart2 } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import clsx from "clsx";

interface AppShellProps {
  children: React.ReactNode;
}

const PLAN_COLORS = {
  FREE: "text-gray-400",
  CREATOR: "text-blue-400",
  PRO: "text-violet-400",
  STUDIO: "text-amber-400",
};

export function AppShell({ children }: AppShellProps) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/signin");
  };

  return (
    <div className="flex h-screen bg-gray-950 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-60 flex-shrink-0 border-r border-gray-800 flex flex-col bg-gray-950/80">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-gray-800">
          <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center">
            <Gamepad2 className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-gray-100">Forge</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          <NavLink to="/dashboard"  icon={<LayoutDashboard className="w-4 h-4" />}>Dashboard</NavLink>
          <NavLink to="/studio"     icon={<Zap className="w-4 h-4" />} exact>New Game</NavLink>
          <NavLink to="/analytics"  icon={<BarChart2 className="w-4 h-4" />}>Analytics</NavLink>
          <NavLink to="/settings"   icon={<Settings className="w-4 h-4" />}>Settings</NavLink>
        </nav>

        {/* User info */}
        {user && (
          <div className="px-4 py-4 border-t border-gray-800">
            <div className="text-xs text-gray-500 truncate">{user.email}</div>
            <div className="flex items-center justify-between mt-1">
              <span className={clsx("text-xs font-semibold", PLAN_COLORS[user.plan])}>
                {user.plan}
              </span>
              <span className="text-xs text-gray-400">{user.creditsRemaining} credits</span>
            </div>
            <button
              onClick={handleSignOut}
              className="mt-3 flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        )}
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {children}
      </main>
    </div>
  );
}

function NavLink({ to, icon, exact, children }: { to: string; icon: React.ReactNode; exact?: boolean; children: React.ReactNode }) {
  const isActive = exact
    ? window.location.pathname === to
    : window.location.pathname.startsWith(to);
  return (
    <Link
      to={to}
      className={clsx(
        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
        isActive
          ? "bg-violet-600/20 text-violet-400 font-medium"
          : "text-gray-400 hover:text-gray-100 hover:bg-gray-800"
      )}
    >
      {icon}{children}
    </Link>
  );
}
