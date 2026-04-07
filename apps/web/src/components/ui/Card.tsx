import clsx from "clsx";
import { HTMLAttributes } from "react";

export function Card({ className, children, style, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      style={{
        background: "var(--forge-surface)",
        border: "1px solid var(--forge-border)",
        borderRadius: "20px",
        ...style,
      }}
      className={clsx("p-5", className)}
    >
      {children}
    </div>
  );
}

/** Section header inside a card — icon circle + label + optional right content.
 *  Inspired by the mount dashboard card-header pattern. */
export function CardHeader({ icon, label, right, className }: {
  icon?: React.ReactNode; label: string; right?: React.ReactNode; className?: string;
}) {
  return (
    <div className={clsx("flex items-center gap-2.5 mb-4", className)}>
      {icon && (
        <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: "var(--forge-surface-2)", border: "1px solid var(--forge-border-mid)" }}>
          <span className="text-[10px]">{icon}</span>
        </div>
      )}
      <span className="text-[13px] font-medium flex-1" style={{ color: "var(--forge-text-1)" }}>
        {label}
      </span>
      {right && (
        <div className="flex items-center gap-1.5" style={{ color: "var(--forge-text-3)" }}>
          {right}
        </div>
      )}
    </div>
  );
}

/** Small uppercase section label — matches mount's "10px tracking-widest" pattern */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={clsx("text-[10px] font-semibold uppercase tracking-widest mb-2", className)}
      style={{ color: "var(--forge-text-3)" }}>
      {children}
    </p>
  );
}

/** Pill badge — status chips, plan labels, tags */
export function Pill({ children, color = "default", className }: {
  children: React.ReactNode;
  color?: "default" | "green" | "amber" | "red" | "violet" | "teal";
  className?: string;
}) {
  const styles: Record<string, string> = {
    default: "bg-white/[0.06] text-[#8a8a94]",
    green:   "bg-green-500/15 text-green-300",
    amber:   "bg-amber-500/15 text-amber-300",
    red:     "bg-red-500/15   text-red-300",
    violet:  "bg-[#7b5cf0]/20 text-[#a78bf8]",
    teal:    "bg-[#5eead4]/15 text-[#5eead4]",
  };
  return (
    <span className={clsx("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold", styles[color], className)}>
      {children}
    </span>
  );
}
