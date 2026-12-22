import { useMemo, useState } from "react";
import { exerciseGroups, getEffectiveExercises } from "../data/exercises";
import { useCoach } from "../hooks/useCoach";
import { mainMuscle, muscleLabel } from "../lib/coach";
import { describeExercise } from "../lib/labels";
import { useWorkoutStore } from "../store/workoutStore";
import type { Exercise } from "../types";
import { NewExercise } from "./NewExercise";
import { Icon, Sheet } from "./ui";

interface ExercisePickerProps {
  title: string;
  /** Exercises already in the workout */
  exclude: string[];
  /** Opens on the group of this exercise, for swaps */
  similarTo?: Exercise;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}

const groupOf = (exercise: Exercise) => exerciseGroups.find((g) => (g.muscles as readonly string[]).includes(exercise.primaryMuscles[0]))?.label;

export function ExercisePicker({ title, exclude, similarTo, onPick, onClose }: ExercisePickerProps) {
  const coach = useCoach();
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<string | null>(similarTo ? groupOf(similarTo) ?? null : null);
  const [creating, setCreating] = useState(false);
  const entries = useWorkoutStore((s) => s.activeWorkout?.exercises);
  const suggestions = useMemo(() => (similarTo ? [] : coach.suggest(exclude, 3, entries)), [coach, exclude, similarTo, entries]);

  const query = search.trim().toLowerCase();
  const muscle = similarTo?.primaryMuscles[0];
  const list = getEffectiveExercises()
    .filter((e) => !exclude.includes(e.id) && (query ? e.name.toLowerCase().includes(query) : !group || groupOf(e) === group))
    .sort((a, b) => Number(b.primaryMuscles[0] === muscle) - Number(a.primaryMuscles[0] === muscle) || a.name.localeCompare(b.name));

  if (creating) return <NewExercise initialName={search.trim()} onCreated={onPick} onClose={() => setCreating(false)} />;
  return (
    <Sheet title={title} full onClose={onClose}>
      <div className="flex flex-col gap-3">
        <input type="search" className="field" placeholder="Search exercises" aria-label="Search exercises" value={search} onChange={(e) => setSearch(e.target.value)} />
        {!query && (
          <div className="chips" role="group" aria-label="Muscle group">
            <button className="chip" aria-pressed={!group} onClick={() => setGroup(null)}>All</button>
            {exerciseGroups.map((g) => <button key={g.label} className="chip" aria-pressed={group === g.label} onClick={() => setGroup(g.label)}>{g.label}</button>)}
          </div>
        )}
      </div>
      {!query && !group && suggestions.length > 0 && (
        <section>
          <h3 className="h2">Suggested now</h3>
          <div className="rows">
            {suggestions.map(({ exercise, reason }) => <PickRow key={exercise.id} exercise={exercise} note={reason} onPick={onPick} />)}
          </div>
        </section>
      )}
      <section>
        {!query && !group && suggestions.length > 0 && <h3 className="h2">All exercises</h3>}
        <div className="rows">
          {list.map((e) => <PickRow key={e.id} exercise={e} note={`${muscleLabel(mainMuscle(e))}. ${describeExercise(e)}`} onPick={onPick} />)}
          <button className="row font-semibold" onClick={() => setCreating(true)}><span className="grow">{query && !list.length ? `Create "${search.trim()}"` : "Create a new exercise"}</span><Icon name="plus" /></button>
        </div>
      </section>
    </Sheet>
  );
}

function PickRow({ exercise, note, onPick }: { exercise: Exercise; note: string; onPick: (exercise: Exercise) => void }) {
  return (
    <button className="row" onClick={() => onPick(exercise)}>
      <span className="grow">{exercise.name}<span className="meta block">{note}</span></span>
    </button>
  );
}
