import type { ReactNode } from "react";

const TONES = {
  neutral: "bg-surface-raised text-secondary",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-code px-1.5 py-0.5 text-[12px] ${TONES[tone]}`}>{children}</span>;
}
