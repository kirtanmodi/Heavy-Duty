import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Notes";
import { getEffectiveExercise } from "../data/exercises";
import { checkPR, hasPR, getPRLabel } from "../lib/records";
import { getLastSets, useWorkoutStore } from "../store/workoutStore";
import { useExerciseStore } from "../store/exerciseStore";
import { StepperInput } from "./StepperInput";
import type { Equipment, ExerciseEntry, SetEntry, OverloadSuggestion } from "../types";

interface RestButton {
  label: string;
  onClick: () => void;
}

interface ExerciseCardProps {
  onBrowse?: ()=>void;
  mode?: "workout" | "history-edit";
  entry: ExerciseEntry;
  exerciseIndex: number;
  onSetChange: (exerciseIndex: number, setIndex: number, field: keyof SetEntry, value: number | boolean) => void;
  onAddSet: (exerciseIndex: number) => void;
  onRemoveSet: (exerciseIndex: number, setIndex: number) => void;
  onSwap: (exerciseIndex: number) => void;
  onRemove: (exerciseIndex: number) => void;
  onAutoReplace?: (exerciseIndex: number) => void;
  onBackOff?: (exerciseIndex: number) => void;
  canBackOff?: boolean;
  onSkip?: (exerciseIndex: number) => void;
  onUnskip?: (exerciseIndex: number) => void;
  onSetComplete?: (exerciseIndex: number, setIndex: number) => void;
  showOverloadBanner?: boolean;
  overloadSuggestion?: OverloadSuggestion;
  restButtons?: RestButton[];
  previousSets?: SetEntry[];
}

const EQUIPMENT_OPTIONS: Equipment[] = ["barbell", "dumbbells", "cable", "machine", "bodyweight+"];

const formatEquipment = (eq: Equipment) =>
  eq === "bodyweight+" ? "BW+" : eq.charAt(0).toUpperCase() + eq.slice(1);

/* ---------- Small presentational pieces ---------- */

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function MoreButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`btn-icon transition-colors ${
        open ? "bg-fill text-text-primary" : "bg-transparent text-text-muted active:bg-fill"
      }`}
      aria-label="Exercise options"
      aria-expanded={open}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <circle cx="5.5" cy="12" r="1.6" />
        <circle cx="12" cy="12" r="1.6" />
        <circle cx="18.5" cy="12" r="1.6" />
      </svg>
    </button>
  );
}

function MenuPanel({ children, up = false }: { children: ReactNode; up?: boolean }) {
  return (
    <div
      className={`sheet-surface absolute right-0 z-50 w-56 overflow-hidden rounded-[0.875rem] py-1 animate-fade-in ${
        up ? "bottom-full mb-1" : "top-full mt-1"
      }`}
    >
      {children}
    </div>
  );
}

function MenuItem({
  onClick,
  icon,
  children,
  danger = false,
  disabled = false,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-11 w-full items-center gap-3 px-4 text-left text-[15px] transition-colors ${
        disabled
          ? "cursor-not-allowed text-text-dim"
          : `active:bg-fill ${danger ? "text-accent-red" : "text-text-primary"}`
      }`}
    >
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center ${
          disabled ? "opacity-60" : danger ? "" : "text-text-secondary"
        }`}
      >
        {icon}
      </span>
      {children}
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 h-px bg-separator" />;
}

const SwapIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
  </svg>
);

const ShuffleIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
  </svg>
);

const BackOffIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M12 5v14m0 0l-5-5m5 5l5-5" />
  </svg>
);

const SkipIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M5 5l10 7-10 7V5zM19 5v14" />
  </svg>
);

const UnskipIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M9 12l2 2 4-4" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const ToolsIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </svg>
);

const TrashIcon = () => (
  <svg {...iconProps} className="h-[18px] w-[18px]">
    <path d="M4 7h16M10 11v6m4-6v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" />
  </svg>
);

function RemoveConfirm({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="flex flex-col gap-3 animate-fade-in">
      <p className="text-[15px] font-semibold text-text-primary">Remove this exercise?</p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={onConfirm} className="btn-danger min-h-11 px-4 text-[14px]">
          Remove
        </button>
        <button onClick={onCancel} className="btn-secondary min-h-11 px-4 text-[14px]">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function ExerciseCard({
  mode = "workout",
  onBrowse,
  entry,
  exerciseIndex,
  onSetChange,
  onAddSet,
  onRemoveSet,
  onSwap,
  onRemove,
  onAutoReplace,
  onBackOff,
  canBackOff = false,
  onSkip,
  onUnskip,
  onSetComplete,
  showOverloadBanner,
  overloadSuggestion,
  restButtons,
  previousSets,
}: ExerciseCardProps) {
  const [removeConfirm, setRemoveConfirm] = useState(false);
  const [weightOverride, setWeightOverride] = useState<boolean | undefined>(undefined);
  const [showMenu, setShowMenu] = useState(false);
  const [menuUp, setMenuUp] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { weightMode, setWeightMode, equipmentOverride, setEquipmentOverride } = useExerciseStore();
  const history = useWorkoutStore((s) => s.history);

  const exercise = getEffectiveExercise(entry.id);

  useEffect(() => {
    if (!showMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showMenu]);

  if (!exercise) return null;

  const isHistoryEdit = mode === "history-edit";

  // Open the overflow menu upward when its trigger sits in the lower part of the screen,
  // so it stays clear of the floating bottom bar.
  const toggleMenu = () => {
    if (!showMenu && menuRef.current) {
      setMenuUp(menuRef.current.getBoundingClientRect().bottom > window.innerHeight * 0.55);
    }
    setShowMenu(!showMenu);
  };

  // Cards carry no z-index: they must not form a stacking context, so an open menu panel's
  // z-50 layers above sibling cards and the floating bottom bar (z-40) without lifting the card.

  // Collapsed skipped render
  if (entry.skipped) {
    return (
      <div className="surface-card-muted relative rounded-[1.25rem]">
        <div className="flex min-h-14 items-center gap-2.5 py-1.5 pl-4 pr-1.5">
          <h2 className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-text-muted">{entry.name}</h2>
          <span className="shrink-0 rounded-full bg-fill px-2 py-0.5 text-[12px] font-medium leading-tight text-text-muted">
            Skipped
          </span>
          <div className="relative shrink-0" ref={menuRef}>
            <MoreButton open={showMenu} onClick={toggleMenu} />
            {showMenu && (
              <MenuPanel up={menuUp}>
                {onUnskip && (
                  <MenuItem
                    onClick={() => { onUnskip(exerciseIndex); setShowMenu(false); }}
                    icon={<UnskipIcon />}
                  >
                    Unskip
                  </MenuItem>
                )}
                <MenuItem
                  onClick={() => { onSwap(exerciseIndex); setShowMenu(false); }}
                  icon={<SwapIcon />}
                >
                  Swap exercise
                </MenuItem>
                <MenuDivider />
                <MenuItem
                  onClick={() => { setRemoveConfirm(true); setShowMenu(false); }}
                  icon={<TrashIcon />}
                  danger
                >
                  Remove
                </MenuItem>
              </MenuPanel>
            )}
          </div>
        </div>
        {removeConfirm && (
          <div className="border-t border-separator px-4 pb-4 pt-3">
            <RemoveConfirm
              onConfirm={() => { onRemove(exerciseIndex); setRemoveConfirm(false); }}
              onCancel={() => setRemoveConfirm(false)}
            />
          </div>
        )}
      </div>
    );
  }
  const isBwExercise = exercise.equipment === "bodyweight+";

  const bwMode = (() => {
    if (weightOverride !== undefined) return !weightOverride;
    if (!isBwExercise) return false;
    const stored = weightMode[entry.id];
    if (stored) return stored === "bodyweight";
    const last = getLastSets(entry.id, history);
    if (last && last.some((s) => s.weight > 0)) return false;
    return true;
  })();

  const toggleWeightMode = () => {
    setWeightOverride(bwMode);
    setWeightMode(entry.id, bwMode ? "weighted" : "bodyweight");
  };

  const handleRemoveConfirmed = () => {
    onRemove(exerciseIndex);
    setRemoveConfirm(false);
  };

  const isSetComplete = (set: SetEntry) => set.completed !== false && set.reps > 0;
  const toggleSetComplete = (index:number) => {
    const set = entry.sets[index];
    const next = !isSetComplete(set);
    onSetChange(exerciseIndex, index, "completed", next);
    if(next) onSetComplete?.(exerciseIndex, index);
  };
  const equipmentLabel = formatEquipment(exercise.equipment);
  const toolsLabel = showDetails ? "Done editing" : "Edit sets and equipment";

  const getSetPR = (set: SetEntry) => {
    if (!showOverloadBanner) return null;
    if (!isSetComplete(set)) return null;
    if (set.reps === 0) return null;
    const pr = checkPR(entry.id, set, history);
    return hasPR(pr) ? getPRLabel(pr) : null;
  };

  const overloadDotClass =
    overloadSuggestion?.type === "increase"
      ? "bg-accent-green"
      : overloadSuggestion?.type === "decrease"
        ? "bg-accent-orange"
        : overloadSuggestion?.type === "testing"
          ? "bg-accent-blue"
          : "bg-text-muted";

  const showSetRemoval = showDetails || isHistoryEdit;
  const grid = "set-grid" + (bwMode ? " bodyweight" : "");
  return (
    <div className={isHistoryEdit?"edit-card surface-card relative rounded-2xl p-4":"relative"}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className={isHistoryEdit?"section-title":"text-[24px] font-semibold leading-tight tracking-tight"}>
              {onBrowse ? <button className="flex min-h-11 items-center gap-2 text-left" onClick={onBrowse} aria-label={"Choose exercise, "+entry.name}>{entry.name}<span className="text-ink"><Icon name="down" size={19}/></span></button> : entry.name}
            </h2>
            <button onClick={()=>setShowDetails(v=>!v)} aria-expanded={showDetails}
              aria-label={equipmentLabel+". "+toolsLabel}
              className="flex min-h-10 flex-wrap items-center gap-2 text-[15px] text-text-secondary">
              {equipmentLabel} <span aria-hidden>·</span> {exercise.repRange.join("–")} reps
              {isBwExercise && (bwMode ? " · BW only" : " · Weighted")}
            </button>
          </div>
          {/* Context menu */}
          <div className="more relative -mr-2 shrink-0" ref={menuRef}>
            <MoreButton open={showMenu} onClick={toggleMenu} />
            {showMenu && (
              <MenuPanel up={menuUp}>
                <MenuItem
                  onClick={() => { onSwap(exerciseIndex); setShowMenu(false); }}
                  icon={<SwapIcon />}
                >
                  Swap exercise
                </MenuItem>
                {onAutoReplace && (
                  <MenuItem
                    onClick={() => { onAutoReplace(exerciseIndex); setShowMenu(false); }}
                    icon={<ShuffleIcon />}
                  >
                    Auto replace
                  </MenuItem>
                )}
                {onBackOff && (
                  <MenuItem
                    onClick={() => {
                      if (!canBackOff) return;
                      onBackOff(exerciseIndex);
                      setShowMenu(false);
                    }}
                    disabled={!canBackOff}
                    icon={<BackOffIcon />}
                  >
                    Back off
                  </MenuItem>
                )}
                {onSkip && (
                  <MenuItem
                    onClick={() => { onSkip(exerciseIndex); setShowMenu(false); }}
                    icon={<SkipIcon />}
                  >
                    Skip this week
                  </MenuItem>
                )}
                <MenuItem
                  onClick={() => { setShowDetails((prev) => !prev); setShowMenu(false); }}
                  icon={<ToolsIcon />}
                >
                  {toolsLabel}
                </MenuItem>
                <MenuDivider />
                <MenuItem
                  onClick={() => { setRemoveConfirm(true); setShowMenu(false); }}
                  icon={<TrashIcon />}
                  danger
                >
                  Remove
                </MenuItem>
              </MenuPanel>
            )}
          </div>
        </div>

        {/* Exercise tools: equipment + bodyweight logging mode */}
        {showDetails && (
          <div className="-mt-1 flex flex-col gap-3 animate-fade-in">
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const isActive = exercise.equipment === eq;
                const hasOverride = !!equipmentOverride[entry.id];
                return (
                  <button
                    key={eq}
                    onClick={() => {
                      setEquipmentOverride(entry.id, eq);
                      setWeightOverride(undefined);
                    }}
                    aria-pressed={isActive}
                    className={`chip h-9 shrink-0 px-3.5 font-medium transition-colors ${
                      isActive ? "bg-highlight text-text-primary" : "text-text-secondary active:bg-fill-strong"
                    }`}
                  >
                    {/* A blue dot marks equipment switched away from the exercise's default. */}
                    {isActive && hasOverride && (
                      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
                    )}
                    {formatEquipment(eq)}
                  </button>
                );
              })}
            </div>

            {isBwExercise && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] text-text-muted">
                  {bwMode ? "Logging bodyweight only" : "Logging added weight"}
                </span>
                <button
                  onClick={toggleWeightMode}
                  className="btn-secondary min-h-11 shrink-0 px-4 text-[14px]"
                >
                  {bwMode ? "Add weight" : "BW only"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Overload suggestion */}
        {showOverloadBanner && overloadSuggestion && (
          <div className="-mt-1 flex items-start gap-2.5 text-[13px] leading-relaxed">
            <span aria-hidden className={`mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full ${overloadDotClass}`} />
            <p className="min-w-0 text-text-secondary">
              <span className="font-medium text-text-primary">
                {overloadSuggestion.type === "increase"
                  ? bwMode ? "Reps maxed" : "Weight up"
                  : overloadSuggestion.type === "decrease"
                    ? "Weight down"
                    : overloadSuggestion.type === "testing"
                      ? "Baseline"
                      : "Building reps"}
              </span>
              <span aria-hidden className="mx-1.5 text-text-dim">·</span>
              {overloadSuggestion.message}
            </p>
          </div>
        )}

        <div>
          <div className={grid+" text-sm text-text-secondary"}>
            <span>Set</span>{!bwMode && <span className="text-center">kg</span>}
            <span className="text-center">Reps</span><span />
          </div>
          {entry.sets.map((set,i)=>{
            const prev = previousSets?.[i];
            const done = isSetComplete(set);
            const pr = getSetPR(set);
            const role = set.toFailure ? "Work" : i===0 && entry.sets.some(s=>s.toFailure) ? "Warm-up" : "Set "+(i+1);
            const label = entry.name+", set "+(i+1);
            return <div key={i} className="border-b border-separator py-2">
              <div className={grid}>
                <button onClick={()=>onSetChange(exerciseIndex,i,"toFailure",!set.toFailure)}
                  aria-label={"Set "+(i+1)+" to failure"} aria-pressed={set.toFailure}
                  className="min-h-11 text-left text-sm">{role}</button>
                {!bwMode && <StepperInput label={label+" weight in kg"} value={set.weight} onChange={v=>onSetChange(exerciseIndex,i,"weight",v)}
                  step={exercise.weightIncrement} inputMode="decimal" />}
                <StepperInput label={label+" reps"} value={set.reps} onChange={v=>onSetChange(exerciseIndex,i,"reps",v)} step={1}/>
                {isHistoryEdit ?
                  <button className="btn-icon text-accent-red" disabled={entry.sets.length<=1} onClick={()=>onRemoveSet(exerciseIndex,i)} aria-label={"Remove set "+(i+1)}><Icon name="close" size={18}/></button> :
                  <button className="flex h-12 w-11 items-center justify-center" disabled={!set.reps} onClick={()=>toggleSetComplete(i)}
                    aria-pressed={done} aria-label={"Mark "+label+" complete"}>
                    <span className={"check-circle "+(done?"done":"")}>{done&&<Icon name="check" size={16}/>}</span>
                  </button>}
              </div>
              {prev && <button className="min-h-8 text-[13px] text-text-muted" onClick={()=>{
                onSetChange(exerciseIndex,i,"reps",prev.reps);
              }} aria-label={"Use last reps, "+prev.reps}>Last {prev.reps} reps</button>}
              {prev&&!bwMode&&<button className="ml-4 min-h-8 text-[13px] text-text-muted" onClick={()=>onSetChange(exerciseIndex,i,"weight",prev.weight)}>Last {prev.weight} kg</button>}
              {pr&&<span className="ml-2 text-xs text-ink">{pr}</span>}
              {showSetRemoval && !isHistoryEdit && entry.sets.length>1 && <button className="ml-auto block min-h-9 text-sm text-accent-red" onClick={()=>onRemoveSet(exerciseIndex,i)}>Remove set {i+1}</button>}
            </div>
          })}
          <div className="mt-1 flex items-center justify-between gap-2">
            <button onClick={()=>onAddSet(exerciseIndex)} className="note-link">Add set</button>
            {restButtons?.map(btn=><button className="btn-icon gap-1" key={btn.label} onClick={btn.onClick} aria-label={btn.label}><Icon name="timer" size={19}/><span className="text-sm tabular-nums">{btn.label.replace("Rest ","")}</span></button>)}
          </div>
        </div>
        {/* Remove confirm */}
        {removeConfirm && (
          <div className="border-t border-separator pt-3">
            <RemoveConfirm onConfirm={handleRemoveConfirmed} onCancel={() => setRemoveConfirm(false)} />
          </div>
        )}
      </div>
    </div>
  );
}
