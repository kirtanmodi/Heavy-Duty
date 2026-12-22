import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ExercisePicker } from "../components/ExercisePicker";
import { Icon, Page, Sheet, SubHeader } from "../components/ui";
import { getEffectiveExercise } from "../data/exercises";
import { programs } from "../data/programs";
import { getCoach } from "../hooks/useCoach";
import { createSessionIso, formatDayDate } from "../lib/dates";
import { DEFAULT_TEMPO } from "../lib/overload";
import { formatWeight, seedEntries } from "../lib/session";
import { getTitle } from "../lib/stats";
import { useWorkoutStore } from "../store/workoutStore";
import type { Exercise, ExerciseEntry, SetEntry, WorkoutEntry } from "../types";

/** A blank entry for a past day, filled with your usual exercises. Nothing is saved until you press Save. */
function draftEntry({ dateKey, dayId }: { dateKey: string; dayId: string }): WorkoutEntry {
  const plan = getCoach().build(dayId);
  return {
    id: crypto.randomUUID(), date: createSessionIso(dateKey), dayType: "lift", dayId,
    program: plan ? programs[0].name : "Freeform",
    day: plan?.name ?? "Open workout",
    exercises: plan ? seedEntries(plan.exercises, "full").map((e) => ({ ...e, sets: e.sets.map(({ weight, reps, toFailure, tempo }) => ({ weight, reps, toFailure, tempo })) })) : [],
  };
}

export function HistoryEdit() {
  const { workoutId } = useParams();
  const state = useLocation().state as { dateKey: string; dayId: string } | null;
  const [draft] = useState(() => (workoutId === "new" && state?.dateKey ? draftEntry(state) : null));
  const saved = useWorkoutStore((s) => s.history.find((w) => w.id === workoutId));
  const workout = draft ?? saved;
  if (!workout) return <Navigate to="/history" replace />;
  return <Editor key={workout.id} workout={workout} isNew={!!draft} />;
}

function Editor({ workout, isNew }: { workout: WorkoutEntry; isNew: boolean }) {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<ExerciseEntry[]>(workout.exercises);
  const [picker, setPicker] = useState<"add" | number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const change = (i: number, fn: (e: ExerciseEntry) => ExerciseEntry) => setEntries((list) => list.map((e, j) => (j === i ? fn(e) : e)));
  const changeSet = (i: number, j: number, patch: Partial<SetEntry>) => change(i, (e) => ({ ...e, sets: e.sets.map((s, k) => (k === j ? { ...s, ...patch } : s)) }));
  const move = (from: number, to: number) => setEntries((list) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; });
  const pick = (exercise: Exercise) => {
    if (typeof picker === "number") change(picker, (e) => ({ ...e, id: exercise.id, name: exercise.name }));
    else setEntries((list) => [...list, { id: exercise.id, name: exercise.name, sets: [0, 1].map(() => ({ weight: 0, reps: 0, toFailure: true, tempo: DEFAULT_TEMPO })) }]);
    setPicker(null);
  };

  const save = (sure = false) => {
    const kept = entries.filter((e) => e.skipped || e.sets.some((s) => s.reps > 0));
    if (!kept.some((e) => !e.skipped)) return setError("Add reps to at least one set.");
    const dropped = entries.filter((e) => !kept.includes(e)).map((e) => e.name);
    if (dropped.length && !sure) return setConfirm(dropped);
    const { updateHistoryEntry, addHistoryEntry } = useWorkoutStore.getState();
    if (!isNew) updateHistoryEntry(workout.id, kept);
    else if (!addHistoryEntry({ ...workout, exercises: kept })) return setError("That day already has a session.");
    navigate("/history", { replace: true });
  };

  return (
    <Page bare>
      <SubHeader to="/history" back="Back without saving" title={isNew ? "Log a past workout" : "Edit workout"} />
      <p className="-mt-7 text-ink-2">{getTitle(workout)}, {formatDayDate(workout.date)}. {isNew && "The numbers are a guess from your last sessions. Change what was different."}</p>

      {entries.map((e, i) => (
        <section key={i} className="flex flex-col gap-2">
          <div className="flex items-center">
            <h2 className="h2 grow">{e.name}</h2>
            <button className="icon-btn" aria-label={`Move ${e.name} up`} disabled={!i} onClick={() => move(i, i - 1)}><Icon name="up" size={20} /></button>
            <button className="icon-btn" aria-label={`Swap ${e.name}`} onClick={() => setPicker(i)}><Icon name="swap" size={20} /></button>
            <button className="icon-btn -mr-2.5" aria-label={`Remove ${e.name}`} onClick={() => setEntries((list) => list.filter((_, j) => j !== i))}><Icon name="trash" size={20} /></button>
          </div>
          {e.skipped ? (
            <p className="text-ink-3">Skipped. <button className="font-semibold text-ink underline underline-offset-4" onClick={() => change(i, (x) => ({ ...x, skipped: false, sets: x.sets.length ? x.sets : [{ weight: 0, reps: 0, toFailure: true, tempo: DEFAULT_TEMPO }] }))}>I did do it</button></p>
          ) : (
            <>
              {e.sets.map((s, j) => {
                const n = e.sets.slice(0, j + 1).filter((x) => x.toFailure).length;
                const label = s.toFailure ? `set ${n}` : "warm-up";
                return (
                  <div key={j} className="grid grid-cols-[44px_1fr_1fr_44px] items-center gap-2">
                    <button className="num h-11 rounded-xl text-ink-2 active:bg-fill" aria-label={`${e.name}, ${label}. Change to ${s.toFailure ? "warm-up" : "hard set"}`} onClick={() => changeSet(i, j, { toFailure: !s.toFailure })}>{s.toFailure ? n : "W"}</button>
                    <NumberField label={`${e.name}, ${label}, weight`} unit="kg" value={s.weight} onChange={(weight) => changeSet(i, j, { weight })} />
                    <NumberField label={`${e.name}, ${label}, reps`} unit="reps" value={s.reps} onChange={(reps) => changeSet(i, j, { reps })} />
                    <button className="icon-btn text-ink-3" aria-label={`Remove ${label}`} disabled={e.sets.length < 2} onClick={() => change(i, (x) => ({ ...x, sets: x.sets.filter((_, k) => k !== j) }))}><Icon name="close" size={18} /></button>
                  </div>
                );
              })}
              <button className="link plain self-start" onClick={() => change(i, (x) => {
                const last = x.sets[x.sets.length - 1];
                return { ...x, sets: [...x.sets, { weight: last?.weight ?? 0, reps: last?.reps ?? 0, toFailure: true, tempo: DEFAULT_TEMPO }] };
              })}><Icon name="plus" size={18} />Add a set</button>
            </>
          )}
        </section>
      ))}
      {entries.length > 0 && <p className="meta -mt-4">W is a warm-up. Tap it to count the set as a hard set.</p>}
      <button className="btn quiet" onClick={() => setPicker("add")}><Icon name="plus" />Add an exercise</button>
      <div className="dock !bottom-0 !-mb-7 !pb-[calc(16px+env(safe-area-inset-bottom))]">
        {error && <p className="mb-2 text-hot" role="alert">{error}</p>}
        <div className="flex gap-2.5"><Link className="btn quiet" to="/history" replace>Cancel</Link><button className="btn grow" onClick={() => save()}>Save</button></div>
      </div>

      {picker !== null && <ExercisePicker title={picker === "add" ? "Add an exercise" : `Swap ${entries[picker].name}`} exclude={entries.map((e) => e.id)} similarTo={typeof picker === "number" ? getEffectiveExercise(entries[picker].id) : undefined} onPick={pick} onClose={() => setPicker(null)} />}
      {confirm && (
        <Sheet title="Some exercises have no reps" onClose={() => setConfirm(null)}>
          <p className="text-ink-2">{confirm.join(", ")} will not be saved.</p>
          <button className="btn" onClick={() => save(true)}>Save the rest</button>
          <button className="btn quiet" onClick={() => setConfirm(null)}>Go back and fill them in</button>
        </Sheet>
      )}
    </Page>
  );
}

function NumberField({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="relative">
      <input
        type="number" step="any" min={0} inputMode={unit === "kg" ? "decimal" : "numeric"} aria-label={label} className="field tnum !min-h-11 !pr-12"
        value={text ?? formatWeight(value)} onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = unit === "kg" ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
          onChange(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
        }}
      />
      <span className="meta pointer-events-none absolute inset-y-0 right-3 flex items-center">{unit}</span>
    </label>
  );
}
