import { useSyncExternalStore } from "react";
import { getEffectiveExercise, getEffectiveExercises } from "../data/exercises";
import { programs } from "../data/programs";
import { isExerciseAvailable } from "../lib/curatedWorkout";
import { createCoach, type Coach } from "../lib/coach";
import { getTodayDateKey } from "../lib/dates";
import { resolveLogged } from "../lib/session";
import { useExerciseStore } from "../store/exerciseStore";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";

let cache: { inputs: unknown[]; coach: Coach } | null = null;

/** The coach for the data as it is now. Worked out once and shared until something it reads changes. */
export function getCoach(): Coach {
  const { history } = useWorkoutStore.getState();
  const { goal, liftDaysPerWeek, gymEquipment } = useSettingsStore.getState();
  const { customExercises, removedIds, nameOverrides, equipmentOverride } = useExerciseStore.getState();
  const todayKey = getTodayDateKey();
  const inputs = [history, goal, liftDaysPerWeek, gymEquipment, customExercises, removedIds, nameOverrides, equipmentOverride, todayKey];
  if (cache && cache.inputs.every((value, i) => value === inputs[i])) return cache.coach;
  const coach = createCoach({
    history, goal, liftDaysPerWeek, todayKey,
    days: programs[0].days,
    resolve: getEffectiveExercise,
    resolveLogged,
    isAvailable: (id) => isExerciseAvailable(id, gymEquipment),
    catalog: getEffectiveExercises(),
  });
  cache = { inputs, coach };
  return coach;
}

// Also wakes up when the app comes back to the front, so "today" is right the next morning.
function subscribe(update: () => void) {
  const stop = [useWorkoutStore.subscribe(update), useSettingsStore.subscribe(update), useExerciseStore.subscribe(update)];
  document.addEventListener("visibilitychange", update);
  window.addEventListener("focus", update);
  return () => {
    stop.forEach((off) => off());
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("focus", update);
  };
}

export const useCoach = () => useSyncExternalStore(subscribe, getCoach);
export const useTodayKey = () => useSyncExternalStore(subscribe, getTodayDateKey);
