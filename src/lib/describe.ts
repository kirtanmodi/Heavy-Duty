import { agoLabel, type MuscleState, type MuscleStatus, type MuscleId } from "./coach";
import type { WorkoutEntry } from "../types";
import { getCardioMinutes, countHardSets } from "./coach";

export const stateNames: Record<MuscleState, string> = {
  hot: "Just trained",
  warm: "Recovering",
  ready: "Ready",
  cold: "Overdue",
  new: "Not trained yet",
};

const readyLabel = (days: number) => (days <= 1 ? "Likely ready tomorrow" : `Allow about ${days} more days`);

/** "Recovering. Ready tomorrow." */
export function describeMuscle(s: MuscleStatus): string {
  if (s.state === "new") return "Not trained yet.";
  if (s.state === "hot" || s.state === "warm") return `${stateNames[s.state]}. ${readyLabel(s.readyIn)}.`;
  return `${stateNames[s.state]}. Last trained ${agoLabel(s.daysSince ?? 0)}.`;
}

export const describeWeek = (s: MuscleStatus) => (s.target ? `${s.weekSets} of ${s.target} sets in the last 7 days.` : `${s.weekSets} sets in the last 7 days.`);

/** Colours for the figure. `focus` muscles are highlighted. */
export function bodyLook(muscles: MuscleStatus[], focus: MuscleId[] = []): Partial<Record<MuscleId, string>> {
  const look: Partial<Record<MuscleId, string>> = {};
  for (const m of muscles) look[m.id] = focus.includes(m.id) ? "today" : m.state;
  return look;
}

/** One line about a logged day: "5 exercises, 14 sets" or "30 min" */
export function describeEntry(w: WorkoutEntry): string {
  const type = w.dayType ?? "lift";
  if (type === "lift") {
    const done = w.exercises.filter((e) => !e.skipped);
    const sets = done.reduce((sum, e) => sum + countHardSets(e.sets), 0);
    return `${done.length} ${done.length === 1 ? "exercise" : "exercises"}, ${sets} hard ${sets === 1 ? "set" : "sets"}${w.cardioMinutes ? `, ${w.cardioMinutes} min walk` : ""}`;
  }
  if (type === "cardio") return [w.activityName, `${w.cardioMinutes ? "" : w.activityName ? "about " : "About "}${getCardioMinutes(w)} min`].filter(Boolean).join(", ");
  return w.activityName ?? (type === "rest" ? "Full rest" : "Easy movement");
}
