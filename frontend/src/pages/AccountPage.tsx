import { ArrowUpRight, GitFork } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useSession } from "../components/layout/useSession";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { ErrorState } from "../components/ui/states";
import { apiUrl } from "../services/api";
import { UploadPage } from "./UploadPage";

export function AccountPage() {
  const { pathname, search } = useLocation();
  const { user, error } = useSession();
  if (error) return <main className="py-20"><ErrorState message={error} action={<Button onClick={() => window.location.reload()}>Try again</Button>} /></main>;
  if (user === undefined) return <main className="grid min-h-60 place-items-center text-secondary" role="status">Opening Unfold…</main>;
  if (pathname !== "/login") return pathname === "/dashboard" && !user ? <Navigate to="/login" replace /> : <UploadPage user={user} />;
  if (user) return <Navigate to="/" replace />;
  const problem = new URLSearchParams(search).get("error");
  return <main className="grid place-items-center px-4 py-16">
    <section className="w-full max-w-md rounded-card border border-border bg-surface p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Sign in to Unfold</h1>
      <p className="mb-6 mt-2 text-[14px] leading-6 text-secondary">Get your own project list. With GitHub you can also open your private and starred repositories.</p>
      {problem && <p role="alert" className="mb-4 text-sm text-danger">{problem === "configuration" ? "This sign-in is not set up on this Unfold yet." : "Sign-in did not finish. Please try again."}</p>}
      <a className={`${buttonClass("primary", "lg")} w-full`} href={apiUrl("/api/auth/github/login")}><GitFork size={18} /> Continue with GitHub</a>
      <a className={`${buttonClass("secondary", "lg")} mt-3 w-full`} href={apiUrl("/api/auth/google/login")}><span aria-hidden="true" className="font-bold text-info">G</span> Continue with Google</a>
      <Link to="/" className="mt-6 inline-flex items-center gap-1 text-sm text-secondary hover:text-accent">Continue without signing in <ArrowUpRight size={15} /></Link>
    </section>
  </main>;
}
