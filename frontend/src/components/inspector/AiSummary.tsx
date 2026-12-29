import { useRef, useState } from "react";
import { api } from "../../services/api";
import { Button } from "../ui/Button";

export function AiSummary({ repoId, fileId, saved }: { repoId: string; fileId: string; saved: string }) {
  const [summary, setSummary] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);

  async function summarize() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      setSummary((await api.summarizeFile(repoId, fileId, Boolean(summary))).summary);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not write the summary. Please try again.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="rounded-card border border-border p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold text-text">AI summary</h3>
        <Button variant="accent" size="sm" onClick={summarize} disabled={busy} aria-busy={busy}>
          {busy ? "Writing…" : summary ? "Write again" : "Write a summary"}
        </Button>
      </div>
      <p aria-live="polite" className="whitespace-pre-wrap text-secondary">{summary || "Not written yet. This sends a part of the file to Google’s AI service."}</p>
      {error ? <p role="alert" className="mt-1 text-danger">{error}</p> : null}
    </section>
  );
}
