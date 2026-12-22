import { lazy, type ComponentType } from "react";

const pages: { test: RegExp; load: () => Promise<unknown> }[] = [];

/** A lazy page that prefetchRoute() can load early, on touch or hover. */
function page<T extends Record<string, ComponentType>>(test: RegExp, load: () => Promise<T>, name: keyof T) {
  pages.push({ test, load });
  return lazy(() => load().then((module) => ({ default: module[name] })));
}

export const Workout = page(/^\/workout(\/|$)/, () => import("../pages/Workout"), "Workout");
export const WorkoutSummary = page(/^\/workout-summary/, () => import("../pages/WorkoutSummary"), "WorkoutSummary");
export const Plan = page(/^\/plan/, () => import("../pages/Plan"), "Plan");
export const Progress = page(/^\/progress/, () => import("../pages/Progress"), "Progress");
export const HistoryEdit = page(/^\/history\/.+\/edit/, () => import("../pages/HistoryEdit"), "HistoryEdit");
export const History = page(/^\/history/, () => import("../pages/History"), "History");
export const Setup = page(/^\/setup/, () => import("../pages/Setup"), "Setup");
export const Exercises = page(/^\/exercises/, () => import("../pages/Exercises"), "Exercises");
export const MyGym = page(/^\/my-gym/, () => import("../pages/MyGym"), "MyGym");

export function prefetchRoute(path: string) {
  // The browser keeps loaded modules, so calling this again costs nothing.
  void pages.find((p) => p.test.test(path))?.load().catch(() => {});
}
