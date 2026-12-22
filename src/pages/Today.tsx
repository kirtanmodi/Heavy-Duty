import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BodyMap } from "../components/BodyMap";
import { Icon, Page, Segments, Sheet, Toast } from "../components/ui";
import { cardioActivities, programs } from "../data/programs";
import { useCoach } from "../hooks/useCoach";
import { formatList, muscleLabel, planDayLabel, type Coach, type MuscleId, type PlannedDay, type PlannedSession, type SessionMode } from "../lib/coach";
import { bodyLook, describeEntry, describeMuscle, describeWeek, stateNames } from "../lib/describe";
import { prefetchRoute } from "../lib/routePrefetch";
import { formatWeight, seedEntries, startSession } from "../lib/session";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";
import type { ProgramDay, WorkoutEntry } from "../types";
import { daysSinceIsoDate } from "../lib/dates";

const program = programs[0];

export function Today() {
  const coach = useCoach();
  const navigate = useNavigate();
  const requested = (useLocation().state as { choose?: string } | null)?.choose;
  const active = useWorkoutStore((s) => s.activeWorkout);
  const [mode, setMode] = useState<SessionMode>("full");
  const [choice, setChoice] = useState<string | null>(requested ?? null);
  const [picked, setPicked] = useState<MuscleId[]>([]);
  const [restored, setRestored] = useState<string[]>([]);
  const [showOther, setShowOther] = useState(false);
  const [conflict, setConflict] = useState<PlannedSession | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const today = coach.week()[0];
  const chosenDay = choice ? program.days.find((d) => d.id === choice) : undefined;
  const day: ProgramDay | null = picked.length ? null : chosenDay ?? (today.logged ? null : today.day);

  const session = useSession(coach, day, mode, picked, restored);

  const look = useMemo(() => bodyLook(coach.muscles, active ? [] : picked.length ? picked : session?.muscles), [coach, active, picked, session]);
  const pick = (id: MuscleId) => {
    if (active) return;
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  };
  // The days below follow your choice right away, before you start.
  const changed = !active && !today.logged && (picked.length > 0 || (day !== null && day.id !== today.day.id));
  const next = useMemo(() => (changed && (session ?? day) ? coach.weekWith((session ?? day)!) : coach.week()).slice(1, 4), [coach, changed, session, day]);
  const last = picked.length ? coach.muscle(picked[picked.length - 1]) : null;

  const begin = (plan: PlannedSession) => {
    if (active) return setConflict(plan);
    startSession(plan);
    navigate(`/workout/${plan.dayId}`);
  };
  const choose = (id: string | null) => {
    setChoice(id);
    setPicked([]);
    setRestored([]);
    setMode("full");
    setShowOther(false);
  };
  const canTrain = !today.logged && !active;

  return (
    <Page>
      <header className="-mb-5 flex items-center justify-between">
        <p className="font-semibold">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        <Link to="/setup" className="icon-btn -mr-2.5" aria-label="Setup" onPointerDown={() => prefetchRoute("/setup")}><Icon name="setup" /></Link>
      </header>

      <section aria-label="Your body today">
        <div className="mx-auto grid h-[min(35dvh,320px)] min-h-[220px] max-w-[340px] grid-cols-2 grid-rows-[minmax(0,1fr)] gap-3">
          {(["front", "back"] as const).map((view) => (
            <BodyMap key={view} view={view} look={look} onPick={canTrain ? pick : undefined} label={`Your body, ${view}`}
              describe={(id) => `${muscleLabel(id)}. ${describeMuscle(coach.muscle(id))}`} />
          ))}
        </div>
        <Legend look={look} focus={picked.length ? "Picked" : "Today"} />
      </section>

      {active ? <Resume /> : today.logged ? <Done entry={today.logged} onMessage={setMessage} /> : last && session ? (
        <section className="section">
          <div className="between">
            <h1 className="title">{session.title}</h1>
            <button className="link plain" onClick={() => setPicked([])}>Clear</button>
          </div>
          <p className="text-ink-2"><b className="font-semibold text-ink">{last.label}:</b> {describeMuscle(last)} {describeWeek(last)}</p>
          <SessionList session={session} />
          <div className="dock"><button className="btn w-full" onClick={() => begin(session)}>Start {session.title.toLowerCase()}, {session.minutes} min</button></div>
        </section>
      ) : session && day ? (
        <section className="section">
          <div>
            <h1 className="title">{session.title}</h1>
            <p className="mt-2 text-ink-2">{choice && choice !== today.day.id ? chosenReason(session, coach) : today.reason}</p>
          </div>
          <EasyHint text={mode === "easy" ? null : coach.easySignal()} onUse={() => setMode("easy")} />
          <Segments label="Session length" value={mode} onChange={setMode} options={(["full", "short", "easy"] as const).map((m) => ({
            value: m, label: { full: "Full", short: "Short", easy: "Easy" }[m], note: `${coach.build(day.id, m)!.minutes} min`,
          }))} />
          <SessionList session={session} onRestore={(id) => setRestored((list) => [...list, id])} />
          <div className="dock flex gap-2.5">
            <button className="btn grow" onPointerDown={() => prefetchRoute("/workout")} onClick={() => begin(session)}>Start {session.title}</button>
            <button className="btn quiet !px-4" aria-label="Do something else" onClick={() => setShowOther(true)}><Icon name="swap" /></button>
          </div>
        </section>
      ) : day ? (
        <CardioOrRest key={day.id} day={day} reason={chosenDay && chosenDay.id !== today.day.id ? day.description ?? "" : today.reason} onOther={() => setShowOther(true)} onMessage={setMessage} />
      ) : null}

      <NextDays days={next} />
      <BackupHint />

      {showOther && <OtherSheet onChoose={choose} onOpen={() => { setShowOther(false); begin({ dayId: "open", name: "Open workout", title: "Open workout", mode: "full", exercises: [], leftOut: [], minutes: 0, hardSets: 0, muscles: [] }); }} onClose={() => setShowOther(false)} />}
      {conflict && active && (
        <Sheet title={`${active.dayName} is still open`} onClose={() => setConflict(null)}>
          <p className="text-ink-2">You can only run one workout at a time.</p>
          <button className="btn" onClick={() => navigate(`/workout/${active.dayId}`)}>Go back to it</button>
          <button className="btn danger" onClick={() => { startSession(conflict); navigate(`/workout/${conflict.dayId}`); }}>Discard it and start {conflict.title}</button>
        </Sheet>
      )}
      {message && <Toast key={message} onClose={() => setMessage(null)}>{message}</Toast>}
    </Page>
  );
}

function useSession(coach: Coach, day: ProgramDay | null, mode: SessionMode, picked: MuscleId[], restored: string[]): PlannedSession | null {
  return useMemo(
    () => (picked.length ? coach.buildFor(picked) : day?.type === "lift" ? coach.build(day.id, mode, restored) : null),
    [coach, day, mode, picked, restored],
  );
}

function chosenReason(session: PlannedSession, coach: Coach) {
  const recovering = session.muscles.filter((id) => coach.muscle(id).heat > 0.08);
  if (!recovering.length) return "Good choice. These muscles are ready. The rest of your week moves around this.";
  return `${formatList(recovering.slice(0, 3).map((id, i) => (i ? muscleLabel(id).toLowerCase() : muscleLabel(id))))} still recovering. You can train, but expect fewer reps.`;
}

function Legend({ look, focus }: { look: Partial<Record<MuscleId, string>>; focus: string }) {
  const seen = new Set(Object.values(look));
  const items = [["today", focus], ["hot", stateNames.hot], ["warm", stateNames.warm], ["ready", stateNames.ready], ["cold", stateNames.cold]] as const;
  const shown = items.filter(([key]) => seen.has(key));
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
      {shown.length ? shown.map(([key, name]) => (
        <li key={key} className="meta flex items-center gap-1.5"><span className={`dot ${key}`} />{name}</li>
      )) : <li className="meta">Tap a muscle to train it</li>}
    </ul>
  );
}

function SessionList({ session, onRestore }: { session: PlannedSession; onRestore?: (id: string) => void }) {
  const entries = useMemo(() => seedEntries(session.exercises, session.mode), [session]);
  return (
    <div className="rows">
      {session.exercises.map((e, i) => {
        const first = entries[i].sets.find((s) => s.toFailure);
        return (
          <div key={e.id} className="row">
            <span className="grow">{e.name}{e.note && <span className="meta block">{e.note}</span>}</span>
            <span className="tnum shrink-0 text-ink-2">{e.sets} × {first?.weight ? `${formatWeight(first.weight)} kg` : `${first?.reps ?? 8} reps`}</span>
          </div>
        );
      })}
      {session.leftOut.map((x) => (
        <div key={x.id} className="row">
          <span className="grow text-ink-3"><s>{x.name}</s><span className="meta block">{x.reason}</span></span>
          {onRestore && <button className="link" onClick={() => onRestore(x.id)}>Add back</button>}
        </div>
      ))}
    </div>
  );
}

function EasyHint({ text, onUse }: { text: string | null; onUse: () => void }) {
  if (!text) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-panel px-4 py-2">
      <p className="grow text-[15px] text-ink-2">{text}</p>
      <button className="link" onClick={onUse}>Use easy</button>
    </div>
  );
}

function Resume() {
  const active = useWorkoutStore((s) => s.activeWorkout)!;
  const sets = active.exercises.filter((e) => !e.skipped).flatMap((e) => e.sets);
  const done = sets.filter((s) => s.completed !== false).length;
  return (
    <section className="section">
      <div>
        <h1 className="title">{program.days.find((d) => d.id === active.dayId)?.focus ?? active.dayName}</h1>
        <p className="mt-2 text-ink-2">In progress. {done} of {sets.length} sets logged.</p>
      </div>
      <div className="bar" role="img" aria-label={`${done} of ${sets.length} sets`}><i style={{ width: `${sets.length ? (done / sets.length) * 100 : 0}%`, background: "var(--good)" }} /></div>
      <Link className="btn" to={`/workout/${active.dayId}`}>Continue workout</Link>
    </section>
  );
}

function Done({ entry, onMessage }: { entry: WorkoutEntry; onMessage: (text: string) => void }) {
  const { setCardioMinutes, deleteHistoryEntry } = useWorkoutStore.getState();
  const type = entry.dayType ?? "lift";
  const name = type === "lift" ? program.days.find((d) => d.id === entry.dayId)?.focus ?? entry.day : entry.day;
  return (
    <section className="section">
      <div>
        <h1 className="title">{name} is done</h1>
        <p className="mt-2 text-ink-2">{describeEntry(entry)}. {type === "lift" ? "Eat enough protein and sleep well tonight." : "That counts."}</p>
      </div>
      {type === "lift" && !entry.cardioMinutes && (
        <WalkLogger onLog={(minutes) => { setCardioMinutes(entry.id, minutes); onMessage(`${minutes} min of walking added to today.`); }} />
      )}
      <div className="flex flex-wrap gap-x-6">
        <Link className="link" to="/history">See it in History</Link>
        {type !== "lift" && <button className="link plain" onClick={() => { deleteHistoryEntry(entry.id); onMessage("Removed. Today is open again."); }}>Undo</button>}
      </div>
    </section>
  );
}

export function WalkLogger({ onLog }: { onLog: (minutes: number) => void }) {
  return (
    <div className="panel flex flex-col gap-3">
      <p>Did you walk after lifting? 10-15 easy minutes help your heart and count towards 150 a week.</p>
      <div className="chips wrap">
        {[10, 15, 20, 30].map((m) => <button key={m} className="chip tnum" onClick={() => onLog(m)}>{m} min</button>)}
      </div>
    </div>
  );
}

function CardioOrRest({ day, reason, onOther, onMessage }: { day: ProgramDay; reason: string; onOther: () => void; onMessage: (text: string) => void }) {
  const cardio = day.type === "cardio";
  const activities = cardioActivities[day.type === "cardio" ? day.id : "recovery"] ?? [];
  const [minutes, setMinutes] = useState(day.id === "hd-intervals" ? 20 : 30);
  const [activity, setActivity] = useState<string | null>(null);
  const note = activities.find((a) => a.name === activity)?.note;
  const log = () => {
    const ok = useWorkoutStore.getState().logCardioSession(day.id, day.name, program.name, day.type, activity ?? undefined, undefined, cardio ? minutes : undefined);
    onMessage(ok ? `${day.name} logged. Your plan is updated.` : "You already logged something today.");
  };
  return (
    <section className="section">
      <div>
        <h1 className="title">{day.name}</h1>
        <p className="mt-2 text-ink-2">{reason}</p>
      </div>
      {cardio && <Segments label="Minutes" value={minutes} onChange={setMinutes} options={(day.id === "hd-intervals" ? [15, 20, 25, 30] : [20, 30, 45, 60]).map((m) => ({ value: m, label: `${m} min` }))} />}
      <div className="chips" role="group" aria-label="Activity">
        {activities.map((a) => <button key={a.name} className="chip" aria-pressed={a.name === activity} onClick={() => setActivity(a.name === activity ? null : a.name)}>{a.name}</button>)}
      </div>
      <p className="meta">{note ?? (cardio ? day.description : day.tips)}</p>
      <div className="dock flex gap-2.5">
        <button className="btn grow" onClick={log}>{cardio ? `Log ${minutes} min` : "Log a rest day"}</button>
        <button className="btn quiet !px-4" aria-label="Do something else" onClick={onOther}><Icon name="swap" /></button>
      </div>
    </section>
  );
}

function OtherSheet({ onChoose, onOpen, onClose }: { onChoose: (id: string) => void; onOpen: () => void; onClose: () => void }) {
  const coach = useCoach();
  return (
    <Sheet title="Do something else" onClose={onClose}>
      <p className="-mt-2 text-ink-2">Pick anything. The rest of your week changes to fit.</p>
      <div className="rows">
        {coach.rank().map(({ day, readiness, daysSince, recovering }) => (
          <button key={day.id} className="row" onClick={() => onChoose(day.id)}>
            <span className="grow">
              <span className="font-semibold">{day.focus}</span>
              <span className="meta block">{recovering.length && readiness < 0.85
                ? `${formatList(recovering.slice(0, 2).map((id, i) => (i ? muscleLabel(id).toLowerCase() : muscleLabel(id))))} still recovering`
                : daysSince === null ? "Ready. Not done yet" : `Ready. Last done ${daysSince === 0 ? "today" : daysSince === 1 ? "yesterday" : `${daysSince} days ago`}`}</span>
            </span>
            <span className="w-16"><span className="bar block" role="img" aria-label={`${Math.round(readiness * 100)}% recovered`}><i style={{ width: `${readiness * 100}%`, background: readiness < 0.6 ? "var(--hot)" : readiness < 0.85 ? "var(--warm)" : "var(--ink)" }} /></span></span>
          </button>
        ))}
        {program.days.filter((d) => d.type !== "lift").map((d) => (
          <button key={d.id} className="row" onClick={() => onChoose(d.id)}>
            <span className="grow"><span className="font-semibold">{d.name}</span>{d.duration && <span className="meta block">{d.duration}</span>}</span>
          </button>
        ))}
        <button className="row" onClick={onOpen}>
          <span className="grow"><span className="font-semibold">Open workout</span><span className="meta block">Start empty. The coach suggests what to add</span></span>
        </button>
      </div>
      <p className="meta">You can also tap muscles on the body to build a session for them.</p>
    </Sheet>
  );
}

function NextDays({ days }: { days: PlannedDay[] }) {
  return (
    <section className="section">
      <div className="between"><h2 className="h2">Next</h2><Link className="link" to="/plan" onPointerDown={() => prefetchRoute("/plan")}>Full plan<Icon name="right" size={18} /></Link></div>
      <div className="rows">
        {days.map((d) => (
          <div key={d.dateKey} className="row !min-h-[48px]">
            <span className="w-28 text-ink-3">{planDayLabel(d.offset, d.dateKey)}</span>
            <span className={d.type === "lift" ? "grow font-semibold" : "grow"}>{d.title}</span>
            {d.session && <span className="tnum text-ink-3">{d.session.minutes} min</span>}
          </div>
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
      <Link to="/setup" className="font-semibold text-ink underline underline-offset-4">Save a backup</Link>
    </p>
  );
}
