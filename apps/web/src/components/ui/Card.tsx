import clsx from "clsx";
import { HTMLAttributes } from "react";

export function Card({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={clsx(
        "bg-gray-900 border border-gray-800 rounded-2xl p-6",
        className
      )}
    >
      {children}
    </div>
  );
}
