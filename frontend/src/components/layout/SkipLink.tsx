/** The first stop of the Tab key, so nobody has to go through the menu and the file list on every page. */
export function SkipLink({ to, children }: { to: string; children: string }) {
  return (
    <button
      type="button"
      className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-accent-solid focus:px-3 focus:py-1.5 focus:text-[13px] focus:text-on-accent"
      onClick={() => {
        const target = document.querySelector<HTMLElement>(to);
        if (!target) return;
        target.tabIndex = -1;
        target.focus();
      }}
    >
      {children}
    </button>
  );
}
