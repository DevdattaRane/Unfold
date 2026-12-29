import { Check, Copy, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "./buttonClass";

/** Copies a text and says whether that worked. Without children it shows only an icon. */
export function CopyButton({ label, text, className = "", children }: { label: string; text: string; className?: string; children?: ReactNode }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 1500);
    return () => clearTimeout(timer);
  }, [result]);
  const Icon = result === "copied" ? Check : result === "failed" ? X : Copy;
  const message = result === "copied" ? "Copied" : result === "failed" ? "Could not copy" : "";
  return (
    <button
      type="button"
      aria-label={children ? undefined : label}
      title={message || label}
      className={children ? `${buttonClass("ghost", "sm")} ${className}` : `inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-control text-secondary hover:bg-surface-hover hover:text-text ${className}`}
      onClick={() => {
        // Without https the browser has no clipboard, so this can throw as well as reject.
        Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setResult("copied"), () => setResult("failed"));
      }}
    >
      <Icon size={13} /> {children && (message || children)}
      <span role="status" className="sr-only">{children ? "" : message}</span>
    </button>
  );
}
