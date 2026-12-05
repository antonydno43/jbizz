import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-5 text-center">
      <h1 className="page-title">Page not found</h1>
      <p className="muted">The page you are looking for does not exist or you do not have access to it.</p>
      <Link className="btn btn-primary" href="/app">Go to dashboard</Link>
    </main>
  );
}
