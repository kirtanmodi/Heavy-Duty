import { describe, expect, it } from "vitest";
import { exerciseMap } from "../src/data/exercises";
import { createMentzerSets, getNextSetAdvice, getOverloadSuggestion } from "../src/lib/overload";

const press = exerciseMap.get("incline-bench-press")!; // 6-8 reps, 2.5 kg steps
const set = (weight: number, reps: number) => ({ weight, reps, toFailure: true, tempo: "" });

describe("next set advice", () => {
  it("keeps the weight and expects one rep less inside the range", () => {
    expect(getNextSetAdvice(press, set(60, 8))).toEqual({ weight: 60, reps: 7 });
    expect(getNextSetAdvice(press, set(60, 6))).toEqual({ weight: 60, reps: 6 });
  });
  it("lowers the weight after a big miss", () => {
    const next = getNextSetAdvice(press, set(60, 3));
    expect(next.weight).toBe(52.5);
    expect(next.note).toContain("3 reps");
  });
  it("raises a weight that was too light, by 10% at most", () => {
    const next = getNextSetAdvice(press, set(60, 12));
    expect(next.weight).toBeGreaterThan(60);
    expect(next.weight).toBeLessThanOrEqual(66);
  });
  it("never goes below zero or invents weight for bodyweight work", () => {
    expect(getNextSetAdvice(press, set(2.5, 1)).weight).toBe(2.5);
    expect(getNextSetAdvice(exerciseMap.get("hanging-leg-raise")!, set(0, 12))).toEqual({ weight: 0, reps: 11 });
  });
});

describe("progression", () => {
  it("adds one step at the top of the range", () => {
    expect(getOverloadSuggestion(press, [set(60, 8)]).suggestedWeight).toBe(62.5);
  });
  it("holds once, then drops after a second miss", () => {
    expect(getOverloadSuggestion(press, [set(60, 5)]).suggestedWeight).toBe(60);
    expect(getOverloadSuggestion(press, [set(60, 5)], [[set(60, 5)]]).suggestedWeight).toBe(57.5);
  });
  it("starts lighter after a long break", () => {
    expect(getOverloadSuggestion(press, [set(60, 7)], [], 30).suggestedWeight).toBeLessThan(60);
  });
  it("builds the number of sets the coach asks for", () => {
    const sets = createMentzerSets({ message: "", suggestedWeight: 60, suggestedReps: 6, type: "maintain" }, press, { workingSets: 3 });
    expect(sets.map((s) => s.toFailure)).toEqual([false, true, true, true]);
  });
});

it("keeps a manually chosen easy load without pushing for an increase", () => {
  expect(getNextSetAdvice(press, set(60, 12), true)).toEqual({ weight: 60, reps: 6 });
  expect(getNextSetAdvice(press, set(60, 3), true).weight).toBeLessThan(60);
});
