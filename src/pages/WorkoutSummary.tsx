import { useMemo } from "react";
import { Link, Navigate } from "react-router-dom";
import { BodyMap } from "../components/BodyMap";
import { Icon, Page } from "../components/ui";
import { useCoach } from "../hooks/useCoach";
import { coachMuscles, countHardSets, entrySets, formatList, planDayLabel, type MuscleId } from "../lib/coach";
import { getRecord } from "../lib/records";
import { formatSet, resolveLogged } from "../lib/session";
import { getMinutes, getTitle, getVolume } from "../lib/stats";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";
import { WalkLogger } from "./Today";

export function WorkoutSummary() {
  const workout = useWorkoutStore((s) => s.lastCompletedWorkout);
  const history = useWorkoutStore((s) => s.history);
  const bodyWeight = useSettingsStore((s) => s.bodyWeight);
  const coach = useCoach();
  const data = useMemo(() => {
    if (!workout) return null;
    const before = history.filter((w) => w.id !== workout.id && w.date <= workout.date);
    const done = workout.exercises.filter((e) => !e.skipped);
    const records = done.flatMap((e) => {
      const best = [...e.sets].sort((a, b) => b.weight * (1 + b.reps / 30) - a.weight * (1 + a.reps / 30) || b.reps - a.reps)[0];
      const text = best && getRecord(e.id, best, before);
      return text ? [{ name: e.name, text }] : [];
    });
    const sets = entrySets(workout, resolveLogged);
    const look: Partial<Record<MuscleId, string>> = {};
    for (const [id, n] of Object.entries(sets)) look[id as MuscleId] = n >= 1.5 ? "hot" : "warm";
    const worked = coachMuscles
      .filter((m) => (sets[m.id] ?? 0) >= 1.5)
      .sort((a, b) => sets[b.id]! - sets[a.id]!)
      .slice(0, 3)
      .map((m, i) => (i ? m.label.toLowerCase() : m.label));
    return {
      done,
      records,
      look,
      worked,
      last: before.find((w) => w.dayId === workout.dayId && w.dayId !== "open"),
      hard: done.reduce((n, e) => n + countHardSets(e.sets), 0),
    };
  }, [workout, history]);

  if (!workout || !data) return <Navigate to="/" replace />;
  const volume = getVolume(workout);
  // Only compare sessions of about the same length
  const lastSets = data.last?.exercises.reduce((n, e) => n + (e.skipped ? 0 : countHardSets(e.sets)), 0) ?? 0;
  const lastVolume = data.last && Math.abs(lastSets - data.hard) <= 2 ? getVolume(data.last) : 0;
  const minutes = getMinutes(workout);
  const saved = history.find((w) => w.id === workout.id) ?? workout;
  const next = coach.week()[1];

  return (
    <Page bare className="summary">
      <header className="panel summary-heading">
        <div>
          <span className="eyebrow">
            <Icon name="check" size={16} />
            Workout saved
          </span>
          <h1 className="title">{getTitle(workout)}</h1>
          <p className="mt-2 text-ink-2">
            {data.worked.length ? `${formatList(data.worked)} will recover over the next days. ` : ""}
            {bodyWeight ? `Aim for about ${Math.round(bodyWeight * 1.6)} g of protein today.` : "Eat enough protein and sleep well tonight."}
          </p>
        </div>
        <div className="flex h-40 w-[146px] flex-none gap-1.5">
          <BodyMap view="front" look={data.look} label="Muscles you trained, front" />
          <BodyMap view="back" look={data.look} label="Muscles you trained, back" />
        </div>
      </header>

      <dl className="panel metrics">
        {(
          [
            [data.hard, data.hard === 1 ? "hard set" : "hard sets"],
            [minutes ?? data.done.length, minutes ? (minutes === 1 ? "minute" : "minutes") : data.done.length === 1 ? "exercise" : "exercises"],
            [volume >= 10000 ? `${(volume / 1000).toFixed(1)}k` : Math.round(volume).toLocaleString("en-US"), "kg lifted"],
          ] as const
        ).map(([value, name]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="meta">{name}</dt>
            <dd className="num m-0 text-[34px] leading-tight">{value}</dd>
          </div>
        ))}
      </dl>
      {lastVolume > 0 && volume > 0 && Math.abs(volume / lastVolume - 1) >= 0.01 && (
        <p className="text-ink-2">
          {Math.abs(Math.round((volume / lastVolume - 1) * 100))}% {volume > lastVolume ? "more" : "less"} weight moved than last time.
        </p>
      )}

      {data.records.length > 0 && (
        <section className="panel section">
          <h2 className="h2">{data.records.length === 1 ? "A new record" : `${data.records.length} new records`}</h2>
          <div className="rows">
            {data.records.map((r) => (
              <p key={r.name} className="row">
                <span className="text-good">
                  <Icon name="up" />
                </span>
                <span className="grow">
                  {r.name}
                  <span className="meta block">{r.text}</span>
                </span>
              </p>
            ))}
          </div>
        </section>
      )}

      {!saved.cardioMinutes ? (
        <WalkLogger onLog={(m) => useWorkoutStore.getState().setCardioMinutes(workout.id, m)} />
      ) : (
        <p className="flex items-center gap-2 text-good">
          <Icon name="check" />
          {saved.cardioMinutes} min walk added
        </p>
      )}

      <section className="panel section">
        <h2 className="h2">What you did</h2>
        <div className="rows">
          {workout.exercises.map((e, i) => (
            <div key={e.id + i} className="row">
              <span className="grow">
                {e.name}
                <span className="meta tnum block">{e.skipped ? "Skipped" : e.sets.map(formatSet).join(", ")}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {next && (
        <section className="panel section">
          <span className="eyebrow">Up next</span>
          <h2 className="h2">{next.title}</h2>
          <p className="text-ink-2">
            {planDayLabel(next.offset, next.dateKey)}. {next.reason}
          </p>
        </section>
      )}
      <Link to="/" replace className="btn">
        Done
      </Link>
    </Page>
  );
}
