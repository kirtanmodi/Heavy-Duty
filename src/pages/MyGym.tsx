import { useState } from "react";
import { Icon, Page, Sheet, SubHeader, SwitchRow } from "../components/ui";
import { gymEquipmentOptions } from "../lib/curatedWorkout";
import { useSettingsStore } from "../store/settingsStore";
import type { CustomGymEquipment } from "../types";

/** Stored value first, then the name on screen */
const categories = [["Machines", "Machines"], ["Free Weights", "Free weights"], ["Cardio", "Cardio"]] as const;

export function MyGym() {
  const { gymEquipment, customGymEquipment, setGymEquipmentAvailability, bulkSetGymEquipmentAvailability, bulkRemoveCustomGymEquipment, resetGymEquipment } = useSettingsStore();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CustomGymEquipment | "new" | null>(null);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [resetting, setResetting] = useState(false);

  const query = search.trim().toLowerCase();
  const items = [...gymEquipmentOptions, ...customGymEquipment];
  const shown = items.filter((e) => e.label.toLowerCase().includes(query));
  const isCustom = (id: string) => customGymEquipment.some((c) => c.id === id);

  return (
    <Page className="dashboard directory">
      <SubHeader to="/setup" back="Setup" title="My gym" action={<button className="btn small" aria-label="Add equipment" onClick={() => setEditing("new")}><Icon name="plus" size={18} />Add</button>} />
      <p className="text-ink-2">{items.filter((e) => gymEquipment[e.id]).length} of {items.length} available. Suggestions prioritize this equipment. You can still repeat past exercises.</p>
      <input type="search" className="field" placeholder="Search equipment" aria-label="Search equipment" value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className="catalog">
      {categories.map(([value, label]) => {
        const list = shown.filter((e) => e.category === value && !isCustom(e.id));
        if (!list.length) return null;
        const allOn = list.every((e) => gymEquipment[e.id]);
        return (
          <section className="panel" key={value}>
            <div className="between"><h2 className="h2">{label}</h2>
              <button className="link" onClick={() => bulkSetGymEquipmentAvailability(list.map((e) => e.id), !allOn)}>{allOn ? "Turn all off" : "Turn all on"}</button></div>
            <div className="rows">{list.map((e) => <SwitchRow key={e.id} label={e.label} checked={!!gymEquipment[e.id]} onChange={(on) => setGymEquipmentAvailability(e.id, on)} />)}</div>
          </section>
        );
      })}

      {customGymEquipment.length > 0 && (
        <section className="panel">
          <div className="between"><h2 className="h2">Added by you</h2>
            <button className="link" onClick={() => setSelected(selected ? null : [])}>{selected ? "Cancel" : "Select"}</button></div>
          <div className="rows">
            {customGymEquipment.filter((e) => shown.includes(e)).map((e) => selected ? (
              <button key={e.id} className="row" role="checkbox" aria-checked={selected.includes(e.id)} onClick={() => setSelected(selected.includes(e.id) ? selected.filter((x) => x !== e.id) : [...selected, e.id])}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${selected.includes(e.id) ? "bg-ink text-on-ink" : "bg-[var(--fill-2)]"}`}>{selected.includes(e.id) && <Icon name="check" size={16} />}</span>
                <span className="grow">{e.label}</span>
              </button>
            ) : (
              <div key={e.id} className="flex items-center gap-1">
                <div className="grow"><SwitchRow label={e.label} checked={!!gymEquipment[e.id]} onChange={(on) => setGymEquipmentAvailability(e.id, on)} /></div>
                <button className="icon-btn -mr-2.5" aria-label={`Edit ${e.label}`} onClick={() => setEditing(e)}><Icon name="edit" size={20} /></button>
              </div>
            ))}
          </div>
          {selected && <button className="btn danger mt-3 w-full" disabled={!selected.length} onClick={() => { bulkRemoveCustomGymEquipment(selected); setSelected(null); }}>Remove {selected.length || ""} selected</button>}
        </section>
      )}
      </div>
      {!shown.length && <p className="text-ink-2">Nothing matches. <button className="font-semibold text-ink underline underline-offset-4" onClick={() => setEditing("new")}>Add it to your gym</button></p>}
      <button className="link plain self-start" onClick={() => setResetting(true)}><Icon name="restore" size={18} />Go back to the default list</button>

      {editing && <EquipmentSheet item={editing === "new" ? null : editing} initialName={search.trim()} onClose={() => setEditing(null)} />}
      {resetting && (
        <Sheet title="Go back to the default list?" onClose={() => setResetting(false)}>
          <p className="text-ink-2">This turns equipment back to how it came{customGymEquipment.length ? ` and removes the ${customGymEquipment.length} you added` : ""}. Your workouts stay.</p>
          <button className="btn danger" onClick={() => { resetGymEquipment(); setSelected(null); setResetting(false); }}>Use the default list</button>
        </Sheet>
      )}
    </Page>
  );
}

function EquipmentSheet({ item, initialName, onClose }: { item: CustomGymEquipment | null; initialName: string; onClose: () => void }) {
  const { addCustomGymEquipment, updateCustomGymEquipment, removeCustomGymEquipment } = useSettingsStore.getState();
  const [name, setName] = useState(item?.label ?? initialName);
  const [category, setCategory] = useState<string>(item?.category ?? "Machines");
  const save = () => {
    const label = name.trim();
    if (item) updateCustomGymEquipment(item.id, { label, category });
    else addCustomGymEquipment({ id: `custom-${Date.now()}`, label, category });
    onClose();
  };
  return (
    <Sheet title={item ? "Edit equipment" : "Add equipment"} onClose={onClose}>
      <label className="flex flex-col gap-1.5"><span className="meta">Name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Smith machine" autoFocus={!item} /></label>
      <div className="chips wrap" role="group" aria-label="Category">
        {categories.map(([value, label]) => <button key={value} className="chip" aria-pressed={category === value} onClick={() => setCategory(value)}>{label}</button>)}
      </div>
      <button className="btn" disabled={!name.trim()} onClick={save}>{item ? "Save" : "Add equipment"}</button>
      {item && <button className="btn danger" onClick={() => { removeCustomGymEquipment(item.id); onClose(); }}>Remove from my gym</button>}
    </Sheet>
  );
}
