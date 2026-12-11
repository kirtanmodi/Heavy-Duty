import {useRef, useState, type ChangeEvent} from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Notes";
import {PageLayout} from "../components/layout/PageLayout";
import {exportJSON, exportCSV, validateImport} from "../lib/export";
import {useExerciseStore} from "../store/exerciseStore";
import {useSettingsStore} from "../store/settingsStore";
import {useWorkoutStore} from "../store/workoutStore";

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


export default function Setup(){
  const history = useWorkoutStore(s => s.history);
  const {autoStartTimer, restTimerSound, setAutoStartTimer, setRestTimerSound} = useSettingsStore();
  const [dataExpanded, setDataExpanded] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const importMessageTone = importMsg?.includes("restored") ? "text-accent-green" : "text-accent-orange";
  const fileRef=useRef<HTMLInputElement>(null);
  const handleExportJSON = () => {
    const workoutState = useWorkoutStore.getState();
    const exState = useExerciseStore.getState();
    const stState = useSettingsStore.getState();
    exportJSON({
      history: workoutState.history,
      activeWorkout: workoutState.activeWorkout,
      lastCompletedWorkout: workoutState.lastCompletedWorkout,
    }, {
      customExercises: exState.customExercises,
      nameOverrides: exState.nameOverrides,
      removedIds: exState.removedIds,
      weightMode: exState.weightMode,
      equipmentOverride: exState.equipmentOverride,
    }, {
      activeProgram: stState.activeProgram,
      restTimerSeconds: stState.restTimerSeconds,
      autoStartTimer: stState.autoStartTimer,
      restTimerSound: stState.restTimerSound,
      gymEquipment: stState.gymEquipment,
      customGymEquipment: stState.customGymEquipment,
    });
  };

  const handleExportCSV = () => exportCSV(history);

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result as string);
        const parsed = validateImport(json);
        if (!parsed) {
          setImportMsg("This is not a valid backup file.");
          return;
        }
        if(!window.confirm("Replace workouts, exercises and settings on this device with this backup?")) return;
        const workoutStore = useWorkoutStore.getState();
        const exerciseStore = useExerciseStore.getState();
        const settingsStore = useSettingsStore.getState();

        workoutStore.clearAll();
        exerciseStore.clearAll();
        settingsStore.clearAll();

        workoutStore.restoreState(parsed.backup.workout);
        exerciseStore.restoreState(parsed.backup.exercises);
        settingsStore.restoreState(parsed.backup.settings);

        setImportMsg(
          parsed.sourceVersion === 1
            ? "Old backup restored. Settings it did not have are back to their defaults."
            : "Backup restored. It replaced the data on this device.",
        );
      } catch {
        setImportMsg("Could not read this file.");
      }
    };
    reader.onerror = () => setImportMsg("Could not read this file.");
    reader.readAsText(file);
    e.target.value = "";
  };


return <PageLayout className="flex flex-col gap-7">
  <header className="px-1 pt-2"><h1 className="page-title">Setup</h1></header>
  <section className="list-group px-4">
    <Link className="note-line" to="/exercises"><Icon name="lift"/>Exercises<Icon name="right" size={18}/></Link>
    <Link className="note-line" to="/my-gym"><Icon name="gym"/>My Gym<Icon name="right" size={18}/></Link>
  </section>
  <section className="flex flex-col gap-2.5">
    <h2 className="section-label px-1">Rest timer</h2>
    <div className="list-group px-4">
      <button role="switch" aria-checked={autoStartTimer} onClick={()=>setAutoStartTimer(!autoStartTimer)} className="note-line">Start after each set<span className="switch" /></button>
      <button role="switch" aria-checked={restTimerSound} onClick={()=>setRestTimerSound(!restTimerSound)} className="note-line">Sound<span className="switch"/></button>
    </div>
  </section>
  <section className="flex flex-col gap-2.5">
    <h2 className="section-label px-1">Your data</h2>
        <div className="list-group">
          <button
            onClick={handleExportJSON}
            className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-3 text-left active:bg-fill"
          >
            <svg {...iconProps} className="h-[1.125rem] w-[1.125rem] shrink-0 text-text-muted">
              <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" />
            </svg>
            <span className="flex-1 text-[15px] text-text-primary">Export backup</span>
            <span className="text-[13px] text-text-muted">JSON</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-3 text-left active:bg-fill"
          >
            <svg {...iconProps} className="h-[1.125rem] w-[1.125rem] shrink-0 text-text-muted">
              <path d="M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9" />
            </svg>
            <span className="flex-1 text-[15px] text-text-primary">Export history</span>
            <span className="text-[13px] text-text-muted">CSV</span>
          </button>
          <button
            onClick={() => setDataExpanded((value) => !value)}
            aria-expanded={dataExpanded}
            className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-3 text-left active:bg-fill"
          >
            <svg {...iconProps} className="h-[1.125rem] w-[1.125rem] shrink-0 text-text-muted">
              <path d="M4 12a8 8 0 1 0 2.35-5.65L4 8.7M4 4v4.7h4.7" />
            </svg>
            <span className="flex-1 text-[15px] text-text-primary">Restore from backup</span>
            <Icon name={dataExpanded ? "down" : "right"} size={18}/>
          </button>

          {dataExpanded && (
            <div className="flex flex-col gap-3 px-4 py-4 animate-fade-in">
              <p className="text-[13px] leading-relaxed text-text-secondary">
                Restoring a JSON backup replaces your current history, settings, and any in-progress workout on this
                device.
              </p>
              <button onClick={() => fileRef.current?.click()} className="btn-danger w-full text-[15px]">
                Choose backup file
              </button>
              <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
              {importMsg && <p className={`text-center text-[13px] ${importMessageTone}`}>{importMsg}</p>}
            </div>
          )}
        </div>
      </section>


  <p className="px-1 text-sm text-text-muted">Saved on this device only · {history.length} {history.length === 1 ? "session" : "sessions"}</p>
</PageLayout>
}