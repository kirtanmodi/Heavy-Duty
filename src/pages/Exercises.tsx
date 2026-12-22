import { useState } from "react";
import { Link } from "react-router-dom";
import { NewExercise } from "../components/NewExercise";
import { Icon, Page, Sheet, SubHeader, Toast } from "../components/ui";
import { exerciseGroups, exercises as builtIn, getEffectiveExercises, getSetRestSeconds } from "../data/exercises";
import { mainMuscle, muscleLabel } from "../lib/coach";
import { describeExercise, equipmentLabels, equipmentOptions } from "../lib/labels";
import { useExerciseStore } from "../store/exerciseStore";
import type { Exercise } from "../types";

export function Exercises() {
  const { customExercises, removedIds, undoRemove, addExercise } = useExerciseStore();
  useExerciseStore((s) => s.nameOverrides);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("All");
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [removed, setRemoved] = useState<Exercise | null>(null);

  const all = getEffectiveExercises();
  const query = search.trim().toLowerCase();
  const matches = all.filter((e) => [e.name, muscleLabel(mainMuscle(e)), equipmentLabels[e.equipment]].some((text) => text.toLowerCase().includes(query))).sort((a, b) => a.name.localeCompare(b.name));
  const known = exerciseGroups.flatMap((g) => g.muscles as readonly string[]);
  const groups = [
    ...exerciseGroups.map((g) => ({ label: g.label as string, list: matches.filter((e) => (g.muscles as readonly string[]).includes(e.primaryMuscles[0])) })),
    { label: "Other", list: matches.filter((e) => !known.includes(e.primaryMuscles[0])) },
  ].filter((g) => g.list.length);
  const hidden = builtIn.filter((e) => removedIds.includes(e.id));
  const exercise = open ? all.find((e) => e.id === open) : undefined;

  return (
    <Page className="dashboard directory">
      <SubHeader to="/setup" back="Setup" title="Exercises" action={<button className="btn small" aria-label="New exercise" onClick={() => setCreating(true)}><Icon name="plus" size={18} />Add</button>} />
      <input type="search" className="field" placeholder={`Search ${all.length} exercises`} aria-label="Search exercises" value={search} onChange={(e) => { setSearch(e.target.value); setGroup("All"); }} />
      <div className="chips" aria-label="Jump to muscle group" role="group">
        {["All", ...groups.map((g) => g.label)].map((label) => <button className="chip" aria-pressed={group === label} key={label} onClick={() => setGroup(label)}>{label}</button>)}
      </div>
      <div className="catalog">
      {groups.filter((g) => group === "All" || group === g.label).map((g, i) => (
        <section key={g.label} className={i > 2 ? "panel late" : "panel"}>
          <h2 className="h2">{g.label} <span className="meta">{g.list.length}</span></h2>
          <div className="rows">
            {g.list.map((e) => (
              <button key={e.id} className="row" onClick={() => setOpen(e.id)}>
                <span className="grow">{e.name}<span className="meta block">{describeExercise(e)}{customExercises.some((c) => c.id === e.id) && ", yours"}</span></span>
                <Icon name="right" size={18} />
              </button>
            ))}
          </div>
        </section>
      ))}
      {!groups.length && <p className="text-ink-2">No exercise is called "{search.trim()}". <button className="font-semibold text-ink underline underline-offset-4" onClick={() => setCreating(true)}>Create it</button></p>}
      {hidden.length > 0 && !query && group === "All" && (
        <section className="panel">
          <h2 className="h2">Removed</h2>
          <div className="rows">
            {hidden.map((e) => <div key={e.id} className="row"><span className="grow text-ink-3">{e.name}</span><button className="link" onClick={() => undoRemove(e.id)}>Bring back</button></div>)}
          </div>
        </section>
      )}

      </div>
      {exercise && <Details key={exercise.id} exercise={exercise} onClose={() => setOpen(null)} onRemoved={() => { setOpen(null); setRemoved(exercise); }} />}
      {creating && <NewExercise initialName={search.trim()} onCreated={() => { setSearch(""); setGroup("All"); }} onClose={() => setCreating(false)} />}
      {removed && (
        <Toast key={removed.id} onClose={() => setRemoved(null)} action={{ label: "Undo", run: () => { undoRemove(removed.id); if (!builtIn.some((e) => e.id === removed.id)) addExercise(removed); } }}>
          {removed.name} removed.
        </Toast>
      )}
    </Page>
  );
}

function Details({ exercise, onClose, onRemoved }: { exercise: Exercise; onClose: () => void; onRemoved: () => void }) {
  const { renameExercise, removeExercise, setEquipmentOverride } = useExerciseStore.getState();
  const [name, setName] = useState(exercise.name);
  const close = () => {
    if (name.trim() && name.trim() !== exercise.name) renameExercise(exercise.id, name.trim());
    onClose();
  };
  return (
    <Sheet title={exercise.name} onClose={close}>
      <p className="-mt-2 text-ink-2">{muscleLabel(mainMuscle(exercise))}. {exercise.repRange[0]}-{exercise.repRange[1]} reps, {getSetRestSeconds(exercise)} seconds of rest, {exercise.weightIncrement} kg steps.</p>
      {exercise.mentzerTips && <p className="text-ink-2">{exercise.mentzerTips}</p>}
      <label className="flex flex-col gap-1.5"><span className="meta">Name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="flex flex-col gap-1.5"><span className="meta">Equipment</span>
        <div className="chips wrap" role="group" aria-label="Equipment">
          {equipmentOptions.map((e) => <button key={e} className="chip" aria-pressed={exercise.equipment === e} onClick={() => setEquipmentOverride(exercise.id, e)}>{equipmentLabels[e]}</button>)}
        </div>
      </div>
      <div className="flex gap-2.5">
        <button className="btn small grow" onClick={close}>Done</button>
        <Link className="btn quiet small grow" to={`/progress?exercise=${exercise.id}`}>Progress</Link>
        <button className="btn danger small grow" onClick={() => { removeExercise(exercise.id); onRemoved(); }}>Remove</button>
      </div>
      <p className="meta">Removing it hides it from plans and lists. Your logged sessions stay.</p>
    </Sheet>
  );
}
