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
| Effort | Stop with about 1 rep left, last set to the last clean rep |
| Rest days | At least one full rest day in 7 |
| Cardio | 150 minutes a week, walks after lifting included |

Set counts and effort follow recent reviews. Recovery times (1-4 days) are a rule of thumb, not a measurement.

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
