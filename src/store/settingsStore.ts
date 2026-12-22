import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultGymEquipmentProfile } from "../lib/curatedWorkout";
import type { CustomGymEquipment, GymEquipmentProfile, ProgramId, Theme, TrainingGoal } from "../types";

function buildDefaultGymEquipmentProfile(): GymEquipmentProfile {
  return { ...defaultGymEquipmentProfile };
}

/** Settings added after the first release. Older saved data and backups have none of them. */
export interface CoachSettings {
  goal: TrainingGoal;
  liftDaysPerWeek: number;
  theme: Theme;
  /** Only used on this device, to work out a daily protein target */
  bodyWeight: number | null;
  /** When a backup file was last saved */
  lastBackupAt: string | null;
  /** Keep the screen on during a workout */
  keepAwake: boolean;
}

const defaultCoachSettings: CoachSettings = { goal: "growth", liftDaysPerWeek: 4, theme: "auto", bodyWeight: null, lastBackupAt: null, keepAwake: true };

interface SettingsState extends CoachSettings {
  activeProgram: ProgramId;
  restTimerSeconds: number;
  autoStartTimer: boolean;
  restTimerSound: boolean;
  gymEquipment: GymEquipmentProfile;
  customGymEquipment: CustomGymEquipment[];
  updateSettings: (updates: Partial<CoachSettings>) => void;
  setRestTimerSeconds: (seconds: number) => void;
  setAutoStartTimer: (enabled: boolean) => void;
  setRestTimerSound: (enabled: boolean) => void;
  setGymEquipmentAvailability: (equipmentId: string, available: boolean) => void;
  bulkSetGymEquipmentAvailability: (equipmentIds: string[], available: boolean) => void;
  addCustomGymEquipment: (item: CustomGymEquipment) => void;
  updateCustomGymEquipment: (id: string, updates: Partial<Pick<CustomGymEquipment, 'label' | 'category'>>) => void;
  removeCustomGymEquipment: (id: string) => void;
  bulkRemoveCustomGymEquipment: (ids: string[]) => void;
  resetGymEquipment: () => void;
  restoreState: (state: {
    activeProgram: ProgramId;
    restTimerSeconds: number;
    autoStartTimer: boolean;
    restTimerSound?: boolean;
    gymEquipment: GymEquipmentProfile;
    customGymEquipment: CustomGymEquipment[];
  } & Partial<CoachSettings>) => void;
  clearAll: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      activeProgram: "heavy-duty-complete" as const,
      restTimerSeconds: 120,
      autoStartTimer: true,
      restTimerSound: true,
      gymEquipment: buildDefaultGymEquipmentProfile(),
      customGymEquipment: [],
      ...defaultCoachSettings,
      updateSettings: (updates) => set(updates),
      setRestTimerSeconds: (seconds) => set({ restTimerSeconds: seconds }),
      setAutoStartTimer: (enabled) => set({ autoStartTimer: enabled }),
      setRestTimerSound: (enabled) => set({ restTimerSound: enabled }),
      setGymEquipmentAvailability: (equipmentId, available) =>
        set((state) => ({
          gymEquipment: {
            ...state.gymEquipment,
            [equipmentId]: available,
          },
        })),
      bulkSetGymEquipmentAvailability: (equipmentIds, available) =>
        set((state) => {
          const updated = { ...state.gymEquipment };
          for (const id of equipmentIds) updated[id] = available;
          return { gymEquipment: updated };
        }),
      addCustomGymEquipment: (item) =>
        set((state) => ({
          customGymEquipment: [...state.customGymEquipment, item],
          gymEquipment: { ...state.gymEquipment, [item.id]: true },
        })),
      updateCustomGymEquipment: (id, updates) =>
        set((state) => ({
          customGymEquipment: state.customGymEquipment.map((e) =>
            e.id === id ? { ...e, ...updates } : e,
          ),
        })),
      removeCustomGymEquipment: (id) =>
        set((state) => {
          const { [id]: _removed, ...rest } = state.gymEquipment;
          void _removed;
          return {
            customGymEquipment: state.customGymEquipment.filter((e) => e.id !== id),
            gymEquipment: rest,
          };
        }),
      bulkRemoveCustomGymEquipment: (ids) =>
        set((state) => {
          const idSet = new Set(ids);
          const gymEquipment = { ...state.gymEquipment };
          for (const id of ids) delete gymEquipment[id];
          return {
            customGymEquipment: state.customGymEquipment.filter((e) => !idSet.has(e.id)),
            gymEquipment,
          };
        }),
      resetGymEquipment: () =>
        set({ gymEquipment: buildDefaultGymEquipmentProfile(), customGymEquipment: [] }),
      restoreState: (state) =>
        set({
          activeProgram: state.activeProgram,
          restTimerSeconds: state.restTimerSeconds,
          autoStartTimer: state.autoStartTimer,
          restTimerSound: state.restTimerSound ?? true,
          gymEquipment: { ...buildDefaultGymEquipmentProfile(), ...state.gymEquipment },
          customGymEquipment: state.customGymEquipment,
          goal: state.goal ?? defaultCoachSettings.goal,
          liftDaysPerWeek: state.liftDaysPerWeek ?? defaultCoachSettings.liftDaysPerWeek,
          theme: state.theme ?? defaultCoachSettings.theme,
          bodyWeight: state.bodyWeight ?? null,
          lastBackupAt: state.lastBackupAt ?? null,
          keepAwake: state.keepAwake ?? true,
        }),
      clearAll: () =>
        set({
          activeProgram: "heavy-duty-complete",
          restTimerSeconds: 120,
          autoStartTimer: true,
          restTimerSound: true,
          gymEquipment: buildDefaultGymEquipmentProfile(),
          customGymEquipment: [],
          ...defaultCoachSettings,
        }),
    }),
    {
      name: "hd_settings",
      merge: (persisted, current) => {
        const state = { ...current, ...(persisted as object) };
        const s = state as SettingsState;
        // Backfill any new equipment IDs that didn't exist when the user last saved
        s.gymEquipment = { ...buildDefaultGymEquipmentProfile(), ...s.gymEquipment };
        if (!s.customGymEquipment) s.customGymEquipment = [];
        return s;
      },
    },
  ),
);
