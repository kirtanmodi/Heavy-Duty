import type { Equipment, Exercise, MuscleGroup } from "../types";

export const equipmentLabels: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbells: "Dumbbells",
  cable: "Cable",
  machine: "Machine",
  "bodyweight+": "Bodyweight",
};
export const equipmentOptions = Object.keys(equipmentLabels) as Equipment[];

/** Muscles a custom exercise can target */
export const muscleOptions: { label: string; value: MuscleGroup }[] = [
  { label: "Chest", value: "chest" },
  { label: "Lats", value: "lats" },
  { label: "Mid back", value: "mid-back" },
  { label: "Lower back", value: "lower-back" },
  { label: "Front delts", value: "front-delts" },
  { label: "Side delts", value: "side-delts" },
  { label: "Rear delts", value: "rear-delts" },
  { label: "Traps", value: "traps" },
  { label: "Biceps", value: "biceps" },
  { label: "Triceps", value: "triceps" },
  { label: "Forearms", value: "forearms" },
  { label: "Quads", value: "quads" },
  { label: "Hamstrings", value: "hamstrings" },
  { label: "Glutes", value: "glutes" },
  { label: "Calves", value: "calves" },
  { label: "Abs", value: "core" },
];

export const describeExercise = (e: Exercise) => `${equipmentLabels[e.equipment]}, ${e.repRange[0]}-${e.repRange[1]} reps`;
