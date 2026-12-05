"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** Prevents double-submits and shows progress while a server action runs. */
export function SubmitButton({ children, className = "btn btn-primary", confirm, pendingText = "Working…" }: { children: ReactNode; className?: string; confirm?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
