import clsx from "clsx";
import { InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className, ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && <label className="text-sm font-medium text-gray-300">{label}</label>}
      <input
        {...props}
        className={clsx(
          "w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-colors",
          error ? "border border-red-500/60 focus:border-red-400" : "",
          className
        )}
        style={{
          background: "var(--forge-surface-2)",
          border: `1px solid ${error ? "" : "var(--forge-border-mid)"}`,
          color: "var(--forge-text-1)",
        }}
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
