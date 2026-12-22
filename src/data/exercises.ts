import type { Exercise } from "../types";
import { useExerciseStore } from "../store/exerciseStore";

export const exercises: Exercise[] = [
  // === CHEST ===
  {
    id: "dumbbell-flyes",
    name: "Dumbbell Flyes",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["chest"],
    secondaryMuscles: ["front-delts"],
    mentzerTips:
      "3s stretch on the way down, 1s pause at full stretch, squeeze up. Let the chest do the work and keep the arms passive. Stop when you cannot finish a full rep with control.",
    repRange: [6, 8],
    restSeconds: 0,
    weightIncrement: 2,
  },
  {
    id: "incline-bench-press",
    name: "Incline Bench Press",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["chest", "upper-chest"],
    secondaryMuscles: ["front-delts", "triceps"],
    mentzerTips:
      "Do this right after the flyes, while the chest is still tired. 3s lower to the chest, 1s pause, no bounce, press up. Do not lock out, so the chest keeps the tension.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "barbell-bench-press",
    name: "Barbell Bench Press",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["chest"],
    secondaryMuscles: ["front-delts", "triceps"],
    mentzerTips:
      "3s controlled descent to mid-chest, 1s pause, press up. Full range of motion. No bouncing off the chest.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "pec-deck-fly",
    name: "Pec Deck Fly",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["chest"],
    secondaryMuscles: ["front-delts"],
    mentzerTips:
      "3s controlled opening, 1s full stretch, squeeze together. Squeeze the chest hard at the end of each rep. The machine keeps constant tension, so do not rest at either end.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "machine-chest-press",
    name: "Machine Chest Press",
    equipment: "machine",
    type: "compound",
    primaryMuscles: ["chest", "upper-chest"],
    secondaryMuscles: ["front-delts", "triceps"],
    mentzerTips:
      "3s controlled descent, 1s pause near the chest, drive through the hands. Keep your shoulders pinned back. The machine fixes the path, so the chest does the work.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "weighted-dips",
    name: "Weighted Dips",
    equipment: "bodyweight+",
    type: "compound",
    primaryMuscles: ["chest", "triceps"],
    secondaryMuscles: ["front-delts"],
    mentzerTips:
      "Lean forward to work the chest more. 3s lower until your upper arms are parallel to the floor, 1s pause, push up. Add weight with a dip belt when bodyweight gets easy.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },

  // === BACK ===
  {
    id: "dumbbell-pullover",
    name: "Dumbbell Pullover",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["lats"],
    secondaryMuscles: ["chest", "triceps"],
    mentzerTips:
      "3s stretch overhead, 1s pause, pull back over the chest. Keep a slight bend in the elbows. Pull with your back, not your arms.",
    repRange: [6, 8],
    restSeconds: 0,
    weightIncrement: 2,
  },
  {
    id: "lat-pulldown",
    name: "Lat Pulldown",
    equipment: "cable",
    type: "compound",
    primaryMuscles: ["lats", "mid-back"],
    secondaryMuscles: ["biceps", "rear-delts"],
    mentzerTips:
      "Do this right after the pullovers. 3s controlled release up, 1s full stretch at the top, pull to the upper chest. Lean back slightly. Pull with your elbows, not your hands.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "assisted-chin-up",
    name: "Assisted Chin-Up",
    equipment: "bodyweight+",
    type: "compound",
    primaryMuscles: ["lats", "mid-back"],
    secondaryMuscles: ["biceps", "rear-delts"],
    mentzerTips:
      "Use the assistance only as needed. 3s lower into a full stretch, 1s pause, pull up by driving elbows down. Reduce assistance over time as reps improve.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "barbell-row",
    name: "Barbell Row",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["mid-back", "lats"],
    secondaryMuscles: ["biceps", "rear-delts", "lower-back"],
    mentzerTips:
      "3s lower the bar, 1s pause at full stretch, row to lower chest. Keep your back at 45 degrees. Squeeze your shoulder blades at the top. Do not use momentum. Keep strict form.",
    repRange: [6, 8],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "machine-high-row",
    name: "Machine High Row",
    equipment: "machine",
    type: "compound",
    primaryMuscles: ["mid-back", "lats"],
    secondaryMuscles: ["biceps", "rear-delts"],
    mentzerTips:
      "3s controlled reach forward, 1s stretch, drive elbows back hard. Keep chest braced into the pad and squeeze the upper back at full contraction.",
    repRange: [8, 10],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "seated-cable-row",
    name: "Seated Cable Row",
    equipment: "cable",
    type: "compound",
    primaryMuscles: ["mid-back", "lats"],
    secondaryMuscles: ["biceps", "rear-delts"],
    mentzerTips:
      "3s release forward with full stretch, 1s pause, pull to abdomen. Keep torso upright. Squeeze your shoulder blades together at the end. Keep constant tension on the back.",
    repRange: [8, 10],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "cable-pullover",
    name: "Cable Pullover",
    equipment: "cable",
    type: "isolation",
    primaryMuscles: ["lats"],
    secondaryMuscles: ["chest", "triceps"],
    mentzerTips:
      "Stand facing away from the pulley. 3s stretch overhead, 1s pause at full extension, pull down to the thighs. Keep your arms nearly straight so the lats do the work.",
    repRange: [8, 10],
    restSeconds: 0,
    weightIncrement: 2,
  },
  {
    id: "deadlift",
    name: "Deadlift",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["lower-back", "glutes", "hamstrings"],
    secondaryMuscles: ["quads", "traps", "forearms"],
    mentzerTips:
      "3s controlled descent, 1s pause at floor, no bouncing, lift. Hinge at hips, keep back flat. This works the whole body, so pick a weight you can control.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 5,
  },

  // === SHOULDERS ===
  {
    id: "overhead-press",
    name: "Overhead Press",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["front-delts", "side-delts"],
    secondaryMuscles: ["triceps", "upper-chest", "traps"],
    mentzerTips:
      "3s lower to chin level, 1s pause, press overhead. Do not lock out, so the delts keep the tension. Do not use your legs. Keep strict form.",
    repRange: [6, 8],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "machine-shoulder-press",
    name: "Machine Shoulder Press",
    equipment: "machine",
    type: "compound",
    primaryMuscles: ["front-delts", "side-delts"],
    secondaryMuscles: ["triceps", "upper-chest"],
    mentzerTips:
      "3s lower with control, 1s pause, press without slamming the stack. Keep your shoulders down. The machine fixes the path, so the delts do the work.",
    repRange: [6, 8],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "side-lateral-raise",
    name: "Side Lateral Raise",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["side-delts"],
    secondaryMuscles: ["front-delts", "traps"],
    mentzerTips:
      "3s lower to sides, 1s pause, raise to shoulder height. Slight bend in elbows. Lead with elbows, not hands. Control the lowering and do not swing. Use a lighter weight with strict form.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 1,
  },
  {
    id: "machine-lateral-raise",
    name: "Machine Lateral Raise",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["side-delts"],
    secondaryMuscles: ["front-delts", "traps"],
    mentzerTips: "3s down, 1s pause, up to shoulder height. Keep elbows slightly bent and lead with the elbows to keep tension on the side delts.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 1,
  },
  {
    id: "cable-lateral-raise",
    name: "Cable Lateral Raise",
    equipment: "cable",
    type: "isolation",
    primaryMuscles: ["side-delts"],
    secondaryMuscles: ["traps"],
    mentzerTips:
      "One arm at a time, pulley at the lowest setting. 3s lower, 1s pause, raise to shoulder height leading with the elbow. The cable keeps tension at the bottom where dumbbells go slack.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 1,
  },
  {
    id: "rear-delt-fly",
    name: "Rear Delt Fly",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["rear-delts"],
    secondaryMuscles: ["mid-back", "traps"],
    mentzerTips:
      "Bent over at 90 degrees. 3s lower, 1s pause, raise out to sides. Squeeze your shoulder blades at the top. Use a light weight with strict form.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 1,
  },
  {
    id: "rear-delt-machine",
    name: "Rear Delt Machine",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["rear-delts"],
    secondaryMuscles: ["mid-back", "traps"],
    mentzerTips:
      "3s reach forward, 1s stretch, drive out and back. Think about spreading the machine apart with your elbows and squeezing the rear delts hard.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },

  // === ARMS ===
  {
    id: "barbell-curl",
    name: "Barbell Curl",
    equipment: "barbell",
    type: "isolation",
    primaryMuscles: ["biceps"],
    secondaryMuscles: ["forearms"],
    mentzerTips:
      "3s lower to full extension, 1s pause at bottom, curl up. Do not swing. If you need momentum, the weight is too heavy. Squeeze at the top.",
    repRange: [6, 8],
    restSeconds: 90,
    weightIncrement: 2.5,
  },
  {
    id: "machine-bicep-curl",
    name: "Machine Bicep Curl",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["biceps"],
    secondaryMuscles: ["forearms"],
    mentzerTips:
      "3s lower to full stretch, 1s pause, curl hard into peak contraction. Keep upper arms locked into the pad so the biceps do all the work.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "tricep-pushdown",
    name: "Tricep Pushdown",
    equipment: "cable",
    type: "isolation",
    primaryMuscles: ["triceps"],
    secondaryMuscles: [],
    mentzerTips:
      "3s release up, 1s pause, push down to full lockout. Keep elbows pinned to sides. Only forearms move. Squeeze at the bottom.",
    repRange: [6, 8],
    restSeconds: 0,
    weightIncrement: 2,
  },
  {
    id: "hammer-curl",
    name: "Hammer Curl",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["biceps", "forearms"],
    secondaryMuscles: [],
    mentzerTips:
      "Neutral grip (palms facing each other). 3s lower, 1s pause, curl. It works the brachialis and forearms. Do not swing. Keep strict form.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "skull-crushers",
    name: "Skull Crushers",
    equipment: "barbell",
    type: "isolation",
    primaryMuscles: ["triceps"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower to forehead, 1s pause, extend. Keep your upper arms vertical so only the forearms move. Full range of motion. If elbows hurt, switch to pushdowns.",
    repRange: [6, 8],
    restSeconds: 90,
    weightIncrement: 2,
  },

  // === TRAPS ===
  {
    id: "barbell-shrugs",
    name: "Barbell Shrugs",
    equipment: "barbell",
    type: "isolation",
    primaryMuscles: ["traps"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower (let traps stretch fully), 1s pause, shrug straight up. Do not roll your shoulders. Move straight up and down only. Hold and squeeze at the top. Use a heavy weight with strict form.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2.5,
  },
  {
    id: "dumbbell-shrugs",
    name: "Dumbbell Shrugs",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["traps"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower, 1s full stretch at bottom, shrug up. Dumbbells let your arms hang in a more natural position. Do not roll. Move straight up and down. Squeeze at the top.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },

  // === LEGS ===
  {
    id: "leg-extension",
    name: "Leg Extension",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["quads"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower, 1s pause at bottom, extend to full lockout. Squeeze the quads hard at the top. Go straight to the leg press after this.",
    repRange: [8, 10],
    restSeconds: 0,
    weightIncrement: 2,
  },
  {
    id: "leg-press",
    name: "Leg Press",
    equipment: "machine",
    type: "compound",
    primaryMuscles: ["quads", "glutes"],
    secondaryMuscles: ["hamstrings"],
    mentzerTips:
      "Do this right after the leg extensions. 3s lower until your knees are at 90 degrees, 1s pause, no bouncing, press. Place your feet shoulder-width apart, mid-platform. Do not lock your knees at the top.",
    repRange: [8, 10],
    restSeconds: 120,
    weightIncrement: 5,
  },
  {
    id: "barbell-squat",
    name: "Barbell Squat",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["quads", "glutes"],
    secondaryMuscles: ["hamstrings", "lower-back", "core"],
    mentzerTips:
      "3s controlled descent to parallel or below, 1s pause at bottom, drive up. Keep chest up, knees tracking over toes. Full range of motion.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 5,
  },
  {
    id: "romanian-deadlift",
    name: "Romanian Deadlift",
    equipment: "barbell",
    type: "compound",
    primaryMuscles: ["hamstrings", "glutes"],
    secondaryMuscles: ["lower-back"],
    mentzerTips:
      "3s hinge down (feel the hamstring stretch), 1s pause at max stretch, drive hips forward. Keep bar close to legs. Slight bend in knees. Back stays flat throughout.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2.5,
  },
  {
    id: "dumbbell-rdl",
    name: "Dumbbell RDL",
    equipment: "dumbbells",
    type: "compound",
    primaryMuscles: ["hamstrings", "glutes"],
    secondaryMuscles: ["lower-back"],
    mentzerTips:
      "3s hinge down (feel the hamstring stretch), 1s pause at max stretch, drive hips forward. Keep dumbbells close to legs. Slight bend in knees. Back stays flat.",
    repRange: [6, 8],
    restSeconds: 120,
    weightIncrement: 2,
  },
  {
    id: "dumbbell-leg-curl",
    name: "Dumbbell Leg Curl",
    equipment: "dumbbells",
    type: "isolation",
    primaryMuscles: ["hamstrings"],
    secondaryMuscles: [],
    mentzerTips:
      "Lie face down on bench with dumbbell between feet. 3s lower to full extension, 1s pause, curl up. Squeeze hamstrings hard at the top. No momentum.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "leg-curl",
    name: "Leg Curl",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["hamstrings"],
    secondaryMuscles: [],
    mentzerTips:
      "3s release (resist the weight), 1s pause at full extension, curl up. Squeeze hamstrings hard at peak contraction. Do not use momentum.",
    repRange: [8, 10],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "standing-calf-raise",
    name: "Standing Calf Raise",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["calves"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower into deep stretch (heels below platform), 1s pause at full stretch, raise to maximum contraction. Calves need the full range. Squeeze hard at top.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2.5,
  },
  {
    id: "calf-raise",
    name: "Calf Raise",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["calves"],
    secondaryMuscles: [],
    mentzerTips:
      "3s lower into deep stretch, 1s pause, raise to full contraction. Calves respond to high reps and deep stretches. Full range of motion every rep.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2.5,
  },

  // === LOWER BACK / HIPS ===
  {
    id: "back-extension-machine",
    name: "Back Extension",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["lower-back", "glutes"],
    secondaryMuscles: ["hamstrings"],
    mentzerTips:
      "3s lower into full flexion, 1s pause, extend up to neutral spine. Do not hyperextend. Squeeze glutes and lower back at the top. Controlled movement throughout.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2.5,
  },
  {
    id: "hip-adduction",
    name: "Hip Adduction",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["glutes"],
    secondaryMuscles: [],
    mentzerTips:
      "3s open legs to full stretch, 1s pause, squeeze together. Focus on the inner thigh doing the work. Full range of motion on every rep.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2.5,
  },
  {
    id: "hip-abduction",
    name: "Hip Abduction",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["glutes"],
    secondaryMuscles: [],
    mentzerTips:
      "3s bring legs together, 1s pause, push apart. Targets the outer glutes and hip stabilizers. Keep back against the pad throughout.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2.5,
  },

  // === ABS ===
  {
    id: "hanging-leg-raise",
    name: "Hanging Leg Raise",
    equipment: "bodyweight+",
    type: "isolation",
    primaryMuscles: ["core"],
    secondaryMuscles: ["forearms"],
    mentzerTips:
      "3s lower legs, 1s pause at bottom, raise legs to parallel or higher. Do not swing. Swinging takes the work off your abs. Add weight between feet when bodyweight is easy.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 1,
  },
  {
    id: "cable-crunch",
    name: "Cable Crunch",
    equipment: "cable",
    type: "isolation",
    primaryMuscles: ["core"],
    secondaryMuscles: [],
    mentzerTips:
      "3s release up, 1s pause, crunch down. Think about bringing ribs to hips. Do not pull with your arms. Let the abs do the work. Full range of motion.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2,
  },
  {
    id: "abdominal-crunch-machine",
    name: "Abdominal Crunch Machine",
    equipment: "machine",
    type: "isolation",
    primaryMuscles: ["core"],
    secondaryMuscles: [],
    mentzerTips:
      "3s extend back without losing tension, 1s pause, crunch down hard. Keep the ribs pulling toward the pelvis and avoid turning it into a hip movement.",
    repRange: [10, 12],
    restSeconds: 60,
    weightIncrement: 2,
  },
];

export const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

export const exerciseGroups = [
  { label: "Chest", muscles: ["chest", "upper-chest"] },
  { label: "Back", muscles: ["lats", "mid-back", "lower-back"] },
  { label: "Shoulders", muscles: ["front-delts", "side-delts", "rear-delts"] },
  { label: "Biceps", muscles: ["biceps", "forearms"] },
  { label: "Triceps", muscles: ["triceps"] },
  { label: "Traps", muscles: ["traps"] },
  { label: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves"] },
  { label: "Abs", muscles: ["core"] },
] as const;

function applyOverrides(base: Exercise): Exercise | null {
  const { nameOverrides, removedIds } = useExerciseStore.getState();
  if (removedIds.includes(base.id)) return null;
  if (nameOverrides[base.id]) return { ...base, name: nameOverrides[base.id] };
  return base;
}

function applyEquipmentOverride(exercise: Exercise): Exercise {
  const { equipmentOverride } = useExerciseStore.getState();
  const override = equipmentOverride[exercise.id];
  if (!override || override === exercise.equipment) return exercise;
  return { ...exercise, equipment: override };
}

export function getEffectiveExercise(id: string): Exercise | undefined {
  const { customExercises, removedIds } = useExerciseStore.getState();
  if (removedIds.includes(id)) return undefined;
  const custom = customExercises.find((e) => e.id === id);
  if (custom) return applyEquipmentOverride(custom);
  const base = exerciseMap.get(id);
  if (!base) return undefined;
  const overridden = applyOverrides(base);
  return overridden ? applyEquipmentOverride(overridden) : undefined;
}

export function getEffectiveExercises(): Exercise[] {
  const { customExercises } = useExerciseStore.getState();
  const base = exercises.map(applyOverrides).filter((e): e is Exercise => e !== null);
  return [...base, ...customExercises];
}

function getEffectiveExercisesByGroup(groupLabel: string): Exercise[] {
  const group = exerciseGroups.find((g) => g.label === groupLabel);
  if (!group) return [];
  return getEffectiveExercises().filter((e) => e.primaryMuscles.some((m) => (group.muscles as readonly string[]).includes(m)));
}

export function getAutoReplacement(exerciseId: string, excludeIds: string[], isAvailable: (id: string) => boolean = () => true): Exercise | null {
  const current = getEffectiveExercise(exerciseId);
  if (!current) return null;

  const primaryMuscle = current.primaryMuscles[0];
  const group = exerciseGroups.find((g) => (g.muscles as readonly string[]).includes(primaryMuscle));
  if (!group) return null;

  const candidates = getEffectiveExercisesByGroup(group.label)
    .filter((e) => e.id !== exerciseId && !excludeIds.includes(e.id) && isAvailable(e.id));
  if (candidates.length === 0) return null;

  // Prefer same type (compound/isolation) and same primary muscle
  const sameBoth = candidates.filter((e) => e.type === current.type && e.primaryMuscles[0] === primaryMuscle);
  const sameType = candidates.filter((e) => e.type === current.type);
  const pool = sameBoth.length > 0 ? sameBoth : sameType.length > 0 ? sameType : candidates;

  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * restSeconds 0 marks a pre-exhaust exercise (flyes, pullovers, leg extension...).
 * Its own sets still need rest between them. Only after its last set do you go
 * straight to the next exercise, and only when that exercise works the same muscle.
 */
const PRE_EXHAUST_SET_REST_SECONDS = 60;

/** Rest between two sets of the same exercise. */
export function getSetRestSeconds(exercise: Exercise): number {
  return exercise.restSeconds > 0 ? exercise.restSeconds : PRE_EXHAUST_SET_REST_SECONDS;
}

/** True when a pre-exhaust exercise should flow straight into `next` with no rest. */
export function goesStraightTo(exercise: Exercise, next: Exercise | undefined): boolean {
  return exercise.restSeconds === 0
    && !!next
    && next.primaryMuscles.some((muscle) => exercise.primaryMuscles.includes(muscle));
}
