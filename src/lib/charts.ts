import type { Exercise, SetEntry, WorkoutEntry } from "../types";
import { coachMuscles, entrySets, type MuscleId } from "./coach";
import { daysBetweenDateKeys, getIsoDateKey } from "./dates";

/** Epley formula: estimated one-rep max = weight x (1 + reps / 30) */
export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export interface TrendPoint {
  date: string;
  /** Estimated one-rep max in kg, or the most reps in a set for bodyweight work */
  value: number;
  /** The set behind `value` */
  best: SetEntry;
  /** Total kg lifted, or total reps for bodyweight work */
  volume: number;
  sets: SetEntry[];
}

export interface ExerciseTrend {
  id: string;
  name: string;
  unit: "kg" | "reps";
  /** Oldest first */
  points: TrendPoint[];
}

/** Every exercise you have logged, with one point per session. Most recent exercise first. */
export function getTrends(history: WorkoutEntry[]): ExerciseTrend[] {
  const found = new Map<string, { name: string; sessions: { date: string; sets: SetEntry[] }[]; weighted: boolean }>();
  for (const workout of history) {
    for (const entry of workout.exercises) {
      const sets = entry.skipped ? [] : entry.sets.filter((s) => s.reps > 0);
      if (!sets.length) continue;
      let item = found.get(entry.id);
      if (!item) found.set(entry.id, (item = { name: entry.name, sessions: [], weighted: false }));
      item.sessions.push({ date: workout.date, sets });
      item.weighted ||= sets.some((s) => s.weight > 0);
    }
  }
  return [...found].map(([id, { name, sessions, weighted }]) => {
    const score = (s: SetEntry) => (weighted ? estimate1RM(s.weight, s.reps) : s.reps);
    const points = sessions.reverse().flatMap(({ date, sets }) => {
      const best = sets.reduce((top, s) => (score(s) > score(top) ? s : top));
      const volume = sets.reduce((sum, s) => sum + (weighted ? s.weight * s.reps : s.reps), 0);
      return score(best) > 0 ? [{ date, value: score(best), best, volume, sets }] : [];
    });
    return { id, name, unit: weighted ? "kg" as const : "reps" as const, points };
  });
}

/** Change over the last `days` days, as a share. Null with fewer than two sessions. */
export function getChange({ points }: ExerciseTrend, todayKey: string, days = 84): number | null {
  const recent = points.filter((p) => daysBetweenDateKeys(todayKey, getIsoDateKey(p.date)) <= days);
  return recent.length < 2 ? null : recent[recent.length - 1].value / recent[0].value - 1;
}

/**
 * One line for overall strength. Each week takes the average change of every
 * exercise since its last session and adds it on. New exercises join without
 * moving the line, so changing your workouts does not fake a gain or a loss.
 */
export function getStrengthIndex(trends: ExerciseTrend[], todayKey: string, weeks = 12): number[] | null {
  const changes: number[][] = Array.from({ length: weeks }, () => []);
  for (const { points } of trends) {
    for (let i = 1; i < points.length; i++) {
      const week = weeks - 1 - Math.floor(daysBetweenDateKeys(todayKey, getIsoDateKey(points[i].date)) / 7);
      if (week < 0 || week >= weeks) continue;
      // One odd number, such as a typing slip, must not bend the whole line.
      changes[week].push(Math.max(-0.2, Math.min(0.2, Math.log(points[i].value / points[i - 1].value))));
    }
  }
  if (changes.flat().length < 4) return null;
  const tracked = trends.filter((t) => t.points.length > 1).length;
  const line = [100];
  for (const week of changes) line.push(line[line.length - 1] * Math.exp(week.reduce((a, b) => a + b, 0) / tracked));
  return line;
}

/** Hard sets per muscle for each of the last weeks, oldest first. */
export function getWeeklySets(history: WorkoutEntry[], resolve: (id: string) => Exercise | undefined, todayKey: string, weeks = 8) {
  const rows = new Map<MuscleId, number[]>(coachMuscles.map((m) => [m.id, Array(weeks).fill(0) as number[]]));
  for (const workout of history) {
    const ago = daysBetweenDateKeys(todayKey, getIsoDateKey(workout.date));
    const week = weeks - 1 - Math.floor(ago / 7);
    if (ago < 0 || week < 0) continue;
    const sets = entrySets(workout, resolve);
    for (const id in sets) rows.get(id as MuscleId)![week] += sets[id as MuscleId]!;
  }
  return rows;
}
