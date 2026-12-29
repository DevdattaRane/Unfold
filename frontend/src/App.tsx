import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SiteLayout } from "./components/layout/SiteLayout";
import { AppShell } from "./components/layout/AppShell";
import { ProfilePage } from "./pages/ProfilePage";
import { AccountPage } from "./pages/AccountPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExplorePage } from "./pages/ExplorePage";
import { LoadingSkeleton } from "./components/layout/LoadingSkeleton";

import { PublicSearchPage } from "./pages/PublicSearch";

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
        <Route path="explore" element={<ExplorePage />} />
        <Route path="syllabus" element={<OldExploreAddress />} />
        <Route path="graph" element={<Suspense fallback={<LoadingView />}><GraphPage /></Suspense>} />
      </Route>
      <Route element={<SiteLayout />}>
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

/** Links from before the page was renamed. */
function OldExploreAddress() {
  return <Navigate to={{ pathname: "../explore", search: useLocation().search }} replace />;
}

function LoadingView() {
  return <div className="grid h-full min-h-40 place-items-center bg-bg p-6"><LoadingSkeleton label="Loading Unfold" /></div>;
}
