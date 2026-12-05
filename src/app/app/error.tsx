"use client";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="glass card mx-auto mt-10 max-w-lg text-center" role="alert">
      <h1 className="page-title">Something went wrong</h1>
      <p className="muted mt-2 text-sm">We couldn&apos;t load this page. Your data is safe. Please try again.</p>
      <button className="btn btn-primary mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
