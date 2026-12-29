import { useEffect } from "react";

/** Names the browser tab. Screen readers also read it when a page opens. */
export function useTitle(...parts: (string | null | undefined)[]) {
  const title = [...parts, "Unfold"].filter(Boolean).join(" · ");
  useEffect(() => { document.title = title; }, [title]);
}
