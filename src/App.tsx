import { Component, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { BottomNav } from "./components/layout/BottomNav";
import { programs } from "./data/programs";
import { Exercises, History, HistoryEdit, MyGym, Plan, prefetchRoute, Progress, Setup, Workout, WorkoutSummary } from "./lib/routePrefetch";
import { changeWorkout } from "./hooks/useTrainingPlan";
import { Today } from "./pages/Today";
import { useSettingsStore } from "./store/settingsStore";
import { useWorkoutStore } from "./store/workoutStore";

/** Keeps a crash on one page from taking the app and your data out of reach. */
class ErrorBoundary extends Component<{ children: ReactNode; path: string }, { failedPath: string | null }> {
  state = { failedPath: null as string | null };
  static getDerivedStateFromError() {
    return { failedPath: window.location.pathname };
  }
  render() {
    if (this.state.failedPath !== this.props.path) return this.props.children;
    return (
      <div className="page items-start justify-center">
        <h1 className="title">This page did not load</h1>
        <p className="text-ink-2">Your workouts are safe on this device. Load the app again to continue.</p>
        <button className="btn" onClick={() => window.location.assign("/")}>Load again</button>
      </div>
    );
  }
}

/** Old links and home-screen shortcuts to a cardio or rest day land on Today with that day open. */
function WorkoutRoute() {
  const { dayId } = useParams();
  const day = programs[0].days.find((d) => d.id === dayId);
  const shortcut = day && day.type !== "lift" ? day.id : undefined;
  useEffect(() => {
    if (shortcut) changeWorkout(shortcut);
  }, [shortcut]);
  if (shortcut) return <Navigate to="/" replace />;
  return <Workout />;
}

function AppRoutes() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <BottomNav />
      <main className="column">
        <ErrorBoundary path={pathname}>
          <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/plan" element={<Plan />} />
              <Route path="/workout/:dayId" element={<WorkoutRoute />} />
              <Route path="/workout-summary" element={<WorkoutSummary />} />
              <Route path="/progress" element={<Progress />} />
              <Route path="/history" element={<History />} />
              <Route path="/history/:workoutId/edit" element={<HistoryEdit />} />
              <Route path="/setup" element={<Setup />} />
              <Route path="/exercises" element={<Exercises />} />
              <Route path="/my-gym" element={<MyGym />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
    </>
  );
}

function useExpireStaleWorkout() {
  useEffect(() => {
    const expire = () => {
      if (document.visibilityState === "visible") useWorkoutStore.getState().expireStaleWorkout();
    };
    expire();
    document.addEventListener("visibilitychange", expire);
    window.addEventListener("focus", expire);
    return () => {
      document.removeEventListener("visibilitychange", expire);
      window.removeEventListener("focus", expire);
    };
  }, []);
}

/** index.html sets the theme before the first paint. This keeps it right afterwards. */
function useTheme() {
  const theme = useSettingsStore((s) => s.theme);
  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "auto" && system.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0e1011" : "#f5f6f7");
    };
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [theme]);
}

export default function App() {
  useExpireStaleWorkout();
  useTheme();
  useEffect(() => {
    // Ask the browser not to clear this app's data when the device runs low on space.
    void navigator.storage?.persist?.().catch(() => {});
    // Load the logger in the background, so Start opens at once.
    const id = window.setTimeout(() => prefetchRoute("/workout"), 1500);
    return () => clearTimeout(id);
  }, []);
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}
