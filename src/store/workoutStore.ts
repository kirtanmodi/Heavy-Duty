import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { WorkoutEntry, ExerciseEntry, DayType, SetEntry } from "../types";
import { createSessionIso, daysSinceIsoDate, formatDateKey, getIsoDateKey } from "../lib/dates";

export interface ActiveWorkoutState {
  dayId: string;
  dayName: string;
  program: string;
  exercises: ExerciseEntry[];
  startedAt: string;
}

interface WorkoutState {
  history: WorkoutEntry[];
  activeWorkout: ActiveWorkoutState | null;
  lastCompletedWorkout: WorkoutEntry | null;

  startWorkout: (dayId: string, dayName: string, program: string, exercises: ExerciseEntry[]) => void;
  updateExercise: (exerciseIndex: number, exercise: ExerciseEntry) => void;
  reorderExercises: (exercises: ExerciseEntry[]) => void;
  replaceActiveWorkoutExercises: (exercises: ExerciseEntry[]) => void;
  finishWorkout: (scope?: "checked" | "all") => boolean;
  cancelWorkout: () => void;
  expireStaleWorkout: () => void;
  addExerciseToWorkout: (exercise: ExerciseEntry) => void;
  insertExerciseAtIndex: (exercise: ExerciseEntry, index: number) => void;
  removeExerciseFromWorkout: (exerciseIndex: number) => void;
  skipExercise: (exerciseIndex: number) => void;
  unskipExercise: (exerciseIndex: number) => void;
  updateHistoryEntry: (workoutId: string, exercises: ExerciseEntry[]) => void;
  updateWorkoutDate: (workoutId: string, dateKey: string) => boolean;
  logCardioSession: (
    dayId: string,
    dayName: string,
    program: string,
    dayType: DayType,
    activityName?: string,
    dateKey?: string,
  ) => boolean;
  deleteHistoryEntry: (workoutId: string) => void;
  importHistory: (workouts: WorkoutEntry[]) => void;
  restoreState: (state: {
    history: WorkoutEntry[];
    activeWorkout: ActiveWorkoutState | null;
    lastCompletedWorkout: WorkoutEntry | null;
  }) => void;
  clearAll: () => void;
}

function sortHistory(workouts: WorkoutEntry[]): WorkoutEntry[] {
  return [...workouts].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function hasWorkoutOnDate(
  workouts: WorkoutEntry[],
  dateKey: string,
  excludeWorkoutId?: string,
): boolean {
  return workouts.some(
    (workout) => workout.id !== excludeWorkoutId && getIsoDateKey(workout.date) === dateKey,
  );
}

// Templates include suggested numbers. Only a deliberate check records a set.
// Sessions started in previous versions did not have a completion flag.
function recordedExercises(entries: ExerciseEntry[], includeAll = false): ExerciseEntry[] {
  return entries.flatMap((entry) => {
    if (entry.skipped) return [entry];
    const sets = entry.sets
      .filter((set) => set.reps > 0 && (includeAll || set.completed !== false))
      .map(({ weight, reps, toFailure, tempo }) => ({ weight, reps, toFailure, tempo }));
    return sets.length ? [{ ...entry, sets }] : [];
  });
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      history: [],
      activeWorkout: null,
      lastCompletedWorkout: null,

      startWorkout: (dayId, dayName, program, exercises) =>
        set({
          activeWorkout: {
            dayId,
            dayName,
            program,
            exercises,
            startedAt: new Date().toISOString(),
          },
        }),

      updateExercise: (exerciseIndex, exercise) => {
        const active = get().activeWorkout;
        if (!active) return;
        const exercises = [...active.exercises];
        exercises[exerciseIndex] = exercise;
        set({ activeWorkout: { ...active, exercises } });
      },

      reorderExercises: (exercises) => {
        const active = get().activeWorkout;
        if (!active) return;
        set({ activeWorkout: { ...active, exercises } });
      },

      replaceActiveWorkoutExercises: (exercises) => {
        const active = get().activeWorkout;
        if (!active) return;
        set({ activeWorkout: { ...active, exercises } });
      },

      finishWorkout: (scope = "checked") => {
        const active = get().activeWorkout;
        if (!active) return false;
        const todayDateKey = formatDateKey(new Date());
        if (hasWorkoutOnDate(get().history, todayDateKey)) return false;
        const exercises = recordedExercises(active.exercises, scope === "all");
        if (!exercises.some((ex) => !ex.skipped)) return false;
        const entry: WorkoutEntry = {
          id: crypto.randomUUID(),
          date: new Date().toISOString(),
          program: active.program,
          day: active.dayName,
          dayId: active.dayId,
          dayType: "lift",
          startedAt: active.startedAt,
          exercises,
        };
        set((state) => ({
          history: sortHistory([entry, ...state.history]),
          activeWorkout: null,
          lastCompletedWorkout: entry,
        }));
        return true;
      },

      cancelWorkout: () => set({ activeWorkout: null }),

      // A session belongs to the day it started. Once that day is over, save any
      // logged sets to history on the start date and clear the active workout.
      expireStaleWorkout: () => {
        const active = get().activeWorkout;
        if (!active) return;
        const startDateKey = getIsoDateKey(active.startedAt);
        if (startDateKey >= formatDateKey(new Date())) return;
        const exercises = recordedExercises(active.exercises);
        const hasLoggedSets = exercises.some((e) => !e.skipped);
        if (!hasLoggedSets || hasWorkoutOnDate(get().history, startDateKey)) {
          set({ activeWorkout: null });
          return;
        }
        const entry: WorkoutEntry = {
          id: crypto.randomUUID(),
          date: active.startedAt,
          program: active.program,
          day: active.dayName,
          dayId: active.dayId,
          dayType: "lift",
          startedAt: active.startedAt,
          exercises,
        };
        set((state) => ({
          history: sortHistory([entry, ...state.history]),
          activeWorkout: null,
        }));
      },

      addExerciseToWorkout: (exercise) => {
        const active = get().activeWorkout;
        if (!active) return;
        set({ activeWorkout: { ...active, exercises: [...active.exercises, exercise] } });
      },

      insertExerciseAtIndex: (exercise, index) => {
        const active = get().activeWorkout;
        if (!active) return;
        const exercises = [...active.exercises];
        exercises.splice(index, 0, exercise);
        set({ activeWorkout: { ...active, exercises } });
      },

      removeExerciseFromWorkout: (exerciseIndex) => {
        const active = get().activeWorkout;
        if (!active) return;
        set({ activeWorkout: { ...active, exercises: active.exercises.filter((_, i) => i !== exerciseIndex) } });
      },

      skipExercise: (exerciseIndex) => {
        const active = get().activeWorkout;
        if (!active) return;
        const exercises = [...active.exercises];
        exercises[exerciseIndex] = { ...exercises[exerciseIndex], skipped: true };
        set({ activeWorkout: { ...active, exercises } });
      },

      unskipExercise: (exerciseIndex) => {
        const active = get().activeWorkout;
        if (!active) return;
        const exercises = [...active.exercises];
        exercises[exerciseIndex] = { ...exercises[exerciseIndex], skipped: false };
        set({ activeWorkout: { ...active, exercises } });
      },

      updateHistoryEntry: (workoutId, exercises) => {
        set((state) => ({
          history: state.history.map((w) => (w.id === workoutId ? { ...w, exercises } : w)),
        }));
      },

      updateWorkoutDate: (workoutId, dateKey) => {
        if (hasWorkoutOnDate(get().history, dateKey, workoutId)) return false;
        set((state) => ({
          history: sortHistory(
            state.history.map((w) =>
              w.id === workoutId ? { ...w, date: createSessionIso(dateKey) } : w,
            ),
          ),
        }));
        return true;
      },

      logCardioSession: (dayId, dayName, program, dayType, activityName?, dateKey?) => {
        const sessionDateKey = dateKey ?? formatDateKey(new Date());
        if (hasWorkoutOnDate(get().history, sessionDateKey)) return false;
        const entry: WorkoutEntry = {
          id: crypto.randomUUID(),
          date: dateKey ? createSessionIso(dateKey) : new Date().toISOString(),
          program,
          day: dayName,
          dayId,
          dayType,
          ...(activityName ? { activityName } : {}),
          exercises: [],
        };
        set((state) => ({
          history: sortHistory([entry, ...state.history]),
        }));
        return true;
      },

      deleteHistoryEntry: (workoutId) => {
        set((state) => ({
          history: state.history.filter((w) => w.id !== workoutId),
        }));
      },

      importHistory: (workouts) => set({ history: sortHistory(workouts) }),

      restoreState: (state) =>
        set({
          history: sortHistory(state.history),
          activeWorkout: state.activeWorkout,
          lastCompletedWorkout: state.lastCompletedWorkout,
        }),

      clearAll: () => set({ history: [], activeWorkout: null, lastCompletedWorkout: null }),
    }),
    { name: "hd_workouts" },
  ),
);

export function getExerciseHistory(exerciseId: string, history: WorkoutEntry[], limit = 8): WorkoutEntry[] {
  return history.filter((w) => w.exercises.some((e) => e.id === exerciseId && !e.skipped)).slice(0, limit);
}

export function getLastSets(exerciseId: string, history: WorkoutEntry[]) {
  for (const workout of history) {
    const ex = workout.exercises.find((e) => e.id === exerciseId);
    if (ex && !ex.skipped && ex.sets.length > 0) return ex.sets;
  }
  return null;
}

/** Sets from the most recent sessions of an exercise, most recent first (skips skipped entries) */
export function getRecentSessionSets(exerciseId: string, history: WorkoutEntry[], limit = 3): SetEntry[][] {
  const sessions: SetEntry[][] = []
  for (const workout of history) {
    if (sessions.length >= limit) break
    const ex = workout.exercises.find((e) => e.id === exerciseId)
    if (ex && !ex.skipped && ex.sets.length > 0) sessions.push(ex.sets)
  }
  return sessions
}

export function getExerciseLastDoneDate(exerciseId: string, history: WorkoutEntry[]): string | null {
  for (const workout of history) {
    const ex = workout.exercises.find((e) => e.id === exerciseId);
    if (ex && !ex.skipped) return workout.date;
  }
  return null;
}

/** Days since the exercise was last done (non-skipped), or undefined if never */
export function getDaysSinceExercise(exerciseId: string, history: WorkoutEntry[]): number | undefined {
  const lastDate = getExerciseLastDoneDate(exerciseId, history);
  return lastDate ? daysSinceIsoDate(lastDate) : undefined;
}
