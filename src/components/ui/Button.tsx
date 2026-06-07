"use client";

import React from "react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "success";
  size?: "sm" | "md";
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const variantClass =
    variant === "danger"
      ? "neo-btn-danger"
      : variant === "success"
      ? "neo-btn-success"
      : variant === "secondary"
      ? "neo-btn-secondary"
      : "";

  const sizeClass = size === "sm" ? "text-sm py-2 px-3" : "";

  return (
    <button
      type="button"
      className={`neo-btn ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
