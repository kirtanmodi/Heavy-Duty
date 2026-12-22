import { useEffect, useRef, useState } from "react";
import { formatWeight } from "../lib/session";
import { Icon } from "./ui";

interface StepperProps {
  label: string;
  unit: string;
  value: number;
  step: number;
  min?: number;
  onChange: (value: number) => void;
}

/** Big number with a button on each side. Hold a button to go faster, or tap the number to type. */
export function Stepper({ label, unit, value, step, min = 0, onChange }: StepperProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const timers = useRef<{ wait?: number; repeat?: number; held: boolean }>({ held: false });
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  const stop = () => {
    clearTimeout(timers.current.wait);
    clearInterval(timers.current.repeat);
  };
  useEffect(() => stop, []);

  const bump = (direction: 1 | -1) => {
    const next = Math.max(min, Number((latest.current.value + step * direction).toFixed(2)));
    latest.current.value = next;
    setDraft(null);
    latest.current.onChange(next);
  };
  const press = (direction: 1 | -1) => {
    stop();
    timers.current.held = false;
    timers.current.wait = window.setTimeout(() => {
      timers.current.held = true;
      timers.current.repeat = window.setInterval(() => bump(direction), 110);
    }, 380);
  };
  const button = (direction: 1 | -1) => (
    <button
      type="button" aria-label={`${direction < 0 ? "Less" : "More"} ${label}`}
      onPointerDown={() => press(direction)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (timers.current.held) timers.current.held = false; else bump(direction); }}
    >
      <Icon name={direction < 0 ? "minus" : "plus"} size={26} />
    </button>
  );

  const text = draft ?? formatWeight(value);
  return (
    <div className="stepper">
      {button(-1)}
      <div className="flex items-baseline justify-center gap-1.5">
        <input
          type="number" inputMode={step % 1 ? "decimal" : unit === "kg" ? "decimal" : "numeric"} aria-label={label} step="any" min={min}
          className="num" style={{ width: `${Math.max(1, text.length) + 0.15}ch`, fontSize: 46, maxWidth: "80%" }}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setDraft(e.target.value);
            const parsed = unit === "kg" ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
            onChange(Number.isFinite(parsed) ? Math.max(min, parsed) : min);
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        />
        <span className="text-ink-3">{unit}</span>
      </div>
      {button(1)}
    </div>
  );
}
