import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon, Page, Segments, Sheet, Toast } from "../components/ui";
import { cardioActivities, programs } from "../data/programs";
import { changeWorkout } from "../hooks/useTrainingPlan";
import { useTodayKey } from "../hooks/useCoach";
import { addDaysToDateKey, formatDateKey, formatDayDate, formatMonthYear, getIsoDateKey, parseDateKey } from "../lib/dates";
import { describeEntry } from "../lib/describe";
import { formatSet, resolveLogged } from "../lib/session";
import { getMinutes, getTitle, getVolume } from "../lib/stats";
import { useWorkoutStore } from "../store/workoutStore";
import type { DayType, WorkoutEntry } from "../types";

const program = programs[0];
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const typeOf = (w: WorkoutEntry): DayType => w.dayType ?? "lift";
const filters = [
  ["all", "All"],
  ...program.days.filter((d) => d.type === "lift").map((d) => [d.id, d.focus] as const),
  ["open", "Open"],
  ["other", "Cardio and rest"],
] as const;

export function History() {
  const history = useWorkoutStore((s) => s.history);
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [months, setMonths] = useState(3);
  const [open, setOpen] = useState<string | null>(null);
  const [empty, setEmpty] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, WorkoutEntry[]>(); // "2026-3" to its sessions
    for (const w of history) {
      if (filter === "other" ? typeOf(w) === "lift" : filter !== "all" && w.dayId !== filter) continue;
      if (q && ![getTitle(w), w.day, w.activityName, formatDayDate(w.date), ...w.exercises.map((e) => e.name)].some((text) => text?.toLowerCase().includes(q)))
        continue;
      const date = new Date(w.date);
      const month = `${date.getFullYear()}-${date.getMonth()}`;
      if (!map.has(month)) map.set(month, []);
      map.get(month)!.push(w);
    }
    return [...map];
  }, [history, filter, query]);
  const selected = open ? history.find((w) => w.id === open) : undefined;

  return (
    <Page className="dashboard history-page">
      <header className="page-heading">
        <h1 className="title">History</h1>
        <span className="meta">
          {history.length} {history.length === 1 ? "session" : "sessions"}
        </span>
      </header>
      <div className="split reverse">
        <Calendar onOpen={setOpen} onEmpty={setEmpty} />
        <div className="stack">
          <section className="section panel">
            <input
              type="search"
              className="field"
              placeholder="Search workouts or exercises"
              aria-label="Search history"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="chips" role="group" aria-label="Filter sessions">
              {filters.map(([id, label]) => (
                <button key={id} className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
          </section>
          {groups.slice(0, query ? undefined : months).map(([month, list], i) => (
            <section key={month} className={i ? "late panel" : "panel"}>
              <div className="between mb-1">
                <h2 className="h2">{formatMonthYear(list[0].date)}</h2>
                <span className="meta tnum">
                  {list.length} {list.length === 1 ? "session" : "sessions"}
                </span>
              </div>
              <div className="rows">
                {list.map((w) => (
                  <button key={w.id} className="row" onClick={() => setOpen(w.id)}>
                    <span className="tnum w-12 shrink-0 text-ink-3">
                      {weekdays[new Date(w.date).getDay()]}
                      <span className="num block text-[20px] leading-none text-ink">{new Date(w.date).getDate()}</span>
                    </span>
                    <span className="grow">
                      <span className={typeOf(w) === "lift" ? "font-semibold" : ""}>{getTitle(w)}</span>
                      <span className="meta block">{describeEntry(w)}</span>
                    </span>
                    <Icon name="right" size={18} />
                  </button>
                ))}
              </div>
            </section>
          ))}
          {!groups.length &&
            (history.length ? (
              <p className="text-ink-2">
                Nothing matches.{" "}
                <button
                  className="font-semibold text-ink underline underline-offset-4"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear the search
                </button>
              </p>
            ) : (
              <div className="empty panel">
                <Icon name="history" size={32} />
                <h2 className="h2">No sessions yet</h2>
                <p className="text-ink-2">Select a past date to log a workout, or start one today.</p>
                <Link to="/" className="btn">
                  Go to Today
                </Link>
              </div>
            ))}
          {!query && groups.length > months && (
            <button className="btn quiet" onClick={() => setMonths((n) => n + 6)}>
              Show older months
            </button>
          )}
        </div>
      </div>
      {selected && <SessionSheet key={selected.id} workout={selected} onClose={() => setOpen(null)} onMessage={setMessage} />}
      {empty && <LogSheet dateKey={empty} onClose={() => setEmpty(null)} onMessage={setMessage} />}
      {message && (
        <Toast key={message} onClose={() => setMessage(null)}>
          {message}
        </Toast>
      )}
    </Page>
  );
}

function Calendar({ onOpen, onEmpty }: { onOpen: (id: string) => void; onEmpty: (dateKey: string) => void }) {
  const history = useWorkoutStore((s) => s.history);
  const todayKey = useTodayKey();
  const [back, setBack] = useState(0);
  const byDate = useMemo(() => new Map(history.map((w) => [getIsoDateKey(w.date), w])), [history]);
  const today = parseDateKey(todayKey);
  const first = new Date(today.getFullYear(), today.getMonth() - back, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const startKey = formatDateKey(first);
  const month = formatMonthYear(first.toISOString());
  return (
    <section aria-label="Calendar" className="panel calendar">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="h2" aria-live="polite">
          {month}
        </h2>
        <div className="-mr-2.5 flex">
          <button className="icon-btn" aria-label="Month before" onClick={() => setBack((n) => n + 1)}>
            <Icon name="left" />
          </button>
          <button className="icon-btn" aria-label="Month after" disabled={!back} onClick={() => setBack((n) => n - 1)}>
            <Icon name="right" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="meta pb-1" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = addDaysToDateKey(startKey, i);
          const entry = byDate.get(key);
          const type = entry && typeOf(entry);
          const look =
            type === "lift"
              ? "bg-ink text-on-ink font-semibold"
              : type === "cardio"
                ? "bg-[var(--fill-2)]"
                : key > todayKey
                  ? "text-ink-3 opacity-50"
                  : "text-ink-2";
          return (
            <button
              key={key}
              style={i ? undefined : { gridColumnStart: lead + 1 }}
              disabled={!entry && key > todayKey}
              aria-label={`${formatDayDate(parseDateKey(key).toISOString())}. ${entry ? getTitle(entry) : key > todayKey ? "Not yet" : "Nothing logged"}`}
              className={`tnum relative flex h-11 items-center justify-center rounded-xl text-[15px] ${look} ${key === todayKey ? "outline-2 -outline-offset-2 outline-ink outline-solid" : ""}`}
              onClick={() => (entry ? onOpen(entry.id) : onEmpty(key))}
            >
              {i + 1}
              {type && type !== "lift" && type !== "cardio" && <span className="absolute bottom-1.5 h-[3px] w-3 rounded-full bg-[var(--ink-3)]" />}
            </button>
          );
        })}
      </div>
      <ul className="meta mt-3 flex gap-4" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="dot bg-ink" />
          Lift
        </li>
        <li className="flex items-center gap-1.5">
          <span className="dot" style={{ background: "var(--fill-2)" }} />
          Cardio
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-[3px] w-3 rounded-full bg-[var(--ink-3)]" />
          Rest
        </li>
      </ul>
      <p className="meta mt-4">Tap an empty date to add a session.</p>
    </section>
  );
}

function SessionSheet({ workout, onClose, onMessage }: { workout: WorkoutEntry; onClose: () => void; onMessage: (text: string) => void }) {
  const { updateWorkoutDate, deleteHistoryEntry } = useWorkoutStore.getState();
  const [step, setStep] = useState<"view" | "move" | "delete">("view");
  const [date, setDate] = useState(getIsoDateKey(workout.date));
  const [error, setError] = useState<string | null>(null);
  const todayKey = useTodayKey();
  const navigate = useNavigate();
  const canRepeat = useWorkoutStore((s) => !s.activeWorkout && !s.history.some((w) => getIsoDateKey(w.date) === todayKey));
  const volume = getVolume(workout);
  const minutes = getMinutes(workout);
  const facts = [describeEntry(workout), minutes && `${minutes} min`, volume > 0 && `${Math.round(volume).toLocaleString("en-US")} kg lifted`]
    .filter(Boolean)
    .join(", ");

  if (step === "delete") {
    return (
      <Sheet title="Delete this session?" onClose={onClose}>
        <p className="text-ink-2">
          {getTitle(workout)}, {formatDayDate(workout.date)}. You cannot undo this.
        </p>
        <button
          className="btn danger"
          onClick={() => {
            deleteHistoryEntry(workout.id);
            onClose();
            onMessage("Session deleted. Your plan is updated.");
          }}
        >
          Delete session
        </button>
        <button className="btn quiet" onClick={() => setStep("view")}>
          Keep it
        </button>
      </Sheet>
    );
  }
  if (step === "move") {
    return (
      <Sheet title="Move to another day" onClose={onClose}>
        <label className="flex flex-col gap-1.5">
          <span className="meta">New date</span>
          <input
            type="date"
            className="field"
            value={date}
            max={todayKey}
            onChange={(e) => {
              setDate(e.target.value);
              setError(null);
            }}
          />
        </label>
        {error && (
          <p className="text-hot" role="alert">
            {error}
          </p>
        )}
        <button
          className="btn"
          disabled={!date || date === getIsoDateKey(workout.date) || date > todayKey}
          onClick={() => {
            if (!updateWorkoutDate(workout.id, date)) return setError("That day already has a session. Pick another day.");
            onClose();
            onMessage(`Moved to ${formatDayDate(parseDateKey(date).toISOString())}.`);
          }}
        >
          Move session
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet title={getTitle(workout)} onClose={onClose}>
      <p className="-mt-2 text-ink-2">
        {formatDayDate(workout.date)}. {facts}.
      </p>
      {workout.exercises.length > 0 && (
        <div className="rows">
          {workout.exercises.map((e, i) => (
            <Link key={e.id + i} to={`/progress?exercise=${e.id}`} className="row">
              <span className="grow">
                {resolveLogged(e.id)?.name ?? e.name}
                <span className="meta tnum block">{e.skipped ? "Skipped" : e.sets.map(formatSet).join(", ")}</span>
              </span>
              {!e.skipped && <Icon name="progress" size={18} />}
            </Link>
          ))}
        </div>
      )}
      {canRepeat && typeOf(workout) === "lift" && (
        <button
          className="btn"
          onClick={() => {
            changeWorkout(undefined, workout.id);
            navigate("/");
          }}
        >
          <Icon name="restore" />
          Repeat with new targets
        </button>
      )}
      <div className="flex gap-2.5">
        {typeOf(workout) === "lift" && (
          <Link className="btn quiet small grow" to={`/history/${workout.id}/edit`}>
            Edit
          </Link>
        )}
        <button className="btn quiet small grow" onClick={() => setStep("move")}>
          Move
        </button>
        <button className="btn danger small grow" onClick={() => setStep("delete")}>
          Delete
        </button>
      </div>
    </Sheet>
  );
}

/** For a past day with nothing logged */
function LogSheet({ dateKey, onClose, onMessage }: { dateKey: string; onClose: () => void; onMessage: (text: string) => void }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<"lift" | "cardio" | "rest">("lift");
  const [minutes, setMinutes] = useState(30);
  const [activity, setActivity] = useState<string | null>(null);
  const day = formatDayDate(parseDateKey(dateKey).toISOString());
  const activities = kind === "cardio" ? [...cardioActivities["hd-zone2"], ...cardioActivities["hd-intervals"]] : cardioActivities.recovery;
  const names = [...new Set(activities.map((a) => a.name))];
  const log = () => {
    const [dayId, name, type] =
      kind === "cardio"
        ? (["manual-cardio", "Cardio", "cardio"] as const)
        : activity
          ? (["manual-recovery", "Recovery", "recovery"] as const)
          : (["manual-rest", "Rest day", "rest"] as const);
    const ok = useWorkoutStore
      .getState()
      .logCardioSession(dayId, name, program.name, type, activity ?? undefined, dateKey, kind === "cardio" ? minutes : undefined);
    onClose();
    onMessage(ok ? `${name} logged for ${day}.` : "That day already has a session.");
  };
  return (
    <Sheet title={`Log ${day}`} onClose={onClose}>
      <Segments
        label="Type"
        value={kind}
        onChange={(value) => {
          setKind(value);
          setActivity(null);
        }}
        options={[
          { value: "lift", label: "Lift" },
          { value: "cardio", label: "Cardio" },
          { value: "rest", label: "Rest" },
        ]}
      />
      {kind === "lift" ? (
        <div className="rows">
          {program.days
            .filter((d) => d.type === "lift")
            .map((d) => (
              <button key={d.id} className="row" onClick={() => navigate("/history/new/edit", { state: { dateKey, dayId: d.id } })}>
                <span className="grow">{d.focus}</span>
                <Icon name="right" size={18} />
              </button>
            ))}
          <button className="row" onClick={() => navigate("/history/new/edit", { state: { dateKey, dayId: "open" } })}>
            <span className="grow">Open workout</span>
            <Icon name="right" size={18} />
          </button>
        </div>
      ) : (
        <>
          {kind === "cardio" && (
            <Segments label="Minutes" value={minutes} onChange={setMinutes} options={[20, 30, 45, 60].map((m) => ({ value: m, label: `${m} min` }))} />
          )}
          <div className="chips wrap" role="group" aria-label="Activity">
            {names.map((name) => (
              <button key={name} className="chip" aria-pressed={activity === name} onClick={() => setActivity(activity === name ? null : name)}>
                {name}
              </button>
            ))}
          </div>
          <button className="btn" onClick={log}>
            {kind === "cardio" ? `Log ${minutes} min of cardio` : activity ? "Log easy movement" : "Log a rest day"}
          </button>
        </>
      )}
    </Sheet>
  );
}
