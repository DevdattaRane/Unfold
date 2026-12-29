import { FolderGit2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api, type Account } from "../../services/api";
import { CommandPalette } from "../palette/CommandPalette";
import { ThemeToggle } from "../theme/ThemeToggle";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/buttonClass";
import { Input } from "../ui/Input";
import type { Session } from "./useSession";

/** The pages outside a project: home, library, search, profiles and sign in. */
export function SiteLayout() {
  const [session, setSession] = useState<Session>({ error: "" });
  useEffect(() => {
    let current = true;
    api.session()
      .then(({ user }) => { if (current) setSession({ user, error: "" }); })
      .catch((reason: Error) => { if (current) setSession({ error: reason.message }); });
    return () => { current = false; };
  }, []);
  return (
    <div className="min-h-dvh bg-bg text-text">
      <SiteHeader user={session.user} />
      <Outlet context={session} />
      <CommandPalette />
    </div>
  );
}

function SiteHeader({ user }: { user?: Account | null }) {
  const [error, setError] = useState("");
  const { pathname } = useLocation();
  return (
    <header className="relative flex flex-wrap items-center gap-x-3 max-sm:gap-x-1 gap-y-2 border-b border-border bg-surface px-4 py-2">
      <Link to="/" className="flex shrink-0 items-center gap-2 rounded-control text-[14px] font-semibold">
        <img src="/unfold-logo.png" width="28" height="28" alt="" /> <span className="max-sm:sr-only">Unfold</span>
      </Link>
      <nav aria-label="Main">
        <NavLink to="/repositories" className={({ isActive }) => `${buttonClass("ghost")} ${isActive ? "bg-surface-hover text-text" : ""}`}>
          <FolderGit2 size={14} /> Repositories
        </NavLink>
      </nav>
      <div className="order-last min-w-0 basis-full md:order-none md:mx-auto md:max-w-md md:flex-1 md:basis-0"><GitHubSearch /></div>
      <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
        {user ? (
          <>
            <span className="hidden max-w-40 truncate text-[13px] text-secondary lg:inline">{user.name}</span>
            <Button variant="ghost" onClick={async () => {
              try {
                await api.logout();
                // The next person at this browser should not see the questions.
                sessionStorage.clear();
                window.location.assign("/login");
              } catch {
                setError("Could not sign out. Please try again.");
              }
            }}>Sign out</Button>
          </>
        ) : user === null && pathname !== "/login" ? <Link className={buttonClass("ghost")} to="/login">Sign in</Link> : null}
        <ThemeToggle />
      </div>
      {error ? <p role="alert" className="basis-full text-[12px] text-danger">{error}</p> : null}
    </header>
  );
}

function GitHubSearch() {
  const navigate = useNavigate();
  const location = useLocation();
  const query = location.pathname === "/search" ? new URLSearchParams(location.search).get("q") ?? "" : "";
  return (
    <form key={query} role="search" className="flex items-center gap-2" onSubmit={(event) => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get("query") ?? "").trim();
      if (/^\/profile(?:\s|$)/i.test(value)) {
        const username = value.replace(/^\/profile\s*/i, "").replace(/^@/, "");
        if (!/^[a-z\d]+(?:-[a-z\d]+)*$/i.test(username) || username.length > 39) {
          const input = event.currentTarget.elements.namedItem("query") as HTMLInputElement;
          input.setCustomValidity("Enter a GitHub username, for example /profile octocat.");
          input.reportValidity();
          return;
        }
        void navigate(`/profile/${username}`);
        return;
      }
      if (value) void navigate("/search?" + new URLSearchParams({ q: value }));
    }}>
      <Input icon={<Search size={14} />} name="query" type="search" defaultValue={query} required maxLength={240} onInput={(event) => event.currentTarget.setCustomValidity("")} aria-label="Search repositories or open a GitHub profile with /profile username" placeholder="Search GitHub, or /profile username" />
      <Button type="submit">Search</Button>
    </form>
  );
}
