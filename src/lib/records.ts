import type { SetEntry, WorkoutEntry } from "../types";
import { estimate1RM } from "./charts";

/**
 * Is this set a new best for the exercise? Heavier than ever, or stronger by
 * estimated one-rep max. For bodyweight work, more reps than ever. A first
 * session is not a record, there is nothing to beat yet.
 */
export function getRecord(exerciseId: string, set: Pick<SetEntry, "weight" | "reps">, history: WorkoutEntry[]): string | null {
  if (set.reps <= 0) return null;
  let maxWeight = 0;
  let maxStrength = 0;
  let maxReps = 0;
  for (const workout of history) {
    for (const entry of workout.exercises) {
      if (entry.id !== exerciseId || entry.skipped) continue;
      for (const s of entry.sets) {
        if (s.reps <= 0) continue;
        maxWeight = Math.max(maxWeight, s.weight);
        maxStrength = Math.max(maxStrength, estimate1RM(s.weight, s.reps));
        maxReps = Math.max(maxReps, s.reps);
      }
    }
  }
  if (set.weight <= 0) return maxWeight === 0 && maxReps > 0 && set.reps > maxReps ? `Most reps yet: ${set.reps}` : null;
  if (maxWeight > 0 && set.weight > maxWeight) return `Heaviest yet: ${set.weight} kg`;
  return maxStrength > 0 && estimate1RM(set.weight, set.reps) > maxStrength ? `Strongest set yet: ${set.weight} kg × ${set.reps}` : null;
}
