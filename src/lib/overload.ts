import type { Exercise, SetEntry, OverloadSuggestion } from '../types'

interface WorkingSets {
  /** Working sets that were actually performed (reps logged) */
  sets: SetEntry[]
  /** A working set was planned but left blank (reps 0) */
  unlogged: boolean
  /** Planned working weight, used when the working set was left blank */
  plannedWeight: number
}

/**
 * Extract working sets (to-failure) from a session. Blank sets (0 reps) are
 * ignored so an unlogged working set never reads as a failed one. Legacy
 * sessions without a to-failure flag fall back to the last performed set.
 */
function getWorkingSets(sets: SetEntry[]): WorkingSets {
  const planned = sets.filter(s => s.toFailure)
  if (planned.length > 0) {
    const performed = planned.filter(s => s.reps > 0)
    return { sets: performed, unlogged: performed.length === 0, plannedWeight: planned[0].weight }
  }
  const performed = sets.filter(s => s.reps > 0)
  const last = performed[performed.length - 1]
  return { sets: last ? [last] : [], unlogged: !last, plannedWeight: last?.weight ?? 0 }
}

function roundWeight(weight: number): number {
  return Number(weight.toFixed(2))
}

/** Max relative jump in one step (NSCA guidance: 2.5–10% load increases) */
const MAX_JUMP_RATIO = 0.1

/**
 * Next working weight after hitting the top of the rep range. Barely over the
 * top → one increment (classic double progression). Clearly over (2+ reps,
 * the NSCA "2-for-2" signal) → Epley-estimate the load for targetReps, rounded
 * down to the increment, capped at +10%.
 */
function getIncreasedWeight(weight: number, reps: number, repMax: number, targetReps: number, increment: number): number {
  if (reps - repMax < 2 || weight <= 0) return roundWeight(weight + increment)
  const estimated1RM = weight * (1 + reps / 30)
  const target = Math.min(estimated1RM / (1 + targetReps / 30), weight * (1 + MAX_JUMP_RATIO))
  const steps = Math.max(1, Math.floor((target - weight) / increment + 1e-9))
  return roundWeight(weight + steps * increment)
}

/** Working sets per exercise when the coach has not asked for more */
export const WORKING_SETS_PER_EXERCISE = 2

/** Seconds down, pause, up. Speed barely changes growth, so this is a guide for control. */
export const DEFAULT_TEMPO = "3-0-1"

/** Warm-up load as a fraction of working weight (Mentzer: last warm-up ~75%) */
const WARMUP_LOAD_RATIO = 0.7

/**
 * A warm-up set is only needed when none of this exercise's primary muscles
 * were already the primary target of an earlier exercise this session. This
 * keeps Mentzer's pre-exhaust pairs back-to-back (e.g. leg extension → leg
 * press, flyes → incline press, pullover → pulldown).
 */
export function needsWarmUpSet(exercise: Exercise, earlierExercises: Exercise[]): boolean {
  return !earlierExercises.some((earlier) =>
    earlier.primaryMuscles.some((muscle) => exercise.primaryMuscles.includes(muscle)),
  )
}

/**
 * Create sets: an optional warm-up (~70% of working weight for about half the
 * target reps — specific but far from failure) followed by
 * WORKING_SETS_PER_EXERCISE working sets to failure at the same weight.
 */
export function createMentzerSets(
  suggestion: OverloadSuggestion,
  exercise: Exercise,
  options: { warmUp?: boolean; workingSets?: number } = {},
): SetEntry[] {
  const workingWeight = suggestion.suggestedWeight ?? 0
  const workingSets: SetEntry[] = Array.from({ length: options.workingSets ?? WORKING_SETS_PER_EXERCISE }, () => (
    { weight: workingWeight, reps: suggestion.suggestedReps, toFailure: true, tempo: DEFAULT_TEMPO }
  ))
  if (options.warmUp === false) return workingSets

  const isBodyweightOnly = exercise.equipment === 'bodyweight+' && workingWeight === 0
  const warmupWeight = isBodyweightOnly || workingWeight === 0
    ? 0
    : Math.round((workingWeight * WARMUP_LOAD_RATIO) / exercise.weightIncrement) * exercise.weightIncrement
  const warmupReps = Math.max(3, Math.ceil(suggestion.suggestedReps / 2))

  return [
    { weight: warmupWeight, reps: warmupReps, toFailure: false, tempo: DEFAULT_TEMPO },
    ...workingSets,
  ]
}

/** Effort cue. Growth needs hard sets, but every set to failure is not needed. */
export function getEffortCue(exercise: Exercise, isLastSet: boolean): string {
  if (exercise.type === 'compound' && exercise.equipment === 'barbell') return 'Stop with 1-2 clean reps left'
  return isLastSet ? 'Last set. Stop with 0-2 clean reps left' : 'Stop with about 1 rep left'
}

export interface NextSetAdvice {
  weight: number
  reps: number
  /** Set only when the weight changes, in plain words */
  note?: string
}

/**
 * What the next set should be, from the set just done. It keeps you inside the
 * rep range: far below it the weight drops, far above it the weight goes up,
 * anything else repeats the weight and expects about one rep less.
 */
export function getNextSetAdvice(exercise: Exercise, done: SetEntry, easy = false): NextSetAdvice {
  const [low, high] = exercise.repRange
  const { weight, reps } = done
  const same = { weight, reps: Math.max(low, Math.min(high, reps - 1)) }
  if (weight <= 0 || reps <= 0) return { weight, reps: Math.max(1, Math.min(high, reps - 1)) }

  const step = exercise.weightIncrement
  // Epley estimate, less 3% for the fatigue one hard set leaves behind
  const loadFor = (target: number) => (weight * (1 + reps / 30) * 0.97) / (1 + target / 30)
  if (reps <= low - 2) {
    const next = roundWeight(Math.max(0, Math.min(weight - step, Math.floor(loadFor(low) / step) * step)))
    if (next <= 0) return same
    return { weight: next, reps: low, note: `You got ${reps} reps, so the next set is ${next} kg. That keeps you at ${low}-${high}.` }
  }
  if (easy) return { weight, reps: low }
  if (reps >= high + 2) {
    const next = roundWeight(Math.max(weight + step, Math.min(weight * (1 + MAX_JUMP_RATIO), Math.floor(loadFor(low) / step) * step)))
    return { weight: next, reps: low, note: `You got ${reps} reps, so the next set is ${next} kg. The weight was too light.` }
  }
  return same
}

export function backOffSetsByOneStep(sets: SetEntry[], exercise: Exercise): SetEntry[] {
  return sets.map((set) => ({
    ...set,
    weight: set.weight > 0
      ? Math.max(0, Number((set.weight - exercise.weightIncrement).toFixed(2)))
      : set.weight,
  }))
}

/**
 * Layoff reduction by days since the exercise was last done. Trained lifters
 * keep strength for ~3 weeks off; losses become meaningful from ~4 weeks and
 * noticeable by ~8 weeks. Normal cycle gaps (~8–16 days) never trigger this.
 */
const LAYOFF_TIERS: { minDays: number; reduction: number }[] = [
  { minDays: 42, reduction: 0.2 },
  { minDays: 21, reduction: 0.1 },
]

function applyLayoffReduction(
  suggestion: OverloadSuggestion,
  exercise: Exercise,
  daysSinceLast: number | undefined,
): OverloadSuggestion {
  if (daysSinceLast === undefined || suggestion.type === 'testing') return suggestion
  const tier = LAYOFF_TIERS.find(t => daysSinceLast >= t.minDays)
  const weight = suggestion.suggestedWeight
  if (!tier || !weight || weight <= 0) return suggestion

  const increment = exercise.weightIncrement
  const reduced = Math.floor((weight * (1 - tier.reduction)) / increment + 1e-9) * increment
  const newWeight = Math.max(0, roundWeight(Math.min(reduced, weight - increment)))
  const weeks = Math.floor(daysSinceLast / 7)
  const [repMin] = exercise.repRange
  return {
    message: `It has been ${weeks} weeks since you did this. Start lighter at ${newWeight} kg (${Math.round((1 - newWeight / weight) * 100)}% less) and aim for ${repMin}+ reps with clean form. Progress starts again from here.`,
    suggestedWeight: newWeight,
    suggestedReps: repMin,
    type: 'decrease',
  }
}

/**
 * @param lastSets      most recent session's sets for this exercise
 * @param olderSessions earlier sessions' sets, most recent first (optional —
 *                      enables "missed twice" and stall detection)
 * @param daysSinceLast days since the exercise was last done (optional —
 *                      enables the automatic layoff reduction)
 */
export function getOverloadSuggestion(
  exercise: Exercise,
  lastSets: SetEntry[] | null,
  olderSessions: SetEntry[][] = [],
  daysSinceLast?: number,
): OverloadSuggestion {
  return applyLayoffReduction(getBaseSuggestion(exercise, lastSets, olderSessions), exercise, daysSinceLast)
}

function getBaseSuggestion(
  exercise: Exercise,
  lastSets: SetEntry[] | null,
  olderSessions: SetEntry[][],
): OverloadSuggestion {
  const [repMin, repMax] = exercise.repRange
  const isBodyweight = exercise.equipment === 'bodyweight+'

  if (!lastSets || lastSets.length === 0) {
    return {
      message: isBodyweight
        ? `First time. Aim for ${repMin}-${repMax} reps with controlled form.`
        : `First time. Pick a weight you can lift for ${repMin}-${repMax} reps with good form.`,
      suggestedWeight: null,
      suggestedReps: repMin,
      type: 'testing',
    }
  }

  // Focus on working sets (to-failure) for progression decisions
  const working = getWorkingSets(lastSets)

  if (working.unlogged) {
    const weight = working.plannedWeight
    if (weight <= 0 && !isBodyweight) {
      return {
        message: `Your working set was not logged last time. Pick a weight you can lift for ${repMin}-${repMax} reps.`,
        suggestedWeight: null,
        suggestedReps: repMin,
        type: 'testing',
      }
    }
    return {
      message: `Your working set was not logged last time. Repeat ${weight > 0 ? `${weight} kg` : 'bodyweight'} and aim for ${repMin}-${repMax} reps.`,
      suggestedWeight: weight,
      suggestedReps: repMin,
      type: 'maintain',
    }
  }

  // Progression keys off the first working set. Later sets to failure are
  // expected to lose 1–3 reps to fatigue and shouldn't trigger weight drops.
  const workingSets = working.sets.slice(0, 1)
  const lastWeight = workingSets[0].weight
  const allHitTop = workingSets.every(s => s.reps >= repMax)
  const anyBelowBottom = workingSets.some(s => s.reps < repMin)
  const lastMaxReps = Math.max(...workingSets.map(s => s.reps))
  const lastMinReps = Math.min(...workingSets.map(s => s.reps))
  const lastLine = `Last time your first working set was ${lastMaxReps} reps${lastWeight > 0 ? ` at ${lastWeight} kg` : ''}.`

  const isBodyweightOnly = isBodyweight && lastWeight === 0

  // Earlier sessions at the same working weight (most recent first, contiguous)
  const sameWeightHistory: SetEntry[][] = []
  for (const session of olderSessions) {
    const older = getWorkingSets(session)
    if (older.sets.length === 0 || older.sets[0].weight !== lastWeight) break
    sameWeightHistory.push(older.sets.slice(0, 1))
  }

  if (allHitTop) {
    if (isBodyweightOnly) {
      return {
        message: `${lastLine} That is the top of your range. Add weight today, or stay at bodyweight for endurance.`,
        suggestedWeight: 0,
        suggestedReps: repMax,
        type: 'increase',
      }
    }
    const clearlyOver = lastMinReps - repMax >= 2 && lastWeight > 0
    const targetReps = clearlyOver ? Math.round((repMin + repMax) / 2) : repMin
    const newWeight = getIncreasedWeight(lastWeight, lastMinReps, repMax, targetReps, exercise.weightIncrement)
    const added = roundWeight(newWeight - lastWeight)
    return {
      message: clearlyOver
        ? `${lastLine} That is ${lastMinReps - repMax} past the top of ${repMin}-${repMax}, so the weight was too light. Add ${added} kg and aim for ${targetReps} reps.`
        : `${lastLine} That reaches the top of ${repMin}-${repMax}, so add ${added} kg and start at ${repMin} reps.`,
      suggestedWeight: newWeight,
      suggestedReps: targetReps,
      type: 'increase',
    }
  }

  if (anyBelowBottom) {
    if (isBodyweightOnly) {
      return {
        message: `${lastLine} That is below ${repMin}. Focus on form and work up to ${repMin} reps.`,
        suggestedWeight: 0,
        suggestedReps: repMin,
        type: 'decrease',
      }
    }
    // One short session is usually day-to-day variability (sleep, food, stress),
    // not lost strength. Drop only when clearly too heavy or missed twice running.
    const shortBy = repMin - lastMinReps
    const missedBefore = sameWeightHistory.length > 0 && sameWeightHistory[0].some(s => s.reps < repMin)
    if (shortBy < 2 && !missedBefore) {
      return {
        message: `${lastLine} That is ${shortBy} short of ${repMin}, which can be an off day. Repeat ${lastWeight} kg and aim for ${repMin}. If you miss again, the weight drops.`,
        suggestedWeight: lastWeight,
        suggestedReps: repMin,
        type: 'maintain',
      }
    }
    const dropWeight = Math.max(0, roundWeight(lastWeight - exercise.weightIncrement))
    const reason = missedBefore
      ? `That is below ${repMin} for the second session in a row`
      : `That is well below ${repMin}-${repMax}`
    return {
      message: `${lastLine} ${reason}, so drop to ${dropWeight} kg and rebuild with good form.`,
      suggestedWeight: dropWeight,
      suggestedReps: repMin,
      type: 'decrease',
    }
  }

  const targetReps = Math.min(lastMaxReps + 1, repMax)

  // Stall: same weight for 3 sessions with no rep gain. The coach already adds
  // sets for muscles under their weekly target, so the note covers the rest.
  const stalled = sameWeightHistory.length >= 2
    && sameWeightHistory.slice(0, 2).every(sets => Math.max(...sets.map(s => s.reps)) >= lastMaxReps)
  const stallNote = stalled
    ? ' No rep gain in 3 sessions. Check your sleep and food, or swap this exercise.'
    : ''

  if (isBodyweightOnly) {
    return {
      message: `${lastLine} Aim for ${targetReps}, one more than last time.${stallNote}`,
      suggestedWeight: 0,
      suggestedReps: targetReps,
      type: 'maintain',
    }
  }

  return {
    message: `${lastLine} Keep ${lastWeight} kg and aim for ${targetReps} reps, one more than last time.${stallNote}`,
    suggestedWeight: lastWeight,
    suggestedReps: targetReps,
    type: 'maintain',
  }
}
