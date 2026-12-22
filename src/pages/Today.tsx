import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BodyMap } from "../components/BodyMap";
import { Cover } from "../components/Training";
import { coverFor, muscleNames } from "../lib/covers";
import { Icon, Page, Segments, Sheet, Toast } from "../components/ui";
import { getEffectiveExercise, getSetRestSeconds } from "../data/exercises";
import { cardioActivities, programs } from "../data/programs";
import { useCoach } from "../hooks/useCoach";
import { formatList, mainMuscle, muscleLabel, planDayLabel, type Coach, type MuscleId, type PlannedDay, type PlannedSession } from "../lib/coach";
import { bodyLook, describeEntry, describeMuscle, describeWeek, stateNames } from "../lib/describe";
import { prefetchRoute } from "../lib/routePrefetch";
import { formatWeight, resolveLogged, seedEntries, startSession } from "../lib/session";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";
import type { ProgramDay, WorkoutEntry } from "../types";
import { daysSinceIsoDate, parseDateKey } from "../lib/dates";
import { equipmentLabels } from "../lib/labels";
import { getTitle } from "../lib/stats";
import { changeWorkout, useTrainingPlan } from "../hooks/useTrainingPlan";

const Picker = lazy(() => import("../components/ExercisePicker").then((m) => ({ default: m.ExercisePicker })));
const program = programs[0];
function loggedFocus(entries: WorkoutEntry["exercises"]) {
  return entries.flatMap((entry) => {
    const exercise = !entry.skipped && resolveLogged(entry.id);
    return exercise ? [mainMuscle(exercise)] : [];
  });
}

const modes = ["full", "short", "easy"] as const;
type Panel = "other" | "body" | "time" | null;

export function Today() {
  const navigate = useNavigate();
  const { coach, active, week, today, session, canTrain, repeat, chosenDay, day, picked, mode, restored, swaps, minutes, limit, options, edited, update } =
    useTrainingPlan();
  const controls = useRef<HTMLDivElement>(null);
  const [pastCover, setPastCover] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [message, setMessage] = useState<string | null>(null);
  const hasSession = !!session;
  useEffect(() => {
    const target = controls.current;
    if (!target || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setPastCover(entry.boundingClientRect.bottom < 1));
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasSession]);

  const setMode = (value: typeof mode) => update({ mode: value });
  const setLimit = (value?: number) => update({ limit: value });
  const look = bodyLook(coach.muscles, active ? week[0].session?.muscles : picked.length ? picked : session?.muscles);
  const choose = (id: string | null) => {
    changeWorkout(id ?? undefined);
    setPanel(null);
    window.scrollTo(0, 0);
  };
  const pick = (id: MuscleId) => {
    update({ swaps: {}, restored: [], picked: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id] });
    if (!panel && window.matchMedia("(max-width: 899px)").matches) setPanel("body");
  };
  const begin = (plan: PlannedSession) => {
    if (useWorkoutStore.getState().activeWorkout) return setMessage("You already have a workout in progress.");
    changeWorkout();
    startSession(plan);
    navigate(`/workout/${plan.dayId}`);
  };
  const last = picked.length ? coach.muscle(picked[picked.length - 1]) : null;
  const why = last
    ? `${last.label}. ${describeMuscle(last)} ${describeWeek(last)}`
    : session && (edited || mode !== "full")
      ? chosenReason(session, coach)
      : today.reason;
  const hot = session?.muscles.filter((id) => coach.muscle(id).state === "hot") ?? [];
  const info = useMemo(() => coach.easySignal(), [coach]);
  const tomorrow = week[1];
  const usual = coach.week()[1];
  const change =
    tomorrow.title !== usual.title
      ? `Tomorrow changes from ${usual.title} to ${tomorrow.title}.`
      : tomorrow.session && usual.session && tomorrow.session.hardSets !== usual.session.hardSets
        ? `Tomorrow adjusts to ${tomorrow.session.hardSets} working sets for ${tomorrow.title}.`
        : null;
  const body = (expanded: boolean) => (
    <>
      <div className="figures">
        {(["front", "back"] as const).map((view) => (
          <BodyMap
            key={view}
            view={view}
            look={look}
            onPick={canTrain ? pick : undefined}
            label={`Your body, ${view}`}
            describe={(id) => `${muscleLabel(id)}. ${describeMuscle(coach.muscle(id))}`}
          />
        ))}
      </div>
      <Legend look={look} focus={picked.length ? "Selected" : "Targeted"} />
      {expanded && <p className="meta">Recovery is estimated from your recent sets. Use how you feel to guide your choice.</p>}
    </>
  );
  return (
    <Page className="dashboard today-page">
      <header className="page-heading">
        <h1 className="title">Today</h1>
        <Link className="date-link" to="/history">
          <Icon name="plan" size={17} />
          {parseDateKey(today.dateKey).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        </Link>
      </header>
      <div className="split">
        <div className="stack">
          {active ? (
            <Resume />
          ) : today.logged ? (
            <Done entry={today.logged} onMessage={setMessage} />
          ) : session ? (
            <>
              <Cover
                image={coverFor(session.dayId, session.muscles)}
                label={repeat && !picked.length ? "From history" : edited ? "Custom workout" : "Recommended"}
                title={picked.length > 2 ? "Custom" : ["Push", "Pull"].includes(session.title) ? session.title + " day" : session.title}
              >
                <p className="targets">{muscleNames(session.muscles) || "Choose a different workout"}</p>
                <div className="facts">
                  <span>
                    <Icon name="clock" />
                    {session.minutes} min
                  </span>
                  <span>
                    <Icon name="lift" />
                    {session.exercises.length} {session.exercises.length === 1 ? "exercise" : "exercises"}
                  </span>
                  <span>
                    <Icon name="layers" />
                    {session.hardSets} {session.hardSets === 1 ? "set" : "sets"}
                  </span>
                </div>
                <div ref={controls} className="actions">
                  <button className="btn" disabled={!session.exercises.length} onPointerDown={() => prefetchRoute("/workout")} onClick={() => begin(session)}>
                    Start workout
                    <Icon name="arrow" size={19} />
                  </button>
                  <button className="btn glass" onClick={() => setPanel("other")}>
                    <Icon name="swap" size={18} />
                    Switch
                  </button>
                </div>
              </Cover>
              {change && (
                <Link to="/plan" className="plan-change">
                  <Icon name="plan" size={18} />
                  <span className="grow">{change}</span>
                  <Icon name="arrow" size={16} />
                </Link>
              )}
              <section className="panel routine">
                <div className="panel-heading">
                  <h2 className="h2">Session</h2>
                  <button className="link plain" onClick={() => setPanel("time")}>
                    <Icon name="clock" size={16} />
                    {limit ? `${limit} min limit` : "Set time limit"}
                  </button>
                </div>
                <Segments
                  label="Session length"
                  value={mode}
                  onChange={setMode}
                  options={modes.map((m, i) => ({
                    value: m,
                    label: { full: "Full", short: "Short", easy: "Easy" }[m],
                    note: `${options[i]?.minutes} min`,
                  }))}
                />
                {hot.length > 0 && (
                  <p className="text-warm text-sm mt-3">
                    You recently trained {formatList(hot.map((id) => muscleLabel(id).toLowerCase()))}. Consider an easy session or a different focus.
                  </p>
                )}
                {mode === "easy" ? (
                  <p className="meta mt-3">Lighter weights and fewer reps. Leave several clean reps in reserve.</p>
                ) : (
                  <EasyHint text={info} onUse={() => setMode("easy")} />
                )}
                {edited && (
                  <div className="between mt-2">
                    <span className="meta">Adjusted for today</span>
                    <button className="link" onClick={() => choose(null)}>
                      Reset
                    </button>
                  </div>
                )}
                <SessionList
                  session={session}
                  onSwap={(id, replacement) => {
                    const original = Object.keys(swaps).find((key) => swaps[key] === id) ?? id;
                    update({ swaps: { ...swaps, [original]: replacement } });
                  }}
                  onRestore={
                    !picked.length && !repeat
                      ? (id) => {
                          update({ limit: undefined, restored: [...restored, id] });
                        }
                      : undefined
                  }
                />
                <details className="why" open={edited || undefined}>
                  <summary>
                    <Icon name="info" size={17} />
                    Why this workout?
                    <Icon name="chevron" size={16} />
                  </summary>
                  <p>
                    {why} {limit ? "The time estimate includes warm-ups and rests. Compound lifts and different muscle groups take priority." : ""}
                  </p>
                </details>
              </section>
            </>
          ) : (
            <CardioOrRest
              key={day.id}
              day={day}
              minutes={minutes}
              setMinutes={(n) => update({ minutes: n })}
              reason={chosenDay && chosenDay.id !== today.day.id ? (day.description ?? "") : today.reason}
              onOther={() => setPanel("other")}
              onMessage={setMessage}
            />
          )}
          <BackupHint />
        </div>
        <aside className="stack">
          <section className="panel focus-panel" aria-label="Your body today">
            <div className="panel-heading">
              <h2 className="h2">{session || active ? "Muscle focus" : "Recovery"}</h2>
              <button className="icon-btn -mr-2" aria-label="Expand muscle map" onClick={() => setPanel("body")}>
                <Icon name="expand" size={18} />
              </button>
            </div>
            {body(false)}
            {canTrain && (
              <button className="link muscle-link" onClick={() => setPanel("body")}>
                {picked.length ? "Edit muscles" : "Choose muscles"}
                <Icon name="right" size={16} />
              </button>
            )}
          </section>
          <NextDays days={week.slice(1, 4)} />
        </aside>
      </div>
      {session && pastCover && !panel && (
        <div className="quick-start">
          <button className="btn grow" disabled={!session.exercises.length} onClick={() => begin(session)}>
            Start workout · {session.minutes} min
            <Icon name="arrow" size={18} />
          </button>
          <button className="btn quiet" onClick={() => setPanel("other")} aria-label="Change workout">
            <Icon name="swap" />
          </button>
        </div>
      )}
      {panel === "time" && (
        <Sheet title="Time available" onClose={() => setPanel(null)}>
          <p className="text-ink-2">Fit this workout into your day. Times include estimated rest and warm-ups.</p>
          <div className="chips wrap">
            {[15, 20, 25, 30, 40, 45, 60].map((n) => (
              <button
                className="chip"
                key={n}
                aria-pressed={limit === n}
                onClick={() => {
                  setLimit(n);
                  setPanel(null);
                }}
              >
                {n} min
              </button>
            ))}
          </div>
          <button
            className="btn quiet"
            onClick={() => {
              setLimit(undefined);
              setPanel(null);
            }}
          >
            No time limit
          </button>
        </Sheet>
      )}
      {panel === "body" && (
        <Sheet title={canTrain ? "Choose muscles" : "Recovery"} onClose={() => setPanel(null)}>
          {body(true)}
          {canTrain ? (
            <>
              <div className="chips wrap">
                {coach.muscles.map((m) => (
                  <button key={m.id} className="chip" aria-pressed={picked.includes(m.id)} onClick={() => pick(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>
              {last && (
                <p className="meta" aria-live="polite">
                  {why}
                </p>
              )}
              <button
                className="btn sticky bottom-0"
                onClick={() => {
                  setPanel(null);
                  window.scrollTo(0, 0);
                }}
              >
                {picked.length ? "View workout" : "Back to today"}
              </button>
            </>
          ) : (
            <div className="rows">
              {coach.muscles.map((m) => (
                <p key={m.id} className="row">
                  <span className="grow">{m.label}</span>
                  <span className="meta">{describeMuscle(m)}</span>
                </p>
              ))}
            </div>
          )}
        </Sheet>
      )}
      {panel === "other" && (
        <OtherSheet
          onChoose={choose}
          onMuscles={() => setPanel("body")}
          onOpen={() => {
            setPanel(null);
            begin({
              dayId: "open",
              name: "Open workout",
              title: "Open workout",
              mode: "full",
              exercises: [],
              leftOut: [],
              minutes: 0,
              hardSets: 0,
              muscles: [],
            });
          }}
          onClose={() => setPanel(null)}
        />
      )}
      {message && (
        <Toast key={message} onClose={() => setMessage(null)}>
          {message}
        </Toast>
      )}
    </Page>
  );
}

function chosenReason(session: PlannedSession, coach: Coach) {
  const recovering = session.muscles.filter((id) => coach.muscle(id).heat > 0.08);
  if (!recovering.length) return "This preview factors your selected exercises into the next 7 days. Your plan updates when you finish.";
  return `${formatList(recovering.slice(0, 3).map((id, i) => (i ? muscleLabel(id).toLowerCase() : muscleLabel(id))))} still recovering. You can train, but expect fewer reps.`;
}

function Legend({ look, focus }: { look: Partial<Record<MuscleId, string>>; focus: string }) {
  const seen = new Set(Object.values(look));
  const items = [
    ["today", focus],
    ["hot", stateNames.hot],
    ["warm", stateNames.warm],
    ["ready", stateNames.ready],
    ["new", "Untrained"],
    ["cold", stateNames.cold],
  ] as const;
  const shown = items.filter(([key]) => seen.has(key));
  return (
    <ul className="legend">
      {shown.length ? (
        shown.map(([key, name]) => (
          <li key={key} className="meta flex items-center gap-1.5">
            <span className={`dot ${key}`} />
            {name}
          </li>
        ))
      ) : (
        <li className="meta">Tap a muscle to train it</li>
      )}
    </ul>
  );
}

function SessionList({
  session,
  onRestore,
  onSwap,
}: {
  session: PlannedSession;
  onRestore?: (id: string) => void;
  onSwap: (id: string, replacement: string) => void;
}) {
  const entries = useMemo(() => seedEntries(session.exercises, session.mode), [session]);
  const [open, setOpen] = useState<string>();
  const [swap, setSwap] = useState<string>();
  return (
    <div className="rows exercise-list">
      {session.exercises.map((e, i) => {
        const first = entries[i].sets.find((s) => s.toFailure);
        const exercise = getEffectiveExercise(e.id);
        return (
          <div key={e.id}>
            <div className="row">
              <button className="move-info" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? undefined : e.id)}>
                <span className="ordinal tnum">{String(i + 1).padStart(2, "0")}</span>
                <span className="grow">
                  {e.name}
                  <span className="meta block">
                    {exercise && equipmentLabels[exercise.equipment]} · {muscleLabel(e.main)}
                  </span>
                </span>
                <span className="tnum">
                  {e.sets} × {first?.reps ?? 8} reps{first?.weight ? <small className="meta block">{formatWeight(first.weight)} kg</small> : null}
                </span>
              </button>
              <button className="icon-btn" aria-label={`Swap ${e.name}`} onClick={() => setSwap(e.id)}>
                <Icon name="swap" size={18} />
              </button>
            </div>
            {e.note && <p className="meta change-note">{e.note}</p>}
            {exercise && open === e.id && (
              <div className="move-detail">
                <p>
                  {e.warmUp && "Warm up first. "}
                  {exercise.repRange.join("-")} reps per set. Rest {getSetRestSeconds(exercise)} seconds.
                </p>
                {exercise.mentzerTips && <p>{exercise.mentzerTips}</p>}
                <Link className="link" to={`/progress?exercise=${e.id}`}>
                  See progress
                  <Icon name="arrow" size={16} />
                </Link>
              </div>
            )}
          </div>
        );
      })}
      {session.leftOut.map((x) => (
        <div key={x.id} className="row">
          <span className="grow text-ink-3">
            <s>{x.name}</s>
            <span className="meta block">{x.reason}</span>
          </span>
          {onRestore && (
            <button className="link" onClick={() => onRestore(x.id)}>
              Add back
            </button>
          )}
        </div>
      ))}
      {swap && (
        <Suspense fallback={<p>Loading exercises…</p>}>
          <Picker
            title="Swap exercise"
            similarTo={getEffectiveExercise(swap)}
            exclude={entries.map((e) => e.id)}
            onPick={(exercise) => {
              onSwap(swap, exercise.id);
              setSwap(undefined);
            }}
            onClose={() => setSwap(undefined)}
          />
        </Suspense>
      )}
    </div>
  );
}

function EasyHint({ text, onUse }: { text: string | null; onUse: () => void }) {
  if (!text) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-fill px-4 py-2 mt-3">
      <p className="grow text-[15px] text-ink-2">{text}</p>
      <button className="link" onClick={onUse}>
        Use easy
      </button>
    </div>
  );
}

function Resume() {
  const active = useWorkoutStore((s) => s.activeWorkout)!;
  const sets = active.exercises.filter((e) => !e.skipped).flatMap((e) => e.sets);
  const done = sets.filter((s) => s.completed !== false).length;
  return (
    <Cover
      image={coverFor(active.dayId, loggedFocus(active.exercises))}
      label="In progress"
      title={program.days.find((d) => d.id === active.dayId)?.focus ?? active.dayName}
    >
      <div>
        <p className="targets">
          {done} of {sets.length} sets logged.
        </p>
      </div>
      <div className="bar" role="img" aria-label={`${done} of ${sets.length} sets`}>
        <i style={{ width: `${sets.length ? (done / sets.length) * 100 : 0}%`, background: "var(--good)" }} />
      </div>
      <Link className="btn" to={`/workout/${active.dayId}`}>
        Continue workout
        <Icon name="arrow" />
      </Link>
    </Cover>
  );
}

function Done({ entry, onMessage }: { entry: WorkoutEntry; onMessage: (text: string) => void }) {
  const { setCardioMinutes, deleteHistoryEntry } = useWorkoutStore.getState();
  const type = entry.dayType ?? "lift";
  const name = type === "lift" ? (program.days.find((d) => d.id === entry.dayId)?.focus ?? entry.day) : entry.day;
  return (
    <section className="section">
      <Cover image={coverFor(entry.dayId, loggedFocus(entry.exercises))} label="Completed" title={name}>
        <p className="targets">{describeEntry(entry)}</p>
        <Link to="/history" className="btn">
          Workout history
          <Icon name="arrow" />
        </Link>
      </Cover>
      <div className="panel section">
        <p className="mt-2 text-ink-2">{type === "lift" ? "Eat enough protein and sleep well tonight." : "That counts."}</p>
        {type === "lift" && !entry.cardioMinutes && (
          <WalkLogger
            onLog={(minutes) => {
              setCardioMinutes(entry.id, minutes);
              onMessage(`${minutes} min of walking added to today.`);
            }}
          />
        )}
        <div className="flex flex-wrap gap-x-6">
          <Link className="link" to="/progress">
            See progress
          </Link>
          {type !== "lift" && (
            <button
              className="link plain"
              onClick={() => {
                deleteHistoryEntry(entry.id);
                onMessage("Removed. Today is open again.");
              }}
            >
              Undo
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function WalkLogger({ onLog }: { onLog: (minutes: number) => void }) {
  return (
    <div className="panel flex flex-col gap-3">
      <p>Walked after lifting? Add the minutes to your activity log. A brisk pace counts toward your moderate cardio goal.</p>
      <div className="chips wrap">
        {[10, 15, 20, 30].map((m) => (
          <button key={m} className="chip tnum" onClick={() => onLog(m)}>
            {m} min
          </button>
        ))}
      </div>
    </div>
  );
}

function CardioOrRest({
  day,
  reason,
  onOther,
  onMessage,
  minutes,
  setMinutes,
}: {
  minutes: number;
  setMinutes: (n: number) => void;
  day: ProgramDay;
  reason: string;
  onOther: () => void;
  onMessage: (text: string) => void;
}) {
  const cardio = day.type === "cardio";
  const activities = cardioActivities[day.type === "cardio" ? day.id : "recovery"] ?? [];
  const [activity, setActivity] = useState<string | null>(null);
  const note = activities.find((a) => a.name === activity)?.note;
  const log = () => {
    const ok = useWorkoutStore
      .getState()
      .logCardioSession(day.id, day.name, program.name, day.type, activity ?? undefined, undefined, cardio ? minutes : undefined);
    if (ok) changeWorkout();
    onMessage(ok ? `${day.name} logged. Your plan is updated.` : "You already logged something today.");
  };
  return (
    <>
      <Cover image={coverFor(day.id)} label={cardio ? "Conditioning" : "Recovery"} title={day.name}>
        <p className="targets">{reason}</p>
        <button className="btn glass" onClick={onOther}>
          <Icon name="swap" />
          Switch workout
        </button>
      </Cover>
      <section className="panel section">
        <h2 className="h2">{cardio ? "Log cardio" : "Optional movement"}</h2>
        {cardio && (
          <Segments
            label="Minutes"
            value={minutes}
            onChange={setMinutes}
            options={(day.id === "hd-intervals" ? [15, 20, 25, 30] : [20, 30, 45, 60]).map((m) => ({ value: m, label: `${m} min` }))}
          />
        )}
        <div className="chips wrap" role="group" aria-label="Activity">
          {activities.map((a) => (
            <button key={a.name} className="chip" aria-pressed={a.name === activity} onClick={() => setActivity(a.name === activity ? null : a.name)}>
              {a.name}
            </button>
          ))}
        </div>
        <p className="meta">{note ?? (cardio && day.description !== reason ? day.description : day.tips)}</p>
        <button className="btn" onClick={log}>
          {cardio ? `Log ${minutes} min` : "Log a rest day"}
        </button>
      </section>
    </>
  );
}

function OtherSheet({
  onChoose,
  onOpen,
  onClose,
  onMuscles,
}: {
  onMuscles: () => void;
  onChoose: (id: string) => void;
  onOpen: () => void;
  onClose: () => void;
}) {
  const coach = useCoach();
  const last = useWorkoutStore((s) =>
    s.history.find((w) => (w.dayType ?? "lift") === "lift" && w.exercises.some((e) => !e.skipped && getEffectiveExercise(e.id))),
  );
  return (
    <Sheet title="Switch workout" onClose={onClose}>
      <p className="-mt-2 text-ink-2">Pick anything. The rest of your week changes to fit.</p>
      <div className="rows">
        <button className="row" onClick={onMuscles}>
          <Icon name="lift" />
          <span className="grow font-semibold">Choose muscles</span>
          <Icon name="right" />
        </button>
        <button className="row" onClick={onOpen}>
          <span className="grow">
            <span className="font-semibold">Open workout</span>
            <span className="meta block">Start empty. The coach suggests what to add</span>
          </span>
        </button>
        {last && (
          <button
            className="row"
            onClick={() => {
              changeWorkout(undefined, last.id);
              onClose();
              window.scrollTo(0, 0);
            }}
          >
            <span className="grow">
              <span className="font-semibold">Repeat last workout</span>
              <span className="meta block">{getTitle(last)} · Updated weights and reps</span>
            </span>
            <Icon name="restore" size={18} />
          </button>
        )}
        {coach.rank().map(({ day, readiness, daysSince, recovering }) => (
          <button key={day.id} className="row" onClick={() => onChoose(day.id)}>
            <span className="grow">
              <span className="font-semibold">{day.focus}</span>
              <span className="meta block">
                {recovering.length && readiness < 0.85
                  ? `${formatList(recovering.slice(0, 2).map((id, i) => (i ? muscleLabel(id).toLowerCase() : muscleLabel(id))))} still recovering`
                  : daysSince === null
                    ? "No recent matching workout"
                    : `Last trained ${daysSince === 0 ? "today" : daysSince === 1 ? "yesterday" : `${daysSince} days ago`}`}
              </span>
            </span>
            <span className="w-16">
              <span className="bar block" role="img" aria-label={`${Math.round(readiness * 100)}% estimated readiness`}>
                <i style={{ width: `${readiness * 100}%`, background: readiness < 0.6 ? "var(--hot)" : readiness < 0.85 ? "var(--warm)" : "var(--ink)" }} />
              </span>
            </span>
          </button>
        ))}
        {program.days
          .filter((d) => d.type !== "lift")
          .map((d) => (
            <button key={d.id} className="row" onClick={() => onChoose(d.id)}>
              <span className="grow">
                <span className="font-semibold">{d.name}</span>
                {d.duration && <span className="meta block">{d.duration}</span>}
              </span>
            </button>
          ))}
      </div>
      <p className="meta">Readiness is an estimate based on recent sets. Take extra rest if you need it.</p>
    </Sheet>
  );
}

function NextDays({ days }: { days: PlannedDay[] }) {
  return (
    <section className="panel upcoming">
      <div className="panel-heading">
        <h2 className="h2">Up next</h2>
        <Link className="link plain" to="/plan" onPointerDown={() => prefetchRoute("/plan")}>
          View plan
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      <div className="rows">
        {days.map((d) => (
          <Link to="/plan" state={{ open: d.dateKey }} key={d.dateKey} className="row">
            <img alt="" width="56" height="48" src={`/training/${coverFor(d.day.id, d.session?.muscles)}.webp`} />
            <span className="grow">
              <span className="meta block">{planDayLabel(d.offset, d.dateKey)}</span>
              {d.title}
            </span>
            <span className="meta tnum">{d.session ? `${d.session.minutes} min` : d.day.duration}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Everything lives on this device only, so a quiet reminder once a month. */
function BackupHint() {
  const last = useSettingsStore((s) => s.lastBackupAt);
  const count = useWorkoutStore((s) => s.history.length);
  if (count < 10 || (last && daysSinceIsoDate(last) < 30)) return null;
  return (
    <p className="meta">
      Your {count} sessions are saved on this device only. {last ? `Your last backup is ${daysSinceIsoDate(last)} days old.` : "You have no backup yet."}{" "}
      <Link to="/setup" className="font-semibold text-ink underline underline-offset-4">
        Save a backup
      </Link>
    </p>
  );
}
