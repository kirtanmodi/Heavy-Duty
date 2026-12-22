import type { DayType, Exercise, MuscleGroup, ProgramDay, TrainingGoal, WorkoutEntry } from "../types";
import { getDefaultExerciseIds } from "../data/programs";
import { addDaysToDateKey, daysBetweenDateKeys, getIsoDateKey, parseDateKey } from "./dates";
import { needsWarmUpSet } from "./overload";

/*
 * The coach. Pure functions: history in, plan out. Nothing here is stored, so
 * the plan is always worked out again from what was really logged. That is what
 * makes it adapt: log a different workout and every number below changes.
 *
 * Volume is counted in fractional weekly sets (Pelland et al. 2025): a hard set
 * counts 1 for the muscles it targets and 0.5 for the muscles that help.
 * Recovery times are a rule of thumb (1-4 days, longer after more sets), not a
 * measurement.
 */

export type MuscleId =
  | "chest" | "back" | "front-delts" | "side-delts" | "rear-delts" | "traps"
  | "biceps" | "triceps" | "forearms" | "abs" | "lower-back"
  | "quads" | "hamstrings" | "glutes" | "calves";

export interface CoachMuscle {
  id: MuscleId;
  label: string;
  /** Weekly hard sets to aim for on the "growth" goal. 0 means tracked without a target. */
  target: number;
  /** Large muscles take longer to recover from the same work. */
  large: boolean;
  /** Gets enough from presses and pulls, so the coach never adds an exercise just for it */
  support?: boolean;
}

export const coachMuscles: CoachMuscle[] = [
  { id: "chest", label: "Chest", target: 8, large: true },
  { id: "back", label: "Back", target: 8, large: true },
  { id: "side-delts", label: "Side delts", target: 7, large: false },
  { id: "rear-delts", label: "Rear delts", target: 6, large: false },
  { id: "front-delts", label: "Front delts", target: 4, large: false, support: true },
  { id: "traps", label: "Traps", target: 4, large: false, support: true },
  { id: "biceps", label: "Biceps", target: 7, large: false },
  { id: "triceps", label: "Triceps", target: 7, large: false },
  { id: "quads", label: "Quads", target: 8, large: true },
  { id: "hamstrings", label: "Hamstrings", target: 6, large: true },
  { id: "glutes", label: "Glutes", target: 5, large: true },
  { id: "calves", label: "Calves", target: 6, large: false },
  { id: "abs", label: "Abs", target: 6, large: false },
  { id: "forearms", label: "Forearms", target: 0, large: false },
  { id: "lower-back", label: "Lower back", target: 0, large: true },
];

const muscleById = new Map(coachMuscles.map((m) => [m.id, m]));
export const muscleLabel = (id: MuscleId) => muscleById.get(id)!.label;

const muscleToCoach: Record<MuscleGroup, MuscleId> = {
  chest: "chest", "upper-chest": "chest",
  lats: "back", "mid-back": "back", "lower-back": "lower-back",
  "front-delts": "front-delts", "side-delts": "side-delts", "rear-delts": "rear-delts",
  traps: "traps", biceps: "biceps", triceps: "triceps", forearms: "forearms",
  quads: "quads", hamstrings: "hamstrings", glutes: "glutes", calves: "calves", core: "abs",
};

export const goals: Record<TrainingGoal, { label: string; factor: number; maxSetsPerExercise: number; sessionCap: number; note: string }> = {
  steady: { label: "Steady", factor: 0.6, maxSetsPerExercise: 2, sessionCap: 12, note: "About 4-5 sets a muscle each week. Lower volume for shorter sessions." },
  growth: { label: "Growth", factor: 1, maxSetsPerExercise: 3, sessionCap: 16, note: "About 6-8 sets a muscle each week. Build up gradually as you train." },
  high: { label: "High", factor: 1.4, maxSetsPerExercise: 4, sessionCap: 22, note: "About 9-11 sets a muscle each week. For experienced lifters who recover well." },
};

export const WEEKLY_CARDIO_MINUTES = 150;
const DEFAULT_CARDIO_MINUTES = 30;
const LOOKBACK_DAYS = 35;
/** After this many days without work a muscle is shown as "cold" and goes first. */
const COLD_AFTER_DAYS = 8;

type SetMap = Partial<Record<MuscleId, number>>;

/** Working sets with reps. Warm-ups are left out; a heavy extra set still counts. */
export function countHardSets(sets: { weight: number; reps: number; toFailure: boolean }[]): number {
  const done = sets.filter((s) => s.reps > 0);
  const flagged = done.filter((s) => s.toFailure);
  const top = Math.max(0, ...(flagged.length ? flagged : done).map((s) => s.weight));
  return done.filter((s) => s.toFailure || (flagged.length && top === 0 ? false : s.weight >= top * 0.85)).length;
}

/** What one hard set of an exercise counts for: 1 per target muscle, 0.5 per helper. */
export function stimulusOf(exercise: Exercise): SetMap {
  const map: SetMap = {};
  for (const m of exercise.secondaryMuscles) map[muscleToCoach[m]] = 0.5;
  for (const m of exercise.primaryMuscles) map[muscleToCoach[m]] = 1;
  return map;
}

export const mainMuscle = (exercise: Exercise): MuscleId => muscleToCoach[exercise.primaryMuscles[0]] ?? "abs";

function addTo(target: SetMap, source: SetMap, factor = 1) {
  for (const key in source) {
    const id = key as MuscleId;
    target[id] = (target[id] ?? 0) + (source[id] ?? 0) * factor;
  }
}

type Resolve = (id: string) => Exercise | undefined;

/** Hard sets per muscle in one logged or planned session. */
export function sessionSets(exercises: { id: string; skipped?: boolean; hardSets: number }[], resolve: Resolve): SetMap {
  const map: SetMap = {};
  for (const entry of exercises) {
    const exercise = entry.skipped || !entry.hardSets ? undefined : resolve(entry.id);
    if (exercise) addTo(map, stimulusOf(exercise), entry.hardSets);
  }
  return map;
}

/** Muscles a session really trained: at least one direct set, or two sets' worth of help. */
function trainedMuscles(exercises: { id: string; skipped?: boolean; hardSets: number }[], sets: SetMap, resolve: Resolve): Set<MuscleId> {
  const trained = new Set((Object.keys(sets) as MuscleId[]).filter((id) => sets[id]! >= 2));
  for (const e of exercises) {
    const exercise = e.skipped || !e.hardSets ? undefined : resolve(e.id);
    if (exercise) for (const m of exercise.primaryMuscles) trained.add(muscleToCoach[m]);
  }
  return trained;
}

const hardSetsOf = (entry: WorkoutEntry) => entry.exercises.map((e) => ({ id: e.id, skipped: e.skipped, hardSets: countHardSets(e.sets) }));

export const entrySets = (entry: WorkoutEntry, resolve: Resolve) =>
  sessionSets(hardSetsOf(entry), resolve);

/** Minutes of cardio in an entry. Sessions logged without a time count as 30. */
export function getCardioMinutes(entry: Pick<WorkoutEntry, "dayType" | "cardioMinutes">): number {
  return entry.cardioMinutes ?? (entry.dayType === "cardio" ? DEFAULT_CARDIO_MINUTES : 0);
}

interface DayLog {
  /** Days from today: 0 today, -1 yesterday, 1 tomorrow */
  offset: number;
  type: DayType;
  dayId: string;
  sets: SetMap;
  trained: Set<MuscleId>;
  cardio: number;
}

export type MuscleState = "hot" | "warm" | "ready" | "cold" | "new";

export interface MuscleStatus {
  id: MuscleId;
  label: string;
  state: MuscleState;
  /** 1 = just trained hard, 0 = recovered */
  heat: number;
  daysSince: number | null;
  /** Days until recovered, 0 when ready */
  readyIn: number;
  weekSets: number;
  target: number;
}

/** Days a muscle needs after a session with this many sets for it. */
function recoveryDays(sets: number, large: boolean): number {
  return large ? Math.min(4, 1 + sets * 0.5) : Math.min(3, 1 + sets * 0.4);
}

export interface PlannedExercise {
  id: string;
  name: string;
  sets: number;
  warmUp: boolean;
  main: MuscleId;
  /** Why this line differs from the usual session, in plain words */
  note?: string;
}

export type SessionMode = "full" | "short" | "easy";

export interface PlannedSession {
  dayId: string;
  name: string;
  title: string;
  mode: SessionMode;
  exercises: PlannedExercise[];
  /** Usual exercises the coach removed, with the reason */
  leftOut: { id: string; name: string; reason: string }[];
  minutes: number;
  hardSets: number;
  muscles: MuscleId[];
}

export interface PlannedDay {
  offset: number;
  dateKey: string;
  type: DayType;
  day: ProgramDay;
  title: string;
  reason: string;
  session?: PlannedSession;
  /** Set when this day is already logged */
  logged?: WorkoutEntry;
}

export interface RankedDay {
  day: ProgramDay;
  /** 0-1, how recovered the muscles of this day are */
  readiness: number;
  score: number;
  daysSince: number | null;
  recovering: MuscleId[];
}

export interface CoachInput {
  history: WorkoutEntry[];
  days: ProgramDay[];
  /** Exercises that can be planned. Removed ones resolve to undefined. */
  resolve: Resolve;
  /** Also knows removed exercises, so work done with them still counts */
  resolveLogged?: Resolve;
  goal: TrainingGoal;
  liftDaysPerWeek: number;
  todayKey: string;
  isAvailable?: (exerciseId: string) => boolean;
  /** Exercises to pick from, for swaps and suggestions */
  catalog: Exercise[];
}

export function formatList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const lower = (id: MuscleId) => muscleLabel(id).toLowerCase();
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const areOrIs = (ids: MuscleId[]) => (ids.length === 1 && /^(chest|back|lower-back)$/.test(ids[0]) ? "is" : "are");

export function agoLabel(days: number): string {
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/** Minutes for a session: lifting plus rest, warm-ups, and moving between stations. */
function estimateMinutes(items: { exercise: Exercise; sets: number; warmUp: boolean }[]): number {
  if (!items.length) return 0;
  let minutes = 0;
  for (const { exercise, sets, warmUp } of items) {
    minutes += 1.5 + (warmUp ? 1.5 : 0) + sets * (0.7 + Math.max(60, exercise.restSeconds) / 60);
  }
  return Math.max(5, Math.round(minutes / 5) * 5);
}

export function createCoach(input: CoachInput) {
  const { history, days, resolve, todayKey, catalog } = input;
  const goal = goals[input.goal];
  const resolveLogged = input.resolveLogged ?? resolve;
  const available = input.isAvailable ?? (() => true);
  const liftDays = days.filter((d) => d.type === "lift");
  // A template name alone should not put that split on cooldown. Treat a
  // clearly focused free workout like the matching split for ranking only.
  // Mixed sessions still contribute every set to recovery and weekly volume.
  const anchors = liftDays.map((day) => {
    const muscles = day.exercises.flatMap((id) => {
      const e = resolveLogged(id);
      return e ? [mainMuscle(e)] : [];
    });
    const repeated = muscles.filter((id, i) => muscles.indexOf(id) !== i);
    return { dayId: day.id, focus: [...new Set(repeated)] };
  });
  function rankingDay(dayId: string, work: { id: string; skipped?: boolean; hardSets: number }[]): string {
    const direct: SetMap = {};
    let total = 0;
    for (const item of work) {
      if (item.skipped || !item.hardSets) continue;
      const exercise = resolveLogged(item.id);
      if (!exercise) continue;
      const id = mainMuscle(exercise);
      direct[id] = (direct[id] ?? 0) + item.hardSets;
      total += item.hardSets;
    }
    if (!total) return dayId;
    const usual = anchors.find((a) => a.dayId === dayId);
    if (usual && (!usual.focus.length || usual.focus.some((m) => direct[m]))) return dayId;
    const match = anchors.find(({ focus }) => focus.length && focus.every((m) => (direct[m] ?? 0) >= 2)
      && focus.reduce((n, m) => n + (direct[m] ?? 0), 0) >= Math.max(4, total * 0.6));
    return match?.dayId ?? "open";
  }

  const calendar = new Map<string, WorkoutEntry>();
  const recentByDay = new Map<string, string[][]>();
  const lifts: WorkoutEntry[] = [];
  const offsets = new Map<WorkoutEntry, number>();

  // --- What really happened -------------------------------------------------
  const logs: DayLog[] = [];
  const lastTrained: Partial<Record<MuscleId, number>> = {};
  const lastSession: Partial<Record<string, number>> = {};
  const lastExerciseFor: Partial<Record<MuscleId, string>> = {};
  let liftSessions = 0;
  // History is newest first. Index dates and recent choices once, even when
  // the user previews several variations of the week.
  for (const entry of history) {
    const date = getIsoDateKey(entry.date);
    if (date >= todayKey) calendar.set(date, entry);
    if (date > todayKey) continue;
    const offset = -daysBetweenDateKeys(todayKey, date);
    const type = entry.dayType ?? "lift";
    const work = type === "lift" ? hardSetsOf(entry) : [];
    const dayId = type === "lift" ? rankingDay(entry.dayId, work) : entry.dayId;
    lastSession[dayId] ??= offset;
    const sets = sessionSets(work, resolveLogged);
    const trained = trainedMuscles(work, sets, resolveLogged);
    if (type === "lift") {
      liftSessions++;
      lifts.push(entry);
      offsets.set(entry, offset);
      const recent = recentByDay.get(entry.dayId) ?? [];
      if (recent.length < 4) {
        const ids = work.filter((e) => !e.skipped && e.hardSets).map((e) => e.id);
        if (ids.length) recent.push(ids);
        recentByDay.set(entry.dayId, recent);
      }
      for (const id of trained) lastTrained[id] ??= offset;
      for (const e of entry.exercises) {
        const exercise = e.skipped ? undefined : resolve(e.id);
        if (exercise) lastExerciseFor[mainMuscle(exercise)] ??= exercise.id;
      }
    }
    if (offset > -LOOKBACK_DAYS) logs.push({ offset, type, dayId, sets, trained, cardio: getCardioMinutes(entry) });
  }

  // --- Weekly targets ---------------------------------------------------------
  // The target climbs at most two sets above your four-week average, so the
  // plan never doubles your work from one week to the next.
  const targets = new Map<MuscleId, number>();
  for (const m of coachMuscles) {
    const full = Math.round(m.target * goal.factor);
    let recent = 0;
    for (const log of logs) if (log.offset > -28) recent += log.sets[m.id] ?? 0;
    targets.set(m.id, m.target === 0 ? 0 : Math.min(full, Math.max(Math.min(4, full), Math.round(recent / 4) + 2)));
  }

  const weekSets = (id: MuscleId, at: number, all: DayLog[]) => {
    let sum = 0;
    for (const log of all) if (log.offset <= at && log.offset > at - 7) sum += log.sets[id] ?? 0;
    return sum;
  };

  /** Heat and recovery at the start of day `at`. `includeToday` counts work done that day. */
  const heatAt = (m: CoachMuscle, at: number, all: DayLog[]) => {
    let heat = 0;
    let readyIn = 0;
    for (const log of all) {
      const sets = log.sets[m.id] ?? 0;
      const since = at - log.offset;
      if (sets <= 0 || since < 0 || since > 4) continue;
      const left = recoveryDays(sets, m.large) - since;
      if (left <= 0) continue;
      heat = Math.max(heat, Math.min(1, sets / 3) * (left / recoveryDays(sets, m.large)));
      readyIn = Math.max(readyIn, Math.ceil(left));
    }
    return { heat, readyIn: heat > 0.08 ? readyIn : 0 };
  };

  const daysSinceAt = (id: MuscleId, at: number, all: DayLog[]): number | null => {
    let last = lastTrained[id];
    for (const log of all) if (log.offset >= 0 && log.offset <= at && log.trained.has(id)) last = Math.max(last ?? -Infinity, log.offset);
    return last === undefined ? null : at - last;
  };

  const statusAt = (at: number, all: DayLog[]): Map<MuscleId, MuscleStatus> => new Map(coachMuscles.map((m) => {
    const { heat, readyIn } = heatAt(m, at, all);
    const daysSince = daysSinceAt(m.id, at, all);
    const state: MuscleState = heat > 0.5 ? "hot" : heat > 0.08 ? "warm"
      : daysSince === null ? "new" : daysSince >= COLD_AFTER_DAYS ? "cold" : "ready";
    return [m.id, {
      id: m.id, label: m.label, state, heat, daysSince, readyIn,
      weekSets: Math.round(weekSets(m.id, at, all) * 2) / 2,
      target: targets.get(m.id)!,
    }];
  }));

  const today = statusAt(0, logs);

  // --- Exercises for a day --------------------------------------------------
  const baseIds = new Map(liftDays.map((day) => {
    const sessions = recentByDay.get(day.id) ?? [];
    const known = new Set(sessions.flat());
    const ids = getDefaultExerciseIds(day.exercises, sessions, resolve);
    // First time only: swap what your gym does not have. Anything you did before stays.
    return [day.id, ids.map((id) => {
      if (known.has(id) || available(id)) return id;
      const target = resolve(id)!;
      const swap = catalog.find((e) => !ids.includes(e.id) && available(e.id) && e.primaryMuscles[0] === target.primaryMuscles[0] && e.type === target.type)
        ?? catalog.find((e) => !ids.includes(e.id) && available(e.id) && mainMuscle(e) === mainMuscle(target));
      return swap?.id ?? id;
    }).filter((id, i, all) => all.indexOf(id) === i)];
  }));

  /** Muscles a day trains directly, with the share of its sets each one gets. */
  const dayMuscles = new Map(liftDays.map((day) => {
    const map: SetMap = {};
    for (const id of baseIds.get(day.id)!) {
      const exercise = resolve(id);
      if (exercise) addTo(map, { [mainMuscle(exercise)]: 1 });
    }
    return [day.id, map];
  }));

  const rankAt = (at: number, all: DayLog[], status = statusAt(at, all)): RankedDay[] => {
    const lastLift = [...all].filter((l) => l.offset < at && dayMuscles.has(l.dayId)).sort((a, b) => b.offset - a.offset)[0];
    const lastIndex = lastLift ? liftDays.findIndex((d) => d.id === lastLift.dayId) : -1;
    return liftDays.map((day, i) => {
      const muscles = dayMuscles.get(day.id)!;
      let weight = 0;
      let score = 0;
      let readiness = 0;
      const recovering: MuscleId[] = [];
      for (const key in muscles) {
        const id = key as MuscleId;
        const s = status.get(id)!;
        // The muscle a day is built around decides, not the small ones next to it.
        const w = muscles[id]! ** 2;
        const need = s.target ? Math.max(0, Math.min(1, (s.target - s.weekSets) / s.target)) : 0;
        const stale = s.daysSince === null ? 1.2 : Math.min(1.5, s.daysSince / 7);
        weight += w;
        // A little leftover fatigue does not change the order of the week.
        const fresh = 1 - Math.max(0, s.heat - 0.2) / 0.8;
        score += w * (0.6 * stale + 0.4 * need) * fresh ** 2;
        readiness += w * (1 - s.heat);
        if (s.heat > 0.08) recovering.push(id);
      }
      const last = [lastSession[day.id], ...all.filter((l) => l.offset >= 0 && l.offset < at && l.dayId === day.id).map((l) => l.offset)]
        .filter((o): o is number => o !== undefined);
      // Small bonus for the next day in the usual order. It settles ties, and leads the first cycle.
      const order = ((i - lastIndex - 1 + liftDays.length) % liftDays.length) * (last.length ? 0.04 : 0.15);
      const daysSince = last.length ? at - Math.max(...last) : null;
      // The same day again within five days waits, so the other days get their turn.
      const repeat = daysSince !== null && daysSince < 5 ? (5 - daysSince) * 0.15 : 0;
      return {
        day,
        score: weight ? score / weight - order - repeat : -1,
        readiness: weight ? readiness / weight : 1,
        daysSince,
        recovering,
      };
    }).sort((a, b) => b.score - a.score);
  };

  // --- Building a session -----------------------------------------------------
  const finish = (dayId: string, name: string, title: string, mode: SessionMode, picks: { exercise: Exercise; sets: number; note?: string }[], leftOut: PlannedSession["leftOut"]): PlannedSession => {
    const withWarmUp = picks.map((p, i) => ({ ...p, warmUp: needsWarmUpSet(p.exercise, picks.slice(0, i).map((x) => x.exercise)) }));
    return {
      dayId, name, title, mode, leftOut,
      exercises: withWarmUp.map(({ exercise, sets, warmUp, note }) => ({
        id: exercise.id, name: exercise.name, sets, warmUp, main: mainMuscle(exercise), ...(note ? { note } : {}),
      })),
      minutes: estimateMinutes(withWarmUp),
      hardSets: picks.reduce((sum, p) => sum + p.sets, 0),
      muscles: [...new Set(picks.map((p) => mainMuscle(p.exercise)))],
    };
  };

  /** Adds sets where a muscle is still short of its week, one at a time, biggest gap first. */
  const fillGaps = (picks: { exercise: Exercise; sets: number; note?: string }[], status: Map<MuscleId, MuscleStatus>) => {
    const planned: SetMap = {};
    for (const p of picks) addTo(planned, stimulusOf(p.exercise), p.sets);
    let total = picks.reduce((sum, p) => sum + p.sets, 0);
    while (total < goal.sessionCap) {
      let best: { pick: (typeof picks)[number]; gap: number } | null = null;
      for (const pick of picks) {
        const s = status.get(mainMuscle(pick.exercise))!;
        const gap = s.target - s.weekSets - (planned[s.id] ?? 0);
        // Two exercises for one muscle share the work, so the one with fewer sets goes first.
        const rank = gap - pick.sets * 0.1;
        if (pick.sets < goal.maxSetsPerExercise && s.heat <= 0.3 && gap >= 1 && (!best || rank > best.gap)) best = { pick, gap: rank };
      }
      if (!best) break;
      best.pick.sets++;
      total++;
      addTo(planned, stimulusOf(best.pick.exercise));
      best.pick.note ??= `One more set. ${muscleLabel(mainMuscle(best.pick.exercise))} ${areOrIs([mainMuscle(best.pick.exercise)])} under this week's target`;
    }
  };

  const pickFor = (muscle: MuscleId, exclude: string[], type?: Exercise["type"]): Exercise | undefined => {
    const familiar = lastExerciseFor[muscle] ? resolve(lastExerciseFor[muscle]!) : undefined;
    if (familiar && available(familiar.id) && !exclude.includes(familiar.id) && (!type || familiar.type === type)) return familiar;
    const programIds = days.flatMap((d) => d.exercises);
    const pool = catalog
      .filter((e) => !exclude.includes(e.id) && mainMuscle(e) === muscle)
      .sort((a, b) => Number(programIds.includes(b.id)) - Number(programIds.includes(a.id)));
    return pool.find((e) => available(e.id) && (!type || e.type === type)) ?? pool.find((e) => available(e.id));
  };

  const buildAt = (day: ProgramDay, at: number, all: DayLog[], mode: SessionMode, status = statusAt(at, all), wanted: string[] = []): PlannedSession => {
    const base = baseIds.get(day.id)!.map(resolve).filter((e): e is Exercise => !!e);
    const isHot = (e: Exercise) => !wanted.includes(e.id) && status.get(mainMuscle(e))!.heat > 0.5;
    const keep = base.filter((e) => !isHot(e));
    const leftOut: PlannedSession["leftOut"] = [];
    let list = base;
    if (keep.length >= 3 && keep.length < base.length) {
      list = keep;
      for (const e of base) {
        if (!isHot(e)) continue;
        const s = status.get(mainMuscle(e))!;
        leftOut.push({ id: e.id, name: e.name, reason: `${s.label} ${areOrIs([s.id])} still recovering${s.daysSince === null ? "" : ` from ${agoLabel(s.daysSince).replace(" days ago", " days back")}`}` });
      }
    }
    const picks: { exercise: Exercise; sets: number; note?: string }[] = list.map((exercise) => ({ exercise, sets: 2 }));

    if (mode === "short") {
      // Compounds first: they cover the most muscle in the least time.
      const ranked = [...picks].sort((a, b) => {
        const value = (p: typeof a) => {
          const s = status.get(mainMuscle(p.exercise))!;
          return Object.values(stimulusOf(p.exercise)).reduce((x, y) => x + y, 0) + (s.target ? (s.target - s.weekSets) / s.target : 0);
        };
        return value(b) - value(a);
      });
      const chosen: typeof picks = [];
      for (const p of ranked) if (chosen.length < 4 && !chosen.some((c) => mainMuscle(c.exercise) === mainMuscle(p.exercise))) chosen.push(p);
      for (const p of ranked) if (chosen.length < 3 && !chosen.includes(p)) chosen.push(p);
      return finish(day.id, day.name, day.focus, mode, picks.filter((p) => chosen.includes(p)), leftOut);
    }

    if (mode === "full") {
      const others = rankAt(at, all, status).filter((r) => r.day.id !== day.id);
      // Chest work today would push back a Push day that is already due, so it waits for that day.
      const waitsForItsDay = (id: MuscleId) => others.some((r) => (r.daysSince ?? 99) >= 5 && (dayMuscles.get(r.day.id)![id] ?? 0) >= 2);
      // A small muscle the last cycle missed gets two sets here.
      if (liftSessions >= 4) {
        const missed = coachMuscles
          .filter((m) => m.target > 0 && !m.large && !m.support)
          .map((m) => status.get(m.id)!)
          .filter((s) => s.heat <= 0.08 && (s.daysSince ?? 99) >= COLD_AFTER_DAYS + 1 && !waitsForItsDay(s.id) && !picks.some((p) => mainMuscle(p.exercise) === s.id))
          .sort((a, b) => (b.daysSince ?? 99) - (a.daysSince ?? 99))
          .slice(0, Math.max(0, Math.min(2, Math.floor(goal.sessionCap / 2) - picks.length, 7 - picks.length)));
        for (const s of missed) {
          const exercise = pickFor(s.id, picks.map((p) => p.exercise.id));
          if (exercise) picks.push({ exercise, sets: 2, note: `Added. ${s.label} ${areOrIs([s.id])} overdue` });
        }
        // Training a muscle twice a week spreads the sets out. One extra exercise
        // goes to the muscle furthest from its target, unless its own day is next.
        if (goal.maxSetsPerExercise > 2 && picks.length < 6) {
          const nextMuscles = others.length ? dayMuscles.get(others[0].day.id)! : {};
          const second = coachMuscles
            .filter((m) => !m.support)
            .map((m) => status.get(m.id)!)
            .filter((s) => s.target > 0 && s.heat <= 0.08 && (s.daysSince ?? 0) >= 3 && s.target - s.weekSets >= 2
              && !nextMuscles[s.id] && !waitsForItsDay(s.id) && !picks.some((p) => (stimulusOf(p.exercise)[s.id] ?? 0) === 1))
            .sort((a, b) => (b.target - b.weekSets) / b.target - (a.target - a.weekSets) / a.target)[0];
          const exercise = second && pickFor(second.id, picks.map((p) => p.exercise.id), "isolation");
          if (exercise) picks.push({ exercise, sets: 2, note: `Added. ${second.label} ${areOrIs([second.id])} at ${second.weekSets} of ${second.target} sets this week` });
        }
      }
      fillGaps(picks, status);
    }
    return finish(day.id, day.name, day.focus, mode, picks, leftOut);
  };

  // --- The next days ----------------------------------------------------------
  const describeLift = (rank: RankedDay, ranked: RankedDay[], status: Map<MuscleId, MuscleStatus>): string => {
    const main = Object.keys(dayMuscles.get(rank.day.id)!).slice(0, 2) as MuscleId[];
    const names = capital(formatList(main.map(lower)));
    const verb = areOrIs(main);
    if (!main.length) return "Choose exercises for this day in an open workout.";
    if (!liftSessions && rank.daysSince === null && !status.get(main[0])!.daysSince) return "Start with a weight you can control. Your next session will use the reps and weight you log.";
    const since = status.get(main[0])!.daysSince;
    const lead = since === null
      ? `${names} ${verb} next. Nothing logged for ${main.length > 1 ? "them" : "it"} yet.`
      : rank.readiness < 0.6
        ? `${names} ${verb} the closest to ready.`
        : `${names} ${verb} ready. Last trained ${agoLabel(since)}.`;
    // Say why the usual next day waits, when recovery is what moved it.
    const usual = ranked.find((r) => r !== rank && r.recovering.length > 0 && r.readiness < 0.75 && (r.daysSince ?? 99) > (rank.daysSince ?? 99));
    if (!usual) return lead;
    const hot = usual.recovering.filter((id) => status.get(id)!.heat > 0.3).slice(0, 2);
    return hot.length ? `${lead} ${usual.day.focus} waits, because ${formatList(hot.map(lower))} ${areOrIs(hot)} still recovering.` : lead;
  };

  const cardioDay = (kind: "zone2" | "intervals") => days.find((d) => d.id === (kind === "zone2" ? "hd-zone2" : "hd-intervals"));
  const restDay = days.find((d) => d.type === "rest");

  const decideAt = (at: number, all: DayLog[]): Omit<PlannedDay, "offset" | "dateKey" | "logged"> => {
    const status = statusAt(at, all);
    const ranked = rankAt(at, all, status);
    const best = ranked[0];
    const on = (offset: number) => all.find((l) => l.offset === offset);
    const isRest = (offset: number) => { const log = on(offset); return !log || log.type === "rest" || log.type === "recovery"; };

    let streak = 0;
    while (on(at - 1 - streak)?.type === "lift") streak++;
    let liftsThisWeek = 0;
    let cardio = 0;
    let rested = false;
    for (let back = 1; back <= 6; back++) {
      const log = on(at - back);
      if (log?.type === "lift") liftsThisWeek++;
      cardio += log?.cardio ?? 0;
      if (isRest(at - back)) rested = true;
    }

    const rest = (reason: string) => restDay && { type: "rest" as const, day: restDay, title: "Rest", reason };
    if (!rested) {
      const r = rest("No full rest day in the last 6 days. You grow while you rest.");
      if (r) return r;
    }
    const pause = streak >= 2 ? `${streak === 2 ? "Two" : streak} lift days in a row, so ${at === 0 ? "today" : "this day"} is lighter.`
      : liftsThisWeek >= input.liftDaysPerWeek ? `You reached your goal of ${input.liftDaysPerWeek} lift days this week.`
      : best && best.readiness < 0.55 ? `${capital(formatList(best.recovering.slice(0, 3).map(lower)))} ${areOrIs(best.recovering)} still recovering.`
      : null;
    if (!best || pause) {
      if (cardio >= WEEKLY_CARDIO_MINUTES && restDay) return rest(`${pause ?? ""} You logged ${cardio} active minutes this week.`.trim())!;
      // Hard intervals stay away from leg day on both sides.
      const legsHot = (status.get("quads")?.heat ?? 0) > 0.4;
      const nextIsLegs = best && (dayMuscles.get(best.day.id)!.quads ?? 0) > 0;
      const lastCardio = [...all].filter((l) => l.offset < at && l.type === "cardio").sort((a, b) => b.offset - a.offset)[0];
      const kind = legsHot || nextIsLegs || lastCardio?.dayId === "hd-intervals" || !lastCardio ? "zone2" : "intervals";
      const day = cardioDay(kind) ?? restDay;
      if (day) return { type: day.type, day, title: day.focus, reason: `${pause ?? ""} You have ${Math.round(cardio)} of ${WEEKLY_CARDIO_MINUTES} cardio minutes this week.`.trim() };
    }
    const session = buildAt(best.day, at, all, "full", status);
    return { type: "lift", day: best.day, title: best.day.focus, reason: describeLift(best, ranked, status), session };
  };

  type Decision = ReturnType<typeof decideAt>;

  /** `first` replaces what the coach would pick for today, to show what a choice does to the week. */
  const planWeek = (first?: Decision, firstMinutes?: number): PlannedDay[] => {
    const all = [...logs];
    const result: PlannedDay[] = [];
    for (let offset = 0; offset < 7; offset++) {
      const dateKey = addDaysToDateKey(todayKey, offset);
      const logged = calendar.get(dateKey);
      if (logged) {
        const type = logged.dayType ?? "lift";
        const day = days.find((d) => d.id === logged.dayId) ?? { id: logged.dayId, name: logged.day, type, dayOfWeek: 0, focus: logged.day, exercises: [] };
        if (offset > 0) {
          const work = hardSetsOf(logged);
          const sets = sessionSets(work, resolveLogged);
          all.push({ offset, type, dayId: type === "lift" ? rankingDay(logged.dayId, work) : logged.dayId, sets, trained: trainedMuscles(work, sets, resolveLogged), cardio: getCardioMinutes(logged) });
        }
        result.push({ offset, dateKey, type, day, title: logged.activityName ?? day.focus, reason: "", logged });
        continue;
      }
      const decided = (offset === 0 && first) || decideAt(offset, all);
      result.push({ ...decided, offset, dateKey });
      const work = decided.session?.exercises.map((e) => ({ id: e.id, hardSets: e.sets })) ?? [];
      const sets = sessionSets(work, resolve);
      all.push({
        offset, type: decided.type, dayId: decided.type === "lift" ? rankingDay(decided.day.id, work) : decided.day.id, sets, trained: trainedMuscles(work, sets, resolve),
        cardio: decided.type === "cardio" ? (offset === 0 ? firstMinutes : undefined) ?? (decided.day.id === "hd-intervals" ? 20 : DEFAULT_CARDIO_MINUTES) : 0,
      });
    }
    return result;
  };

  let week: PlannedDay[] | null = null;

  // --- Extra signals ----------------------------------------------------------
  /** A nudge towards the easy version: time off, or most lifts going down at once. */
  const easySignal = (): string | null => {
    if (lifts.length < 4) return null;
    const off = -offsets.get(lifts[0])!;
    if (off >= 10) return `You have been away for ${off} days. Start with the easy version.`;
    let down = 0;
    let compared = 0;
    for (const [index, w] of lifts.entries()) {
      if (offsets.get(w)! < -8) break;
      for (const e of w.exercises) {
        const best = (sets: typeof e.sets) => Math.max(0, ...sets.filter((s) => s.reps > 0).map((s) => (s.weight || 1) * (1 + s.reps / 30)));
        let before;
        for (let i = index + 1; i < lifts.length && !before; i++) {
          before = lifts[i].exercises.find((x) => x.id === e.id && !x.skipped);
        }
        if (e.skipped || !before || !best(before.sets) || !best(e.sets)) continue;
        compared++;
        if (best(e.sets) < best(before.sets) * 0.96) down++;
      }
    }
    return compared >= 6 && down / compared >= 0.5 ? `${down} of your last ${compared} lifts went down. An easy session can help you recover.` : null;
  };

  type Pick = { exercise: Exercise; sets: number; note?: string };

  /** Rebuild warm-ups, duration and muscle coverage after a swap or time change.
   * Preserve exercise order. Protect one movement per muscle before duplicates. */
  function customize(base: PlannedSession, swaps: Record<string, string>, limit?: number): PlannedSession {
    const picks: Pick[] = [];
    for (const item of base.exercises) {
      const exercise = (swaps[item.id] && resolve(swaps[item.id])) || resolve(item.id);
      if (!exercise || picks.some((p) => p.exercise.id === exercise.id)) continue;
      const changed = exercise.id !== item.id;
      picks.push({ exercise, sets: changed ? Math.min(2, item.sets) : item.sets,
        note: changed ? `In place of ${item.name}` : item.note });
    }
    const make = (items: Pick[]) => {
      const changedFocus = Object.keys(swaps).length && rankingDay(base.dayId, items.map((p) => ({ id: p.exercise.id, hardSets: p.sets }))) !== base.dayId;
      return changedFocus ? finish("open", "Custom workout", "Custom workout", base.mode, items, base.leftOut)
        : finish(base.dayId, base.name, base.title, base.mode, items, base.leftOut);
    };
    const complete = make(picks);
    if (!limit || complete.minutes <= limit) return complete;
    const chosen: Pick[] = [];
    const remaining = [...picks];
    const inOrder = () => picks.filter((p) => chosen.includes(p));
    const rank = (p: Pick) => {
      const id = mainMuscle(p.exercise);
      const s = today.get(id)!;
      const duplicate = chosen.some((c) => mainMuscle(c.exercise) === id);
      return (duplicate ? -4 : 0) + (p.exercise.type === "compound" ? 1 : 0)
        + (s.target ? Math.max(0, 1 - s.weekSets / s.target) : 0) - s.heat * 2;
    };
    while (remaining.length) {
      remaining.sort((a, b) => rank(b) - rank(a));
      const candidate = remaining.shift()!;
      chosen.push(candidate);
      if (make(inOrder()).minutes > limit) {
        candidate.sets = Math.min(2, candidate.sets);
        if (candidate.note?.startsWith("One more set")) candidate.note = undefined;
        if (make(inOrder()).minutes > limit) chosen.pop();
      }
    }
    if (!chosen.length && picks.length) chosen.push({ ...picks[0], sets: 1, note: undefined });
    return make(chosen.length === 1 ? chosen : inOrder());
  }

  /** Repeat the actual movements, never copy the recorded weights or checkmarks. */
  function repeat(entry: WorkoutEntry, mode: SessionMode): PlannedSession {
    const items: Pick[] = [];
    const leftOut: PlannedSession["leftOut"] = [];
    let room = goal.sessionCap;
    for (const e of entry.exercises) {
      if (e.skipped || !countHardSets(e.sets)) continue;
      const exercise = resolve(e.id);
      if (!exercise || !room || (mode === "short" && items.length >= 4)) {
        leftOut.push({ id: e.id, name: e.name, reason: !exercise ? "Removed from your library" : "Outside this session limit" });
        continue;
      }
      const sets = Math.min(room, countHardSets(e.sets), mode === "full" ? goal.maxSetsPerExercise : 2);
      items.push({ exercise, sets });
      room -= sets;
    }
    const title = days.find((d) => d.id === entry.dayId)?.focus ?? entry.day;
    return finish("open", title, title, mode, items, leftOut);
  }

  return {
    inProgress: (active: { dayId: string; dayName: string; mode?: SessionMode; exercises: WorkoutEntry["exercises"] }) => {
      const items = active.exercises.flatMap((e) => {
        const exercise = !e.skipped && resolveLogged(e.id);
        const sets = e.sets.filter((s) => s.toFailure && s.reps > 0).length;
        return exercise && sets ? [{ exercise, sets }] : [];
      });
      const title = days.find((d) => d.id === active.dayId)?.focus ?? active.dayName;
      return finish(active.dayId, active.dayName, title, active.mode ?? "full", items, []);
    },
    customize,
    repeat,
    /** Every tracked muscle, today */
    muscles: [...today.values()],
    muscle: (id: MuscleId) => today.get(id)!,
    hasHistory: liftSessions > 0,
    week: () => (week ??= planWeek()),
    /** The same week if you do this today instead */
    weekWith: (choice: PlannedSession | ProgramDay, minutes?: number): PlannedDay[] => {
      if ("mode" in choice) {
        const day = days.find((d) => d.id === choice.dayId) ?? { id: choice.dayId, name: choice.name, type: "lift", dayOfWeek: 0, focus: choice.title, exercises: [] };
        return planWeek({ type: "lift", day, title: choice.title, reason: "", session: choice });
      }
      return planWeek({ type: choice.type, day: choice, title: choice.focus, reason: "" }, minutes);
    },
    rank: () => rankAt(0, logs, today),
    /** `wanted` exercises stay in even when their muscle is still recovering */
    build: (dayId: string, mode: SessionMode = "full", wanted: string[] = []): PlannedSession | null => {
      const day = liftDays.find((d) => d.id === dayId);
      return day ? buildAt(day, 0, logs, mode, today, wanted) : null;
    },
    /** A session for muscles picked by hand, two exercises each when there is room. */
    buildFor: (ids: MuscleId[], mode: SessionMode = "full"): PlannedSession => {
      const picks: { exercise: Exercise; sets: number }[] = [];
      const perMuscle = ids.length <= 3 && mode !== "short" ? 2 : 1;
      const maxMoves = Math.min(mode === "short" ? 4 : 7, Math.floor(goal.sessionCap / 2));
      for (let round = 0; round < perMuscle; round++) {
        for (const id of ids) {
          const taken = picks.map((p) => p.exercise.id);
          const hasCompound = picks.some((p) => mainMuscle(p.exercise) === id && p.exercise.type === "compound");
          const exercise = pickFor(id, taken, round === 0 ? undefined : hasCompound ? "isolation" : "compound");
          if (exercise && picks.length < maxMoves) picks.push({ exercise, sets: 2 });
        }
      }
      picks.sort((a, b) => Number(b.exercise.type === "compound") - Number(a.exercise.type === "compound"));
      if (mode === "full") fillGaps(picks, today);
      const covered = ids.filter((id) => picks.some((p) => mainMuscle(p.exercise) === id));
      const title = formatList(covered.map((id, i) => (i ? lower(id) : muscleLabel(id)))) || "Open workout";
      const leftOut = ids.filter((id) => !covered.includes(id)).map((id) => ({
        id, name: muscleLabel(id), reason: picks.length >= maxMoves ? "Outside the session limit" : "No exercise available. Check My gym.",
      }));
      return finish("open", title, title, mode, picks, leftOut);
    },
    /** What to add next, given what this session already has. */
    suggest: (sessionIds: string[], count = 3, entries?: WorkoutEntry["exercises"]): { exercise: Exercise; reason: string }[] => {
      const work: { id: string; skipped?: boolean; hardSets: number }[] = entries
        ? entries.map((e) => ({ id: e.id, skipped: e.skipped, hardSets: e.sets.filter((s) => s.toFailure && s.reps > 0).length }))
        : sessionIds.map((id) => ({ id, hardSets: 2 }));
      const inSession = sessionSets(work, resolve);
      if (work.reduce((sum, e) => sum + (e.skipped ? 0 : e.hardSets), 0) + 2 > goal.sessionCap) return [];
      const taken = [...sessionIds];
      const result: { exercise: Exercise; reason: string }[] = [];
      const ranked = [...today.values()]
        .filter((s) => s.target > s.weekSets + (inSession[s.id] ?? 0) && s.heat <= 0.3 && !muscleById.get(s.id)!.support)
        .map((s) => ({ s, gap: (s.target - s.weekSets - (inSession[s.id] ?? 0)) / s.target + Math.min(1, (s.daysSince ?? 10) / 14) - ((inSession[s.id] ?? 0) >= 4 ? 2 : 0) }))
        .filter((x) => x.gap > 0.25)
        .sort((a, b) => b.gap - a.gap);
      for (const { s } of ranked) {
        if (result.length >= count) break;
        const exercise = pickFor(s.id, taken);
        if (!exercise) continue;
        taken.push(exercise.id);
        result.push({ exercise, reason: `${s.label} · ${s.weekSets + (inSession[s.id] ?? 0)} of ${s.target} sets including this session` });
      }
      return result;
    },
    cardioMinutes: Math.round(logs.reduce((sum, l) => sum + (l.offset > -7 ? l.cardio : 0), 0)),
    easySignal,
    liftSessions,
  };
}

export type Coach = ReturnType<typeof createCoach>;

/** "Today", "Tomorrow", then the weekday */
export function planDayLabel(offset: number, dateKey: string): string {
  return offset === 0 ? "Today" : offset === 1 ? "Tomorrow"
    : parseDateKey(dateKey).toLocaleDateString("en-US", { weekday: "long" });
}
