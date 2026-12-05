"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { jaiConfirmAction, jaiFeedbackAction, jaiPlanAction, jaiRejectAction } from "@/app/actions/app";
import type { JaiResult } from "@/engine/jai/server";

type SpeechRec = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start(): void; stop(): void };
type SpeechCtor = new () => SpeechRec;

const EXAMPLES = ["Create an invoice for Rajesh for 12,000", "Show me today's sales", "Which customers have pending payments?", "Add 50 units of product ABC", "Kal Rajesh ko follow-up bhejna hai", "आज का हिसाब बताओ"];

/** JAI workspace: the one component behind the command bar and the /app/jai page. */
export function JaiConsole({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [result, setResult] = useState<JaiResult | null>(null);
  const [pending, start] = useTransition();
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const [rated, setRated] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVoiceOk(!!(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);

  function ask(q: string) {
    if (!q.trim()) return;
    setRated(false);
    start(async () => setResult(await jaiPlanAction(q)));
  }
  function confirmIt() {
    if (!result?.commandId) return;
    const id = result.commandId;
    start(async () => {
      setResult(await jaiConfirmAction(id));
      router.refresh();
    });
  }
  function cancelIt() {
    if (!result?.commandId) return;
    const id = result.commandId;
    start(async () => {
      await jaiRejectAction(id);
      setResult({ ...result, status: "rejected", title: "Cancelled", lines: ["Nothing was changed."] });
    });
  }
  function rate(f: "helpful" | "unhelpful") {
    if (!result?.commandId) return;
    setRated(true);
    void jaiFeedbackAction(result.commandId, f);
  }
  function toggleVoice() {
    if (listening) return recRef.current?.stop();
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => setText(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  const tone = result?.status === "error" || result?.status === "denied" ? "var(--jb-danger)" : result?.status === "executed" ? "var(--jb-ok)" : "var(--jb-primary)";

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={compact ? "jai-input-bar" : "jai-input"} className="sr-only">
          Ask JAI
        </label>
        <textarea
          id={compact ? "jai-input-bar" : "jai-input"}
          className="input"
          rows={compact ? 2 : 3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(text);
            }
          }}
          placeholder="Ask JAI in English, Hindi or Hinglish… e.g. “Create an invoice for Rajesh for 12,000”"
          autoFocus={compact}
          maxLength={500}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={pending || !text.trim()} aria-busy={pending}>
            {pending ? "Thinking…" : "Ask JAI"}
          </button>
          {voiceOk && (
            <button type="button" className="btn" onClick={toggleVoice} aria-pressed={listening} title="Uses your browser's speech recognition service">
              {listening ? "● Listening… (stop)" : "🎤 Voice"}
            </button>
          )}
          <span className="muted text-xs">Enter to send · Shift+Enter for a new line</span>
        </div>
      </form>

      {!result && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Example commands">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="badge" style={{ cursor: "pointer", border: "1px solid var(--jb-border)" }} onClick={() => { setText(ex); ask(ex); }}>
              {ex}
            </button>
          ))}
        </div>
      )}

      {result && (
        <section className="jai-card mt-4" style={{ borderLeftColor: tone }} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">{result.title}</h3>
            {result.intent !== "unknown" && (
              <span className="badge" title="Model confidence is an estimate">
                {result.intent.replace(/_/g, " ")} · {Math.round(result.confidence * 100)}% · {result.language}
              </span>
            )}
          </div>
          {result.lines.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm" style={{ whiteSpace: "pre-wrap" }}>
              {result.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
          {result.table && (
            <div className="table-wrap mt-3">
              <table className="table">
                <thead>
                  <tr>{result.table.head.map((h) => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {result.table.rows.map((r, i) => (
                    <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.suggestions && (
            <div className="mt-2 flex flex-wrap gap-2">
              {result.suggestions.map((s) => (
                <button key={s} type="button" className="badge" style={{ cursor: "pointer" }} onClick={() => { setText(s); ask(s); }}>{s}</button>
              ))}
            </div>
          )}
          {result.status === "proposal" && (
            <div className="mt-4 rounded-lg p-3" style={{ background: "var(--jb-warn-soft)" }}>
              <p className="text-sm font-semibold">Please confirm — JAI will not change anything until you approve.</p>
              <div className="mt-2 flex gap-2">
                <button className="btn btn-primary" onClick={confirmIt} disabled={pending} aria-busy={pending}>
                  {pending ? "Working…" : "Confirm & run"}
                </button>
                <button className="btn" onClick={cancelIt} disabled={pending}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {result.link && (
              <Link className="text-sm font-semibold" href={result.link.href}>
                {result.link.label} →
              </Link>
            )}
            {result.commandId && ["info", "executed"].includes(result.status) && (
              <span className="ml-auto text-sm">
                {rated ? (
                  <span className="muted">Thanks for the feedback</span>
                ) : (
                  <>
                    <button className="btn btn-ghost btn-sm" onClick={() => rate("helpful")} aria-label="Helpful">👍</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => rate("unhelpful")} aria-label="Not helpful">👎</button>
                  </>
                )}
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
