import { describe, expect, it } from "vitest";
import { exerciseMap, exercises } from "../src/data/exercises";
import { getDefaultExerciseIds, programs } from "../src/data/programs";
import { isExerciseAvailable } from "../src/lib/curatedWorkout";
import { coachMuscles, countHardSets, createCoach, entrySets, getCardioMinutes, type CoachInput, type PlannedDay } from "../src/lib/coach";
import { addDaysToDateKey, createSessionIso } from "../src/lib/dates";
import type { DayType, WorkoutEntry } from "../src/types";

const TODAY = "2026-06-15";
const days = programs[0].days;
const day = (id: string) => days.find((d) => d.id === id)!;

let n = 0;
function entry(dayId: string, ago: number, exerciseIds: string[] = [], sets = 2, type: DayType = exerciseIds.length ? "lift" : "cardio"): WorkoutEntry {
  return {
    id: `t${n++}`, date: createSessionIso(addDaysToDateKey(TODAY, -ago)), program: "p", day: dayId, dayId, dayType: type,
    exercises: exerciseIds.map((id) => ({ id, name: id, sets: Array.from({ length: sets }, () => ({ weight: 50, reps: 8, toFailure: true, tempo: "4-1-4" })) })),
  };
}
const lift = (dayId: string, ago: number, sets = 2) => entry(dayId, ago, day(dayId).exercises, sets);
const coach = (history: WorkoutEntry[], over: Partial<CoachInput> = {}) => createCoach({
  history: [...history].sort((a, b) => b.date.localeCompare(a.date)), days, resolve: (id) => exerciseMap.get(id),
  goal: "growth", liftDaysPerWeek: 4, todayKey: TODAY, catalog: exercises, ...over,
});
const shape = (week: PlannedDay[]) => week.map((d) => d.title);
/** Twelve weeks of the usual cycle, so every muscle has a normal four-week average. */
const usual = (shift = 0) => Array.from({ length: 8 }, (_, w) => {
  const o = w * 7 + shift;
  return [lift("hd-monday", o + 7), lift("hd-wednesday", o + 6), entry("hd-zone2", o + 5), lift("hd-friday", o + 4), lift("hd-arms", o + 3), entry("hd-intervals", o + 2)];
}).flat();

describe("the week for a new user", () => {
  const week = coach([]).week();
  it("keeps the classic order with cardio and one rest day", () => {
    expect(shape(week)).toEqual(["Push", "Pull", "Zone 2 cardio", "Legs & Abs", "Arms", "Interval cardio", "Full rest"].map((t) => (t === "Full rest" ? "Rest" : t)));
  });
  it("stays balanced over eight weeks when every day is followed", () => {
    const log: { type: string; id: string }[] = [];
    let history: WorkoutEntry[] = [];
    for (let d = 0; d < 56; d++) {
      const todayKey = addDaysToDateKey(TODAY, d);
      const c = createCoach({ history, days, resolve: (id) => exerciseMap.get(id), goal: "growth", liftDaysPerWeek: 4, todayKey, catalog: exercises });
      const plan = c.week()[0];
      log.push({ type: plan.type, id: plan.day.id });
      history = [{
        id: `m${d}`, date: createSessionIso(todayKey), program: "p", day: plan.title, dayId: plan.day.id, dayType: plan.type,
        exercises: (plan.session?.exercises ?? []).map((e) => ({ id: e.id, name: e.name, sets: Array.from({ length: e.sets }, () => ({ weight: 50, reps: 8, toFailure: true, tempo: "" })) })),
      }, ...history];
    }
    for (let i = 0; i + 2 < log.length; i++) expect(log.slice(i, i + 3).every((d) => d.type === "lift")).toBe(false);
    for (let i = 0; i + 7 <= log.length; i++) expect(log.slice(i, i + 7).some((d) => d.type === "rest")).toBe(true);
    for (const id of ["hd-monday", "hd-wednesday", "hd-friday", "hd-arms"]) expect(log.filter((d) => d.id === id).length).toBeGreaterThanOrEqual(7);
    // Over the last four weeks every muscle averages at least 60% of its target.
    const end = createCoach({ history, days, resolve: (id) => exerciseMap.get(id), goal: "growth", liftDaysPerWeek: 4, todayKey: addDaysToDateKey(TODAY, 55), catalog: exercises });
    const average = (id: string) => history.slice(0, 28).reduce((sum, w) => sum + (entrySets(w, (x) => exerciseMap.get(x))[id as "chest"] ?? 0), 0) / 4;
    const short = end.muscles.filter((m) => m.target > 0 && average(m.id) < m.target * 0.6).map((m) => `${m.label} ${average(m.id)}/${m.target}`);
    expect(short).toEqual([]);
  });
});

describe("adapting to what was logged", () => {
  it("moves Push back when chest was trained off plan yesterday", () => {
    const history = usual(); // Push was 7 days ago, so it is due
    expect(coach(history).week()[0].title).toBe("Push");
    const off = [...history, entry("open", 1, ["barbell-bench-press", "machine-chest-press"], 3)];
    const today = coach(off).week()[0];
    expect(today.title).not.toBe("Push");
    expect(coach(off).muscle("chest").state).toBe("hot");
  });

  it("does not repeat a lift day within five days after an off-plan leg day", () => {
    for (const shift of [0, 1, 2, 3]) {
      const lifts = coach([...usual(shift), lift("hd-friday", 0)]).week().filter((d) => d.type === "lift");
      expect(lifts[0].day.id).toBe("hd-friday");
      lifts.forEach((a, i) => lifts.slice(i + 1).forEach((b) => {
        if (a.day.id === b.day.id) expect(b.offset - a.offset, `shift ${shift}, ${a.day.id}`).toBeGreaterThanOrEqual(5);
      }));
    }
  });

  it("counts an open workout towards the week", () => {
    const history = [entry("open", 2, ["leg-press", "leg-curl"], 3)];
    const c = coach(history);
    expect(c.muscle("quads").weekSets).toBe(3);
    expect(c.muscle("hamstrings").weekSets).toBe(4.5); // 3 direct + 3 x 0.5 from the press
  });

  it("leaves out an exercise whose muscle is still hot, and says why", () => {
    const c = coach([...usual(), entry("open", 1, ["machine-lateral-raise"], 5)]);
    const push = c.build("hd-monday")!;
    expect(push.exercises.map((e) => e.id)).not.toContain("side-lateral-raise");
    expect(push.leftOut[0].reason).toMatch(/Side delts are still recovering from yesterday/);
  });

  it("keeps the whole day when the person picks a day that is still hot", () => {
    const c = coach([lift("hd-arms", 1, 4)]);
    expect(c.build("hd-arms")!.exercises.length).toBeGreaterThanOrEqual(4);
  });

  it("goes straight to a lift after days off", () => {
    const week = coach(usual(4)).week();
    expect(week[0].type).toBe("lift");
  });

  it("adds a muscle that the last cycle missed", () => {
    const history = usual().map((w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === "calf-raise" ? { ...e, skipped: true } : e)) }));
    const push = coach(history).build("hd-monday")!;
    expect(push.exercises.at(-1)).toMatchObject({ id: "calf-raise", note: expect.stringMatching(/overdue/) });
  });

  it("does not plan over a day that is already logged", () => {
    const week = coach([...usual(), entry("open", 0, ["barbell-squat"], 3)]).week();
    expect(week[0].logged?.dayId).toBe("open");
    expect(week[1].title).not.toBe("Legs & Abs");
  });

  it("ignores entries dated in the future when judging recovery", () => {
    expect(coach([lift("hd-monday", -2)]).muscle("chest").state).toBe("new");
  });

  it("plans a rest day when the last 6 days had none", () => {
    const history = [lift("hd-monday", 6), lift("hd-wednesday", 5), entry("hd-zone2", 4), lift("hd-friday", 3), lift("hd-arms", 2), entry("hd-intervals", 1)];
    expect(coach(history).week()[0].type).toBe("rest");
  });

  it("asks for less lifting after two lift days in a row", () => {
    expect(coach([lift("hd-monday", 2), lift("hd-wednesday", 1)]).week()[0].type).toBe("cardio");
  });
});

describe("weekly volume", () => {
  it("raises targets by at most two sets above the recent average", () => {
    const history = usual(-1);
    for (const m of coach(history).muscles) {
      if (!m.target) continue;
      // The cycle repeats every 7 days, so one full week is the average.
      expect(m.target).toBeLessThanOrEqual(Math.max(4, Math.round(m.weekSets) + 2));
      expect(m.target).toBeLessThanOrEqual(coachMuscles.find((x) => x.id === m.id)!.target);
    }
  });
  it("adds sets towards the target and respects the caps", () => {
    const steady = coach(usual(), { goal: "steady" }).build("hd-monday")!;
    const growth = coach(usual()).build("hd-monday")!;
    const high = coach(usual(), { goal: "high" }).build("hd-monday")!;
    expect(steady.hardSets).toBeLessThanOrEqual(12);
    expect(growth.hardSets).toBeGreaterThan(steady.hardSets);
    expect(growth.hardSets).toBeLessThanOrEqual(16);
    expect(high.hardSets).toBeLessThanOrEqual(22);
    expect(Math.max(...growth.exercises.map((e) => e.sets))).toBeLessThanOrEqual(3);
  });
  it("makes the short and easy versions shorter", () => {
    const c = coach(usual());
    const full = c.build("hd-monday")!;
    const short = c.build("hd-monday", "short")!;
    expect(short.minutes).toBeLessThan(full.minutes);
    expect(short.exercises.length).toBeLessThanOrEqual(4);
    expect(c.build("hd-monday", "easy")!.hardSets).toBeLessThanOrEqual(full.hardSets);
  });
  it("counts hard sets without warm-ups", () => {
    const s = (weight: number, reps: number, toFailure: boolean) => ({ weight, reps, toFailure });
    expect(countHardSets([s(35, 4, false), s(50, 8, true), s(50, 7, true)])).toBe(2);
    expect(countHardSets([s(35, 4, false), s(50, 8, true), s(50, 7, false)])).toBe(2); // added set, not flagged
    expect(countHardSets([s(0, 5, false), s(0, 10, true)])).toBe(1); // bodyweight warm-up
    expect(countHardSets([s(30, 8, false), s(50, 8, false)])).toBe(1); // old entries without flags
    expect(countHardSets([s(50, 0, true)])).toBe(0);
  });
});

describe("other parts", () => {
  it("builds a session for hand-picked muscles", () => {
    const s = coach(usual()).buildFor(["chest", "triceps"]);
    expect(s.title).toBe("Chest and triceps");
    expect(new Set(s.exercises.map((e) => e.main))).toEqual(new Set(["chest", "triceps"]));
  });
  it("suggests exercises that are not in the session and not for hot muscles", () => {
    const c = coach([...usual(), lift("hd-friday", 1)]);
    const ids = c.suggest(["incline-bench-press"]).map((x) => x.exercise.id);
    expect(ids).not.toContain("incline-bench-press");
    expect(ids).not.toContain("leg-press");
    expect(ids.length).toBeGreaterThan(0);
  });
  it("only swaps for equipment on the first session", () => {
    const noFly = (id: string) => isExerciseAvailable(id, { dumbbells: false, barbells: true, "incline-bench": true, "fly-machine": true });
    expect(coach([], { isAvailable: noFly }).build("hd-monday")!.exercises[0].id).toBe("pec-deck-fly");
    expect(coach([lift("hd-monday", 7)], { isAvailable: noFly }).build("hd-monday")!.exercises[0].id).toBe("dumbbell-flyes");
  });
  it("reads cardio minutes and falls back to 30", () => {
    expect(getCardioMinutes({ dayType: "cardio" })).toBe(30);
    expect(getCardioMinutes({ dayType: "cardio", cardioMinutes: 45 })).toBe(45);
    expect(getCardioMinutes({ dayType: "lift", cardioMinutes: 10 })).toBe(10);
    expect(getCardioMinutes({ dayType: "rest" })).toBe(0);
  });
  it("copes with exercises that no longer exist", () => {
    expect(() => coach([entry("hd-monday", 3, ["gone-forever", "leg-press"])]).week()).not.toThrow();
  });
});

describe("carrying swaps over", () => {
  const resolve = (id: string) => exerciseMap.get(id);
  const program = day("hd-monday").exercises;
  it("keeps a swap from an older session when the last one left the slot out", () => {
    const last = ["incline-bench-press", "side-lateral-raise", "rear-delt-fly", "hanging-leg-raise"];
    const older = ["pec-deck-fly", "machine-chest-press", "side-lateral-raise", "rear-delt-fly", "hanging-leg-raise"];
    expect(getDefaultExerciseIds(program, [last, older], resolve)).toEqual(["pec-deck-fly", ...last]);
  });
  it("prefers the newest swap over an older program default", () => {
    const last = ["pec-deck-fly", ...program.slice(1)];
    expect(getDefaultExerciseIds(program, [last, program], resolve)).toEqual(last);
  });
  it("starts from the program without history and drops extras", () => {
    expect(getDefaultExerciseIds(program, [], resolve)).toEqual(program);
    expect(getDefaultExerciseIds(program, [[...program, "leg-press"]], resolve)).toEqual(program);
  });
});

describe("previewing an adapted workout", () => {
  it("keeps the original plan intact when fitting time and recalculates muscle coverage", () => {
    const c = coach([]);
    const base = c.week()[0].session!;
    const snapshot = structuredClone(base);
    const short = c.customize(base, {}, 15);
    expect(short.minutes).toBeLessThanOrEqual(15);
    expect(short.exercises.length).toBeGreaterThan(0);
    expect(short.exercises.some((e) => e.id === "incline-bench-press")).toBe(true);
    expect(short.exercises[0].warmUp).toBe(true);
    expect(short.hardSets).toBe(short.exercises.reduce((n, e) => n + e.sets, 0));
    const swap = c.customize(base, { "dumbbell-flyes": "leg-press", "incline-bench-press": "leg-curl" });
    expect(swap.muscles).toContain("quads");
    expect(swap.muscles).not.toContain("chest");
    expect(c.weekWith(swap)[0].session).toEqual(swap);
    expect(c.week()[0].session).toEqual(snapshot);
  });

  it("replays a past workout without skipped or removed movements and caps volume", () => {
    const past = entry("open", 7, ["leg-press", "barbell-row", "removed", "lat-pulldown"], 6);
    past.exercises[1].skipped = true;
    const c = coach([past]);
    const repeat = c.repeat(past, "full");
    expect(repeat.exercises.map((e) => e.id)).toEqual(["leg-press", "lat-pulldown"]);
    expect(repeat.leftOut.map((e) => e.id)).toEqual(["removed"]);
    expect(repeat.hardSets).toBe(6);
    expect(c.repeat(past, "easy").hardSets).toBe(4);
    expect(past.exercises[0].sets.length).toBe(6);
  });

  it("keeps a previous swap when the default was skipped later", () => {
    const recent = lift("hd-monday", 7);
    recent.exercises[0].skipped = true;
    const older = entry("hd-monday", 14, ["pec-deck-fly"]);
    const plan = coach([recent, older]).build("hd-monday")!;
    expect(plan.exercises.some((e) => e.id === "pec-deck-fly")).toBe(true);
    expect(plan.exercises.some((e) => e.id === "dumbbell-flyes")).toBe(false);
  });

  it("counts the actual sets in progress and ignores skipped exercises", () => {
    const c = coach([]);
    const active = entry("open", 0, ["lat-pulldown", "leg-press", "barbell-curl", "tricep-pushdown"], 4);
    const asPlan = () => c.inProgress({ ...active, dayName: active.day });
    const suggest = () => c.suggest(active.exercises.map((e) => e.id), 20, active.exercises);
    expect(suggest()).toEqual([]);
    active.exercises[1].skipped = true;
    expect(asPlan().hardSets).toBe(12);
    expect(asPlan().muscles).not.toContain("quads");
    expect(suggest().some((s) => s.exercise.primaryMuscles.includes("quads"))).toBe(true);
    expect(suggest().some((s) => s.exercise.primaryMuscles.includes("biceps"))).toBe(false);
  });

  it("never recommends equipment outside the gym in a hand-picked session", () => {
    const c = coach([lift("hd-monday", 6)], { isAvailable: (id) => id === "pec-deck-fly" });
    const plan = c.buildFor(["chest", "back"]);
    expect(plan.exercises.map((e) => e.id)).toEqual(["pec-deck-fly"]);
    expect(plan.leftOut[0].name).toBe("Back");
  });

  it("includes the chosen cardio duration when planning the next day", () => {
    const c = coach([lift("hd-monday", 2), lift("hd-wednesday", 1), { ...entry("hd-zone2", 3), cardioMinutes: 95 }], { liftDaysPerWeek: 2 });
    expect(c.weekWith(day("hd-zone2"), 20)[1].type).toBe("cardio");
    expect(c.weekWith(day("hd-zone2"), 60)[1].type).toBe("rest");
  });

  it("respects steady volume even with many overdue muscles", () => {
    const c = coach(usual(16), { goal: "steady" });
    expect(c.buildFor(coachMuscles.map((m) => m.id)).hardSets).toBeLessThanOrEqual(12);
    for (const d of c.week()) expect(d.session?.hardSets ?? 0).toBeLessThanOrEqual(12);
  });
});

it("bases the cooldown on the actual split without renaming the historical workout", () => {
  const offPlan = entry("hd-monday", 1, ["leg-press", "leg-extension", "leg-curl"]);
  const c = coach([offPlan]);
  expect(c.rank().find((r) => r.day.id === "hd-monday")?.daysSince).toBeNull();
  expect(c.rank().find((r) => r.day.id === "hd-friday")?.daysSince).toBe(1);
  expect(offPlan.dayId).toBe("hd-monday");
  const free = coach([entry("open", 1, ["barbell-row", "lat-pulldown", "barbell-shrugs"])]);
  expect(free.rank().find((r) => r.day.id === "hd-wednesday")?.daysSince).toBe(1);
});
