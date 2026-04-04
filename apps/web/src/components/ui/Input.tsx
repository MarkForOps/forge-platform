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
          "w-full bg-gray-900 border rounded-xl px-4 py-2.5 text-gray-100 placeholder-gray-600 text-sm transition-colors outline-none",
          error
            ? "border-red-500 focus:border-red-400"
            : "border-gray-700 focus:border-violet-500",
          className
        )}
      />
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
