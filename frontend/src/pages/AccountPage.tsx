import { ArrowUpRight, GitFork } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { api, apiUrl, type Account } from "../services/api";
import { UploadPage } from "./UploadPage";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { ErrorState } from "../components/ui/states";

export function AccountPage() {
  const location = useLocation();
  const [user, setUser] = useState<Account | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api.session().then(({ user }) => { if (current) setUser(user); })
      .catch((err: Error) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, []);
  if (error) return <main className="py-20"><ErrorState message={error} action={<Button onClick={() => window.location.reload()}>Try again</Button>} /></main>;
  if (user === undefined) return <main className="grid min-h-screen place-items-center text-secondary" role="status">Opening Unfold…</main>;
  if (user) {
    if (location.pathname !== "/dashboard") return <Navigate to="/dashboard" replace />;
    return <UploadPage user={user} />;
  }
  if (location.pathname === "/import") return <UploadPage />;
  if (location.pathname === "/dashboard") return <Navigate to="/login" replace />;
  const problem = new URLSearchParams(location.search).get("error");
  return <main className="grid min-h-screen place-items-center bg-bg px-5">
    <section className="w-full max-w-md rounded-card border border-border bg-surface p-8 sm:p-10">
      <div className="mb-8 flex items-center gap-2 font-semibold"><img src="/unfold-logo.png" width="32" height="32" alt="" className="shrink-0" /> Unfold</div>
      <h1 className="text-2xl font-semibold">Sign in to Unfold</h1>
      <p className="mt-3 mb-7 text-sm leading-6 text-secondary">Explore your codebase. Sign in with GitHub to open your repositories and stars directly.</p>
      {problem && <p role="alert" className="mb-4 text-sm text-danger">{problem === "configuration" ? "This provider needs OAuth credentials in the backend configuration." : "Sign-in did not finish. Please try again."}</p>}
      <a className={`${buttonClass("primary", "lg")} w-full`} href={apiUrl("/api/auth/github/login")}><GitFork size={18} /> Continue with GitHub</a>
      <a className={`${buttonClass("secondary", "lg")} mt-3 w-full`} href={apiUrl("/api/auth/google/login")}><span aria-hidden="true" className="font-bold text-info">G</span> Continue with Google</a>
      <Link to="/import" className="mt-8 inline-flex items-center gap-1 text-sm text-secondary hover:text-accent">Open shared guest workspace <ArrowUpRight size={15} /></Link>
    </section>
  </main>;
}
