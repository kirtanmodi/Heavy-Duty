import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon, Page, Segments } from "../components/ui";
import { useTrainingPlan, changeWorkout } from "../hooks/useTrainingPlan";
import { coverFor } from "../lib/covers";
import { goals, planDayLabel, sessionSets, WEEKLY_CARDIO_MINUTES, type MuscleId } from "../lib/coach";
import { describeEntry } from "../lib/describe";
import { resolveLogged } from "../lib/session";
import { useSettingsStore } from "../store/settingsStore";
import type { TrainingGoal } from "../types";

export function Plan() {
  const { coach, week, active, preview } = useTrainingPlan();
  const location = useLocation();
  const navigate = useNavigate();
  const goal = useSettingsStore((s) => s.goal);
  const liftDaysPerWeek = useSettingsStore((s) => s.liftDaysPerWeek);
  const update = useSettingsStore((s) => s.updateSettings);
  const [range, setRange] = useState<"last" | "next">("last");
  const [open, setOpen] = useState<string | null>(location.state?.open ?? null);

  const planned = sessionSets(
    week.flatMap((d) => d.session?.exercises.map((e) => ({ id: e.id, hardSets: e.sets })) ?? []),
    resolveLogged,
  );
  const rows = coach.muscles.filter((m) => m.target > 0).map((m) => ({ ...m, sets: range === "last" ? m.weekSets : (planned[m.id as MuscleId] ?? 0) }));
  const most = Math.max(...rows.map((m) => Math.max(m.sets, m.target))) * 1.04;

  return (
    <Page className="dashboard">
      <header className="page-heading">
        <h1 className="title">Plan</h1>
        <a href="#goal" className="link plain">
          <Icon name="setup" size={18} />
          {goals[goal].label} · {liftDaysPerWeek} days
        </a>
      </header>
      <div className="split">
        <div className="stack">
          <section className="panel schedule">
            <h2 className="h2">Next 7 days</h2>
            <p className="meta mt-1 mb-3">
              {active
                ? "Includes your current workout. Only saved sets count after you finish."
                : preview
                  ? "Preview based on your choices for today. The plan updates when you finish."
                  : "Based on your recent training. Tap a day to see why it fits."}
            </p>
            <div className="rows">
              {week.map((d) => {
                const isOpen = open === d.dateKey;
                return (
                  <div key={d.dateKey}>
                    <button className="row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : d.dateKey)}>
                      <img className="day-image" alt="" width="60" height="48" src={`/training/${coverFor(d.day.id, d.session?.muscles)}.webp`} />
                      <span className="grow">
                        <span className="meta block">{planDayLabel(d.offset, d.dateKey)}</span>
                        <span className="font-semibold text-base">{d.title}</span>
                      </span>
                      {d.logged ? (
                        <span className="flex items-center gap-1.5 text-good">
                          <Icon name="check" size={18} />
                          Done
                        </span>
                      ) : (
                        <span className="meta tnum">{d.session ? `${d.session.minutes} min` : d.day.duration}</span>
                      )}
                      <span className={`text-ink-3 transition-transform ${isOpen ? "rotate-180" : ""}`}>
                        <Icon name="chevron" size={20} />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="expanded-day section">
                        <p className="text-ink-2">
                          {d.logged ? `${describeEntry(d.logged)}.` : d.reason || (active ? "In progress" : "Your selection for today.")}
                        </p>
                        {d.session && (
                          <ul className="flex flex-col gap-1.5">
                            {d.session.exercises.map((e) => (
                              <li key={e.id} className="between">
                                <span>{e.name}</span>
                                <span className="tnum text-ink-3 shrink-0">
                                  {e.sets} {e.sets === 1 ? "set" : "sets"}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {!d.logged && !week[0].logged && (!active || d.offset === 0) && (
                          <button
                            className="btn quiet small self-start"
                            onClick={() => {
                              if (d.offset) changeWorkout(d.day.id);
                              navigate("/");
                            }}
                          >
                            {d.offset === 0 ? "Open on Today" : "Do this today instead"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="section panel" id="goal">
            <h2 className="h2">Training goal</h2>
            <Segments
              label="Goal"
              value={goal}
              onChange={(value: TrainingGoal) => update({ goal: value })}
              options={(Object.keys(goals) as TrainingGoal[]).map((g) => ({ value: g, label: goals[g].label }))}
            />
            <p className="text-ink-2">{goals[goal].note}</p>
            <p className="mt-3" id="lift-days">
              Lift days each week
            </p>
            <Segments
              label="Lift days each week"
              value={liftDaysPerWeek}
              onChange={(value) => update({ liftDaysPerWeek: value })}
              options={[2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
            />
            {liftDaysPerWeek < 4 && (
              <p className="meta">With {liftDaysPerWeek} days, some muscles wait longer than a week. The plan puts the most overdue ones first.</p>
            )}
          </section>
        </div>
        <aside className="stack">
          <section className="section panel volumes">
            <h2 className="h2">Sets per muscle</h2>
            <Segments
              label="Range"
              value={range}
              onChange={setRange}
              options={[
                { value: "last", label: "Last 7 days" },
                { value: "next", label: "Next 7 days" },
              ]}
            />
            <ul className="mt-1 flex flex-col gap-3.5">
              {rows.map((m) => (
                <li key={m.id} className="grid grid-cols-[96px_1fr_64px] items-center gap-3">
                  <span>{m.label}</span>
                  <span className="bar" role="img" aria-label={`${m.sets} of ${m.target} sets`}>
                    <i style={{ width: `${(m.sets / most) * 100}%` }} className={range === "next" ? "plan" : ""} />
                    <b style={{ left: `calc(${(m.target / most) * 100}% - 2px)` }} />
                  </span>
                  <span className="tnum text-right">
                    {m.sets}
                    <span className="text-ink-3"> / {m.target}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="meta">The marker is your gradual target. A primary muscle gets one set and a supporting muscle gets half. Warm-ups are excluded.</p>
          </section>

          <section className="section panel">
            <div className="between">
              <h2 className="h2">Cardio</h2>
              <span className="tnum">
                {coach.cardioMinutes}
                <span className="text-ink-3"> / {WEEKLY_CARDIO_MINUTES} min</span>
              </span>
            </div>
            <div className="bar" role="img" aria-label={`${coach.cardioMinutes} of ${WEEKLY_CARDIO_MINUTES} minutes`}>
              <i style={{ width: `${Math.min(100, (coach.cardioMinutes / WEEKLY_CARDIO_MINUTES) * 100)}%` }} />
            </div>
            <p className="meta">
              Last 7 days, including walks. Aim for 150 minutes of moderate activity or 75 vigorous minutes per week. This log tracks time, without measuring
              intensity.
            </p>
          </section>

          <Link to="/setup" className="link">
            <Icon name="setup" />
            Setup
          </Link>
        </aside>
      </div>
    </Page>
  );
}
