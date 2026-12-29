import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { CommandPalette } from "./components/palette/CommandPalette";
import { AppShell } from "./components/layout/AppShell";
import { ProfilePage } from "./pages/ProfilePage";
import { AccountPage } from "./pages/AccountPage";
import { DashboardPage } from "./pages/DashboardPage";
import { SyllabusPage } from "./pages/SyllabusPage";
import { LoadingSkeleton } from "./components/layout/LoadingSkeleton";

import { PublicSearchBar, PublicSearchPage } from "./pages/PublicSearch";

const RepositoriesPage = lazy(() =>
  import("./pages/RepositoriesPage").then((module) => ({ default: module.RepositoriesPage })),
);
const GraphPage = lazy(() =>
  import("./pages/GraphPage").then((module) => ({ default: module.GraphPage })),
);

export default function App() {
  return (
    <Routes>
      <Route path="/r/:repoId" element={<AppShell />}>
        <Route index element={<Navigate to="graph" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="syllabus" element={<SyllabusPage />} />
        <Route path="graph" element={<Suspense fallback={<LoadingView />}><GraphPage /></Suspense>} />
      </Route>
      <Route element={<><PublicSearchBar /><Outlet /><CommandPalette /></>}>
        <Route path="/profile/:username" element={<ProfilePage />} />
        <Route path="/search" element={<PublicSearchPage />} />
        <Route path="/" element={<AccountPage />} />
        <Route path="/login" element={<AccountPage />} />
        <Route path="/dashboard" element={<AccountPage />} />
        <Route path="/import" element={<AccountPage />} />
        <Route path="/repositories" element={<Suspense fallback={<LoadingView />}><RepositoriesPage /></Suspense>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function LoadingView() {
  return <div className="grid h-full min-h-40 place-items-center bg-bg p-6"><LoadingSkeleton label="Loading Unfold" /></div>;
}
