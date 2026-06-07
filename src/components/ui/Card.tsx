import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div className={`neo-card ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ children, className = "" }: CardProps) {
  return (
    <div className={`font-display text-lg mb-4 pb-3 border-b-2 border-dashed border-fg ${className}`}>
      {children}
    </div>
  );
}
