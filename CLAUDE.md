# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server on port 5174
npm run build        # TypeScript check + Vite build (tsc -b && vite build)
npm run lint         # ESLint (flat config, TS/TSX only)
npm test             # Vitest, runs tests/**/*.test.ts once
npm run preview      # Preview production build
netlify deploy --prod  # Deploy to Netlify (pushes to main also deploy)
```

## Tech Stack

- React 19 + TypeScript (strict mode, `noUnusedLocals`/`noUnusedParameters`, `erasableSyntaxOnly`)
- Vite 7 with Tailwind CSS v4 (`@tailwindcss/vite`, tokens and component classes in `src/index.css`)
- Zustand 5, persisted to localStorage
- React Router DOM v7 (BrowserRouter)
- Vitest 3 for the pure logic and the stores
- PWA via `vite-plugin-pwa` (auto-update, manifest in `vite.config.ts`), hosted on Netlify (SPA redirect in `netlify.toml`)
- No chart or animation library. Charts are small SVG components, motion is CSS.

## Rules that must not break

- **User data comes first.** All data lives in localStorage under `hd_workouts`, `hd_exercises` and `hd_settings`. Never rename a key, and never change the meaning of a saved field. New fields must be optional. `tests/data.test.ts` holds the shapes written by earlier versions: they must keep loading and saving unchanged.
- **Program day IDs stay** (`hd-monday`, `hd-wednesday`, `hd-friday`, `hd-arms`, `hd-zone2`, `hd-intervals`, `hd-rest`). History points at them. `manual-cardio`, `manual-recovery`, `manual-rest`, `open` and IDs from older cycles also exist in history.
- **One session per day.** `finishWorkout`, `logCardioSession`, `updateWorkoutDate` and `addHistoryEntry` return `false` when the date is taken. Callers must check.
- **History is sorted newest first** after every mutation (`sortHistory`).
- **The plan is never stored.** It is worked out from history each time, so it cannot go out of date.

## Architecture

```
src/
├── main.tsx, App.tsx       # Routes, error boundary, theme, stale-session check, storage persistence request
├── index.css               # Design system: tokens (light + dark) and component classes
├── types/index.ts
├── store/
│   ├── workoutStore.ts     # History, active workout, last completed (hd_workouts). Caches the history JSON so taps stay fast
│   ├── exerciseStore.ts    # Custom exercises, renames, removed IDs, weight mode, equipment overrides (hd_exercises)
│   └── settingsStore.ts    # Timer, gym equipment, and coach settings: goal, liftDaysPerWeek, theme, bodyWeight, keepAwake, lastBackupAt (hd_settings)
├── data/                   # exercises.ts (catalog, effective lookups, auto replacement, rest seconds), programs.ts (days, cardio lists, default exercises)
├── lib/
│   ├── coach.ts            # THE ENGINE. History in, plan out. Pure functions, no store access
│   ├── session.ts          # Turns a plan into sets with weights, and starts it. Set formatting
│   ├── overload.ts         # Weight and rep suggestions, warm-up rule, next-set advice, effort cues
│   ├── charts.ts           # Trends, 1RM estimate (Epley), strength line, weekly sets
│   ├── records.ts          # Is this set a new best?
│   ├── describe.ts, labels.ts, stats.ts   # Plain-word texts and small sums
│   ├── curatedWorkout.ts   # Gym equipment options, workout templates, isExerciseAvailable
│   ├── dates.ts            # YYYY-MM-DD date keys and formatting. Do not duplicate date logic
│   ├── export.ts           # Backup v2 (all stores), CSV, import with field checks, v1 migration
│   ├── install.ts          # PWA install prompt
│   └── routePrefetch.ts    # Lazy pages + prefetchRoute()
├── hooks/                  # useCoach (shared, cached coach), useTimer (deadline based), useElapsedTimer
├── components/             # ui.tsx (Icon, Page, SubHeader, Sheet, Segments, SwitchRow, Toast), BodyMap + bodyPaths, Stepper, Charts, ExercisePicker, NewExercise, layout/BottomNav
└── pages/                  # Today, Plan, Workout, WorkoutSummary, Progress, History, HistoryEdit, Setup, Exercises, MyGym
tests/                      # coach, overload, data (old formats), progress
```

### Routes

| Path | Page | Notes |
|------|------|-------|
| `/` | Today | Body scan, today's session, "do something else", the next days, resume and done states |
| `/plan` | Plan | The next 7 days with the reason for each |
| `/workout/:dayId` | Workout | The logger. `open` is a free session. Cardio and rest IDs redirect to Today with that day open |
| `/workout-summary` | WorkoutSummary | After finishing: records, walk, what is next |
| `/progress` | Progress | Strength line, records, exercises, weekly sets. `?exercise=<id>` opens one exercise |
| `/history` | History | Calendar, search, filters, view, move, delete, log a past day |
| `/history/:workoutId/edit` | HistoryEdit | `new` creates a past workout |
| `/setup` | Setup | Goal, lift days, body weight, theme, timer, backup |
| `/exercises`, `/my-gym` | Exercises, MyGym | Manage exercises and equipment |

### The coach (`lib/coach.ts`)

`createCoach(input)` returns `week()`, `weekWith(choice)`, `rank()`, `build(dayId, mode, wanted)`, `buildFor(muscles)`, `suggest(ids)`, `muscles`, `easySignal()` and `cardioMinutes`. Use it through `useCoach()`.

- **Volume** is counted in fractional sets: a hard set is 1 for each primary muscle and 0.5 for each secondary muscle. Warm-ups do not count.
- **Targets** come from `coachMuscles` times the goal factor (`steady` 0.6, `growth` 1, `high` 1.4). A target never sits more than 2 sets above the four-week average (minimum 4), so volume climbs slowly.
- **Recovery** is a rule of thumb: 1-4 days, longer after more sets and for large muscles. `heat` goes from 1 (just trained) to 0. States: `hot`, `warm`, `ready`, `cold` (8+ days), `new`.
- **Which lift is next**: days are ranked by how long their main muscles have waited, how far they are from the weekly target and how recovered they are. The usual order settles ties. The same day waits at least about five days.
- **Rest and cardio**: at least one full rest day in 7, a lighter day after 2 lift days in a row or once `liftDaysPerWeek` is reached. Intervals stay away from leg day.
- **A session** starts from the program day with your swaps carried over (`getDefaultExerciseIds`). Exercises for a hot muscle are left out (with the reason, and "Add back"), sets are added where the week is short (within per-exercise and session caps), and one or two overdue small muscles are added, unless a day that is due soon trains them.
- **Modes**: `full`, `short` (3-4 exercises), `easy` (2 sets each, about 10% lighter). `easySignal` suggests easy after 10+ days off or when at least half of the recent lifts went down.
- Every change the coach makes carries a plain-word reason. Keep it that way.

### Progressive overload (`lib/overload.ts`)

- Decisions use the first working set only. Reach the top of the range: add weight. Miss the bottom by 1 rep: hold once, then drop. Miss by 2+: drop. Beat the top by 2+: larger jump, capped at 10%.
- A layoff of 21+ days takes off 10%, 42+ days 20%.
- `getNextSetAdvice` adapts the next set inside the workout when reps land far outside the range.
- `needsWarmUpSet` skips the warm-up when an earlier exercise already worked the main muscle.
- Effort: stop with about 1 rep left, last set to the last clean rep, barbell compounds stop 1-2 reps early. `toFailure` in the data means "working set".

### The logger (`pages/Workout.tsx`)

One exercise at a time. The rail at the top shows every set and opens the full list. The dock at the bottom holds weight, reps and one button: log, then next. Only sets with `completed` are saved on finish. The rest timer stores a deadline, so it stays right after the phone locks. Messages sit above the dock so they never cover controls. `expireStaleWorkout()` closes a session once its day has passed and saves what was logged.

### Data and evidence

The volume counts, targets and effort cues follow 2024-2026 reviews (Pelland et al. on weekly sets, the ACSM 2026 position stand, Refalo et al. on failure, Singer et al. on rest). Recovery days are not from a study. Do not present them as measured.

## Design System

"Heat": the body scan is the one coloured thing. Everything else is ink on a quiet surface. Defined in `src/index.css`:

- **Colour means state only**: `hot` (just trained, destructive), `warm` (recovering), `good` (done, up), `cold`. Text on the page background uses the `*-ink` versions. No decorative colour, gradients, glows or icon tiles.
- **Tokens**: `bg`, `panel`, `raised`, `ink`, `ink-2`, `ink-3`, `on-ink`, `line`, `fill`, `fill-2`. Light on `:root`, dark on `:root[data-theme="dark"]`. An inline script in `index.html` sets the theme before the first paint. Check both themes for every change.
- **Type**: Saira variable (self-hosted subset in `src/assets`), wide for titles and numbers. `title`, `h2`, `meta`, `num`, `tnum`. Sentence case.
- **Layout**: `page`, `section`, `rows`/`row` (hairline lists, not boxes), `panel` only when something must stand out, `sheet` (native `<dialog>`), `dock`, `tabs`. Max width 460px, safe areas respected.
- **Controls**: one solid `btn` per screen, `btn quiet` for the rest, `link`, `icon-btn`, `segments`, `chip`, `switch`, `stepper`. Touch targets of 44px (40px minimum where space is tight).
- **Copy**: plain words, short sentences, active voice. No em or en dashes, exclamation marks or contractions. Ranges use a hyphen ("8-12 reps"), speeds use km/h. Say why, not only what.
- **Motion** is short CSS, off with `prefers-reduced-motion`.
- **Accessibility**: WCAG AA contrast in both themes, colour never alone, all controls labelled.

## Before you finish a change

Run `npm run build`, `npm run lint` and `npm test`. Look at the screen at 320px and 390px wide, in light and dark.
