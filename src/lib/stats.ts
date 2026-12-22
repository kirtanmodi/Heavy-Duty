import type { WorkoutEntry } from "../types";
import { getSessionTitle, programs } from "../data/programs";

export const getTitle = (w: WorkoutEntry) => programs[0].days.find((d) => d.id === w.dayId && d.type === "lift")?.focus ?? getSessionTitle(w.day);

export function getVolume(workout: WorkoutEntry): number {
  let volume = 0;
  for (const e of workout.exercises) if (!e.skipped) for (const s of e.sets) volume += s.weight * s.reps;
  return volume;
}

/** Whole minutes from start to finish. Null when unknown or clearly wrong (moved to another day). */
export function getMinutes(workout: WorkoutEntry): number | null {
  if (!workout.startedAt) return null;
  const minutes = Math.round((Date.parse(workout.date) - Date.parse(workout.startedAt)) / 60000);
  return minutes >= 1 && minutes < 360 ? minutes : null;
}
