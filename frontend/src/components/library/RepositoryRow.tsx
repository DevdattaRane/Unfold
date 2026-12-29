import { Bookmark, Ellipsis, FileArchive, FlaskConical, GitBranch } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import { ago, canOpen, fullName, githubUrl, isBusy, revisionOf, sourceOf } from "../../services/repository";
import type { Repository } from "../../types";
import { usePanelStore } from "../../workspace/usePanelStore";
import { useChat } from "../chat/useChat";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonClass";
import { CopyButton } from "../ui/CopyButton";
import { Popover } from "../ui/Popover";

const ICONS = { github: GitBranch, zip: FileArchive, sample: FlaskConical };
const NAMES = { github: "GitHub", zip: "ZIP upload", sample: "Sample" };
const item = "w-full justify-start";

/** One project in a list. The name opens it; everything else is in the menu. */
export function RepositoryRow({ repo, signedIn, onChange }: { repo: Repository; signedIn: boolean; onChange: () => void }) {
  const navigate = useNavigate();
  const opened = usePanelStore((state) => state.opened[repo.id]);
  const forget = usePanelStore((state) => state.forget);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const source = sourceOf(repo);
  const Icon = ICONS[source];
  const name = fullName(repo);
  const url = githubUrl(repo);
  const openable = canOpen(repo);
  const busy = isBusy(repo);

  async function run(action: () => Promise<unknown>) {
    setWorking(true);
    setError("");
    try {
      await action();
      onChange();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This did not work. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  const time = opened ? `Opened ${ago(opened)}` : repo.analyzed_at ? `Analyzed ${ago(repo.analyzed_at)}` : `Added ${ago(repo.created_at)}`;
  return (
    <li className="flex items-start gap-3 px-3 py-2.5 hover:bg-surface-hover">
      <Icon size={15} className="mt-0.5 shrink-0 text-muted" aria-label={NAMES[source]} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5">
          {openable || busy ? (
            <Link to={openable ? `/r/${repo.id}/graph` : `/?import=${repo.id}`} className="min-w-0 break-all text-[13px] font-medium text-text hover:text-accent">{name}</Link>
          ) : <span className="min-w-0 break-all text-[13px] font-medium">{name}</span>}
          {repo.saved ? <Bookmark size={12} fill="currentColor" className="shrink-0 text-accent" aria-label="Saved" /> : null}
        </p>
        <p className="mt-0.5 text-[12px] text-secondary">
          {[revisionOf(repo), openable ? repo.language : null, openable ? `${repo.file_count} files` : null].filter(Boolean).join(" · ")}
        </p>
        {repo.status === "failed" ? <p className="mt-0.5 text-[12px] text-danger">{repo.error || "The analysis failed."}</p> : null}
        {busy ? <p className="mt-0.5 text-[12px] text-info">{repo.stage_label || "Analyzing"}…</p> : null}
        {error ? <p role="alert" className="mt-0.5 text-[12px] text-danger">{error}</p> : null}
      </div>
      <span className="hidden shrink-0 pt-0.5 text-[12px] text-secondary sm:block" title={`Added ${new Date(repo.created_at).toLocaleString()}`}>{working ? "Working…" : time}</span>
      <Popover label={`Actions for ${name}`} icon={<Ellipsis size={15} />} width={220}>
        <div className="-m-1.5 grid">
          {repo.status === "ready" ? (
            <>
              <Link to={`/r/${repo.id}/dashboard`} className={`${buttonClass("ghost", "sm")} ${item}`}>Open overview</Link>
              <Link to={`/r/${repo.id}/compare`} className={`${buttonClass("ghost", "sm")} ${item}`}>Compare versions</Link>
              <Button variant="ghost" size="sm" className={item} data-close onClick={() => run(() => api.saveRepo(repo.id, !repo.saved))}>{repo.saved ? "Remove from saved" : "Save"}</Button>
            </>
          ) : null}
          {!busy ? <Button variant="ghost" size="sm" className={item} data-close disabled={working} onClick={() => run(() => api.reanalyze(repo.id))}>Analyze again</Button> : null}
          {url && !busy ? (
            <Button
              variant="ghost"
              size="sm"
              className={item}
              data-close
              title="Adds the current version from GitHub as a new entry and keeps this one"
              disabled={working}
              onClick={() => run(async () => navigate(`/?import=${(await api.importGithub(repo.source_url ?? url, signedIn, repo.ref ?? "")).id}`))}
            >
              Import latest version
            </Button>
          ) : null}
          {openable ? <CopyButton label="Copy link" text={`${window.location.origin}/r/${repo.id}/graph`} className={item}>Copy link</CopyButton> : null}
          {url ? <a href={url} target="_blank" rel="noreferrer" className={`${buttonClass("ghost", "sm")} ${item}`}>Open on GitHub</a> : null}
          <hr className="my-1 border-border" />
          <Button
            variant="danger"
            size="sm"
            className={item}
            data-close
            disabled={working}
            onClick={() => {
              if (!window.confirm(`Delete the analysis of ${name} from Unfold? This cannot be undone.${url ? "\n\nThe repository on GitHub is not changed." : ""}`)) return;
              void run(async () => {
                await api.deleteRepo(repo.id);
                forget(repo.id);
                useChat.getState().clear(repo.id);
              });
            }}
          >
            Delete from Unfold
          </Button>
        </div>
      </Popover>
    </li>
  );
}
