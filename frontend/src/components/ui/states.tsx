import type { ReactNode } from "react";
import { Button } from "./Button";

/** Says why an area is empty and what to do next. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1 rounded-card border border-border bg-surface px-5 py-8 text-center">
      <h2 className="text-[14px] font-semibold text-text">{title}</h2>
      {children ? <p className="max-w-md text-[13px] text-secondary">{children}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** A failure that takes the place of the content, with a way to recover. The address holds the open file and view, so loading the page again keeps them. */
export function ErrorState({ message, hint, action = <Button onClick={() => window.location.reload()}>Try again</Button> }: { message: string; hint?: string; action?: ReactNode }) {
  return (
    <div role="alert" className="grid h-full min-h-40 content-center justify-items-center gap-1 px-6 text-center">
      <p className="max-w-lg text-[14px] text-danger">{message}</p>
      {hint ? <p className="max-w-md text-[13px] text-secondary">{hint}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
