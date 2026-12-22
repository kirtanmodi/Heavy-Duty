import { muscleLabel, type MuscleId } from "./coach";

export function coverFor(dayId: string, muscles: MuscleId[] = []) {
  if (dayId === "hd-monday") return "push";
  if (dayId === "hd-wednesday") return "pull";
  if (dayId === "hd-friday") return "legs";
  if (dayId === "hd-arms") return "arms";
  if (["hd-zone2", "hd-intervals", "manual-cardio"].includes(dayId)) return "cardio";
  if (["hd-rest", "manual-recovery", "manual-rest"].includes(dayId)) return "rest";
  const first = muscles[0];
  if (["quads", "calves", "glutes", "hamstrings"].includes(first)) return "legs";
  if (["back", "traps", "lower-back", "rear-delts"].includes(first)) return "pull";
  if (["biceps", "triceps", "forearms"].includes(first)) return "arms";
  return "push";
}

export function muscleNames(ids: MuscleId[]) {
  const groups = [...new Set(ids.map((id) => (id.endsWith("delts") ? "Shoulders" : muscleLabel(id))))];
  return groups.map((s, i) => (i ? s.toLowerCase() : s)).join(", ");
}
