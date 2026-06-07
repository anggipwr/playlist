import React from "react";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "ok" | "warn" | "default";
}

export function Badge({ children, variant = "default" }: BadgeProps) {
  const variantClass =
    variant === "ok" ? "neo-badge-ok" : variant === "warn" ? "neo-badge-warn" : "";
  return <span className={`neo-badge ${variantClass}`}>{children}</span>;
}
