import { exerciseMap, getEffectiveExercise } from "../data/exercises";
import { programs } from "../data/programs";
import { useExerciseStore } from "../store/exerciseStore";
import { getDaysSinceExercise, getLastSets, getRecentSessionSets, useWorkoutStore } from "../store/workoutStore";
import type { Exercise, ExerciseEntry, SetEntry, WorkoutEntry } from "../types";
import type { PlannedExercise, PlannedSession, SessionMode } from "./coach";
import { createMentzerSets, getOverloadSuggestion } from "./overload";

/** Also knows exercises you removed from the list, so old sessions still count */
export const resolveLogged = (id: string) => getEffectiveExercise(id) ?? exerciseMap.get(id);

export function getSuggestion(exercise: Exercise, history: WorkoutEntry[]) {
  const [lastSets = null, ...older] = getRecentSessionSets(exercise.id, history);
  return getOverloadSuggestion(exercise, lastSets, older, getDaysSinceExercise(exercise.id, history));
}

/** Sets for one exercise, filled in from your last sessions. The easy version is about 10% lighter. */
export function seedEntry(id: string, { sets = 2, warmUp = true, mode = "full" as SessionMode } = {}): ExerciseEntry {
  const exercise = getEffectiveExercise(id);
  if (!exercise) return { id, name: exerciseMap.get(id)?.name ?? id, sets: [] };
  const suggestion = getSuggestion(exercise, useWorkoutStore.getState().history);
  if (mode === "easy") {
    const step = exercise.weightIncrement || 1;
    const weight = suggestion.suggestedWeight;
    suggestion.suggestedWeight = weight ? Number((Math.floor((weight * 0.9) / step) * step).toFixed(2)) : weight;
    suggestion.suggestedReps = exercise.repRange[0];
  }
  return {
    id: exercise.id,
    name: exercise.name,
    sets: createMentzerSets(suggestion, exercise, { warmUp, workingSets: sets }).map((set) => ({ ...set, completed: false })),
  };
}

export const seedEntries = (exercises: PlannedExercise[], mode: SessionMode) =>
  exercises.map((e) => seedEntry(e.id, { sets: e.sets, warmUp: e.warmUp, mode }));

export function startSession(plan: PlannedSession) {
  useWorkoutStore.getState().startWorkout(
    plan.dayId,
    plan.name,
    plan.dayId === "open" ? "Freeform" : programs[0].name,
    seedEntries(plan.exercises, plan.mode),
    plan.mode,
  );
}

/** Reps only, no weight column. The person's own choice wins, then what they did last time. */
export function isBodyweightOnly(exercise: Exercise, history: WorkoutEntry[], mode = useExerciseStore.getState().weightMode[exercise.id]): boolean {
  if (exercise.equipment !== "bodyweight+") return false;
  if (mode) return mode === "bodyweight";
  return !getLastSets(exercise.id, history)?.some((set) => set.weight > 0);
}

export const formatWeight = (kg: number) => String(Number(kg.toFixed(2)));

/** Keeps ranges such as 6-8 on one line */
export const keepRanges = (text: string) => text.replace(/(\d)-(\d)/g, "$1\u2060-\u2060$2");

/** "50 kg x 8" or "12 reps" */
export const formatSet = (set: Pick<SetEntry, "weight" | "reps">) =>
  set.weight > 0 ? `${formatWeight(set.weight)} kg × ${set.reps}` : `${set.reps} reps`;
