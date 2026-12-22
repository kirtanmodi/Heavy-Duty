import { create } from "zustand";
import { persist, type PersistStorage, type StorageValue } from "zustand/middleware";
import type { WorkoutEntry, ExerciseEntry, DayType, SetEntry } from "../types";
import { createSessionIso, daysSinceIsoDate, formatDateKey, getIsoDateKey } from "../lib/dates";

export interface ActiveWorkoutState {
  dayId: string;
  dayName: string;
  program: string;
  exercises: ExerciseEntry[];
  startedAt: string;
  /** Which version of the session was started. Missing in older saved sessions. */
  mode?: "full" | "short" | "easy";
}

interface WorkoutState {
  history: WorkoutEntry[];
  activeWorkout: ActiveWorkoutState | null;
  lastCompletedWorkout: WorkoutEntry | null;

  startWorkout: (dayId: string, dayName: string, program: string, exercises: ExerciseEntry[], mode?: ActiveWorkoutState["mode"]) => void;
  updateExercise: (exerciseIndex: number, exercise: ExerciseEntry) => void;
  reorderExercises: (exercises: ExerciseEntry[]) => void;
  replaceActiveWorkoutExercises: (exercises: ExerciseEntry[]) => void;
  finishWorkout: (scope?: "checked" | "all") => boolean;
  cancelWorkout: () => void;
  expireStaleWorkout: () => void;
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
    cardioMinutes?: number,
  ) => boolean;
  /** Adds or changes the cardio minutes of a logged day (the walk after a lift) */
  setCardioMinutes: (workoutId: string, minutes: number) => void;
  /** Adds a session for a past day. False when that day already has one. */
  addHistoryEntry: (entry: WorkoutEntry) => boolean;
  deleteHistoryEntry: (workoutId: string) => void;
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

type SavedState = Pick<WorkoutState, "history" | "activeWorkout" | "lastCompletedWorkout">;

/**
 * Same key and same JSON as before. The only difference is speed: every tap on a
 * weight used to turn the whole history into text again. History only changes
 * when a session is saved or edited, so its text is kept and reused.
 */
let savedHistory: { value: WorkoutEntry[]; json: string } | null = null;
const storage: PersistStorage<SavedState> = {
  getItem: (name) => {
    const text = localStorage.getItem(name);
    return text ? (JSON.parse(text) as StorageValue<SavedState>) : null;
  },
  setItem: (name, { state, version }) => {
    if (savedHistory?.value !== state.history) savedHistory = { value: state.history, json: JSON.stringify(state.history) };
    localStorage.setItem(name, `{"state":{"history":${savedHistory.json},"activeWorkout":${JSON.stringify(state.activeWorkout)},"lastCompletedWorkout":${JSON.stringify(state.lastCompletedWorkout)}},"version":${version ?? 0}}`);
  },
  removeItem: (name) => localStorage.removeItem(name),
};

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set, get) => ({
      history: [],
      activeWorkout: null,
      lastCompletedWorkout: null,

      startWorkout: (dayId, dayName, program, exercises, mode) =>
        set({
          activeWorkout: {
            dayId,
            dayName,
            program,
            exercises,
            startedAt: new Date().toISOString(),
            ...(mode && mode !== "full" ? { mode } : {}),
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

      logCardioSession: (dayId, dayName, program, dayType, activityName?, dateKey?, cardioMinutes?) => {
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
          ...(cardioMinutes ? { cardioMinutes } : {}),
          exercises: [],
        };
        set((state) => ({
          history: sortHistory([entry, ...state.history]),
        }));
        return true;
      },

      setCardioMinutes: (workoutId, minutes) => {
        const apply = (w: WorkoutEntry): WorkoutEntry => {
          const { cardioMinutes: _old, ...rest } = w;
          void _old;
          return minutes > 0 ? { ...rest, cardioMinutes: minutes } : rest;
        };
        set((state) => ({
          history: state.history.map((w) => (w.id === workoutId ? apply(w) : w)),
          lastCompletedWorkout: state.lastCompletedWorkout?.id === workoutId ? apply(state.lastCompletedWorkout) : state.lastCompletedWorkout,
        }));
      },

      addHistoryEntry: (entry) => {
        if (hasWorkoutOnDate(get().history, getIsoDateKey(entry.date))) return false;
        set((state) => ({ history: sortHistory([entry, ...state.history]) }));
        return true;
      },

      deleteHistoryEntry: (workoutId) => {
        set((state) => ({
          history: state.history.filter((w) => w.id !== workoutId),
        }));
      },

      restoreState: (state) =>
        set({
          history: sortHistory(state.history),
          activeWorkout: state.activeWorkout,
          lastCompletedWorkout: state.lastCompletedWorkout,
        }),

      clearAll: () => set({ history: [], activeWorkout: null, lastCompletedWorkout: null }),
    }),
    { name: "hd_workouts", storage },
  ),
);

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

function getExerciseLastDoneDate(exerciseId: string, history: WorkoutEntry[]): string | null {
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
