import { describe, expect, it } from "vitest";
import { exerciseMap } from "../src/data/exercises";
import { estimate1RM, getChange, getStrengthIndex, getTrends, getWeeklySets } from "../src/lib/charts";
import { addDaysToDateKey, createSessionIso } from "../src/lib/dates";
import { getRecord } from "../src/lib/records";
import type { WorkoutEntry } from "../src/types";

const TODAY = "2026-06-15";
const session = (ago: number, id: string, ...sets: [number, number][]): WorkoutEntry => ({
  id: `${id}${ago}`, date: createSessionIso(addDaysToDateKey(TODAY, -ago)), program: "p", day: "d", dayId: "open", dayType: "lift",
  exercises: [{ id, name: id, sets: sets.map(([weight, reps]) => ({ weight, reps, toFailure: true, tempo: "" })) }],
});

describe("trends", () => {
  it("takes the strongest set of each session, oldest first", () => {
    const [trend] = getTrends([session(1, "leg-press", [100, 8], [110, 6]), session(8, "leg-press", [100, 6])]);
    expect(trend.points.map((p) => p.value)).toEqual([estimate1RM(100, 6), estimate1RM(110, 6)]);
    expect(trend.points[1].volume).toBe(1460);
    expect(getChange(trend, TODAY)).toBeCloseTo(0.1, 2);
  });
  it("counts reps when there is no weight", () => {
    const [trend] = getTrends([session(1, "hanging-leg-raise", [0, 12]), session(8, "hanging-leg-raise", [0, 10])]);
    expect(trend.unit).toBe("reps");
    expect(trend.points.map((p) => p.value)).toEqual([10, 12]);
  });
  it("needs two sessions for a change", () => {
    expect(getChange(getTrends([session(1, "leg-press", [100, 8])])[0], TODAY)).toBeNull();
  });
});

describe("the strength line", () => {
  const steady = [22, 15, 8, 1].map((ago, i) => session(ago, "leg-press", [100 + i * 2, 8])).reverse();
  it("does not move when a new exercise joins", () => {
    const more = [...steady, session(1, "leg-curl", [20, 8])];
    const a = getStrengthIndex(getTrends([...steady, session(30, "leg-press", [100, 8])]), TODAY)!;
    const b = getStrengthIndex(getTrends([...more, session(30, "leg-press", [100, 8])]), TODAY)!;
    expect(a[a.length - 1]).toBeGreaterThan(100);
    expect(b[b.length - 1]).toBeCloseTo(a[a.length - 1], 5);
  });
  it("is empty without enough sessions", () => {
    expect(getStrengthIndex(getTrends(steady.slice(0, 2)), TODAY)).toBeNull();
  });
});

describe("weekly sets", () => {
  it("counts a direct set as one and a helping muscle as half", () => {
    const rows = getWeeklySets([session(1, "leg-press", [100, 8], [100, 7]), session(9, "leg-press", [100, 8])], (id) => exerciseMap.get(id), TODAY);
    expect(rows.get("quads")!.slice(-2)).toEqual([1, 2]);
    expect(rows.get("hamstrings")!.slice(-1)).toEqual([1]);
  });
});

describe("records", () => {
  const history = [session(3, "leg-press", [100, 8])];
  it("names a heavier set and a stronger set", () => {
    expect(getRecord("leg-press", { weight: 102.5, reps: 5 }, history)).toBe("Heaviest yet: 102.5 kg");
    expect(getRecord("leg-press", { weight: 100, reps: 9 }, history)).toBe("Strongest set yet: 100 kg × 9");
  });
  it("stays quiet for the same set, a blank set and a first session", () => {
    expect(getRecord("leg-press", { weight: 100, reps: 8 }, history)).toBeNull();
    expect(getRecord("leg-press", { weight: 200, reps: 0 }, history)).toBeNull();
    expect(getRecord("leg-curl", { weight: 40, reps: 8 }, history)).toBeNull();
  });
});
