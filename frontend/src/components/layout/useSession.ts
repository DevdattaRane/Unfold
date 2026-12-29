import { useOutletContext } from "react-router-dom";
import type { Account } from "../../services/api";

export interface Session {
  /** undefined while it loads, null for a guest. */
  user?: Account | null;
  error: string;
}

/** Who is signed in. Works on every page inside SiteLayout. */
export const useSession = () => useOutletContext<Session>();
