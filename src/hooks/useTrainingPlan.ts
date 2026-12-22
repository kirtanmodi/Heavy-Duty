import { useMemo } from "react";
import { getTodayDateKey } from "../lib/dates";
import { create } from "zustand";
import { programs } from "../data/programs";
import type { MuscleId, SessionMode } from "../lib/coach";
import { useWorkoutStore } from "../store/workoutStore";
import { useCoach } from "./useCoach";

// Only today's choices live in memory. Rebuild everything from history on
// every meaningful change, including edits, equipment updates and midnight.
interface Choices {
  date?: string;
  choice?: string;
  repeatId?: string;
  mode: SessionMode;
  picked: MuscleId[];
  restored: string[];
  swaps: Record<string, string>;
  limit?: number;
  minutes?: number;
}

const initial: Choices = { mode: "full", picked: [], restored: [], swaps: {} };
const useChoices = create<{ current: Choices }>(() => ({ current: initial }));
const modes = ["full", "short", "easy"] as const;

export function changeWorkout(choice?: string, repeatId?: string) {
  useChoices.setState({ current: { ...initial, choice, repeatId, date: getTodayDateKey() } });
}

export function useTrainingPlan() {
  const coach = useCoach();
  const normal = coach.week();
  const today = normal[0];
  const selections = useChoices((s) => s.current);
  const current = selections.date === today.dateKey ? selections : initial;
  const update = (patch: Partial<Choices>) => useChoices.setState({ current: { ...current, ...patch, date: today.dateKey } });
  const { choice, repeatId, picked, mode, limit, swaps, restored } = current;
  const active = useWorkoutStore((s) => s.activeWorkout);
  const repeat = useWorkoutStore((s) => (repeatId ? s.history.find((w) => w.id === repeatId) : undefined));
  const canTrain = !today.logged && !active;
  const chosenDay = programs[0].days.find((d) => d.id === choice);
  const day = chosenDay ?? today.day;
  const minutes = current.minutes ?? (day.id === "hd-intervals" ? 20 : 30);

  const options = useMemo(
    () =>
      modes.map((version) => {
        if (!canTrain) return null;
        const base = picked.length ? coach.buildFor(picked, version) : repeat ? coach.repeat(repeat, version) : coach.build(day.id, version, restored);
        return base && (limit || Object.keys(swaps).length) ? coach.customize(base, swaps, limit) : base;
      }),
    [coach, canTrain, picked, repeat, day, restored, swaps, limit],
  );
  const session = options[modes.indexOf(mode)];
  const edited = !!(picked.length || repeat || chosenDay || limit || restored.length || Object.keys(swaps).length);
  const week = useMemo(() => {
    if (today.logged) return normal;
    if (active) return coach.weekWith(coach.inProgress(active));
    if (!edited && mode === "full" && current.minutes === undefined) return normal;
    return coach.weekWith(session ?? day, minutes);
  }, [coach, active, normal, today, edited, mode, session, day, minutes, current.minutes]);
  return { ...current, coach, week, today, active, repeat, canTrain, chosenDay, day, minutes, options, session, edited, update, preview: week !== normal };
}
