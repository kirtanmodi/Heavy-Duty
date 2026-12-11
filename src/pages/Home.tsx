import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout } from "../components/layout/PageLayout";
import { getDefaultExerciseIds, getProgram, getSessionTitle } from "../data/programs";
import { Icon, Sheet } from "../components/Notes";
import { ExercisePickerModal } from "../components/ExercisePickerModal";
import { getEffectiveExercise } from "../data/exercises";
import { prefetchRoute } from "../lib/routePrefetch";
import {
  getMuscleRecoveryStatus,
  getDaysSinceLastActivity,
  getRestDaySuggestion,
  getSmartProgramDaySuggestion,
  projectRecoveryStatuses,
} from "../lib/recovery";
import { getRollingDayAtOffset, getUpcomingOpenRollingDays } from "../lib/rollingSchedule";
import { useWorkoutStore } from "../store/workoutStore";
import type { DayType, ProgramDay, WorkoutEntry } from "../types";
import {
  addDaysToDateKey,
  createSessionIso,
  daysBetweenDateKeys,
  formatDateKey,
  formatDayDate,
  formatRelativeDateShort,
  getIsoDateKey,
} from "../lib/dates";

type CalendarEntryKind = "empty" | "nonLift" | "lift";
type CalendarCell = {
  day: number;
  dateKey?: string;
  dayType: DayType | null;
  isToday: boolean;
  isRest: boolean;
  isFuture: boolean;
  suggestedType: DayType | null;
  reason?: string;
  suggestion?: string;
  entryKind?: CalendarEntryKind;
  workout?: WorkoutEntry;
};

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "h-4 w-4 shrink-0",
  "aria-hidden": true,
} as const;

const ACTIVITY_ICONS: Record<string, ReactNode> = {
  cardio: (
    <svg {...iconProps}>
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  ),
  rest: (
    <svg {...iconProps}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </svg>
  ),
  lift: (
    <svg {...iconProps}>
      <path d="M6.5 6.5v11M17.5 6.5v11M6.5 12h11M4 8v8M20 8v8" />
    </svg>
  ),
};

const ChevronIcon = ({ direction = "right", className = "" }: { direction?: "right" | "down" | "left"; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={`h-4 w-4 shrink-0 ${className}`}
  >
    <path d={direction === "down" ? "M6 9l6 6 6-6" : direction === "left" ? "M15 18l-6-6 6-6" : "M9 6l6 6-6 6"} />
  </svg>
);

const MANUAL_ACTIVITY = {
  cardio: { dayId: "manual-cardio", dayName: "Cardio" },
  recovery: { dayId: "manual-recovery", dayName: "Recovery" },
  rest: { dayId: "manual-rest", dayName: "Rest day" },
} as const;

function getPlannedDayActionLabel(day: ProgramDay) {
  if (day.type === "lift") return "Start workout";
  if (day.type === "cardio") return "Open cardio day";
  if (day.type === "recovery") return "Open recovery day";
  return "Open rest day";
}

/** Text treatment for a calendar date number. */
function getCalendarNumberClass(cell: CalendarCell) {
  if (cell.isToday) return "bg-marker font-semibold text-bg-primary";
  if (cell.dayType) return "font-medium text-text-primary";
  if (cell.isFuture || cell.suggestedType) return "text-text-secondary";
  return "text-text-muted";
}

/** Small dot under a date: solid for logged sessions, faint for the projected plan. */
function getCalendarDotClass(cell: CalendarCell) {
  if (cell.dayType === "lift") return "bg-accent-green";
  if (cell.dayType === "cardio") return "bg-accent-blue";
  if (cell.dayType === "recovery") return "bg-accent-blue/60";
  if (cell.dayType === "rest") return "bg-text-muted";
  if (cell.isRest) return "bg-text-dim/50";
  if (cell.reason) return "bg-accent-orange/85";
  if (cell.suggestedType === "lift") return "bg-accent-green/35";
  if (cell.suggestedType === "cardio") return "bg-accent-blue/40";
  if (cell.suggestedType === "recovery") return "bg-accent-blue/25";
  if (cell.suggestedType === "rest") return "bg-white/25";
  return null;
}

export function Home() {
  const navigate = useNavigate();
  const history = useWorkoutStore((s) => s.history);
  const activeWorkout = useWorkoutStore((s) => s.activeWorkout);
  const logCardioSession = useWorkoutStore((s) => s.logCardioSession);
  const deleteHistoryEntry = useWorkoutStore((s) => s.deleteHistoryEntry);
  const updateWorkoutDate = useWorkoutStore((s) => s.updateWorkoutDate);
  const program = getProgram("heavy-duty-complete")!;
  const [panel,setPanel]=useState<"switch"|"calendar"|"recovery"|"activity"|"plan"|"edit"|null>(null);
  const [choice, setChoice]=useState<string>();
  const [draft, setDraft]=useState<string[]>();
  const [picker,setPicker]=useState<number|null>(null);
  const close=()=>setPanel(null);
  const [selectedCalendarCell, setSelectedCalendarCell] = useState<CalendarCell | null>(null);
  const [calendarDateDraft, setCalendarDateDraft] = useState("");
  const [calendarActionError, setCalendarActionError] = useState<string | null>(null);
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [showCalendarLegend, setShowCalendarLegend] = useState(false);
  const recoveryStatuses = useMemo(() => getMuscleRecoveryStatus(history), [history]);
  const todayDateKey = formatDateKey(new Date());
  const todayEntries = useMemo(
    () => history.filter((workout) => getIsoDateKey(workout.date) === todayDateKey),
    [history, todayDateKey],
  );
  const suggestedStartDateKey = todayEntries.length > 0 ? addDaysToDateKey(todayDateKey, 1) : todayDateKey;
  const suggested = useMemo(
    () => getUpcomingOpenRollingDays(program.days, history, 1, suggestedStartDateKey)[0] ?? null,
    [program.days, history, suggestedStartDateKey],
  );
  const suggestedSmart = useMemo(
    () =>
      suggested
        ? getSmartProgramDaySuggestion(
            suggested.day,
            program.days,
            projectRecoveryStatuses(recoveryStatuses, daysBetweenDateKeys(suggested.dateKey, todayDateKey)),
            daysBetweenDateKeys(suggested.dateKey, todayDateKey) <= 2,
          )
        : null,
    [program.days, recoveryStatuses, suggested, todayDateKey],
  );

  const streak = useMemo(() => {
    if (history.length === 0) return 0;
    let count = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const check = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayKey = formatDateKey(check);
      const hasWorkout = history.some((w) => getIsoDateKey(w.date) === dayKey);
      if (hasWorkout) {
        count++;
      } else if (i > 0) {
        break;
      }
    }
    return count;
  }, [history]);

  const isCurrentMonth = calendarMonthOffset === 0;

  const { monthSessionCount, monthLabel, calendarDays } = useMemo(() => {
    const now = new Date();
    const viewDate = new Date(now.getFullYear(), now.getMonth() + calendarMonthOffset, 1);
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();

    // Monday-based offset (0=Mon, 6=Sun)
    const startDow = (firstDay.getDay() + 6) % 7;

    const entriesByDate = new Map<string, WorkoutEntry[]>();
    let sessions = 0;
    for (const w of history) {
      const d = new Date(w.date);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const dateKey = getIsoDateKey(w.date);
        entriesByDate.set(dateKey, [...(entriesByDate.get(dateKey) ?? []), w]);
        sessions++;
      }
    }

    const days: CalendarCell[] = [];
    let futureSuggestionOffset = 0;
    for (let i = 0; i < startDow; i++) {
      days.push({ day: 0, dayType: null, isToday: false, isRest: false, isFuture: false, suggestedType: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateKey = formatDateKey(dateObj);
      const entries = entriesByDate.get(dateKey) ?? [];
      const liftEntry = entries.find((entry) => (entry.dayType ?? "lift") === "lift");
      const primaryEntry = liftEntry ?? entries[0];
      const dayType = primaryEntry ? (primaryEntry.dayType ?? "lift") : null;
      const entryKind: CalendarEntryKind = entries.length === 0 ? "empty" : liftEntry ? "lift" : "nonLift";
      const isFuture = dateKey > todayDateKey;
      const isFutureOrUnworkedToday = entries.length === 0 && dateKey >= todayDateKey;
      const leadDays = daysBetweenDateKeys(dateKey, todayDateKey);

      let suggestedType: DayType | null = null;
      let reason: string | undefined;
      let suggestion: string | undefined;

      if (isFutureOrUnworkedToday) {
        const plannedDay = getRollingDayAtOffset(program.days, history, futureSuggestionOffset, todayDateKey);
        if (plannedDay) {
          const smart = getSmartProgramDaySuggestion(
            plannedDay,
            program.days,
            projectRecoveryStatuses(recoveryStatuses, leadDays),
            leadDays <= 2,
          );
          suggestedType = smart.type;
          reason = smart.reason;
          suggestion = smart.suggestion;
        }
        futureSuggestionOffset++;
      }

      days.push({
        day: d,
        dateKey,
        dayType,
        isToday: dateKey === todayDateKey,
        isRest: false,
        isFuture,
        suggestedType,
        reason,
        suggestion,
        entryKind,
        workout: primaryEntry,
      });
    }

    const label = viewDate.toLocaleDateString("en-US", { month: "long", year: calendarMonthOffset === 0 ? undefined : "numeric" });

    return { monthSessionCount: sessions, monthLabel: label, calendarDays: days };
  }, [history, program.days, recoveryStatuses, todayDateKey, calendarMonthOffset]);

  const lastSession = history.find((workout) => getIsoDateKey(workout.date) <= todayDateKey) ?? null;
  const trainedRecovery = recoveryStatuses.filter((status) => status.status !== "never");

  const dateStr = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const isDoneToday = todayEntries.length > 0;
  const todayPlannedDay = !isDoneToday ? getRollingDayAtOffset(program.days, history, 0) : null;
  const isRestOrRecoveryDay = !!todayPlannedDay && (todayPlannedDay.type === "rest" || todayPlannedDay.type === "recovery");
  const daysSinceActivity = getDaysSinceLastActivity(history);
  const showRestSuggestion = (isRestOrRecoveryDay && !isDoneToday) || daysSinceActivity >= 2;
  const restSuggestion = getRestDaySuggestion(daysSinceActivity);
  const nudgeDotClass =
    restSuggestion.type === "light-cardio"
      ? "bg-accent-orange"
      : restSuggestion.type === "active-recovery"
        ? "bg-accent-blue"
        : "bg-accent-green";
  const lastSessionTitle = lastSession ? getSessionTitle(lastSession.day) : null;
  const day = program.days.find(d=>d.id===choice) ?? suggested?.day ?? program.days[0];
  const focus=activeWorkout?.dayId ?? todayEntries[0]?.dayId;
  const name=program.days.find(d=>d.id===focus)?.focus;
  const activeList = activeWorkout?.exercises.filter(e=>!e.skipped);
  const ids=draft ?? getDefaultExerciseIds(day.exercises,history.find(w=>w.dayId===day.id)?.exercises.map(e=>e.id),getEffectiveExercise);
  const path = "/workout/"+(activeWorkout?.dayId ?? day.id);
  const start = () => navigate(path, {state: draft && !activeWorkout ? {exerciseIds:ids} : null});
  const changeDay=(id:string)=>{
    setDraft(undefined);
    setChoice(id);
    close();
  };
  const selectedCalendarLabel = selectedCalendarCell?.dateKey
    ? formatDayDate(createSessionIso(selectedCalendarCell.dateKey))
    : "";
  const prefetchButtonProps = (path: string) => ({
    onMouseEnter: () => prefetchRoute(path),
    onFocus: () => prefetchRoute(path),
    onTouchStart: () => prefetchRoute(path),
  });
  useEffect(() => {
    if (activeWorkout) {
      prefetchRoute(`/workout/${activeWorkout.dayId}`);
      return;
    }

    if (!isDoneToday && suggested) {
      prefetchRoute(`/workout/${suggested.day.id}`);
    }
  }, [activeWorkout, isDoneToday, suggested]);

  const closeCalendarActions = () => {
    setSelectedCalendarCell(null);
    setCalendarDateDraft("");
    setCalendarActionError(null);
  };

  const openCalendarActions = (cell: CalendarCell) => {
    if (cell.day === 0 || !cell.dateKey) return;
    setSelectedCalendarCell(cell);
    setCalendarDateDraft(cell.dateKey);
    setCalendarActionError(null);
  };

  const logManualActivity = (type: "cardio" | "recovery" | "rest", dateKey: string) => {
    const config = MANUAL_ACTIVITY[type];
    return logCardioSession(config.dayId, config.dayName, program.name, type, undefined, dateKey);
  };

  const handleCalendarActivity = (type: "cardio" | "rest") => {
    if (!selectedCalendarCell?.dateKey || activeWorkout) return;
    if (!logManualActivity(type, selectedCalendarCell.dateKey)) {
      setCalendarActionError("You already logged a session on this day.");
      return;
    }
    closeCalendarActions();
  };

  const handleUndoCalendarEntry = () => {
    if (!selectedCalendarCell?.workout) return;
    deleteHistoryEntry(selectedCalendarCell.workout.id);
    closeCalendarActions();
  };

  const handleLiftDateChange = () => {
    if (!selectedCalendarCell?.workout || !selectedCalendarCell.dateKey) return;
    if (!calendarDateDraft) {
      setCalendarActionError("Pick a date.");
      return;
    }
    if (calendarDateDraft === selectedCalendarCell.dateKey) {
      closeCalendarActions();
      return;
    }
    const hasWorkoutOnTargetDate = history.some(
      (workout) =>
        workout.id !== selectedCalendarCell.workout?.id && getIsoDateKey(workout.date) === calendarDateDraft,
    );
    if (hasWorkoutOnTargetDate) {
      setCalendarActionError("Pick an empty date.");
      return;
    }
    if (!updateWorkoutDate(selectedCalendarCell.workout.id, calendarDateDraft)) {
      setCalendarActionError("Pick an empty date.");
      return;
    }
    closeCalendarActions();
  };

  const move=(i:number,step:number)=>{
    const list=[...ids];
    [list[i],list[i+step]]=[list[i+step],list[i]];
    setDraft(list);
  };
  const logged=todayEntries[0];
  const isLift=day.type==="lift";
  const checkedCount = activeList?.flatMap(e=>e.sets).filter(s=>s.completed!==false && s.reps>0).length ?? 0;
  const count=activeList?.length??ids.length;
  return (
    <PageLayout className="note-home flex flex-col gap-7">
      <header className="flex items-start justify-between">
        <div><h1 className="page-title">Today</h1>
          <p className="mt-1">{dateStr}</p>
        </div>
        <button className="btn-icon" aria-label="Calendar" onClick={()=>{setCalendarMonthOffset(0);setPanel("calendar")}}><Icon name="calendar" size={26}/></button>
      </header>

      <section className="surface-card rounded-2xl p-4">
        {activeWorkout ? <>
          <h2 className="text-2xl font-semibold">{name??getSessionTitle(activeWorkout.dayName)}</h2>
          <p className="mt-1 text-text-secondary">{checkedCount} {checkedCount === 1 ? "set" : "sets"} checked</p>
          <button className="btn-primary mt-5 w-full" onClick={start} {...prefetchButtonProps(path)}>Resume workout</button>
        </> : isDoneToday ? <>
          <div className="flex items-center gap-2"><span className="check-circle done"><Icon name="check" size={16}/></span><h2 className="text-2xl font-semibold">{name??getSessionTitle(logged.day)}</h2></div>
          <p className="mt-2 text-text-secondary">Next up · {suggested?.day.focus??"Schedule"}</p>
          <button className="btn-secondary mt-5 w-full" onClick={()=>openCalendarActions(calendarDays.find(c=>c.isToday)??{day:1,dateKey:todayDateKey,isToday:true,isFuture:false,isRest:false,dayType:logged.dayType??"lift",entryKind:(logged.dayType??"lift")==="lift"?"lift":"nonLift",workout:logged,suggestedType:null})}>View log</button>
        </> : <>
          <div className="flex items-start justify-between">
            <button aria-label={"Switch workout, "+day.focus} className="-mt-1 flex min-h-11 items-center gap-2 text-[26px] font-semibold tracking-tight" onClick={()=>setPanel("switch")}>
              {day.focus}<span className="text-ink"><Icon name="down" /></span>
            </button>
            {isLift && <button aria-label="Edit workout" className="btn-icon -mt-1 -mr-1" onClick={()=>setPanel("edit")}><Icon name="edit" size={30}/></button>}
          </div>
          <p className="text-base text-text-secondary">{isLift?day.name[0]+day.name.slice(1).toLowerCase():day.duration??"Recovery day"}</p>
          {isLift && <button className="note-line mt-4 border-t border-separator text-[17px]" onClick={()=>setPanel("plan")}>
            {count} {count===1?"exercise":"exercises"} <Icon name="right" size={19}/>
          </button>}
          {!isLift && <p className="my-4 text-[15px] text-text-secondary">{day.description}</p>}
          {day.id===suggested?.day.id && suggestedSmart?.reason && <p className="mb-3 text-sm text-accent-orange">{suggestedSmart.reason}. {suggestedSmart.suggestion}</p>}
          <button onClick={start} {...prefetchButtonProps(path)} className="btn-primary mt-1 w-full">{getPlannedDayActionLabel(day)}</button>
        </>}
      </section>
      <div className="list-group">
        {!activeWorkout && !isDoneToday && <button className="note-line" onClick={()=>setPanel("activity")}><Icon name="plus" size={24}/>Log activity<Icon name="right" size={18}/></button>}
        <button className="note-line" onClick={()=>navigate("/progress",{state:{tab:"schedule"}})} {...prefetchButtonProps("/progress")}><Icon name="calendar"/>Schedule<Icon name="right" size={18}/></button>
        <button className="note-line" onClick={()=>setPanel("recovery")}><Icon name="leaf" />Recovery<Icon name="right" size={18}/></button>
      </div>

      {panel==="switch" && <Sheet title="Choose workout" onClose={close}>
        {program.days.map(d=><button key={d.id} className="note-line" onClick={()=>changeDay(d.id)}>{d.focus}{day.id===d.id&&<Icon name="check"/>}</button>)}
        <button className="note-line text-ink" onClick={()=>navigate("/workout/open")}><Icon name="plus"/>Open workout</button>
      </Sheet>}
      {panel==="activity" && <Sheet title="Log activity" onClose={close}>
        {(["cardio","recovery","rest"] as const).map(type=><button className="note-line" key={type} onClick={()=>{logManualActivity(type,todayDateKey);close()}}>{MANUAL_ACTIVITY[type].dayName}<Icon name="plus"/></button>)}
        <button className="note-line text-ink" onClick={()=>navigate("/workout/open")}>Open workout<Icon name="right"/></button>
      </Sheet>}
      {(panel==="plan"||panel==="edit") && picker===null && <Sheet title={panel==="edit"?"Edit workout":day.focus} onClose={close}>
        {ids.map((id,i)=>{
          const title=getEffectiveExercise(id)?.name??id;
          return <div key={id} className="note-line">
            {panel==="edit"?<>
              <button aria-label={"Swap "+title} className="flex min-h-11 flex-1 items-center gap-2 text-left" onClick={()=>setPicker(i)}>{title}<span className="text-ink"><Icon name="swap" size={17}/></span></button>
              <div className="flex shrink-0">
                <button className="btn-icon rotate-90" disabled={!i} aria-label={"Move "+title+" up"} onClick={()=>move(i,-1)}><Icon name="left" size={18}/></button>
                <button className="btn-icon rotate-90" disabled={i===ids.length-1} aria-label={"Move "+title+" down"} onClick={()=>move(i,1)}><Icon name="right" size={18}/></button>
                <button className="btn-icon text-accent-red" aria-label={"Remove "+title} disabled={ids.length===1} onClick={()=>setDraft(ids.filter(x=>x!==id))}><Icon name="close" size={18}/></button>
              </div>
            </>:<><span className="text-text-muted">{i+1}</span>{title}</>}
          </div>
        })}
        {panel==="edit"?<>
          <button className="note-link" onClick={()=>setPicker(-1)}><Icon name="plus"/>Add exercise</button>
          <button className="btn-secondary mt-3 w-full" onClick={close}>Done</button>
          {draft&&<button className="note-link w-full" onClick={()=>setDraft(undefined)}>Reset to plan</button>}
        </>:<button onClick={()=>setPanel("edit")} className="note-link w-full">Edit workout</button>}
      </Sheet>}
      {picker!==null && <ExercisePickerModal mode={picker<0?"add":"swap"} activeExerciseIds={ids} currentExerciseId={ids[picker]}
        onClose={()=>setPicker(null)} onSelect={ex=>{setDraft(picker<0?[...ids,ex.id]:ids.map((id,i)=>i===picker?ex.id:id));setPicker(null)}}/>}
      {panel==="calendar" && !selectedCalendarCell && <Sheet title="Calendar" onClose={close}>
        <div className="surface-card rounded-[1.25rem] p-4">
          <div className="-mt-1.5 flex items-center justify-between gap-3 pl-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <h3 className="text-[15px] font-semibold text-text-primary">{monthLabel}</h3>
              <span className="text-[13px] tabular-nums text-text-muted">{monthSessionCount} logged</span>
            </div>
            <div className="-mr-1.5 flex items-center gap-0">
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((o) => o - 1)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary active:bg-fill-strong"
                aria-label="Previous month"
              >
                <ChevronIcon direction="left" />
              </button>
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((o) => o + 1)}
                disabled={isCurrentMonth}
                className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary active:bg-fill-strong"
                aria-label="Next month"
              >
                <ChevronIcon />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7">
            {["M", "T", "W", "T", "F", "S", "S"].map((label, index) => (
              <div key={`${label}-${index}`} className="flex h-7 items-center justify-center">
                <span className="text-[11px] font-medium text-text-muted">{label}</span>
              </div>
            ))}

            {calendarDays.map((cell, index) => {
              const dotClass = cell.day === 0 ? null : getCalendarDotClass(cell);
              return (
                <div key={`${cell.day}-${index}`} className="flex items-center justify-center">
                  {cell.day === 0 ? (
                    <div className="h-12 w-10" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCalendarActions(cell)}
                      aria-current={cell.isToday ? "date" : undefined}
                      className="flex h-12 w-full flex-col items-center justify-center gap-1 rounded-[0.875rem] active:bg-fill"
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] tabular-nums ${getCalendarNumberClass(cell)}`}
                      >
                        {cell.day}
                      </span>
                      <span className={`h-1 w-1 rounded-full ${dotClass ?? "bg-transparent"}`} aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="-mb-1.5 mt-2 flex items-center justify-between gap-3 pl-1">
            <p className="text-[12px] text-text-muted">Tap a date to log, undo, or move.</p>
            <button
              type="button"
              onClick={() => setShowCalendarLegend((value) => !value)}
              aria-expanded={showCalendarLegend}
              className="btn-tertiary -mr-1 shrink-0 px-3 text-[13px]"
            >
              {showCalendarLegend ? "Hide legend" : "Legend"}
            </button>
          </div>

          {showCalendarLegend && (
            <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2 border-t border-separator px-1 pt-3 text-[12px] text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-green" />
                Lift
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />
                Cardio
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-blue/60" />
                Recovery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-text-muted" />
                Rest
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-green/35" />
                Planned
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-orange/85" />
                Suggested change
              </span>
            </div>
          )}
        </div>
      <section className="animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="surface-card grid grid-cols-[1fr_1fr_1.4fr] divide-x divide-separator rounded-[1.25rem] py-4">
          <div className="min-w-0 px-4">
            <p className="stat-value text-[1.5rem] text-text-primary">{streak}</p>
            <p className="mt-1.5 text-[12px] text-text-muted">Day streak</p>
          </div>
          <div className="min-w-0 px-4">
            <p className="stat-value text-[1.5rem] text-text-primary">{history.length}</p>
            <p className="mt-1.5 text-[12px] text-text-muted">Workouts</p>
          </div>
          <div className="min-w-0 px-4">
            <p className="stat-value truncate text-[1.5rem] text-text-primary">
              {lastSession ? formatRelativeDateShort(lastSession.date) : "None"}
            </p>
            <p className="mt-1.5 text-[12px] leading-snug break-words text-text-muted">
              {lastSessionTitle ?? "No sessions yet"}
            </p>
            {lastSession && (
              <p className="mt-0.5 text-[12px] leading-snug tabular-nums text-text-muted">
                {formatDayDate(lastSession.date)}
              </p>
            )}
          </div>
        </div>
      </section>

</Sheet>}
      {panel==="recovery" && <Sheet title="Recovery" onClose={close}>
        {trainedRecovery.length > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label={`${trainedRecovery.length} groups`}>
            {trainedRecovery.map((status) => (
              <div
                key={status.group}
                className="inline-flex min-h-8 items-center gap-2 rounded-full bg-fill px-3 text-[13px]"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${status.status === "recovering" ? "bg-accent-orange" : "bg-accent-green"}`}
                />
                <span className="text-text-primary">{status.group}</span>
                <span className="tabular-nums text-text-muted">
                  {status.daysSinceLastTrained === 0 ? "today" : `${status.daysSinceLastTrained}d`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-1 text-[13px] leading-relaxed text-text-muted">
            Log your first lift to see muscle recovery.
          </p>
        )}

        {showRestSuggestion && (
          <div className="surface-card mt-2.5 rounded-[1.25rem] p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="section-title flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${nudgeDotClass}`} aria-hidden />
                {restSuggestion.type === "full-rest" ? "Rest day" : "Stay active"}
              </span>
              <span className="text-[12px] tabular-nums text-text-muted">
                {daysSinceActivity === 999 ? "No recent activity" : `${daysSinceActivity}d since last session`}
              </span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">{restSuggestion.message}</p>

            {restSuggestion.activities.length > 0 && restSuggestion.type !== "full-rest" && (
              <div className="mt-3 divide-y divide-separator border-t border-separator">
                {restSuggestion.activities.map((activity, index) => (
                  <div key={`${activity.name}-${index}`} className="py-3 last:pb-0">
                    <p className="text-[14px] text-text-primary">{activity.name}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-text-muted">{activity.note}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
</Sheet>}
      {selectedCalendarCell && (
        <Sheet title={selectedCalendarLabel} onClose={closeCalendarActions}>
                  {selectedCalendarCell.workout && (
                    <div className="mt-3">
                      <p className="text-[15px] font-medium text-text-primary">
                        {getSessionTitle(selectedCalendarCell.workout.day)}
                      </p>
                      {selectedCalendarCell.workout.activityName && (
                        <p className="mt-0.5 text-[13px] text-text-secondary">
                          {selectedCalendarCell.workout.activityName}
                        </p>
                      )}
                    </div>
                  )}
                  <p className={`${selectedCalendarCell.workout ? "mt-3" : "mt-1"} text-[13px] leading-relaxed text-text-muted`}>
                    {selectedCalendarCell.entryKind === "empty"
                      ? "Nothing is logged here yet."
                      : selectedCalendarCell.entryKind === "lift"
                        ? "Choose an empty date to move this workout."
                        : "You can undo this log."}
                  </p>
              {selectedCalendarCell.entryKind === "empty" && (
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleCalendarActivity("cardio")}
                    disabled={!!activeWorkout}
                    className="btn-secondary w-full px-4 text-[15px]"
                  >
                    {ACTIVITY_ICONS.cardio}
                    Log cardio
                  </button>
                  <button
                    onClick={() => handleCalendarActivity("rest")}
                    disabled={!!activeWorkout}
                    className="btn-secondary w-full px-4 text-[15px]"
                  >
                    {ACTIVITY_ICONS.rest}
                    Log rest
                  </button>
                </div>
              )}

              {selectedCalendarCell.entryKind === "nonLift" && (
                <button onClick={handleUndoCalendarEntry} className="btn-danger mt-5 w-full text-[15px]">
                  Undo this log
                </button>
              )}

              {selectedCalendarCell.entryKind === "lift" && (
                <div className="mt-5 flex flex-col gap-2">
                  <button className="btn-secondary" onClick={()=>navigate("/history/"+selectedCalendarCell.workout?.id+"/edit")}>Edit workout</button>
                  <label className="section-label" htmlFor="calendar-date-move">
                    New date
                  </label>
                  <input
                    id="calendar-date-move"
                    type="date"
                    value={calendarDateDraft}
                    max={todayDateKey}
                    onChange={(event) => {
                      setCalendarDateDraft(event.target.value);
                      setCalendarActionError(null);
                    }}
                    className="input-shell input-focus h-11 w-full px-4 text-[15px] text-text-primary outline-none"
                  />
                  <button onClick={handleLiftDateChange} className="btn-primary mt-2 w-full text-[15px]">
                    Move workout
                  </button>
                </div>
              )}

              {activeWorkout && selectedCalendarCell.entryKind === "empty" && (
                <p className="mt-3 text-[13px] leading-relaxed text-text-muted">
                  Finish or cancel the workout in progress before logging another date.
                </p>
              )}

              {calendarActionError && (
                <p role="alert" className="mt-3 text-[13px] text-accent-orange">{calendarActionError}</p>
              )}
        </Sheet>
      )}
    </PageLayout>
  );
}
