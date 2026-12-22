import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "../src/types";

/** What earlier versions of the app wrote to the phone. These shapes must keep loading for good. */
const set = (weight: number, reps: number, toFailure = true) => ({ weight, reps, toFailure, tempo: "4-1-4" });
const oldWorkouts = {
  state: {
    history: [
      { id: "c", date: "2026-03-03T10:00:00.000Z", program: "Heavy Duty Complete", day: "Back, Traps", dayId: "hd-wednesday", dayType: "lift", duration: 41, exercises: [
        { id: "lat-pulldown", name: "Lat Pulldown", sets: [set(45, 4, false), set(60, 8)] },
        { id: "barbell-row", name: "Barbell Row", sets: [], skipped: true },
      ] },
      { id: "b", date: "2026-03-02T10:00:00.000Z", program: "Heavy Duty Complete", day: "Cardio", dayId: "manual-cardio", dayType: "cardio", exercises: [] },
      // No dayType and a "Day N" title: from the first versions
      { id: "a", date: "2026-03-01T10:00:00.000Z", program: "Heavy Duty Complete", day: "Day 1 \u2014 Chest", dayId: "hd-monday", exercises: [
        { id: "custom-1", name: "Landmine Press", sets: [set(30, 9)] },
      ] },
    ],
    activeWorkout: { dayId: "hd-friday", dayName: "Legs", program: "Heavy Duty Complete", startedAt: "2026-03-04T10:00:00.000Z", exercises: [{ id: "leg-press", name: "Leg Press", sets: [set(100, 8)] }] },
    lastCompletedWorkout: null,
  },
  version: 0,
};
const oldExercises = { state: { customExercises: [{ id: "custom-1", name: "Landmine Press", equipment: "barbell", type: "compound", primaryMuscles: ["chest"], secondaryMuscles: [], mentzerTips: "", repRange: [8, 10], restSeconds: 60, weightIncrement: 2 }], nameOverrides: { "leg-press": "Sled" }, removedIds: ["shrugs"], weightMode: { dips: "weighted" }, equipmentOverride: { "barbell-row": "dumbbells" } }, version: 0 };
const oldSettings = { state: { activeProgram: "heavy-duty-complete", restTimerSeconds: 150, autoStartTimer: false, restTimerSound: false, gymEquipment: { "squat-rack": false, "custom-9": true }, customGymEquipment: [{ id: "custom-9", label: "Belt Squat", category: "Machines" }] }, version: 0 };

let saved: Map<string, string>;
const stored = (key: string) => JSON.parse(saved.get(key)!).state;

async function open() {
  vi.resetModules();
  const [w, e, s, x] = await Promise.all([import("../src/store/workoutStore"), import("../src/store/exerciseStore"), import("../src/store/settingsStore"), import("../src/lib/export")]);
  return { workouts: w.useWorkoutStore, exercises: e.useExerciseStore, settings: s.useSettingsStore, ...x };
}

beforeEach(() => {
  saved = new Map([["hd_workouts", JSON.stringify(oldWorkouts)], ["hd_exercises", JSON.stringify(oldExercises)], ["hd_settings", JSON.stringify(oldSettings)]]);
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
});

describe("data saved by earlier versions", () => {
  it("loads as it was", async () => {
    const { workouts, exercises, settings } = await open();
    expect(workouts.getState().history).toEqual(oldWorkouts.state.history);
    expect(workouts.getState().activeWorkout).toEqual(oldWorkouts.state.activeWorkout);
    expect(exercises.getState()).toMatchObject(oldExercises.state);
    expect(settings.getState()).toMatchObject({ restTimerSeconds: 150, autoStartTimer: false, restTimerSound: false, customGymEquipment: oldSettings.state.customGymEquipment });
    expect(settings.getState().gymEquipment).toMatchObject(oldSettings.state.gymEquipment);
  });

  it("stays the same on the phone when something else changes", async () => {
    const { workouts, settings } = await open();
    workouts.getState().updateExercise(0, { id: "leg-press", name: "Leg Press", sets: [set(110, 8)] });
    settings.getState().updateSettings({ goal: "high", theme: "dark" });
    expect(stored("hd_workouts").history).toEqual(oldWorkouts.state.history);
    expect(stored("hd_workouts").activeWorkout.exercises[0].sets[0].weight).toBe(110);
    expect(stored("hd_exercises")).toEqual(oldExercises.state);
    expect(stored("hd_settings")).toMatchObject({ ...oldSettings.state, gymEquipment: expect.objectContaining(oldSettings.state.gymEquipment), goal: "high", theme: "dark" });
  });

  it("writes every change to the history, also after a cached save", async () => {
    const { workouts } = await open();
    const { updateHistoryEntry, updateWorkoutDate, deleteHistoryEntry, addHistoryEntry, setCardioMinutes } = workouts.getState();
    updateHistoryEntry("a", []);
    setCardioMinutes("c", 15);
    expect(updateWorkoutDate("a", "2026-03-02")).toBe(false); // that day is taken
    expect(updateWorkoutDate("a", "2026-03-09")).toBe(true);
    deleteHistoryEntry("b");
    const entry: WorkoutEntry = { id: "n", date: "2026-02-01T12:00:00.000Z", program: "p", day: "Open workout", dayId: "open", dayType: "lift", exercises: [] };
    expect(addHistoryEntry(entry)).toBe(true);
    expect(addHistoryEntry({ ...entry, id: "n2" })).toBe(false); // one session a day
    expect(stored("hd_workouts").history.map((w: WorkoutEntry) => w.id)).toEqual(["a", "c", "n"]);
    expect(stored("hd_workouts").history).toEqual(workouts.getState().history);
  });
});

describe("backups", () => {
  it("accepts an older backup without the new settings", async () => {
    const { validateImport } = await open();
    const result = validateImport({ version: 2, exportedAt: "2026-03-05T00:00:00.000Z", workout: oldWorkouts.state, exercises: oldExercises.state, settings: oldSettings.state });
    expect(result?.backup.workout.history).toEqual(oldWorkouts.state.history);
    expect(result?.backup.exercises).toEqual(oldExercises.state);
    expect(result?.backup.settings).toMatchObject({ restTimerSeconds: 150, autoStartTimer: false });
  });
  it("accepts the first backup format", async () => {
    const { validateImport } = await open();
    const result = validateImport({ version: 1, workouts: oldWorkouts.state.history, exercises: { nameOverrides: { "leg-press": "Sled" } } });
    expect(result?.sourceVersion).toBe(1);
    expect(result?.backup.workout.history).toHaveLength(3);
    expect(result?.backup.exercises.nameOverrides).toEqual({ "leg-press": "Sled" });
  });
  it("refuses a file that is not a backup", async () => {
    const { validateImport } = await open();
    for (const bad of [null, [], {}, "x", { version: 2 }, { version: 9, workouts: [] }]) expect(validateImport(bad)).toBeNull();
  });
});
