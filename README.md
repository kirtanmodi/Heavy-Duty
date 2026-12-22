# Heavy Duty

A workout tracker that plans around what you really did. It runs in the browser, works offline, and keeps all data on your device.

**Live:** [heavygym.netlify.app](https://heavygym.netlify.app)

## What it does

- **Body scan.** Today opens with your muscles: just trained, recovering or ready. Tap muscles to build a session for them.
- **A plan that adapts.** Do a different workout, skip a day or add cardio, and the next 7 days are worked out again. Each day says why it is there.
- **Full, short or easy.** One tap changes today's session to fit your time and energy.
- **Enough work to grow.** Hard sets are counted per muscle each week. The plan adds sets where you are short, at most two above your recent average.
- **A focused logger.** One exercise at a time, large buttons, weights filled in from last time. If a set was far too heavy or too light, the next one changes.
- **Rest timer** that stays right when the phone locks, with an optional sound.
- **Progress.** One strength line, records, a chart for each exercise, and weekly sets per muscle.
- **History.** Calendar, search, edit, move, delete, and logging of past days.
- **Your gym.** Say what equipment you have. Swaps and new exercises follow it.
- **Backup and restore** of everything, plus a spreadsheet export.
- **Light and dark**, installable, offline.

## Training rules behind the plan

| Rule | Value |
|------|-------|
| Weekly hard sets per muscle | 4-5 (steady), 6-8 (growth), 9-11 (high) |
| How sets count | 1 for the target muscle, 0.5 for a helping muscle |
| Effort | Generally leave about 1 clean rep, 1-2 on barbell compounds |
| Rest days | At least one full rest day in 7 |
| Cardio | 150 logged minutes per week, including walks after lifting |

Set counts and effort follow recent reviews. Recovery times (1-4 days) are a rule of thumb, not a measurement.

## How the plan adapts

Preview a different split, tap muscles, swap an exercise, or choose a time limit on Today. Plan shows the effect on the next seven days. A preview stays in memory until you reset it, reload, or start training. Starting a workout saves it on this device. Finishing it rebuilds the plan from the sets you saved.

- **Time limits** include estimated rest, warm-ups and transitions. The shorter list favors compound movements, recovered muscles and weekly gaps. The clock is a guide. Take the rest you need.
- **Open workouts** contribute to muscle volume and recovery. For scheduling, a focused workout can stand in for a split when its main muscles each get at least two direct sets, with at least four direct sets and 60% of all working sets across those muscles. A split with none of its usual main work no longer delays that split just because of its name. This heuristic never changes your history.
- **Repeat with new targets** in History uses the movements you actually logged. It skips removed and skipped exercises, respects volume limits, and calculates weight and reps from recent performance. You can also repeat your last workout from Switch.
- **Easy sessions** reduce the suggested load and target the lower end of the rep range. Leave several good reps in reserve. The logger can suggest a decrease but will not push for a heavier next set in this mode.

## Research and limits

These are general training guides for healthy adults. Estimates of recovery, exact rep targets, session length, split matching and the weekly ramp are app heuristics. They cannot measure soreness, recovery or muscle growth. Adjust the plan to how you feel.

- [ACSM position stand, Currier et al.](https://pubmed.ncbi.nlm.nih.gov/41843416/) (March 5, 2026). Progressive resistance training helps strength and muscle size. Higher volumes, including 10 or more sets per muscle per week, can improve hypertrophy. The app starts lower and lets experienced lifters select higher targets.
- [Pelland et al.](https://pubmed.ncbi.nlm.nih.gov/41343037/) (December 4, 2025). Including partial credit for assisting muscles fit the evidence well. Additional sets have diminishing returns, and individual tolerances vary.
- [Robinson et al.](https://pubmed.ncbi.nlm.nih.gov/38970765/) (July 6, 2024) and [Refalo et al.](https://pubmed.ncbi.nlm.nih.gov/36334240/) (November 5, 2022). Training closer to failure may help muscle growth. The optimal distance is uncertain, and consistently reaching failure has no clear advantage. Keep reps controlled and stop before form breaks down.
- [Singer et al.](https://pubmed.ncbi.nlm.nih.gov/39205815/) (August 14, 2024). Longer rests may confer a small benefit, with considerable uncertainty. Extend the timer if your next set would suffer.
- [CDC adult activity guidelines](https://www.cdc.gov/physical-activity-basics/guidelines/adults.html) (December 20, 2023). Aim for at least two strength days and 150 moderate or 75 vigorous aerobic minutes weekly, or a combination. Heavy Duty totals logged time including walks. Intensity is unknown, so the counter alone cannot confirm that you met the guideline.
- [Morton et al.](https://pubmed.ncbi.nlm.nih.gov/28698222/) (July 11, 2017). The optional protein estimate uses the pooled average of about 1.6 g/kg/day for healthy adults training with resistance. Individual needs can differ.

## Development

```bash
npm install
npm run dev       # http://localhost:5174
npm run build     # tsc + vite build
npm run lint      # eslint
npm test          # vitest
```

React 19, TypeScript, Vite 7, Tailwind CSS v4, Zustand, React Router 7, vite-plugin-pwa. Deployed to Netlify. See `CLAUDE.md` for the architecture and the rules that protect saved data.

## Data

Everything is in localStorage. Earlier versions used the same keys and the same shapes, so old data keeps working.

| Key | Holds |
|-----|-------|
| `hd_workouts` | History, the open workout, the last finished workout |
| `hd_exercises` | Custom exercises, renames, removed exercises, equipment and weight choices |
| `hd_settings` | Goal, lift days, theme, timer, gym equipment |
