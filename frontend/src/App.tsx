import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SiteLayout } from "./components/layout/SiteLayout";
import { AppShell } from "./components/layout/AppShell";
import { AccountPage } from "./pages/AccountPage";
import { LoadingSkeleton } from "./components/layout/LoadingSkeleton";

import { usePanelStore } from "./workspace/usePanelStore";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const ExplorePage = lazy(() => import("./pages/ExplorePage").then((module) => ({ default: module.ExplorePage })));
const InsightsPage = lazy(() => import("./pages/InsightsPage").then((module) => ({ default: module.InsightsPage })));
const ComparePage = lazy(() => import("./pages/ComparePage").then((module) => ({ default: module.ComparePage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((module) => ({ default: module.ProfilePage })));
const PublicSearchPage = lazy(() => import("./pages/PublicSearch").then((module) => ({ default: module.PublicSearchPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const RepositoriesPage = lazy(() =>
  import("./pages/RepositoriesPage").then((module) => ({ default: module.RepositoriesPage })),
);
const GraphPage = lazy(() =>
  import("./pages/GraphPage").then((module) => ({ default: module.GraphPage })),
);

export default function App() {
  const lessMotion = usePanelStore((state) => state.lessMotion);
  useEffect(() => { document.documentElement.toggleAttribute("data-less-motion", lessMotion); }, [lessMotion]);
  return (
    <Routes>
      <Route path="/r/:repoId" element={<AppShell />}>
        <Route index element={<Navigate to="graph" replace />} />
        <Route path="dashboard" element={<Suspense fallback={<LoadingView />}><DashboardPage /></Suspense>} />
        <Route path="explore" element={<Suspense fallback={<LoadingView />}><ExplorePage /></Suspense>} />
        <Route path="insights" element={<Suspense fallback={<LoadingView />}><InsightsPage /></Suspense>} />
        <Route path="compare" element={<Suspense fallback={<LoadingView />}><ComparePage /></Suspense>} />
        <Route path="syllabus" element={<OldExploreAddress />} />
        <Route path="graph" element={<Suspense fallback={<LoadingView />}><GraphPage /></Suspense>} />
      </Route>
      <Route element={<SiteLayout />}>
        <Route path="/profile/:username" element={<Suspense fallback={<LoadingView />}><ProfilePage /></Suspense>} />
        <Route path="/search" element={<Suspense fallback={<LoadingView />}><PublicSearchPage /></Suspense>} />
        <Route path="/" element={<AccountPage />} />
        <Route path="/settings" element={<Suspense fallback={<LoadingView />}><SettingsPage /></Suspense>} />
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
