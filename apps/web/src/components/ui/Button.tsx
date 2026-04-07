import clsx from "clsx";
import { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  isLoading,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || isLoading}
      className={clsx(
        "inline-flex items-center justify-center font-semibold transition-all focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed",
        {
          // Primary — pill shape, violet fill, violet glow shadow (inspired by mount CTA)
          "rounded-full text-white": variant === "primary",
          // Secondary — subtle surface, minimal border
          "rounded-xl border text-[#c8c8d0]": variant === "secondary",
          // Ghost — text only
          "rounded-xl": variant === "ghost",
          // Danger
          "rounded-xl text-white bg-red-600 hover:bg-red-500": variant === "danger",
          // Sizes
          "text-xs px-3.5 py-1.5 tracking-wide": size === "sm",
          "text-[13px] px-4 py-2": size === "md",
          "text-sm px-6 py-2.5": size === "lg",
        },
        className
      )}
      style={
        variant === "primary" ? {
          background: "var(--forge-violet)",
          boxShadow: "0 4px 24px var(--forge-violet-glow)",
        } : variant === "secondary" ? {
          background: "var(--forge-surface-2)",
          borderColor: "var(--forge-border-mid)",
        } : variant === "ghost" ? {
          color: "var(--forge-text-2)",
        } : undefined
      }
      onMouseEnter={e => {
        if (variant === "primary") (e.currentTarget as HTMLElement).style.background = "var(--forge-violet-dim)";
        if (variant === "secondary") (e.currentTarget as HTMLElement).style.borderColor = "var(--forge-border-strong)";
      }}
      onMouseLeave={e => {
        if (variant === "primary") (e.currentTarget as HTMLElement).style.background = "var(--forge-violet)";
        if (variant === "secondary") (e.currentTarget as HTMLElement).style.borderColor = "var(--forge-border-mid)";
      }}
    >
      {isLoading ? (
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          {children}
        </span>
      ) : children}
    </button>
  );
}
