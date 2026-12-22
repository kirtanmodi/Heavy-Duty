import { useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { Icon, Page, Segments, Sheet, SubHeader, SwitchRow, Toast } from "../components/ui";
import { goals } from "../lib/coach";
import { formatRelativeDate } from "../lib/dates";
import { exportCSV, exportJSON, validateImport, type ValidatedBackup } from "../lib/export";
import { useInstall } from "../lib/install";
import { useExerciseStore } from "../store/exerciseStore";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";
import type { Theme } from "../types";

function saveBackup() {
  const { history, activeWorkout, lastCompletedWorkout } = useWorkoutStore.getState();
  const { customExercises, nameOverrides, removedIds, weightMode, equipmentOverride } = useExerciseStore.getState();
  const {
    activeProgram,
    restTimerSeconds,
    autoStartTimer,
    restTimerSound,
    gymEquipment,
    customGymEquipment,
    goal,
    liftDaysPerWeek,
    theme,
    bodyWeight,
    keepAwake,
    updateSettings,
  } = useSettingsStore.getState();
  exportJSON(
    { history, activeWorkout, lastCompletedWorkout },
    { customExercises, nameOverrides, removedIds, weightMode, equipmentOverride },
    { activeProgram, restTimerSeconds, autoStartTimer, restTimerSound, gymEquipment, customGymEquipment, goal, liftDaysPerWeek, theme, bodyWeight, keepAwake },
  );
  updateSettings({ lastBackupAt: new Date().toISOString() });
}

function restore({ backup }: ValidatedBackup) {
  useWorkoutStore.getState().clearAll();
  useExerciseStore.getState().clearAll();
  useSettingsStore.getState().clearAll();
  useWorkoutStore.getState().restoreState(backup.workout);
  useExerciseStore.getState().restoreState(backup.exercises);
  useSettingsStore.getState().restoreState(backup.settings);
}

export function Setup() {
  const count = useWorkoutStore((s) => s.history.length);
  const { goal, theme, bodyWeight, lastBackupAt, keepAwake, updateSettings, autoStartTimer, restTimerSound, setAutoStartTimer, setRestTimerSound } =
    useSettingsStore();
  const { way, install } = useInstall();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ValidatedBackup | null>(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    try {
      const parsed = input.files?.[0] && validateImport(JSON.parse(await input.files[0].text()));
      if (parsed) setPending(parsed);
      else setMessage("This is not a Heavy Duty backup file.");
    } catch {
      setMessage("The app could not read this file.");
    }
    input.value = "";
  };

  return (
    <Page className="dashboard settings">
      <SubHeader to="/" back="Today" title="Setup" />

      <div className="split equal">
        <div className="stack">
          <section className="panel">
            <h2 className="h2">Training</h2>
            <div className="rows">
              <Link className="row" to="/plan">
                <Icon name="plan" />
                <span className="grow">Goal and lift days</span>
                <span className="text-ink-3">{goals[goal].label}</span>
                <Icon name="right" size={18} />
              </Link>
              <Link className="row" to="/exercises">
                <Icon name="lift" />
                <span className="grow">Exercises</span>
                <Icon name="right" size={18} />
              </Link>
              <Link className="row" to="/my-gym">
                <Icon name="gym" />
                <span className="grow">My gym</span>
                <Icon name="right" size={18} />
              </Link>
            </div>
          </section>

          <section className="panel section">
            <h2 className="h2">Body weight</h2>
            <label className="relative">
              <span className="sr-only">Body weight in kg</span>
              <input
                key={pending ? "restoring" : "weight"}
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                className="field tnum"
                placeholder="Your weight"
                defaultValue={bodyWeight ?? ""}
                onChange={(e) => {
                  const kg = parseFloat(e.target.value);
                  updateSettings({ bodyWeight: kg >= 30 && kg <= 300 ? kg : null });
                }}
              />
              <span className="meta pointer-events-none absolute inset-y-0 right-4 flex items-center">kg</span>
            </label>
            <p className="text-ink-2">
              {bodyWeight ? (
                <>
                  A general training target is <b className="font-semibold text-ink">{Math.round(bodyWeight * 1.6)} g of protein</b> a day, based on 1.6 g per
                  kg. Individual needs vary.
                </>
              ) : (
                "Add it to see how much protein helps you grow. It stays on this device."
              )}
            </p>
          </section>

          <section className="panel section">
            <h2 className="h2">Appearance</h2>
            <Segments
              label="Look"
              value={theme}
              onChange={(value: Theme) => updateSettings({ theme: value })}
              options={[
                { value: "auto", label: "Auto" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            <h2 className="h2">During a workout</h2>
            <div className="rows">
              <SwitchRow label="Start the rest timer after each set" checked={autoStartTimer} onChange={setAutoStartTimer} />
              <SwitchRow label="Sound when rest is over" checked={restTimerSound} onChange={setRestTimerSound} />
              <SwitchRow label="Keep the screen on" checked={keepAwake} onChange={(value) => updateSettings({ keepAwake: value })} />
            </div>
          </section>

          <section className="panel">
            <h2 className="h2">Your data</h2>
            <p className="meta mt-1">
              {count} {count === 1 ? "session is" : "sessions are"} saved on this device only.{" "}
              {lastBackupAt ? `Last backup: ${formatRelativeDate(lastBackupAt).toLowerCase()}.` : "Save a backup now and then."}
            </p>
            <div className="rows mt-1">
              <button
                className="row"
                onClick={() => {
                  saveBackup();
                  setMessage("Backup saved to your downloads.");
                }}
              >
                <Icon name="save" />
                <span className="grow">Save a backup</span>
              </button>
              <button className="row" onClick={() => file.current?.click()}>
                <Icon name="restore" />
                <span className="grow">Restore a backup</span>
              </button>
              <button className="row" onClick={() => exportCSV(useWorkoutStore.getState().history)}>
                <Icon name="list" />
                <span className="grow">Export for a spreadsheet</span>
              </button>
              {count > 0 && (
                <button className="row text-hot" onClick={() => setClearing(true)}>
                  <Icon name="trash" />
                  <span className="grow">Delete all sessions</span>
                </button>
              )}
            </div>
            <input ref={file} type="file" accept=".json,application/json" onChange={readFile} hidden aria-label="Backup file" />
          </section>

          {way && (
            <section className="panel section">
              <h2 className="h2">Install the app</h2>
              {way === "button" ? (
                <button className="btn quiet" onClick={() => void install()}>
                  Add to home screen
                </button>
              ) : (
                <p className="text-ink-2">In Safari, tap the share button, then "Add to Home Screen". It opens full screen and works without internet.</p>
              )}
            </section>
          )}
        </div>
      </div>
      {pending && (
        <Sheet title="Replace everything on this device?" onClose={() => setPending(null)}>
          <p className="text-ink-2">
            The backup from {formatRelativeDate(pending.backup.exportedAt).toLowerCase()} has {pending.backup.workout.history.length} sessions. This device has{" "}
            {count}. The backup replaces your sessions, exercises and settings.
          </p>
          <button
            className="btn danger"
            onClick={() => {
              restore(pending);
              setPending(null);
              setMessage("Backup restored.");
            }}
          >
            Replace with the backup
          </button>
          <button className="btn quiet" onClick={() => setPending(null)}>
            Keep what is here
          </button>
        </Sheet>
      )}
      {clearing && (
        <Sheet title={`Delete all ${count} sessions?`} onClose={() => setClearing(false)}>
          <p className="text-ink-2">You cannot undo this. Save a backup first if you may want them again.</p>
          <button
            className="btn quiet"
            onClick={() => {
              saveBackup();
              setMessage("Backup saved to your downloads.");
            }}
          >
            Save a backup first
          </button>
          <button
            className="btn danger"
            onClick={() => {
              useWorkoutStore.getState().clearAll();
              setClearing(false);
              setMessage("All sessions deleted.");
            }}
          >
            Delete all sessions
          </button>
        </Sheet>
      )}
      {message && (
        <Toast key={message} onClose={() => setMessage(null)}>
          {message}
        </Toast>
      )}
    </Page>
  );
}
