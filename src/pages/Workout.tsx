import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Back, Icon, Sheet } from "../components/Notes";
import { ExerciseCard } from "../components/ExerciseCard";
import { ExercisePickerModal } from "../components/ExercisePickerModal";
import { PageLayout } from "../components/layout/PageLayout";
import { getAutoReplacement, getEffectiveExercise, getSetRestSeconds, goesStraightTo } from "../data/exercises";
import { cardioActivities, getDefaultExerciseIds, getSessionTitle, programs } from "../data/programs";

import { useElapsedTimer } from "../hooks/useElapsedTimer";
import { useCountdown, useTimer } from "../hooks/useTimer";
import { curateWorkoutForFocus, getGymEquipmentOptionsForFocus } from "../lib/curatedWorkout";
import { formatDateKey, getIsoDateKey } from "../lib/dates";
import { backOffSetsByOneStep, createMentzerSets, getOverloadSuggestion, needsWarmUpSet } from "../lib/overload";
import { getMuscleRecoveryStatus, getGroupSkipHistory, muscleToGroup } from "../lib/recovery";
import { useExerciseStore } from "../store/exerciseStore";
import { useSettingsStore } from "../store/settingsStore";
import { getDaysSinceExercise, getLastSets, getRecentSessionSets, useWorkoutStore } from "../store/workoutStore";
import type { Exercise, ExerciseEntry, LiftFocus, ProgramDay, Program, SetEntry, WorkoutEntry } from "../types";

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s > 0 ? `${m}:${s.toString().padStart(2, "0")}` : `${m}:00`;
}

function isLiftFocus(focus: string): focus is LiftFocus {
  return focus === "Push" || focus === "Pull" || focus === "Legs & Abs" || focus === "Arms";
}

function areSetsEqual(a: SetEntry[], b: SetEntry[]): boolean {
  return a.length === b.length && a.every((set, index) => {
    const other = b[index];
    return !!other
      && set.weight === other.weight
      && set.reps === other.reps
      && set.toFailure === other.toFailure
      && set.tempo === other.tempo;
  });
}

/** iOS-style switch visual. The parent button owns role="switch" + aria-checked. */
function SwitchIndicator({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[2px] transition-colors ${
        on ? "bg-accent-green" : "bg-fill-strong"
      }`}
    >
      <span
        className={`h-[22px] w-[22px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-transform ${
          on ? "translate-x-[18px]" : "translate-x-0"
        }`}
      />
    </span>
  );
}

/** Isolated so only this text re-renders every second, not the whole workout page. */
function ElapsedTime({ startedAt }: { startedAt: string }) {
  const { formatted } = useElapsedTimer(startedAt);
  return <>{formatted}</>;
}

/** Rest countdown and progress bar. Isolated for the same reason as ElapsedTime. */
function Remaining({endsAt}:{endsAt:number}) {
  return <span className="tabular-nums">{formatDuration(useCountdown(endsAt))}</span>
}

function RestCountdown({ endsAt, seconds }: { endsAt: number; seconds: number }) {
  const secondsLeft = useCountdown(endsAt);
  const fraction = seconds > 0 ? secondsLeft / seconds : 0;
  return (
    <>
      <p className="stat-value text-[64px] text-text-primary">{formatDuration(secondsLeft)}</p>
      <div className="mt-1 h-[3px] w-full max-w-[220px] overflow-hidden rounded-full bg-fill">
        {/* scaleX runs on the compositor; animating width would re-run layout every frame */}
        <div
          className="h-full w-full origin-left rounded-full bg-marker"
          style={{ transform: `scaleX(${fraction})`, transition: "transform 1s linear" }}
        />
      </div>
    </>
  );
}

/**
 * Tracks an element's rendered height (via a callback ref) so in-flow spacers can clear
 * fixed bottom bars whose height changes with toasts / errors. Layout only.
 */
function useMeasuredHeight<T extends HTMLElement>() {
  const [height, setHeight] = useState(0);
  const observerRef = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: T | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node) return;
    setHeight(node.offsetHeight);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    observerRef.current = observer;
  }, []);
  return [ref, height] as const;
}

/** Opaque floating surface for bottom bars / toasts so content scrolling underneath stays out of the text. */
const floatingSurface = "glass bg-bg-elevated/95";

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function CardioRecoveryView({
  day,
  program,
  history,
}: {
  day: ProgramDay;
  program: Program;
  history: WorkoutEntry[];
}) {
  const navigate = useNavigate();
  const activities = cardioActivities[day.id] ?? [];
  const todayDateKey = formatDateKey(new Date());
  const isDoneToday = history.some(
    (w) => getIsoDateKey(w.date) === todayDateKey,
  );
  const [selectedActivity, setSelectedActivity] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);
  const [actionBarRef, actionBarHeight] = useMeasuredHeight<HTMLDivElement>();

  const handleMarkDone = () => {
    const didLog = useWorkoutStore.getState().logCardioSession(
      day.id,
      day.name,
      program.name,
      day.type,
      selectedActivity ?? undefined,
    );
    if (!didLog) {
      setLogError("You already logged a session on this day.");
      return;
    }
    navigate("/");
  };

  return (
    <PageLayout withBottomNavPadding={false} className="flex flex-col gap-6">
      <Back to="/">Today</Back>
      <header className="-mt-4 flex items-start justify-between gap-4 px-1">
        <div className="min-w-0">
          <h1 className="page-title">{day.focus}</h1>
          {day.duration && <p className="mt-1 text-[13px] tabular-nums text-text-muted">{day.duration}</p>}
        </div>
        {isDoneToday && (
          <span className="mt-1.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-green/12 px-2 py-0.5 text-[12px] font-medium leading-tight text-accent-green">
            <svg {...iconProps} strokeWidth={2.25} className="h-3 w-3">
              <path d="M20 6L9 17l-5-5" />
            </svg>
            Done today
          </span>
        )}
      </header>

      {(day.description || day.tips) && (
        <div className="-mt-2 flex flex-col gap-4">
          {day.description && (
            <p className="px-1 text-[15px] leading-relaxed text-text-secondary">{day.description}</p>
          )}
          {day.tips && (
            <details className="px-1">
              <summary className="text-ink cursor-pointer">Tips</summary>
              <p className="text-[14px] leading-relaxed text-text-muted">{day.tips}</p>
            </details>
          )}
        </div>
      )}

      {/* Activity suggestions — tap to select */}
      {activities.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex min-h-6 items-center justify-between gap-3 px-1">
            <h2 className="section-label">Pick an activity</h2>
          </div>
          <div className="list-group">
            {activities.map((activity, idx) => {
              const isSelected = selectedActivity === activity.name;
              return (
                <button
                  key={idx}
                  onClick={() => setSelectedActivity(isSelected ? null : activity.name)}
                  aria-pressed={isSelected}
                  className={`flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                    isSelected ? "bg-highlight" : "active:bg-fill"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] text-text-primary">{activity.name}</span>
                    {isSelected&&<span className="text-[13px] leading-snug text-text-secondary">{activity.note}</span>}
                  </div>
                  <span
                    aria-hidden="true"
                    className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full transition-colors ${
                      isSelected ? "bg-marker" : "border-[1.5px] border-text-dim"
                    }`}
                  >
                    {isSelected && (
                      <svg {...iconProps} stroke="#312a14" strokeWidth={3} className="h-3 w-3">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!isDoneToday && (
        <>
          {/* Spacer so the list clears the floating action bar (grows with the error line) */}
          <div
            aria-hidden="true"
            className="shrink-0"
            style={{
              height: actionBarHeight
                ? Math.max(0, actionBarHeight - 24)
                : "calc(2.5rem + env(safe-area-inset-bottom))",
            }}
          />
          <div
            ref={actionBarRef}
            className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4"
            style={{ paddingBottom: "max(0.75rem, calc(env(safe-area-inset-bottom) + 0.5rem))" }}
          >
            <div className="mx-auto flex max-w-[544px] flex-col gap-2">
              {logError && (
                <p role="alert" className={`${floatingSurface} pointer-events-auto rounded-[1.25rem] px-4 py-2.5 text-[13px] leading-snug text-accent-orange`}>
                  {logError}
                </p>
              )}
              <div className={`${floatingSurface} pointer-events-auto rounded-2xl p-1.5`}>
                <button
                  onClick={handleMarkDone}
                  className="btn-primary w-full px-5 text-[15px]"
                >
                  <span className="truncate">{selectedActivity ? `Done: ${selectedActivity}` : "Mark as done"}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </PageLayout>
  );
}

export function Workout() {
  const requested = useLocation().state?.exerciseIds;
  const { dayId } = useParams<{ dayId: string }>();
  const navigate = useNavigate();
  const {
    activeWorkout,
    startWorkout,
    updateExercise,
    reorderExercises,
    replaceActiveWorkoutExercises,
    addExerciseToWorkout,
    insertExerciseAtIndex,
    removeExerciseFromWorkout,
    skipExercise,
    unskipExercise,
    finishWorkout,
    cancelWorkout,
    history,
  } = useWorkoutStore();
  const restTimerSound = useSettingsStore((s) => s.restTimerSound);
  const playTimerSound = useCallback(() => {
    if (!restTimerSound) return;
    try {
      const ctx = new AudioContext();
      const playBeep = (time: number, freq: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.3, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + duration);
        osc.start(time);
        osc.stop(time + duration);
      };
      const now = ctx.currentTime;
      playBeep(now, 880, 0.15);
      playBeep(now + 0.18, 880, 0.15);
      playBeep(now + 0.36, 1174.66, 0.3);
      // Each context holds the audio hardware open until closed. The beeps last 0.66s.
      window.setTimeout(() => void ctx.close().catch(() => {}), 1000);
    } catch { /* audio not available */ }
  }, [restTimerSound]);
  const timer = useTimer(playTimerSound);
  const autoStartTimer = useSettingsStore((s) => s.autoStartTimer);
  const gymEquipment = useSettingsStore((s) => s.gymEquipment);
  const weightMode = useExerciseStore((s) => s.weightMode);

  const isOpen = dayId === "open";

  const [showCancel, setShowCancel] = useState(false);
  const [discardedConflict, setDiscardedConflict] = useState(false);
  const [swapTarget, setSwapTarget] = useState<number | null>(null);
  const [insertAtIndex, setInsertAtIndex] = useState<number | null>(null);
  const [showAddExercise, setShowAddExercise] = useState(
    () => isOpen && (!activeWorkout || activeWorkout.exercises.length === 0),
  );
  const [showWorkoutSetup, setShowWorkoutSetup] = useState(false);
  const [showList,setShowList] = useState(false);
  const [showFinish,setShowFinish] = useState(false);
  const [timerDetails,setTimerDetails] = useState(false);
  const [selected,setSelected]=useState(()=>Math.max(0, activeWorkout?.exercises.findIndex(e=>!e.skipped&&e.sets.some(s=>s.completed===false))??0));
  const jump=(index:number)=>{
    setSelected(index);
    setShowList(false);
    setShowWorkoutSetup(false);
    window.scrollTo(0,0);
  };
  const [showCoachingHints, setShowCoachingHints] = useState(false);
  const [showRecoveryActions, setShowRecoveryActions] = useState(false);
  const [curationFeedback, setCurationFeedback] = useState<string | null>(null);
  const [sessionSaveError, setSessionSaveError] = useState<string | null>(null);
  const [backOffFeedback, setBackOffFeedback] = useState<string | null>(null);
  // "Go straight to X" after the last set of a pre-exhaust exercise. Hides itself after 4s.
  const [restCue, setRestCue] = useState<string | null>(null);
  useEffect(() => {
    if (!restCue) return;
    const id = window.setTimeout(() => setRestCue(null), 4000);
    return () => clearTimeout(id);
  }, [restCue]);
  const [hasSessionSetInteraction, setHasSessionSetInteraction] = useState(false);
  const [finishBarRef, finishBarHeight] = useMeasuredHeight<HTMLDivElement>();
  const leavingRef = useRef(false);
  // Set with leavingRef on finish/cancel, so the render during the exit animation can show a blank page
  const [isLeaving, setIsLeaving] = useState(false);
  const sessionStartRef = useRef(activeWorkout?.startedAt);
  const restPresets = [60, 90, 120, 180, 300];
  const program = programs[0];
  const day = program.days.find((d) => d.id === dayId);
  const todayDateKey = formatDateKey(new Date());
  const todayHasCompletedSession = history.some((workout) => getIsoDateKey(workout.date) === todayDateKey);
  const liftFocus = !isOpen && day?.type === "lift" && isLiftFocus(day.focus) ? day.focus : null;

  // earlierIds: exercises before this one in the session — decides whether a warm-up set is needed
  const seedExerciseEntry = useCallback((exerciseId: string, earlierIds: string[] = []): ExerciseEntry => {
    const exercise = getEffectiveExercise(exerciseId);
    if (!exercise) return { id: exerciseId, name: exerciseId, sets: [] };
    const earlierExercises = earlierIds
      .map((id) => getEffectiveExercise(id))
      .filter((e): e is Exercise => !!e);

    const [lastSets = null, ...olderSessions] = getRecentSessionSets(exerciseId, history);
    const suggestion = getOverloadSuggestion(exercise, lastSets, olderSessions, getDaysSinceExercise(exerciseId, history));
    const sets = createMentzerSets(suggestion, exercise, { warmUp: needsWarmUpSet(exercise, earlierExercises) });

    return { id: exercise.id, name: exercise.name, sets: sets.map(set => ({...set, completed: false})) };
  }, [history]);

  // Reset interaction flag when a new session starts
  if (activeWorkout?.startedAt !== sessionStartRef.current) {
    sessionStartRef.current = activeWorkout?.startedAt;
    setHasSessionSetInteraction(false);
    setBackOffFeedback(null);
    setRestCue(null);
    // Feedback now shows as a page-wide toast, so a previous session's message must not linger
    setCurationFeedback(null);
  }

  // Derive conflict: active workout exists for a different day
  const hasDayConflict = !!(activeWorkout && activeWorkout.dayId !== dayId && activeWorkout.dayId !== (isOpen ? "open" : dayId) && !discardedConflict);

  useEffect(() => {
    if (leavingRef.current) return;
    if (isOpen) {
      if (activeWorkout && activeWorkout.dayId === "open") return;
      if (activeWorkout) return; // conflict — handled by hasDayConflict UI
      if (todayHasCompletedSession) return;
      startWorkout("open", "Open workout", "Freeform", []);
      return;
    }

    if (!day || day.type !== "lift") return;
    if (activeWorkout && activeWorkout.dayId === dayId) return;
    if (activeWorkout) return; // conflict — handled by hasDayConflict UI
    if (todayHasCompletedSession) return;

    const lastWorkoutForDay = history.find((w) => w.dayId === dayId);
    const exerciseIds: string[] = Array.isArray(requested) && requested.length &&
      requested.every((id)=>typeof id==="string" && getEffectiveExercise(id))
      ? requested : getDefaultExerciseIds(
      day.exercises,
      lastWorkoutForDay?.exercises.map((e) => e.id),
      getEffectiveExercise,
    );

    const exercises = exerciseIds.map((id, i) => seedExerciseEntry(id, exerciseIds.slice(0, i)));

    startWorkout(day.id, day.name, program.name, exercises);
  }, [isOpen, requested, activeWorkout, day, dayId, history, startWorkout, cancelWorkout, program.name, seedExerciseEntry, todayHasCompletedSession]);

  const groups = activeWorkout?.exercises ?? [];
  const index = Math.max(0, Math.min(selected, groups.length-1));
  const current = groups[index];
  const totalSets = activeWorkout?.exercises.filter(e => !e.skipped).reduce((sum, e) => sum + e.sets.length, 0) ?? 0;
  const completedSets = activeWorkout?.exercises.filter(e => !e.skipped).reduce(
    (sum, e) => sum + e.sets.filter((s) => s.completed !== false && s.reps > 0).length,
    0,
  ) ?? 0;
  const hasPersistedSetChanges = useMemo(() => {
    if (!activeWorkout) return false;

    const ids = activeWorkout.exercises.map((e) => e.id);
    return activeWorkout.exercises.some((entry, i) => {
      // Compare against both seed shapes so reorders/swaps (which can change
      // whether a warm-up is needed) don't read as logged changes
      const withContext = seedExerciseEntry(entry.id, ids.slice(0, i));
      const withWarmUp = seedExerciseEntry(entry.id);
      return !areSetsEqual(entry.sets, withContext.sets) && !areSetsEqual(entry.sets, withWarmUp.sets);
    });
  }, [activeWorkout, seedExerciseEntry]);
  const hasLoggedSets = completedSets > 0 || hasSessionSetInteraction || hasPersistedSetChanges;
  const isBodyweightOnlyMode = useCallback((entry: ExerciseEntry, exercise: Exercise) => {
    if (exercise.equipment !== "bodyweight+") return false;
    const storedMode = weightMode[entry.id];
    if (storedMode) return storedMode === "bodyweight";
    const lastSets = getLastSets(entry.id, history);
    return !(lastSets && lastSets.some((set) => set.weight > 0));
  }, [history, weightMode]);
  const getBackOffSetCount = useCallback((entry: ExerciseEntry) => {
    if (entry.skipped) return 0;
    const exercise = getEffectiveExercise(entry.id);
    if (!exercise) return 0;
    if (isBodyweightOnlyMode(entry, exercise)) return 0;
    return entry.sets.filter((set) => set.weight > 0).length;
  }, [isBodyweightOnlyMode]);
  const backOffWeightedSetCount = useMemo(
    () => activeWorkout?.exercises.reduce((count, entry) => count + getBackOffSetCount(entry), 0) ?? 0,
    [activeWorkout, getBackOffSetCount],
  );
  const canBackOffWorkout = backOffWeightedSetCount > 0;
  const gymEquipmentOptions = useMemo(
    () => (liftFocus ? getGymEquipmentOptionsForFocus(liftFocus) : []),
    [liftFocus],
  );
  const curatedResult = useMemo(
    () => (liftFocus ? curateWorkoutForFocus(liftFocus, gymEquipment) : null),
    [gymEquipment, liftFocus],
  );
  const curatedExerciseIds = curatedResult?.exerciseIds ?? [];
  const selectedEquipmentCount = gymEquipmentOptions.filter((option) => gymEquipment[option.id]).length;
  const { recoveringGroups, groupExerciseIndices, skipHistory } = useMemo(() => {
    const recoveryStatuses = getMuscleRecoveryStatus(history);
    const skipHistory = getGroupSkipHistory(history);
    const targetMuscles = new Set<string>();
    const groupExerciseIndices = new Map<string, number[]>();

    if (activeWorkout) {
      for (let i = 0; i < activeWorkout.exercises.length; i++) {
        const ex = activeWorkout.exercises[i];
        if (ex.skipped) continue;
        const def = getEffectiveExercise(ex.id);
        if (!def) continue;
        for (const m of def.primaryMuscles) {
          const group = muscleToGroup.get(m);
          if (!group) continue;
          targetMuscles.add(group);
          const indices = groupExerciseIndices.get(group) ?? [];
          if (!indices.includes(i)) indices.push(i);
          groupExerciseIndices.set(group, indices);
        }
      }
    }

    const recoveringGroups = recoveryStatuses.filter(
      (status) => targetMuscles.has(status.group) && status.status === "recovering" && status.daysSinceLastTrained !== null,
    );

    return { recoveringGroups, groupExerciseIndices, skipHistory };
  }, [activeWorkout, history]);

  const handleSetChange = (exerciseIndex: number, setIndex: number, field: keyof SetEntry, value: number | boolean) => {
    setHasSessionSetInteraction(true);
    const exercise = { ...activeWorkout!.exercises[exerciseIndex] };
    const sets = [...exercise.sets];
    sets[setIndex] = { ...sets[setIndex], [field]: value };
    if (field === "reps" && value === 0) sets[setIndex].completed = false;
    updateExercise(exerciseIndex, { ...exercise, sets });
  };

  const handleAddSet = (exerciseIndex: number) => {
    setHasSessionSetInteraction(true);
    const exercise = { ...activeWorkout!.exercises[exerciseIndex] };
    const lastSet = exercise.sets[exercise.sets.length - 1];
    updateExercise(exerciseIndex, {
      ...exercise,
      sets: [...exercise.sets, { completed: false, weight: lastSet?.weight ?? 0, reps: lastSet?.reps ?? 0, toFailure: false, tempo: "4-1-4" }],
    });
  };

  const handleRemoveSet = (exerciseIndex: number, setIndex: number) => {
    setHasSessionSetInteraction(true);
    const exercise = { ...activeWorkout!.exercises[exerciseIndex] };
    if (exercise.sets.length <= 1) return;
    updateExercise(exerciseIndex, { ...exercise, sets: exercise.sets.filter((_, i) => i !== setIndex) });
  };

  const handleBackOffWorkout = () => {
    if (!activeWorkout) return;

    let reducedSets = 0;
    const exercises = activeWorkout.exercises.map((entry) => {
      const exercise = getEffectiveExercise(entry.id);
      if (!exercise) return entry;

      const weightedSetCount = getBackOffSetCount(entry);
      if (weightedSetCount === 0) return entry;

      reducedSets += weightedSetCount;
      return {
        ...entry,
        sets: backOffSetsByOneStep(entry.sets, exercise),
      };
    });

    if (reducedSets === 0) {
      setBackOffFeedback("No weighted sets to reduce.");
      return;
    }

    replaceActiveWorkoutExercises(exercises);
    setHasSessionSetInteraction(true);
    setBackOffFeedback(`Reduced ${reducedSets} weighted set${reducedSets === 1 ? "" : "s"} by one step.`);
  };

  const handleBackOffExercise = (exerciseIndex: number) => {
    if (!activeWorkout) return;

    const entry = activeWorkout.exercises[exerciseIndex];
    if (!entry) return;
    const exercise = getEffectiveExercise(entry.id);
    if (!exercise) return;

    const reducedSets = getBackOffSetCount(entry);
    if (reducedSets === 0) {
      setBackOffFeedback(`${entry.name} has no weighted sets to reduce.`);
      return;
    }

    updateExercise(exerciseIndex, {
      ...entry,
      sets: backOffSetsByOneStep(entry.sets, exercise),
    });
    setHasSessionSetInteraction(true);
    setBackOffFeedback(`Reduced ${entry.name} by one step (${reducedSets} set${reducedSets === 1 ? "" : "s"}).`);
  };

  const handleFinish = (scope:"all"|"checked"="checked") => {
    setShowFinish(false);
    const didFinish = finishWorkout(scope);
    if (!didFinish) {
      setSessionSaveError("Check a set or review today’s log in the calendar.");
      return;
    }
    leavingRef.current = true;
    setIsLeaving(true);
    navigate("/workout-summary",{replace:true});
  };

  const handleCancel = () => {
    leavingRef.current = true;
    setIsLeaving(true);
    cancelWorkout();
    navigate("/");
  };

  const handleRest = (exerciseId: string) => {
    const exercise = getEffectiveExercise(exerciseId);
    if (!exercise) return;
    setTimerDetails(false);
    timer.start(getSetRestSeconds(exercise), "Rest");
  };

  const handleSetComplete = (exerciseIndex: number, setIndex: number) => {
    setHasSessionSetInteraction(true);
    if (!activeWorkout) return;
    const entry = activeWorkout.exercises[exerciseIndex];
    if (!entry) return;
    const exercise = getEffectiveExercise(entry.id);
    if (!exercise) return;

    // Pre-exhaust: after the last set, go straight into the next lift for the same muscle.
    if (setIndex === entry.sets.length - 1) {
      const next = activeWorkout.exercises.slice(exerciseIndex + 1).find((e) => !e.skipped);
      if (next && goesStraightTo(exercise, getEffectiveExercise(next.id))) {
        timer.stop();
        setRestCue(`No rest here. Go straight to ${next.name}.`);
        return;
      }
    }

    if (!autoStartTimer) return;
    setTimerDetails(false);
    timer.start(getSetRestSeconds(exercise), "Rest");
  };

  const handleMoveGroup = (groupIndex: number, direction: "up" | "down") => {
    if (!activeWorkout) return;
    const dest = groupIndex + (direction === "up" ? -1 : 1);
    if(dest<0||dest>=groups.length) return;
    const next=[...groups];
    [next[dest],next[groupIndex]]=[next[groupIndex],next[dest]];
    reorderExercises(next);
    if (index===groupIndex) setSelected(dest);
    else if (index===dest) setSelected(groupIndex);
  };

  const handleSwap = (exercise: Exercise) => {
    if (swapTarget === null) return;
    updateExercise(swapTarget, seedExerciseEntry(exercise.id, activeWorkout?.exercises.slice(0, swapTarget).map((e) => e.id)));
    setSwapTarget(null);
  };

  const handleAutoReplace = (exerciseIndex: number) => {
    if (!activeWorkout) return;
    const current = activeWorkout.exercises[exerciseIndex];
    const excludeIds = activeWorkout.exercises.map((e) => e.id);
    const replacement = getAutoReplacement(current.id, excludeIds);
    if (replacement) {
      updateExercise(exerciseIndex, seedExerciseEntry(replacement.id, excludeIds.slice(0, exerciseIndex)));
    } else {
      setCurationFeedback("No other exercises for this muscle group.");
    }
  };

  const handleAddExercise = (exercise: Exercise) => {
    addExerciseToWorkout(seedExerciseEntry(exercise.id, activeWorkout?.exercises.map((e) => e.id)));
    jump(groups.length);
    setShowAddExercise(false);
  };

  const handleInsertExercise = (exercise: Exercise) => {
    if (insertAtIndex === null) return;
    insertExerciseAtIndex(seedExerciseEntry(exercise.id, activeWorkout?.exercises.slice(0, insertAtIndex).map((e) => e.id)), insertAtIndex);
    jump(insertAtIndex);
    setInsertAtIndex(null);
  };

  const handleCurateWorkout = (shuffle = false) => {
    if (!activeWorkout || !liftFocus) return;

    if (hasLoggedSets) {
      setCurationFeedback("You changed a set, so building a new workout is off. This keeps your logged sets safe.");
      return;
    }

    const result = shuffle
      ? curateWorkoutForFocus(liftFocus, gymEquipment, {
          shuffle: true,
          avoid: activeWorkout.exercises.map((e) => e.id),
        })
      : curatedResult;

    if (!result || result.exerciseIds.length === 0) {
      setCurationFeedback("No exercises fit your equipment. Turn on more items in My Gym.");
      return;
    }

    replaceActiveWorkoutExercises(result.exerciseIds.map((id, i) => seedExerciseEntry(id, result.exerciseIds.slice(0, i))));
    jump(0);

    const skippedMsg = result.skippedSlots.length > 0
      ? ` Missing equipment for: ${result.skippedSlots.join(", ")}.`
      : "";
    setCurationFeedback(
      shuffle
        ? `Built a new ${liftFocus} workout with ${result.exerciseIds.length} exercises.${skippedMsg}`
        : `Built your ${liftFocus} workout with ${result.exerciseIds.length} exercises.${skippedMsg}`,
    );
  };

  const handleDiscardAndStart = () => {
    cancelWorkout();
    setDiscardedConflict(true);
  };

  if (!day && !isOpen) {
    return (
      <PageLayout withBottomNavPadding={false}>
        <div className="pt-20 text-center text-[15px] text-text-muted">Workout unavailable. <Back to="/">Today</Back></div>
      </PageLayout>
    );
  }

  if (!isOpen && day && day.type !== "lift" && !activeWorkout) {
    return <CardioRecoveryView day={day} program={program} history={history} />;
  }

  // Finishing or cancelling clears the session while the exit animation still plays. Without this,
  // that last frame shows "You already logged a session today" or "Loading workout...".
  if (isLeaving && !activeWorkout) {
    return <PageLayout withBottomNavPadding={false}>{null}</PageLayout>;
  }

  if (todayHasCompletedSession && !activeWorkout) {
    return (
      <PageLayout withBottomNavPadding={false}>
        <div className="sheet-surface mx-auto mt-[18vh] flex max-w-[400px] flex-col gap-1.5 rounded-[1.25rem] p-5 text-center">
          <p className="section-title">You already logged a session today</p>
          <p className="text-[15px] leading-relaxed text-text-muted">
            You can log one session per day. To change today, undo or move it from the Home calendar.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" onClick={() => navigate("/")} className="btn-primary w-full px-5 text-[15px]">
              Back to Home
            </button>
            <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))} className="btn-secondary w-full px-5 text-[15px]">
              Go back
            </button>
          </div>
        </div>
      </PageLayout>
    );
  }

  if (!activeWorkout) {
    return (
      <PageLayout withBottomNavPadding={false}>
        <div className="pt-20 text-center text-[15px] text-text-muted">Loading workout...</div>
      </PageLayout>
    );
  }

  const buildCardProps = (exerciseIndex: number) => {
    const entry = activeWorkout.exercises[exerciseIndex];
    const exercise = entry ? getEffectiveExercise(entry.id) : null;
    const [lastSets = null, ...olderSessions] = exercise ? getRecentSessionSets(entry.id, history) : [];
    const suggestion = exercise ? getOverloadSuggestion(exercise, lastSets, olderSessions, getDaysSinceExercise(entry.id, history)) : undefined;

    const restBtns: { label: string; onClick: () => void }[] = [];
    if (exercise) {
      restBtns.push({ label: `Rest ${formatDuration(getSetRestSeconds(exercise))}`, onClick: () => handleRest(entry.id) });
    }

    return {
      entry,
      exerciseIndex,
      onSetChange: handleSetChange,
      onAddSet: handleAddSet,
      onRemoveSet: handleRemoveSet,
      onSwap: (idx: number) => setSwapTarget(idx),
      onAutoReplace: handleAutoReplace,
      onBackOff: handleBackOffExercise,
      canBackOff: entry ? getBackOffSetCount(entry) > 0 : false,
      onRemove: (idx: number) => removeExerciseFromWorkout(idx),
      onSkip: (idx: number) => skipExercise(idx),
      onUnskip: (idx: number) => unskipExercise(idx),
      showOverloadBanner: showCoachingHints,
      overloadSuggestion: suggestion,
      restButtons: restBtns.length > 0 ? restBtns : undefined,
      previousSets: lastSets ?? undefined,
      onSetComplete: handleSetComplete,
    };
  };

  const feedbackToasts = [
    backOffFeedback ? { key: "back-off", text: backOffFeedback, dismiss: () => setBackOffFeedback(null) } : null,
    curationFeedback ? { key: "curation", text: curationFeedback, dismiss: () => setCurationFeedback(null) } : null,
    restCue ? { key: "rest-cue", text: restCue, dismiss: () => setRestCue(null) } : null,
  ].filter((toast): toast is { key: string; text: string; dismiss: () => void } => toast !== null);
  const sheetBottomPadding = { paddingBottom: "max(0.75rem, calc(env(safe-area-inset-bottom) + 0.5rem))" };
  const finish=()=>setShowFinish(true);
  const validSets=groups.filter(e=>!e.skipped).flatMap(e=>e.sets).filter(s=>s.reps>0).length;
  const nextIndex=groups.findIndex((ex,i)=>i>index&&!ex.skipped);
  const previousIndex=groups.reduce((last,ex,i)=>i<index&&!ex.skipped?i:last,-1);
  const openList=()=>setShowList(true);
  return (
    <>
      {/* Rest Timer Sheet */}
      {timerDetails && timer.isRunning && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 px-3 animate-fade-in"
          style={sheetBottomPadding}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rest timer"
            className="sheet-surface flex w-full max-w-[436px] flex-col gap-6 rounded-[1.25rem] px-5 pb-4 pt-7 animate-slide-up"
          >
            <div className="flex flex-col items-center gap-3">
              <p className="section-label">{timer.label}</p>
              {timer.endsAt !== null && <RestCountdown endsAt={timer.endsAt} seconds={timer.seconds} />}
            </div>

            {/* Presets */}
            <div className="grid grid-cols-5 gap-2">
              {restPresets.map((seconds) => (
                <button
                  key={seconds}
                  onClick={() => timer.start(seconds, timer.label)}
                  className="btn-secondary min-h-11 px-0 text-[14px] tabular-nums text-text-secondary"
                >
                  {formatDuration(seconds)}
                </button>
              ))}
            </div>

            <button onClick={()=>setTimerDetails(false)} className="btn-primary w-full">Done</button>
            <button onClick={timer.stop} className="btn-secondary w-full text-[15px]">
              Skip rest
            </button>

            <div className="-mx-1 flex flex-col border-t border-separator pt-1">
              <button
                role="switch"
                aria-checked={autoStartTimer}
                onClick={() => useSettingsStore.getState().setAutoStartTimer(!autoStartTimer)}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[0.875rem] px-1 text-left text-[14px] text-text-secondary"
              >
                Auto-start timer
                <SwitchIndicator on={autoStartTimer} />
              </button>
              <button
                role="switch"
                aria-checked={restTimerSound}
                onClick={() => useSettingsStore.getState().setRestTimerSound(!restTimerSound)}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[0.875rem] px-1 text-left text-[14px] text-text-secondary"
              >
                Sound alert
                <SwitchIndicator on={restTimerSound} />
              </button>
            </div>
          </div>
        </div>
      )}

      {showFinish && <Sheet title="Finish workout?" onClose={()=>setShowFinish(false)}>
        <p className="mb-4 text-text-secondary">{completedSets} of {totalSets} sets checked</p>
        <div className="flex flex-col gap-2">
          {completedSets>0&&<button onClick={()=>handleFinish()} className="btn-primary">{completedSets===totalSets?"Save workout":"Save checked sets only"}</button>}
          {validSets>completedSets&&<button className="btn-secondary" onClick={()=>handleFinish("all")}>Save all {validSets} sets as shown</button>}
          <button className="note-link" onClick={()=>setShowFinish(false)}>Keep going</button>
          <button className="btn-danger" onClick={()=>{setShowFinish(false);setShowCancel(true)}}>Discard workout</button>
        </div>
      </Sheet>}
      {showList && <Sheet title="Exercises" onClose={()=>setShowList(false)}>
        {groups.map((e,i)=><button key={e.id} onClick={()=>jump(i)} className="note-line">
          <span className={i===index?"text-ink":"text-text-muted"}>{i+1}</span>
          <span className={e.skipped?"line-through text-text-muted":""}>{e.name}</span>
          {!e.skipped && e.sets.length>0 && e.sets.every(s=>s.completed!==false && s.reps>0) && <Icon name="check"/>}
        </button>)}
        {current&&<button className="note-line text-ink" onClick={()=>{setShowList(false);setSwapTarget(index)}}><Icon name="swap"/>Swap current exercise</button>}
        <button className="note-line text-ink" onClick={()=>{setShowList(false);setShowAddExercise(true)}}><Icon name="plus"/>Add exercise</button>
        <button className="note-line text-ink" onClick={()=>{setShowList(false);setShowWorkoutSetup(true)}}><Icon name="setup"/>Reorder &amp; tools</button>
      </Sheet>}
      {/* Exit sheet: keep going / go home / cancel */}
      {showCancel && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 px-3 animate-fade-in"
          style={sheetBottomPadding}
          onClick={() => setShowCancel(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="workout-exit-title"
            onClick={(e) => e.stopPropagation()}
            className="sheet-surface flex w-full max-w-[436px] flex-col gap-4 rounded-[1.25rem] p-4 pt-5 animate-slide-up"
          >
            <p id="workout-exit-title" className="section-title px-1">Discard this workout?</p>
            <div className="flex flex-col gap-2">
              <button onClick={() => setShowCancel(false)} className="btn-primary w-full text-[15px]">
                Keep going
              </button>
              <button
                onClick={() => {
                  leavingRef.current = true;
                  navigate("/");
                }}
                className="btn-secondary w-full text-[15px]"
              >
                Save for later
              </button>
              <button onClick={handleCancel} className="btn-danger w-full text-[15px]">
                Discard workout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Swap Exercise Modal */}
      {swapTarget !== null && (
        <ExercisePickerModal
          mode="swap"
          currentExerciseId={activeWorkout.exercises[swapTarget]?.id ?? ""}
          activeExerciseIds={activeWorkout.exercises.map((e) => e.id)}
          onSelect={handleSwap}
          onSelectWithAction={(exercise, action) => {
            if (action === "swap") {
              handleSwap(exercise);
            } else {
              handleAddExercise(exercise);
              setSwapTarget(null);
            }
          }}
          onClose={() => setSwapTarget(null)}
        />
      )}

      {/* Add Exercise Modal */}
      {showAddExercise && (
        <ExercisePickerModal
          mode="add"
          activeExerciseIds={activeWorkout.exercises.map((e) => e.id)}
          onSelect={handleAddExercise}
          onClose={() => setShowAddExercise(false)}
        />
      )}

      {/* Insert Exercise Modal */}
      {insertAtIndex !== null && (
        <ExercisePickerModal
          mode="add"
          activeExerciseIds={activeWorkout.exercises.map((e) => e.id)}
          onSelect={handleInsertExercise}
          onClose={() => setInsertAtIndex(null)}
        />
      )}

      <PageLayout withBottomNavPadding={false} className="flex flex-col gap-6">
        <header className="flex flex-col gap-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
            <Back to="/">Today</Back>
            <h1 className="text-center text-xl font-semibold tracking-tight">{isOpen?"Open":day!.focus}</h1>
            <button className="note-link justify-self-end" disabled={hasDayConflict} onClick={finish}>Finish</button>
          </div>
          {!hasDayConflict && <div>
            <button className="flex w-full gap-1.5 pt-1" onClick={openList} aria-label="View exercise list">
              {groups.map((e,i)=><span key={e.id} className={"h-1.5 min-w-0 flex-1 rounded-full "+(i===index?"bg-marker":!e.skipped&&e.sets.length&&e.sets.every(s=>s.completed!==false&&s.reps)?"bg-marker/50":"bg-fill-strong")}/>)}
            </button>
            <div className="flex items-center justify-between text-[15px] text-text-secondary">
              <button onClick={openList} className="flex min-h-11 items-center gap-2">{groups.length?index+1:0} of {groups.length}</button>
              <span className="tabular-nums"><ElapsedTime startedAt={activeWorkout.startedAt}/></span>
            </div>
          </div>}
        </header>
        {/* Day conflict dialog */}
        {hasDayConflict && activeWorkout && (
          <section className="hero-surface flex flex-col gap-4 rounded-[1.25rem] p-5 animate-slide-up">
            <div className="min-w-0">
              <p className="section-title">You have a workout in progress</p>
              <p className="mt-1 text-[13px] text-text-muted">{getSessionTitle(activeWorkout.dayName)}</p>
            </div>
            <div className="flex flex-col gap-1">
              <button
                onClick={() => navigate(`/workout/${activeWorkout.dayId}`)}
                className="btn-primary w-full text-[15px]"
              >
                Resume
              </button>
              <button onClick={handleDiscardAndStart} className="btn-tertiary w-full text-[15px] text-accent-red">
                Discard and start new
              </button>
            </div>
          </section>
        )}

        {!hasDayConflict && <>
        {showWorkoutSetup && <div className="flex items-center justify-between"><h2 className="section-title">Workout tools</h2><button className="note-link" onClick={()=>setShowWorkoutSetup(false)}>Done</button></div>}
        {showWorkoutSetup && (
          <section className="list-group animate-fade-up">
            <button
              role="switch"
              aria-checked={showCoachingHints}
              onClick={() => setShowCoachingHints((value) => !value)}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="text-[15px] text-text-primary">Show hints</span>
              <SwitchIndicator on={showCoachingHints} />
            </button>

            <div className="flex min-h-[3.25rem] items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[15px] text-text-primary">Back off today</p>
                <p className="text-[13px] leading-snug text-text-muted">Use this if the warm-up feels heavy or your form slips.</p>
              </div>
              <button
                onClick={handleBackOffWorkout}
                disabled={!canBackOffWorkout}
                className="btn-secondary min-h-11 shrink-0 px-4 text-[14px]"
              >
                Back off
              </button>
            </div>

            {liftFocus && (
              <div className="flex flex-col gap-3 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] text-text-primary">Build from My Gym</p>
                    <p className="text-[13px] tabular-nums text-text-muted">
                      {selectedEquipmentCount}/{gymEquipmentOptions.length} equipment · {curatedExerciseIds.length} exercises
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("/my-gym")}
                    className="btn-tertiary -mr-2 -mt-1.5 shrink-0 gap-1 px-3 text-[14px]"
                  >
                    My Gym
                    <svg {...iconProps} className="h-4 w-4">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>

                {hasLoggedSets && (
                  <p className="flex items-center gap-2.5 text-[13px] text-text-secondary">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-yellow" />
                    Off after you change a set
                  </p>
                )}

                {curatedResult && curatedResult.skippedSlots.length > 0 && !hasLoggedSets && (
                  <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-text-secondary">
                    <span aria-hidden="true" className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent-yellow" />
                    <span>Missing equipment for: {curatedResult.skippedSlots.join(", ")}</span>
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleCurateWorkout(false)}
                    disabled={hasLoggedSets || curatedExerciseIds.length === 0}
                    className="btn-secondary min-h-11 px-3 text-[14px]"
                  >
                    Build workout
                  </button>
                  <button
                    onClick={() => handleCurateWorkout(true)}
                    disabled={hasLoggedSets || curatedExerciseIds.length === 0}
                    className="btn-secondary min-h-11 px-3 text-[14px]"
                  >
                    Shuffle exercises
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Recovery note */}
        {recoveringGroups.length > 0 && (showWorkoutSetup || recoveringGroups.some(g=>groupExerciseIndices.get(g.group)?.includes(index))) && (
          <section className="surface-card-muted flex flex-col rounded-[1.25rem] px-4 py-3">
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent-orange" />
              <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-text-secondary">
                {recoveringGroups.length === 1
                  ? `${recoveringGroups[0].group} is still recovering.`
                  : `${recoveringGroups.length} target muscle groups are still recovering.`}
              </p>
              <button
                onClick={() => setShowRecoveryActions((value) => !value)}
                aria-expanded={showRecoveryActions}
                className="btn-tertiary -my-2.5 -mr-2 shrink-0 px-3 text-[13px] text-text-primary"
              >
                {showRecoveryActions ? "Hide" : "Review"}
              </button>
            </div>

            {showRecoveryActions && recoveringGroups.map((groupStatus) => {
              const consecutiveSkips = skipHistory.get(groupStatus.group) ?? 0;
              const exerciseIndices = groupExerciseIndices.get(groupStatus.group) ?? [];
              const exerciseCount = exerciseIndices.length;

              return (
                <div key={groupStatus.group} className="mt-3 flex flex-col gap-2.5 border-t border-separator pt-3">
                  <p className="text-[13px] leading-relaxed text-text-secondary">
                    You trained <span className="font-medium text-text-primary">{groupStatus.group}</span> {groupStatus.daysSinceLastTrained === 1 ? "1 day" : `${groupStatus.daysSinceLastTrained} days`} ago. Heavy Duty works best with 4-7 days of rest.
                  </p>

                  {consecutiveSkips >= 2 ? (
                    <p className="text-[13px] font-medium leading-snug text-accent-red">
                      You skipped {groupStatus.group} {consecutiveSkips} sessions in a row. Train it today so it does not fall behind.
                    </p>
                  ) : consecutiveSkips === 1 ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-[13px] leading-snug text-accent-orange">
                        You also skipped {groupStatus.group} last session. Skipping again can slow your progress.
                      </p>
                      <button
                        onClick={() => {
                          const sorted = [...exerciseIndices].sort((a, b) => b - a);
                          for (const idx of sorted) skipExercise(idx);
                        }}
                        className="btn-secondary min-h-11 self-start px-4 text-[14px] text-accent-orange"
                      >
                        Skip anyway ({exerciseCount} exercise{exerciseCount !== 1 ? "s" : ""})
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        const sorted = [...exerciseIndices].sort((a, b) => b - a);
                        for (const idx of sorted) skipExercise(idx);
                      }}
                      className="btn-secondary min-h-11 self-start px-4 text-[14px]"
                    >
                      Skip {groupStatus.group} this week ({exerciseCount} exercise{exerciseCount !== 1 ? "s" : ""})
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {activeWorkout.exercises.length === 0 && (
          <section className="flex flex-col items-center gap-5 px-6 pt-12 text-center">
            <svg {...iconProps} aria-hidden="true" className="h-7 w-7 text-text-muted">
              <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
            </svg>
            <div className="flex max-w-[18rem] flex-col gap-1.5">
              <p className="section-title">No exercises yet</p>
              <p className="text-[15px] leading-relaxed text-text-muted">
                {isOpen ? "Add your first exercise to start logging." : "This day has no exercises yet."}
              </p>
            </div>
            {!showWorkoutSetup && (
              <button
                onClick={() => setShowAddExercise(true)}
                className={`${hasDayConflict ? "btn-secondary" : "btn-primary"} px-6 text-[15px]`}
              >
                <svg {...iconProps} className="h-[18px] w-[18px]">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Add exercise
              </button>
            )}
          </section>
        )}

        {showWorkoutSetup ? <section className="flex flex-col gap-3">
          <div className="list-group px-3">
            {groups.map((ex,i)=><div key={ex.id} className="note-line">
              <button className="flex min-h-11 flex-1 items-center text-left" onClick={()=>jump(i)}>{ex.name}</button>
              <div className="flex shrink-0">
                <button className="btn-icon" aria-label={"Insert before "+ex.name} onClick={()=>setInsertAtIndex(i)}><Icon name="plus" size={18}/></button>
                <button className="btn-icon rotate-90" aria-label="Move up" disabled={i===0} onClick={()=>handleMoveGroup(i,"up")}><Icon name="left" size={18}/></button>
                <button className="btn-icon rotate-90" aria-label="Move down" disabled={i===groups.length-1} onClick={()=>handleMoveGroup(i,"down")}><Icon name="right" size={18}/></button>
              </div>
            </div>)}
          </div>
          <button onClick={()=>setShowAddExercise(true)} className="btn-secondary w-full">Add exercise</button>
          <button onClick={()=>setShowWorkoutSetup(false)} className="note-link">Back to logging</button>
        </section> : current && <section className="-mt-4">
          <ExerciseCard key={current.id} {...buildCardProps(index)} onBrowse={openList}/>
          <div className="mt-5 flex gap-2">
            {previousIndex>=0 && <button className="btn-secondary w-12 shrink-0" onClick={()=>jump(previousIndex)} aria-label="Previous exercise"><Icon name="left" size={19}/></button>}
            <button className="btn-secondary min-h-12 flex-1 bg-bg-card text-[17px]" onClick={()=>nextIndex<0?finish():jump(nextIndex)}>
              {nextIndex<0?"Finish workout":"Next exercise"}<Icon name={nextIndex<0?"check":"arrow"} size={20}/>
            </button>
          </div>
        </section>}
        </>}

        {/* Spacer so the last card clears the floating finish bar (grows with toasts / errors) */}
        <div
          aria-hidden="true"
          className="shrink-0"
          style={{
            height: finishBarHeight
              ? Math.max(0, finishBarHeight - 16)
              : "calc(3.5rem + env(safe-area-inset-bottom))",
          }}
        />
      </PageLayout>

      {/* Sticky finish bar + feedback toasts */}
      <div
        ref={finishBarRef}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4"
        style={sheetBottomPadding}
      >
        <div className="mx-auto flex max-w-[544px] flex-col gap-2">
          {feedbackToasts.map((toast) => (
            <div
              key={toast.key}
              role="status"
              className={`${floatingSurface} pointer-events-auto flex items-center gap-2 self-center rounded-[1.25rem] py-1.5 pl-4 pr-1.5 text-[13px] leading-snug text-text-primary animate-fade-up`}
            >
              <span className="min-w-0 py-1">{toast.text}</span>
              <button
                onClick={toast.dismiss}
                aria-label="Dismiss"
                className="-my-1.5 -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-muted active:bg-fill"
              >
                <svg {...iconProps} className="h-4 w-4">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
          {sessionSaveError && (
            <p role="alert" className={`${floatingSurface} pointer-events-auto rounded-[1.25rem] px-4 py-2.5 text-[13px] leading-snug text-accent-orange`}>
              {sessionSaveError}
            </p>
          )}
          {timer.endsAt!==null && !timerDetails && <div className="pointer-events-auto flex items-center justify-between gap-1 rounded-2xl bg-bg-card px-4 py-1 shadow-lg">
            <button className="min-h-11 text-lg font-semibold" aria-label="Rest timer settings" onClick={()=>setTimerDetails(true)}>Rest <Remaining endsAt={timer.endsAt}/></button>
            <div className="flex gap-4">
              <button className="note-link min-w-11" onClick={()=>timer.start(Math.max(0,Math.ceil((timer.endsAt!-Date.now())/1000))+15)}>+15 s</button>
              <button className="note-link min-w-11" onClick={timer.stop}>Skip</button>
            </div>
          </div>}
        </div>
      </div>
    </>
  );
}
