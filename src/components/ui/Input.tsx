import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ label, className = "", id, ...props }: InputProps) {
  return (
    <div className="mb-4">
      {label && (
        <label
          htmlFor={id}
          className="block font-bold text-xs uppercase tracking-wider mb-1"
        >
          {label}
        </label>
      )}
      <input
        id={id}
        className={`neo-input ${className}`}
        {...props}
      />
    </div>
  );
}
