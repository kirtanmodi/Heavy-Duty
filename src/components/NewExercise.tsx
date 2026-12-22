import { useState } from "react";
import { equipmentLabels, equipmentOptions, muscleOptions } from "../lib/labels";
import { useExerciseStore } from "../store/exerciseStore";
import type { Equipment, Exercise, MuscleGroup } from "../types";
import { Segments, Sheet } from "./ui";

/** Custom exercises keep the same shape as before, so older data and backups stay valid. */
export function NewExercise({ initialName = "", onCreated, onClose }: { initialName?: string; onCreated?: (exercise: Exercise) => void; onClose: () => void }) {
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<MuscleGroup>("chest");
  const [equipment, setEquipment] = useState<Equipment>("machine");
  const [type, setType] = useState<Exercise["type"]>("isolation");

  const create = () => {
    const exercise: Exercise = {
      id: `custom-${Date.now()}`, name: name.trim(), equipment, type,
      primaryMuscles: [muscle], secondaryMuscles: [], mentzerTips: "",
      repRange: [8, 10], restSeconds: type === "compound" ? 120 : 60, weightIncrement: equipment === "barbell" ? 2.5 : 2,
    };
    useExerciseStore.getState().addExercise(exercise);
    onClose();
    onCreated?.(exercise);
  };

  return (
    <Sheet title="New exercise" onClose={onClose}>
      <label className="flex flex-col gap-1.5"><span className="meta">Name</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Landmine press" autoFocus />
      </label>
      <div className="flex flex-col gap-1.5"><span className="meta" id="new-muscle">Main muscle</span>
        <div className="chips wrap" role="group" aria-labelledby="new-muscle">
          {muscleOptions.map((m) => <button key={m.value} className="chip" aria-pressed={muscle === m.value} onClick={() => setMuscle(m.value)}>{m.label}</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-1.5"><span className="meta" id="new-equipment">Equipment</span>
        <div className="chips wrap" role="group" aria-labelledby="new-equipment">
          {equipmentOptions.map((e) => <button key={e} className="chip" aria-pressed={equipment === e} onClick={() => setEquipment(e)}>{equipmentLabels[e]}</button>)}
        </div>
      </div>
      <Segments label="Kind" value={type} onChange={setType} options={[{ value: "isolation", label: "One joint" }, { value: "compound", label: "Many joints" }]} />
      <button className="btn" disabled={!name.trim()} onClick={create}>Create exercise</button>
    </Sheet>
  );
}
