import { CircleAlert, CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { revisionOf } from "../../services/repository";
import type { Repository } from "../../types";

export function StatusBar({ repo, error }: { repo: Repository | null; error: string }) {
  const failed = Boolean(error) || repo?.status === "failed";
  const ready = repo?.status === "ready";
  return (
    <footer className="flex min-h-6 shrink-0 flex-wrap items-center gap-x-4 border-t border-border bg-surface px-3 py-0.5 text-[11px] text-secondary">
      <span role="status" className="flex items-center gap-1.5">
        {failed ? <CircleAlert size={12} className="text-danger" /> : ready ? <CircleCheck size={12} className="text-success" /> : <LoaderCircle size={12} className="motion-safe:animate-spin" />}
        {failed ? "Not available" : ready ? `Analysis ready · ${repo.analyzed_files} of ${repo.file_count} files analyzed` : `${repo?.stage_label || "Loading repository"}…`}
      </span>
      {ready ? <span className="max-md:hidden">{revisionOf(repo)}</span> : null}
      {repo?.warning ? (
        <span className="flex items-center gap-1.5 text-warning">
          <TriangleAlert size={12} className="shrink-0" /> {repo.warning}
        </span>
      ) : null}
    </footer>
  );
}
