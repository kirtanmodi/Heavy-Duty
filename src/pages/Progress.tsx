import { useMemo, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Chart, Sparkline } from "../components/Charts";
import { Icon, Page, Segments } from "../components/ui";
import { exerciseGroups } from "../data/exercises";
import { useCoach, useTodayKey } from "../hooks/useCoach";
import { getChange, getStrengthIndex, getTrends, getWeeklySets, type ExerciseTrend } from "../lib/charts";
import { coachMuscles, countHardSets, goals } from "../lib/coach";
import { daysSinceIsoDate, formatDayDate, formatRelativeDate, formatRelativeDateShort } from "../lib/dates";
import { formatSet, formatWeight, resolveLogged } from "../lib/session";
import { useSettingsStore } from "../store/settingsStore";
import { useWorkoutStore } from "../store/workoutStore";

const percent = (share: number) => `${share > 0 ? "+" : share < 0 ? "-" : ""}${Math.abs(share * 100).toFixed(Math.abs(share) < 0.1 ? 1 : 0)}%`;
const nameOf = (t: ExerciseTrend) => resolveLogged(t.id)?.name ?? t.name;

export function Progress() {
  const history = useWorkoutStore((s) => s.history);
  const [params] = useSearchParams();
  const trends = useMemo(() => getTrends(history), [history]);
  // The schedule used to live on this page
  if ((useLocation().state as { tab?: string } | null)?.tab === "schedule") return <Navigate to="/plan" replace />;

  const open = trends.find((t) => t.id === params.get("exercise"));
  if (open?.points.length) return <Detail key={open.id} trend={open} />;
  if (!trends.length) {
    return (
      <Page className="dashboard">
        <h1 className="title">Progress</h1>
        <div className="split">
          <div className="stack">
            <WeekStats />
            <section className="empty panel">
              <Icon name="progress" size={40} />
              <h2 className="h2">Start your strength trend</h2>
              <p className="text-ink-2">Log a lift to see your first numbers. Repeat a movement to track your progress.</p>
              <Link to="/" className="btn">
                Go to Today
                <Icon name="arrow" size={18} />
              </Link>
            </section>
          </div>
          <WeeklySets />
        </div>
      </Page>
    );
  }
  return <Overview trends={trends} />;
}

function WeekStats() {
  const history = useWorkoutStore((s) => s.history);
  const coach = useCoach();
  const today = useTodayKey();
  const lifts = history.filter((w) => {
    const age = daysSinceIsoDate(w.date, today);
    return age >= 0 && age < 7 && (w.dayType ?? "lift") === "lift";
  });
  const sets = lifts.reduce((n, w) => n + w.exercises.reduce((total, e) => total + (e.skipped ? 0 : countHardSets(e.sets)), 0), 0);
  return (
    <section className="panel week-stats">
      <span className="eyebrow">Last 7 days</span>
      <dl className="metrics">
        <div>
          <dt>Lift days</dt>
          <dd>{lifts.length}</dd>
        </div>
        <div>
          <dt>Hard sets</dt>
          <dd>{sets}</dd>
        </div>
        <div>
          <dt>Cardio min</dt>
          <dd>{coach.cardioMinutes}</dd>
        </div>
      </dl>
    </section>
  );
}

function Overview({ trends }: { trends: ExerciseTrend[] }) {
  const todayKey = useTodayKey();
  const [group, setGroup] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const index = useMemo(() => getStrengthIndex(trends, todayKey), [trends, todayKey]);
  const records = useMemo(
    () =>
      trends
        .filter((t) => t.points.length > 1)
        .map((t) => ({ t, best: t.points.reduce((top, p) => (p.value > top.value ? p : top)) }))
        .filter(({ t, best }) => best !== t.points[0])
        .sort((a, b) => b.best.date.localeCompare(a.best.date))
        .slice(0, 4),
    [trends],
  );

  const muscles = exerciseGroups.find((g) => g.label === group)?.muscles as readonly string[] | undefined;
  const list = trends.filter((t) => t.points.length && (!muscles || muscles.includes(resolveLogged(t.id)?.primaryMuscles[0] ?? "")));
  const shown = all || group ? list : list.slice(0, 8);
  const change = index ? index[index.length - 1] / 100 - 1 : null;

  return (
    <Page className="dashboard">
      <h1 className="title">Progress</h1>
      <div className="split">
        <div className="stack">
          <WeekStats />
          <section className="section panel">
            <h2 className="h2">Strength trend</h2>
            {index && change !== null ? (
              <div className="flex items-end justify-between gap-4">
                <p>
                  <span className="num text-[clamp(44px,14vw,56px)] leading-none">{percent(change)}</span>
                  <span className="meta mt-2 block max-w-[30ch]">Strength in 12 weeks. This is the average change of all your exercises.</span>
                </p>
                <Sparkline values={index} width={96} height={52} />
              </div>
            ) : (
              <p className="text-ink-2">Repeat a few exercises and your overall strength shows up here.</p>
            )}
          </section>

          {records.length > 0 && (
            <section className="section panel">
              <h2 className="h2 flex gap-2 items-center">
                <Icon name="trophy" /> Latest records
              </h2>
              <div className="rows">
                {records.map(({ t, best }) => (
                  <Link key={t.id} to={`/progress?exercise=${t.id}`} className="row">
                    <span className="grow">
                      {nameOf(t)}
                      <span className="meta block">{formatRelativeDate(best.date)}</span>
                    </span>
                    <span className="tnum font-semibold">{formatSet(best.best)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="section panel">
            <h2 className="h2">Exercises</h2>
            <div className="chips" role="group" aria-label="Muscle group">
              <button className="chip" aria-pressed={!group} onClick={() => setGroup(null)}>
                All
              </button>
              {exerciseGroups.map((g) => (
                <button key={g.label} className="chip" aria-pressed={group === g.label} onClick={() => setGroup(g.label)}>
                  {g.label}
                </button>
              ))}
            </div>
            <div className="rows">
              {shown.map((t) => {
                const change = getChange(t, todayKey);
                const last = t.points[t.points.length - 1];
                return (
                  <Link key={t.id} to={`/progress?exercise=${t.id}`} className="row">
                    <span className="grow">
                      {nameOf(t)}
                      <span className="meta block">
                        {formatSet(last.best)}, {formatRelativeDate(last.date).toLowerCase()}
                      </span>
                    </span>
                    <Sparkline values={t.points.slice(-12).map((p) => p.value)} />
                    <span
                      className={`tnum w-14 text-right font-semibold ${change && change > 0.005 ? "text-good" : change && change < -0.02 ? "text-warm" : "text-ink-3"}`}
                    >
                      {change === null ? "New" : percent(change)}
                    </span>
                  </Link>
                );
              })}
              {!shown.length && <p className="row text-ink-3">Nothing logged for this group yet.</p>}
            </div>
            {shown.length < list.length && (
              <button className="link" onClick={() => setAll(true)}>
                Show all {list.length} exercises
              </button>
            )}
          </section>
        </div>
        <WeeklySets />
      </div>
    </Page>
  );
}

function WeeklySets() {
  const history = useWorkoutStore((s) => s.history);
  const goal = useSettingsStore((s) => s.goal);
  const todayKey = useTodayKey();
  const rows = useMemo(() => getWeeklySets(history, resolveLogged, todayKey), [history, todayKey]);
  return (
    <section className="section panel heatmap">
      <div>
        <h2 className="h2">Hard sets each week</h2>
        <p className="meta mt-1">More contrast means more sets relative to your goal. Muscles that only help count as half a set.</p>
      </div>
      <table className="tnum w-full border-separate border-spacing-[2px] text-center text-[13px]">
        <thead>
          <tr className="text-ink-3">
            <th scope="col">
              <span className="sr-only">Muscle</span>
            </th>
            {Array.from({ length: 8 }, (_, i) => (
              <th key={i} scope="col" className="pb-1 font-normal">
                {i === 7 ? "Now" : `-${7 - i}w`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {coachMuscles.map((m) => {
            const full = Math.round((m.target || 4) * goals[goal].factor);
            return (
              <tr key={m.id}>
                <th scope="row" className="whitespace-nowrap pr-2 text-left font-normal">
                  {m.label}
                </th>
                {rows.get(m.id)!.map((sets, i) => {
                  const step = Math.min(4, Math.floor((sets / full) * 4)); // 5 clear steps, none in the unreadable middle
                  return (
                    <td
                      key={i}
                      className="h-8 w-[10%] rounded-[4px]"
                      style={{
                        background: sets ? `color-mix(in srgb, var(--ink) ${[10, 22, 36, 70, 92][step]}%, var(--bg))` : "var(--fill)",
                        color: step > 2 ? "var(--on-ink)" : "var(--ink)",
                      }}
                    >
                      {sets ? Math.round(sets * 2) / 2 : ""}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Detail({ trend }: { trend: ExerciseTrend }) {
  const [metric, setMetric] = useState<"strength" | "volume">("strength");
  const [all, setAll] = useState(false);
  const { points, unit } = trend;
  const kg = unit === "kg";
  const heaviest = points
    .flatMap((p) => p.sets.map((set) => ({ set, date: p.date })))
    .reduce((top, x) => (x.set.weight > top.set.weight || (x.set.weight === top.set.weight && x.set.reps > top.set.reps) ? x : top));
  const best = points.reduce((top, p) => (p.value > top.value ? p : top));
  const most = points.reduce((top, p) => (p.volume > top.volume ? p : top));
  const chart = points.slice(-30).map((p) => ({
    at: Date.parse(p.date),
    value: metric === "strength" ? p.value : Math.round(p.volume),
    date: formatRelativeDateShort(p.date),
    detail: metric === "strength" ? `Best set ${formatSet(p.best)}` : `${countHardSets(p.sets)} hard sets`,
  }));
  const list = [...points].reverse();
  return (
    <Page className="dashboard detail">
      <header>
        <Link to="/progress" className="link plain -ml-1.5">
          <Icon name="left" size={20} />
          Progress
        </Link>
        <h1 className="title mt-1">{nameOf(trend)}</h1>
      </header>
      <div className="split">
        <section className="section panel">
          <Segments
            label="What to show"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "strength", label: kg ? "Strength" : "Best set" },
              { value: "volume", label: kg ? "Volume" : "Total reps" },
            ]}
          />
          <Chart key={metric} points={chart} kind={metric === "strength" ? "line" : "bars"} label={metric === "strength" ? "Strength" : "Volume"} unit={unit} />
          {metric === "strength" && kg && (
            <p className="meta">Strength is the most you could lift once. It is worked out from your best set, so treat it as a guide.</p>
          )}
        </section>
        <section className="section panel">
          <h2 className="h2">Records</h2>
          <div className="rows">
            {kg && (
              <p className="row">
                <span className="grow">
                  Heaviest set<span className="meta block">{formatRelativeDate(heaviest.date)}</span>
                </span>
                <b className="tnum font-semibold">{formatSet(heaviest.set)}</b>
              </p>
            )}
            <p className="row">
              <span className="grow">
                {kg ? "Strongest set" : "Most reps"}
                <span className="meta block">{formatRelativeDate(best.date)}</span>
              </span>
              <b className="tnum font-semibold">{formatSet(best.best)}</b>
            </p>
            <p className="row">
              <span className="grow">
                {kg ? "Most volume" : "Most reps in a session"}
                <span className="meta block">{formatRelativeDate(most.date)}</span>
              </span>
              <b className="tnum font-semibold">
                {formatWeight(Math.round(most.volume))} {unit}
              </b>
            </p>
          </div>
        </section>
      </div>
      <section className="section panel">
        <h2 className="h2">Sessions</h2>
        <table className="w-full text-left">
          <thead className="sr-only">
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Sets</th>
            </tr>
          </thead>
          <tbody>
            {(all ? list : list.slice(0, 6)).map((p) => (
              <tr key={p.date} className="border-t border-line align-top first:border-t-0">
                <th scope="row" className="w-28 py-3 font-normal text-ink-3">
                  {formatDayDate(p.date)}
                </th>
                <td className="tnum py-3">
                  {p.sets.map((s, i) => (
                    <span key={i} className={`mr-3 inline-block ${s.toFailure ? "" : "text-ink-3"}`}>
                      {formatSet(s)}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!all && list.length > 6 && (
          <button className="link" onClick={() => setAll(true)}>
            Show all {list.length} sessions
          </button>
        )}
      </section>
    </Page>
  );
}
