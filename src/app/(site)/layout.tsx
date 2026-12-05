import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="topbar" style={{ position: "sticky" }}>
        <Logo />
        <nav aria-label="Primary" className="ml-6 hidden gap-1 md:flex">
          <Link className="nav-link" href="/features">Features</Link>
          <Link className="nav-link" href="/pricing">Pricing</Link>
          <Link className="nav-link" href="/security">Security</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link className="btn btn-ghost" href="/sign-in">Sign in</Link>
          <Link className="btn btn-primary" href="/sign-up">Start free</Link>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-16 border-t p-8 text-sm" style={{ borderColor: "var(--jb-border)" }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <Logo size={26} />
          <nav aria-label="Footer" className="flex flex-wrap gap-4">
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/security">Security</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </nav>
          <p className="muted">© {new Date().getFullYear()} JBizz. All rights reserved.</p>
        </div>
      </footer>
    </>
  );
}
