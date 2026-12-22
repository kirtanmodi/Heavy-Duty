import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BodyMap } from "../components/BodyMap";
import { ExercisePicker } from "../components/ExercisePicker";
import { Stepper } from "../components/Stepper";
import { Icon, Page, Sheet, Toast } from "../components/ui";
import { getAutoReplacement, getEffectiveExercise, getSetRestSeconds, goesStraightTo } from "../data/exercises";
import { programs } from "../data/programs";
import { getCoach, useCoach, useTodayKey } from "../hooks/useCoach";
import { useCountdown, useTimer } from "../hooks/useTimer";
import { useElapsedTimer } from "../hooks/useElapsedTimer";
import { mainMuscle, stimulusOf, type MuscleId } from "../lib/coach";
import { curateWorkoutForFocus, isExerciseAvailable } from "../lib/curatedWorkout";
import { getIsoDateKey } from "../lib/dates";
import { describeExercise, equipmentLabels, equipmentOptions } from "../lib/labels";
import { backOffSetsByOneStep, DEFAULT_TEMPO, getEffortCue, getNextSetAdvice } from "../lib/overload";
import { getRecord } from "../lib/records";
import { prefetchRoute } from "../lib/routePrefetch";
import { formatSet, getSuggestion, isBodyweightOnly, keepRanges, seedEntry, startSession } from "../lib/session";
import { useExerciseStore } from "../store/exerciseStore";
import { useSettingsStore } from "../store/settingsStore";
import { getLastSets, useWorkoutStore, type ActiveWorkoutState } from "../store/workoutStore";
import type { Exercise, ExerciseEntry, LiftFocus, SetEntry } from "../types";

const program = programs[0];
const backView: MuscleId[] = ["back", "traps", "rear-delts", "triceps", "lower-back", "glutes", "hamstrings", "calves"];

export function Workout() {
  const { dayId = "" } = useParams();
  const navigate = useNavigate();
  const active = useWorkoutStore((s) => s.activeWorkout);
  const history = useWorkoutStore((s) => s.history);
  const todayKey = useTodayKey();
  const [leaving, setLeaving] = useState(false);
  const loggedToday = history.some((w) => getIsoDateKey(w.date) === todayKey);

  // Opened from a shortcut or a link without starting on Today first
  useEffect(() => {
    if (active || leaving || loggedToday) return;
    if (dayId === "open") {
      useWorkoutStore.getState().startWorkout("open", "Open workout", "Freeform", []);
      return;
    }
    const plan = getCoach().build(dayId);
    if (plan) startSession(plan);
    else navigate("/", { replace: true });
  }, [active, leaving, loggedToday, dayId, navigate]);

  const leave = useCallback((to: string) => {
    setLeaving(true);
    navigate(to, { replace: true });
  }, [navigate]);

  if (leaving) return <div className="min-h-dvh" />;
  if (active && active.dayId !== dayId) {
    return (
      <Page bare>
        <h1 className="title">{active.dayName} is still open</h1>
        <p className="text-ink-2">You can only run one workout at a time.</p>
        <div className="flex flex-col gap-3">
          <Link className="btn" to={`/workout/${active.dayId}`} replace>Go back to it</Link>
          <button className="btn danger" onClick={() => useWorkoutStore.getState().cancelWorkout()}>Discard it and start this one</button>
        </div>
      </Page>
    );
  }
  if (!active) {
    return loggedToday ? (
      <Page bare>
        <h1 className="title">You already logged today</h1>
        <p className="text-ink-2">The app keeps one session a day. To train again, open History and move or change the session you logged.</p>
        <Link className="btn" to="/">Back to Today</Link>
        <Link className="link" to="/history">Open History</Link>
      </Page>
    ) : null;
  }
  return <Logger key={active.startedAt} active={active} onLeave={leave} />;
}

type Overlay = { kind: "list" | "menu" | "info" | "finish" | "leave" | "add" | "swap" } | null;
interface Message { id: number; text: string; undo?: () => void }

function Logger({ active, onLeave }: { active: ActiveWorkoutState; onLeave: (to: string) => void }) {
  const history = useWorkoutStore((s) => s.history);
  const store = useWorkoutStore.getState();
  const { autoStartTimer, restTimerSound, keepAwake } = useSettingsStore();
  useExerciseStore((s) => s.equipmentOverride); // names and equipment below read this store
  const weightMode = useExerciseStore((s) => s.weightMode);
  const entries = active.exercises;

  const [at, setAt] = useState(() => Math.max(0, entries.findIndex((e) => !e.skipped && e.sets.some((s) => s.completed === false))));
  const [picked, setPicked] = useState<number | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(() => (entries.length ? null : { kind: "add" }));
  const [message, setMessage] = useState<Message | null>(null);
  const edited = useRef(new Set<string>());
  const main = useRef<HTMLDivElement>(null);
  const say = (text: string, undo?: () => void) => setMessage({ id: Date.now(), text, undo });

  const timer = useTimer(() => {
    if (restTimerSound) beep();
    navigator.vibrate?.([200, 100, 200]);
  });
  useWakeLock(keepAwake);

  const index = Math.min(at, Math.max(0, entries.length - 1));
  const entry = entries[index] as ExerciseEntry | undefined;
  const exercise = entry && getEffectiveExercise(entry.id);
  const isOpenSet = (s: SetEntry) => s.completed === false;
  const nextSet = entry?.sets.findIndex(isOpenSet) ?? -1;
  const setIndex = picked !== null && entry && picked < entry.sets.length ? picked : nextSet;
  const current = entry?.sets[setIndex];
  const bodyweight = !!exercise && isBodyweightOnly(exercise, history, weightMode[exercise.id]);
  const nextIndex = findNext(entries, index);
  const live = entries.filter((e) => !e.skipped);
  const total = live.reduce((n, e) => n + e.sets.length, 0);
  const done = live.reduce((n, e) => n + e.sets.filter((s) => !isOpenSet(s)).length, 0);

  const go = (i: number) => {
    setAt(i);
    setPicked(null);
    setOverlay(null);
    main.current?.scrollTo(0, 0);
  };
  const change = (fn: (entry: ExerciseEntry) => ExerciseEntry, i = index) => {
    const latest = useWorkoutStore.getState().activeWorkout?.exercises[i];
    if (latest) store.updateExercise(i, fn(latest));
  };
  const setValue = (field: "weight" | "reps", value: number) => {
    if (!entry) return;
    edited.current.add(`${entry.id}:${setIndex}`);
    change((e) => ({ ...e, sets: e.sets.map((s, i) => (i === setIndex ? { ...s, [field]: value } : s)) }));
  };

  const logSet = () => {
    if (!entry || !current) return;
    if (current.reps <= 0) return say("Enter your reps first.");
    const before = entry.sets;
    const finished = { ...current, completed: true };
    const advice = exercise && current.toFailure ? getNextSetAdvice(exercise, current, active.mode === "easy") : null;
    const sets = before.map((s, i) => {
      if (i === setIndex) return finished;
      const follows = advice && i > setIndex && s.toFailure && isOpenSet(s) && !edited.current.has(`${entry.id}:${i}`);
      return follows ? { ...s, weight: advice.weight, reps: advice.reps } : s;
    });
    change((e) => ({ ...e, sets }));
    setPicked(null);
    navigator.vibrate?.(12);

    const earlier = { ...entry, sets: before.filter((s, i) => i !== setIndex && !isOpenSet(s)) };
    const record = current.toFailure ? getRecord(entry.id, current, [{ exercises: [earlier] } as (typeof history)[number], ...history]) : null;
    const hasMore = sets.some(isOpenSet);
    const nextEntry = nextIndex >= 0 ? entries[nextIndex] : undefined;
    const next = nextEntry && getEffectiveExercise(nextEntry.id);
    const straight = !hasMore && !!exercise && goesStraightTo(exercise, next);
    if (advice?.note && sets.some((s, i) => i > setIndex && isOpenSet(s))) {
      say(advice.note, () => change((e) => ({ ...e, sets: e.sets.map((s, i) => (isOpenSet(s) && before[i] ? { ...s, weight: before[i].weight, reps: before[i].reps } : s)) })));
    } else if (record) say(record);
    else if (straight && next) say(`No rest here. Go straight to ${next.name}.`);

    if (!autoStartTimer || !exercise || straight || (!hasMore && nextIndex < 0)) timer.stop();
    else timer.start(current.toFailure ? getSetRestSeconds(exercise) : 45);
  };

  const insertExercise = (added: Exercise) => {
    const newEntry = seedEntry(added.id, { warmUp: !entries.some((e) => !e.skipped && getEffectiveExercise(e.id)?.primaryMuscles.some((m) => added.primaryMuscles.includes(m))), mode: active.mode });
    const position = entries.length ? (done === total ? entries.length : index + 1) : 0;
    store.insertExerciseAtIndex(newEntry, position);
    go(position);
    if (entries.length) say(`${added.name} added.`);
  };
  const replaceWith = (added: Exercise) => {
    if (!entry) return;
    const old = entry;
    change(() => seedEntry(added.id, { sets: Math.max(1, old.sets.filter((s) => s.toFailure).length), warmUp: old.sets.some((s) => !s.toFailure), mode: active.mode }));
    go(index);
    say(`${old.name} is now ${added.name}.`, () => change(() => old));
  };
  const finish = (scope: "checked" | "all") => {
    if (!store.finishWorkout(scope)) return say(done || scope === "all" ? "Today already has a session. Move it in History first." : "Log at least one set first.");
    onLeave("/workout-summary");
  };
  const tryFinish = () => (done === 0 ? setOverlay({ kind: "leave" }) : done < total ? setOverlay({ kind: "finish" }) : finish("checked"));
  const ids = entries.map((e) => e.id);

  return (
    <div className="logger">
      <header className="flex items-center justify-between px-2.5">
        <button className="icon-btn" aria-label="Leave workout" onClick={() => setOverlay({ kind: "leave" })}><Icon name="close" /></button>
        <p className="tnum text-ink-2"><Elapsed since={active.startedAt} /> <span className="text-ink-3">· {done} of {total} sets</span></p>
        <button className="link px-2.5" onClick={tryFinish} onPointerDown={() => prefetchRoute("/workout-summary")}>Finish</button>
      </header>
      {entries.length > 0 && (
        <button className="rail" aria-label={`Exercise ${index + 1} of ${entries.length}. Show all exercises`} onClick={() => setOverlay({ kind: "list" })}>
          {entries.map((e, i) => (
            <i key={e.id + i} className={`${i === index ? "here" : ""} ${e.skipped ? "skipped" : ""}`} style={{ flexGrow: Math.max(1, e.sets.length) }}>
              {e.sets.map((s, j) => <b key={j} className={!isOpenSet(s) && !e.skipped ? "done" : ""} />)}
            </i>
          ))}
        </button>
      )}

      <div className="logger-content relative flex min-h-0 flex-1 flex-col">
      <div className="logger-main" ref={main}>
        {entry ? (
          <>
            <div className="logger-tools">
              <button className="link" onClick={() => setOverlay({ kind: "list" })}><Icon name="list" size={18} />Exercise {index + 1} of {entries.length}<Icon name="chevron" size={15} /></button>
              <button className="link plain" onClick={() => setOverlay({ kind: "add" })}><Icon name="plus" size={16} />Add exercise</button>
            </div>
            <ExerciseHead easy={active.mode === "easy"} key={entry.id} entry={entry} exercise={exercise} onInfo={() => setOverlay({ kind: "info" })} onMenu={() => setOverlay({ kind: "menu" })} />
            {!entry.skipped && <SetList easy={active.mode === "easy"} entry={entry} exercise={exercise} selected={setIndex} onSelect={(i) => setPicked(i === nextSet ? null : i)} />}
            {!entry.skipped && (
              <div className="-mt-2 flex gap-6">
                <button className="link plain" onClick={() => {
                  const last = entry.sets[entry.sets.length - 1];
                  change((e) => ({ ...e, sets: [...e.sets, { completed: false, weight: last?.weight ?? 0, reps: last?.reps ?? 8, toFailure: true, tempo: DEFAULT_TEMPO }] }));
                }}><Icon name="plus" size={18} />Add a set</button>
                {current && isOpenSet(current) && entry.sets.length > 1 && (
                  <button className="link plain" onClick={() => {
                    const old = entry;
                    change((e) => ({ ...e, sets: e.sets.filter((_, i) => i !== setIndex) }));
                    setPicked(null);
                    say("Set removed.", () => change(() => old));
                  }}>Remove this set</button>
                )}
              </div>
            )}
            {done === total && total > 0 && <Suggestions ids={ids} onPick={insertExercise} />}
          </>
        ) : (
          <>
            <h1 className="title">{active.dayName}</h1>
            <Suggestions ids={ids} onPick={insertExercise} />
          </>
        )}
      </div>

      {message && <Toast key={message.id} onClose={() => setMessage(null)} action={message.undo && { label: "Undo", run: message.undo }}>{message.text}</Toast>}
      </div>

      <div className="logger-dock">
        {current && <div className="desktop-set"><span className="eyebrow">{!isOpenSet(current) ? "Edit set" : current.toFailure && entry ? `Set ${workNumber(entry, setIndex)}` : "Warm-up"}</span><span className="meta">{active.dayName}</span></div>}
        {timer.running && <RestBar {...timer.running} onAdd={(s) => timer.start(s)} onStop={timer.stop} />}
        {!entry ? <button className="btn" onClick={() => setOverlay({ kind: "add" })}>Add an exercise</button>
          : entry.skipped ? (
            <>
              <p className="text-ink-2">You skipped {entry.name} today. It comes back next time.</p>
              <button className="btn quiet" onClick={() => store.unskipExercise(index)}>Do it after all</button>
              <NextButton entries={entries} next={nextIndex} onGo={go} onFinish={tryFinish} />
            </>
          ) : current ? (
            <>
              {!bodyweight && <Stepper key={`w${index}-${setIndex}`} label="weight" unit="kg" value={current.weight} step={exercise?.weightIncrement ?? 2.5} onChange={(v) => setValue("weight", v)} />}
              <Stepper key={`r${index}-${setIndex}`} label="reps" unit="reps" value={current.reps} step={1} onChange={(v) => setValue("reps", v)} />
              {isOpenSet(current)
                ? <button className="btn" onClick={logSet}><Icon name="check" />{current.toFailure ? `Log set ${workNumber(entry, setIndex)}` : "Log warm-up"}</button>
                : (
                  <div className="flex gap-2.5">
                    <button className="btn quiet" onClick={() => { change((e) => ({ ...e, sets: e.sets.map((s, i) => (i === setIndex ? { ...s, completed: false } : s)) })); setPicked(setIndex); }}>Not done</button>
                    <button className="btn grow" onClick={() => setPicked(null)}>Keep changes</button>
                  </div>
                )}
            </>
          ) : (
            <NextButton entries={entries} next={nextIndex} onGo={go} onFinish={tryFinish} />
          )}
      </div>

      {overlay?.kind === "add" && <ExercisePicker title="Add an exercise" exclude={ids} onPick={insertExercise} onClose={() => setOverlay(null)} />}
      {overlay?.kind === "swap" && exercise && <ExercisePicker title={`Swap ${exercise.name}`} exclude={ids} similarTo={exercise} onPick={replaceWith} onClose={() => setOverlay(null)} />}
      {overlay?.kind === "info" && exercise && entry && <InfoSheet exercise={exercise} onClose={() => setOverlay(null)} />}
      {overlay?.kind === "menu" && entry && (
        <MenuSheet
          entry={entry} exercise={exercise} bodyweight={bodyweight} onClose={() => setOverlay(null)}
          onSwap={() => setOverlay({ kind: "swap" })}
          onQuickSwap={() => {
            const { gymEquipment } = useSettingsStore.getState();
            const other = getAutoReplacement(entry.id, ids, (id) => isExerciseAvailable(id, gymEquipment));
            if (other) replaceWith(other);
            else { setOverlay(null); say("No other exercise for this muscle."); }
          }}
          onSkip={() => { store.skipExercise(index); setOverlay(null); if (nextIndex >= 0) go(nextIndex); say(`${entry.name} skipped for today.`, () => store.unskipExercise(index)); }}
          onLighter={() => {
            const old = entry;
            if (exercise) change((e) => ({ ...e, sets: e.sets.map((s) => (isOpenSet(s) ? backOffSetsByOneStep([s], exercise)[0] : s)) }));
            setOverlay(null);
            say("One step lighter for the sets left.", () => change(() => old));
          }}
          onRemove={() => { const old = entry; store.removeExerciseFromWorkout(index); go(Math.max(0, index - 1)); say(`${old.name} removed.`, () => { store.insertExerciseAtIndex(old, index); setAt(index); }); }}
          onBodyweight={(only) => {
            useExerciseStore.getState().setWeightMode(entry.id, only ? "bodyweight" : "weighted");
            if (only) change((e) => ({ ...e, sets: e.sets.map((s) => (isOpenSet(s) ? { ...s, weight: 0 } : s)) }));
          }}
        />
      )}
      {overlay?.kind === "list" && (
        <ListSheet active={active} index={index} canShuffle={done === 0} onGo={go} onAdd={() => setOverlay({ kind: "add" })} onClose={() => setOverlay(null)}
          onMove={(from, to) => {
            const list = [...entries];
            list.splice(to, 0, ...list.splice(from, 1));
            store.reorderExercises(list);
            setPicked(null);
            if (index === from) setAt(to);
            else if (index === to) setAt(from);
          }}
          onLighter={() => {
            const old = entries;
            store.replaceActiveWorkoutExercises(entries.map((e) => {
              const def = getEffectiveExercise(e.id);
              return def ? { ...e, sets: e.sets.map((s) => (isOpenSet(s) ? backOffSetsByOneStep([s], def)[0] : s)) } : e;
            }));
            setOverlay(null);
            say("Every set left is one step lighter.", () => store.replaceActiveWorkoutExercises(old));
          }}
          onShuffle={(list) => { const old = entries; store.replaceActiveWorkoutExercises(list); go(0); say("New exercises for the same muscles.", () => { store.replaceActiveWorkoutExercises(old); setAt(0); }); }}
        />
      )}
      {overlay?.kind === "finish" && (
        <Sheet title={`${total - done} ${total - done === 1 ? "set is" : "sets are"} not logged`} onClose={() => setOverlay(null)}>
          <button className="btn" onClick={() => finish("checked")}>Save the {done} I logged</button>
          <button className="btn quiet" onClick={() => finish("all")}>I did them all, save everything</button>
          <button className="btn quiet" onClick={() => setOverlay(null)}>Keep training</button>
        </Sheet>
      )}
      {overlay?.kind === "leave" && <LeaveSheet done={done} onClose={() => setOverlay(null)} onHome={() => onLeave("/")} onDiscard={() => { onLeave("/"); store.cancelWorkout(); }} />}
    </div>
  );
}

/** Next exercise with sets left, after this one first, then from the top. */
function findNext(entries: ExerciseEntry[], from: number): number {
  for (let step = 1; step < entries.length; step++) {
    const i = (from + step) % entries.length;
    if (!entries[i].skipped && entries[i].sets.some((s) => s.completed === false)) return i;
  }
  return -1;
}

const workNumber = (entry: ExerciseEntry, index: number) => entry.sets.slice(0, index + 1).filter((s) => s.toFailure).length;

function Elapsed({ since }: { since: string }) {
  return <>{useElapsedTimer(since).formatted}</>;
}

function ExerciseHead({ easy, entry, exercise, onInfo, onMenu }: { easy: boolean; entry: ExerciseEntry; exercise?: Exercise; onInfo: () => void; onMenu: () => void }) {
  const history = useWorkoutStore((s) => s.history);
  const message = useMemo(() => (exercise ? getSuggestion(exercise, history).message : ""), [exercise, history]);
  const look = useMemo(() => {
    const map: Partial<Record<MuscleId, string>> = {};
    if (exercise) for (const [id, share] of Object.entries(stimulusOf(exercise))) map[id as MuscleId] = share === 1 ? "today" : "help";
    return map;
  }, [exercise]);
  return (
    <div className="exercise-head flex items-start gap-4">
      <div className="grow">
        <div className="flex items-start gap-1">
          <h1 className="title !text-[27px]">{exercise?.name ?? entry.name}</h1>
          <button className="icon-btn -mt-1.5" aria-label="Exercise options" onClick={onMenu}><Icon name="more" /></button>
        </div>
        {exercise && <p className="meta mt-1">{describeExercise(exercise)}</p>}
        {!entry.skipped && message && <p className="mt-2.5 text-[14px] text-ink-2">{easy ? "Easy session. Use a comfortable load and leave several clean reps in reserve." : keepRanges(message)}</p>}
      </div>
      {exercise && (
        <button className="h-[118px] w-[54px] flex-none" aria-label="How to do it" onClick={onInfo}>
          <BodyMap view={backView.includes(mainMuscle(exercise)) ? "back" : "front"} look={look} />
        </button>
      )}
    </div>
  );
}

function SetList({ easy, entry, exercise, selected, onSelect }: { easy: boolean; entry: ExerciseEntry; exercise?: Exercise; selected: number; onSelect: (index: number) => void }) {
  const history = useWorkoutStore((s) => s.history);
  const last = getLastSets(entry.id, history) ?? [];
  const lastWork = last.filter((s) => s.toFailure);
  const work = entry.sets.filter((s) => s.toFailure).length;
  return (
    <div className="set-list">
      {entry.sets.map((set, i) => {
        const open = set.completed === false;
        const n = workNumber(entry, i);
        const before = set.toFailure ? lastWork[n - 1] : last.find((s) => !s.toFailure);
        return (
          <button key={i} className="set-row" aria-current={i === selected} onClick={() => onSelect(i)}>
            <span className={open ? "num text-ink-3" : "num text-good"} aria-label={set.toFailure ? `Set ${n}` : "Warm-up"}>{set.toFailure ? n : "W"}</span>
            <span className="py-2">
              <span className={`tnum ${i === selected ? "font-semibold" : open ? "text-ink-2" : ""}`}>{formatSet(set)}</span>
              {i === selected && open && exercise && <span className="meta block">{set.toFailure ? easy ? "Keep several reps in reserve" : getEffortCue(exercise, n === work) : "Easy. Just get the muscle ready"}</span>}
            </span>
            {open ? before && <span className="meta tnum">Last {formatSet(before)}</span> : <span className="text-good"><Icon name="check" /></span>}
          </button>
        );
      })}
    </div>
  );
}

function RestBar({ endsAt, seconds, onAdd, onStop }: { endsAt: number; seconds: number; onAdd: (seconds: number) => void; onStop: () => void }) {
  const left = useCountdown(endsAt);
  return (
    <>
      <div className="rest-line" style={{ borderRadius: "24px 24px 0 0" }}><i key={endsAt} style={{ animation: `drain ${seconds}s linear forwards` }} /></div>
      <div className="rest -my-1.5">
        <p className="grow" role="timer">Rest <span className="num tnum text-[22px]">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span></p>
        <button className="link px-3" onClick={() => onAdd(left + 30)}>+30 s</button>
        <button className="link px-3 !pr-0" onClick={onStop}>Skip</button>
      </div>
    </>
  );
}

function NextButton({ entries, next, onGo, onFinish }: { entries: ExerciseEntry[]; next: number; onGo: (index: number) => void; onFinish: () => void }) {
  return next >= 0
    ? <button className="btn" onClick={() => onGo(next)}>Next: {entries[next].name}<Icon name="right" size={20} /></button>
    : <button className="btn" onClick={onFinish}>Finish workout</button>;
}

function Suggestions({ ids, onPick }: { ids: string[]; onPick: (exercise: Exercise) => void }) {
  const coach = useCoach();
  const entries = useWorkoutStore((s) => s.activeWorkout?.exercises);
  const list = useMemo(() => coach.suggest(ids, 3, entries), [coach, ids, entries]);
  if (!list.length) return null;
  return (
    <section>
      <h2 className="h2">{ids.length ? "Want to do more?" : "Good to train now"}</h2>
      <div className="rows">
        {list.map(({ exercise, reason }) => (
          <button key={exercise.id} className="row" onClick={() => onPick(exercise)}>
            <span className="grow">{exercise.name}<span className="meta block">{reason}</span></span><Icon name="plus" />
          </button>
        ))}
      </div>
    </section>
  );
}

function InfoSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {exercise.mentzerTips && <p className="text-ink-2">{exercise.mentzerTips}</p>}
      <p className="text-ink-2">Rest {getSetRestSeconds(exercise)} seconds between sets. {getEffortCue(exercise, true)}.</p>
      <Link className="link" to={`/progress?exercise=${exercise.id}`}>See your progress on this<Icon name="right" size={18} /></Link>
    </Sheet>
  );
}

interface MenuProps {
  entry: ExerciseEntry; exercise?: Exercise; bodyweight: boolean; onClose: () => void; onSwap: () => void; onQuickSwap: () => void;
  onSkip: () => void; onLighter: () => void; onRemove: () => void; onBodyweight: (only: boolean) => void;
}

function MenuSheet({ entry, exercise, bodyweight, onClose, onSwap, onQuickSwap, onSkip, onLighter, onRemove, onBodyweight }: MenuProps) {
  const setEquipment = useExerciseStore((s) => s.setEquipmentOverride);
  return (
    <Sheet title={entry.name} onClose={onClose}>
      <div className="rows">
        <button className="row" onClick={onSwap} disabled={!exercise}><Icon name="swap" /><span className="grow">Swap for another exercise</span></button>
        <button className="row" onClick={onQuickSwap} disabled={!exercise}><Icon name="shuffle" /><span className="grow">Pick a similar one for me</span></button>
        {!bodyweight && <button className="row" onClick={onLighter} disabled={!exercise}><Icon name="lighter" /><span className="grow">Go one step lighter</span></button>}
        {!entry.skipped && <button className="row" onClick={onSkip}><Icon name="skip" /><span className="grow">Skip it today</span></button>}
        <button className="row text-hot" onClick={onRemove}><Icon name="trash" /><span className="grow">Remove from this workout</span></button>
        {exercise?.equipment === "bodyweight+" && (
          <button className="row" role="switch" aria-checked={!bodyweight} onClick={() => onBodyweight(!bodyweight)}><span className="grow">Track added weight</span><span className="switch" /></button>
        )}
      </div>
      {exercise && (
        <div className="flex flex-col gap-2">
          <p className="meta">What you use for this exercise</p>
          <div className="chips wrap" role="group" aria-label="Equipment">
            {equipmentOptions.map((e) => <button key={e} className="chip" aria-pressed={exercise.equipment === e} onClick={() => setEquipment(entry.id, e)}>{equipmentLabels[e]}</button>)}
          </div>
        </div>
      )}
    </Sheet>
  );
}

interface ListProps {
  active: ActiveWorkoutState; index: number; canShuffle: boolean; onGo: (index: number) => void; onAdd: () => void; onClose: () => void;
  onMove: (from: number, to: number) => void; onLighter: () => void; onShuffle: (entries: ExerciseEntry[]) => void;
}

function ListSheet({ active, index, canShuffle, onGo, onAdd, onClose, onMove, onLighter, onShuffle }: ListProps) {
  const focus = program.days.find((d) => d.id === active.dayId && d.type === "lift")?.focus as LiftFocus | undefined;
  const entries = active.exercises;
  return (
    <Sheet title="This workout" onClose={onClose}>
      <div className="rows">
        {entries.map((e, i) => {
          const done = e.sets.filter((s) => s.completed !== false).length;
          return (
            <div key={e.id + i} className="row !gap-1">
              <button className="grow py-1 text-left" aria-current={i === index} onClick={() => onGo(i)}>
                <span className={i === index ? "font-semibold" : ""}>{e.name}</span>
                <span className="meta block">{e.skipped ? "Skipped" : `${done} of ${e.sets.length} sets`}</span>
              </button>
              <button className="icon-btn" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><Icon name="up" size={20} /></button>
              <button className="icon-btn" aria-label={`Move ${e.name} down`} disabled={i === entries.length - 1} onClick={() => onMove(i, i + 1)}><Icon name="down" size={20} /></button>
            </div>
          );
        })}
      </div>
      <button className="btn quiet" onClick={onAdd}><Icon name="plus" />Add an exercise</button>
      <div className="flex flex-wrap gap-x-6">
        <button className="link plain" onClick={onLighter}><Icon name="lighter" size={18} />Make everything lighter</button>
        {focus && canShuffle && (
          <button className="link plain" onClick={() => {
            const { gymEquipment } = useSettingsStore.getState();
            const { exerciseIds } = curateWorkoutForFocus(focus, gymEquipment, { shuffle: true, avoid: entries.map((e) => e.id) });
            const known = exerciseIds.filter((id) => getEffectiveExercise(id));
            onShuffle(known.map((id, i) => seedEntry(id, {
              warmUp: !known.slice(0, i).some((x) => getEffectiveExercise(x)!.primaryMuscles.some((m) => getEffectiveExercise(id)!.primaryMuscles.includes(m))), mode: active.mode,
            })));
          }}><Icon name="shuffle" size={18} />Shuffle exercises</button>
        )}
      </div>
    </Sheet>
  );
}

function LeaveSheet({ done, onClose, onHome, onDiscard }: { done: number; onClose: () => void; onHome: () => void; onDiscard: () => void }) {
  return (
    <Sheet title="Leave this workout?" onClose={onClose}>
      <button className="btn" onClick={onHome}>Leave and come back later</button>
      <button className="btn quiet" onClick={onClose}>Keep training</button>
      <button className="btn danger" onClick={onDiscard}>{done ? `Discard ${done} logged ${done === 1 ? "set" : "sets"}` : "Discard workout"}</button>
    </Sheet>
  );
}

/** Three short beeps. The audio context closes afterwards, or it keeps the hardware on. */
function beep() {
  try {
    const ctx = new AudioContext();
    [[0, 880, 0.15], [0.18, 880, 0.15], [0.36, 1175, 0.3]].forEach(([at, tone, length]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain).connect(ctx.destination);
      osc.frequency.value = tone;
      gain.gain.setValueAtTime(0.3, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + at + length);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + length);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 1000);
  } catch { /* no audio on this device */ }
}

/** The browser drops the lock when the app goes to the back, so ask again on return. */
function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (stopped) void lock.release();
      } catch { /* low battery or not allowed */ }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [enabled]);
}
