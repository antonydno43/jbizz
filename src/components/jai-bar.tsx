"use client";

import { useEffect, useRef, useState } from "react";
import { JaiConsole } from "./jai-console";

/** Global JAI command bar: Ctrl/⌘+K from anywhere in the app. */
export function JaiBar() {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function close() {
    setOpen(false);
    opener.current?.focus();
  }

  return (
    <>
      <button ref={opener} type="button" className="btn" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
        <span className="jai-orb" aria-hidden style={{ width: 18, height: 18 }} />
        <span>Ask JAI</span>
        <kbd className="muted hidden text-xs sm:inline">Ctrl K</kbd>
      </button>
      {open && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="JAI command bar">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <span className="jai-orb" aria-hidden /> JAI
              </div>
              <button className="btn btn-ghost btn-sm" onClick={close} aria-label="Close">✕</button>
            </div>
            <JaiConsole compact />
          </div>
        </div>
      )}
    </>
  );
}
