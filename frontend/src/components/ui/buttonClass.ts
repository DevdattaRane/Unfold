const VARIANTS = {
  primary: "bg-accent-solid font-medium text-on-accent hover:bg-accent-hover",
  secondary: "border border-border bg-surface text-text hover:bg-surface-hover active:bg-surface-active",
  ghost: "text-secondary hover:bg-surface-hover hover:text-text active:bg-surface-active aria-pressed:bg-accent-soft aria-pressed:text-accent",
  accent: "font-medium text-accent hover:bg-accent-soft",
  danger: "text-danger hover:bg-danger-soft",
};

const SIZES = {
  sm: "h-7 px-2 text-[12px]",
  md: "h-8 px-3 text-[13px]",
  lg: "h-10 px-4 text-[14px]",
};

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Button styles for elements that are not buttons, such as links. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md") {
  return `inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-control transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]}`;
}
