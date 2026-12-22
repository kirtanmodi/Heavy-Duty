import type { Exercise, Program } from '../types'

/** Four walks add about 50 min a week, which with two cardio days gets close to 150 min. */
const POST_LIFT_WALK_TIP = 'After your last set, walk 10-15 min at an easy pace. It cools you down and adds to your weekly cardio.'

export const programs: Program[] = [
  {
    id: 'heavy-duty-complete',
    name: 'Heavy Duty Complete',
    shortName: 'Program A',
    description: 'Hard, short lifting on four days, with cardio and rest placed around what you did.',
    recommended: true,
    // 7-day cycle. Every lift group is hit once a cycle, 7 days apart. The
    // exceptions are abs (Push, Legs) and side delts (Push, Arms), each hit
    // twice, 3-4 days apart. Arms have their own day, 3+ days from Push and
    // Pull, so pressing and pulling never eat into arm recovery or the reverse.
    // Cardio sits on the two days that do not stress the legs before Legs.
    days: [
      {
        id: 'hd-monday',
        name: 'Chest, Shoulders, Abs',
        type: 'lift',
        dayOfWeek: 0,
        focus: 'Push',
        tips: POST_LIFT_WALK_TIP,
        // Front delts are trained by the incline press; side and rear delts get
        // direct work so all three heads are covered.
        exercises: [
          'dumbbell-flyes',
          'incline-bench-press',
          'side-lateral-raise',
          'rear-delt-fly',
          'hanging-leg-raise',
        ],
      },
      {
        id: 'hd-wednesday',
        name: 'Back, Traps',
        type: 'lift',
        dayOfWeek: 0,
        focus: 'Pull',
        tips: POST_LIFT_WALK_TIP,
        exercises: [
          'dumbbell-pullover',
          'lat-pulldown',
          'barbell-row',
          'barbell-shrugs',
        ],
      },
      {
        id: 'hd-zone2',
        name: 'Zone 2 cardio',
        type: 'cardio',
        dayOfWeek: 0,
        focus: 'Zone 2 cardio',
        exercises: [],
        description: 'Steady cardio at a pace where you can still talk, about 120-140 BPM. It trains your heart and helps you recover.',
        duration: '30-45 min',
        tips: 'Legs is tomorrow, so keep it easy on your legs. A bike, an incline walk or the elliptical work well.',
      },
      {
        id: 'hd-friday',
        name: 'Legs, Abs',
        type: 'lift',
        dayOfWeek: 0,
        focus: 'Legs & Abs',
        tips: POST_LIFT_WALK_TIP,
        exercises: [
          'leg-extension',
          'leg-press',
          'leg-curl',
          'calf-raise',
          'cable-crunch',
        ],
      },
      {
        id: 'hd-arms',
        name: 'Biceps, Triceps, Side Delts',
        type: 'lift',
        dayOfWeek: 0,
        focus: 'Arms',
        tips: POST_LIFT_WALK_TIP,
        // Skull crushers go before pushdowns: the heavy lift is done while the
        // elbows are fresh. Side delts get their second hit of the cycle here,
        // 4 days after Push and 3 days before the next one.
        exercises: [
          'barbell-curl',
          'hammer-curl',
          'skull-crushers',
          'tricep-pushdown',
          'cable-lateral-raise',
        ],
      },
      {
        id: 'hd-intervals',
        name: 'Interval cardio',
        type: 'cardio',
        dayOfWeek: 0,
        focus: 'Interval cardio',
        exercises: [],
        description: 'Short, hard cardio for VO2 max. Go hard for 30s, then easy for 90s.',
        duration: '20-30 min',
        tips: 'Warm up for 5 min, then do 8-10 rounds. A bike, rower or air bike is easiest on your joints.',
      },
      {
        id: 'hd-rest',
        name: 'Rest',
        type: 'rest',
        dayOfWeek: 0,
        focus: 'Full rest',
        exercises: [],
        description: 'Your one full rest day. Muscles grow during rest, not in the gym.',
        tips: 'Sleep 7-8 hours and eat plenty of protein. A gentle walk is fine.',
      },
    ],
  },
]

// Most exercises a lift day starts with. Users can still add exercises
// mid-session; extras just aren't carried into the next session's defaults.
export const MAX_DEFAULT_EXERCISES = 6

/**
 * Picks the exercise IDs a new session starts with. Each program exercise is a
 * slot for one muscle. A slot keeps the most recent pick: the same exercise, or
 * a swap with the same primary muscle (preferring the same compound/isolation
 * type), so swaps and order carry over. Older sessions are only asked about
 * slots the newer ones left empty, so an exercise the coach left out for one
 * day comes back as the user's own swap and not as the program default. Picks
 * that fill no slot (mid-session extras, retired exercises) are not carried over.
 */
export function getDefaultExerciseIds(
  programExerciseIds: string[],
  sessions: string[][],
  resolveExercise: (id: string) => Exercise | undefined,
): string[] {
  const slots = programExerciseIds.slice(0, MAX_DEFAULT_EXERCISES)
  const filled: (string | undefined)[] = slots.map(() => undefined)
  const used = new Set<string>()
  const fill = (slot: number, id: string) => {
    filled[slot] = id
    used.add(id)
  }

  for (const session of sessions) {
    slots.forEach((id, slot) => {
      if (!filled[slot] && !used.has(id) && session.includes(id) && resolveExercise(id)) fill(slot, id)
    })
    slots.forEach((id, slot) => {
      const target = resolveExercise(id)
      if (filled[slot] || !target) return
      const swaps = session.filter((candidate) => (
        !used.has(candidate) && resolveExercise(candidate)?.primaryMuscles[0] === target.primaryMuscles[0]
      ))
      const swap = swaps.find((candidate) => resolveExercise(candidate)?.type === target.type) ?? swaps[0]
      if (swap) fill(slot, swap)
    })
  }

  // Picks from the last session keep its order. Everything else goes right
  // after whatever fills the slot before it.
  const ordered = [...new Set(sessions[0] ?? [])].filter((id) => used.has(id))
  slots.forEach((id, slot) => {
    const pick = filled[slot] ?? (resolveExercise(id) ? id : undefined)
    if (!pick || ordered.includes(pick)) return
    let insertAt = 0
    for (let prev = slot - 1; prev >= 0; prev--) {
      const prevId = filled[prev]
      if (prevId && ordered.includes(prevId)) {
        insertAt = ordered.indexOf(prevId) + 1
        break
      }
    }
    ordered.splice(insertAt, 0, pick)
    filled[slot] = pick
  })
  return ordered
}

/** A logged session's title. Older history entries carry a "Day N — " prefix, which is dropped. */
export function getSessionTitle(dayName: string): string {
  return dayName.replace(/^Day\s+\d+\s*[—–-]\s*/, '') || dayName
}

export interface CardioActivity {
  name: string
  note: string
}

export const cardioActivities: Record<string, CardioActivity[]> = {
  'hd-zone2': [
    { name: 'Incline treadmill walk', note: '10-15% incline, 4-5.5 km/h' },
    { name: 'Stationary bike', note: '70-90 RPM, moderate resistance' },
    { name: 'Rowing machine (steady)', note: '2:00-2:30 per 500m' },
    { name: 'Elliptical', note: 'Incline 6-8, resistance 5-7' },
    { name: 'Brisk walk or light jog', note: '5.5-7 km/h outdoors' },
    { name: 'Stair climber (slow)', note: '50-65 steps per minute' },
    { name: 'Swimming (easy laps)', note: 'Continuous freestyle, low effort' },
    { name: 'Outdoor cycling (flat)', note: '19-24 km/h, steady pace' },
  ],
  'hd-intervals': [
    { name: 'Air bike sprints', note: 'Arms and legs, max effort' },
    { name: 'Rowing machine intervals', note: '30s at 1:30-1:45 per 500m' },
    { name: 'SkiErg sprints', note: 'Upper back, lats, core' },
    { name: 'Stationary bike sprints', note: '110+ RPM, high resistance' },
    { name: 'Treadmill sprints', note: '13-19 km/h for 30s, then walk at 5 km/h' },
    { name: 'Battle rope slams', note: 'Alternating waves or double slams' },
    { name: 'Jump rope sprints', note: 'Max-speed singles or double-unders' },
    { name: 'Burpee intervals', note: '6-10 per 30s round, no equipment' },
    { name: 'Kettlebell swings', note: 'Heavy two-hand, hip hinge' },
  ],
  // Gentle movement for days off. Shown on rest days.
  recovery: [
    { name: 'Foam rolling (full body)', note: '30-60s per muscle group' },
    { name: 'Slow walking', note: '3-5 km/h on flat ground, 15-20 min' },
    { name: 'Hip 90/90 stretching', note: '60-90s per side, inner and outer rotation' },
    { name: 'Cat-cow and upper back rotations', note: '10 of each, plus 10 thread-the-needle per side' },
    { name: 'Dead hang', note: '3-4 sets of 20-30s to take load off the spine' },
    { name: 'Light yoga (sun salutations)', note: '5-8 rounds at breath pace' },
    { name: 'Couch stretch', note: 'Kneel against a wall, 2-3 min per side' },
    { name: 'Easy stationary bike', note: '15-20 min, low resistance, heart rate under 100' },
    { name: 'Banded pull-aparts', note: '3 sets of 20 with a light band, for shoulder blade health' },
    { name: 'Deep squat hold', note: '60-90s, for ankle and hip mobility' },
  ],
}
