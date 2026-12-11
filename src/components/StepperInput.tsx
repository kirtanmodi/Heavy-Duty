import { useRef, useCallback, useEffect } from "react";

interface StepperInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  placeholder?: string;
  inputMode?: "numeric" | "decimal";
  prevHint?: string;
  onPrevTap?: () => void;
}

const stepButtonClass =
  "step-button relative flex shrink-0 items-center justify-center text-ink transition-colors active:bg-fill-strong active:text-text-primary";

export function StepperInput({
  label,
  value,
  onChange,
  step,
  min = 0,
  placeholder = "0",
  inputMode = "numeric",
  prevHint,
  onPrevTap,
}: StepperInputProps) {
  const intervalRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  // Stop a long-press repeat if the input unmounts mid-press (e.g. its set is removed).
  useEffect(() => clearTimers, [clearTimers]);

  const startLongPressWithRef = useCallback(
    (direction: 1 | -1) => {
      // A second press start (touch plus emulated mouse, or two fingers) must not orphan the first repeat.
      clearTimers();
      timeoutRef.current = window.setTimeout(() => {
        intervalRef.current = window.setInterval(() => {
          const next = Math.max(min, valueRef.current + step * direction);
          valueRef.current = next;
          onChange(next);
        }, 100);
      }, 400);
    },
    [onChange, step, min, clearTimers],
  );

  const handleStep = (direction: 1 | -1) => {
    const next = Math.max(min, (value || 0) + step * direction);
    onChange(next);
  };

  const selectAllOnFocus = (e: React.FocusEvent<HTMLInputElement>) =>
    e.target.select();

  // Shrink long values (e.g. "102.5") so they stay fully visible in narrow columns.
  const valueLength = value ? String(value).length : 0;
  const valueSizeClass =
    valueLength >= 5 ? "text-[13px]" : valueLength === 4 ? "text-[15px]" : "text-[17px]";

  return (
    <div className="flex min-w-0 flex-col">
      <div className="step-field flex h-11 items-stretch rounded-[0.65rem] bg-bg-elevated transition-shadow focus-within:ring-1 focus-within:ring-black/25">
        <button
          onClick={() => handleStep(-1)}
          onTouchStart={() => startLongPressWithRef(-1)}
          onTouchEnd={clearTimers}
          onTouchCancel={clearTimers}
          onMouseDown={() => startLongPressWithRef(-1)}
          onMouseUp={clearTimers}
          onMouseLeave={clearTimers}
          className={`${stepButtonClass} rounded-l-[0.875rem]`}
          aria-label={"Decrease "+label}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            className="h-4 w-4"
          >
            <path d="M5 12h14" />
          </svg>
        </button>
        <input
          type="number" aria-label={label} step={step} min={min}
          inputMode={inputMode}
          value={value || ""}
          onChange={(e) => {
            const parsed =
              inputMode === "decimal"
                ? parseFloat(e.target.value) || 0
                : parseInt(e.target.value) || 0;
            onChange(Number.isFinite(parsed)?Math.max(min,parsed):min);
          }}
          onFocus={selectAllOnFocus}
          className={`h-full w-full min-w-0 rounded-none border-0 bg-transparent p-0 text-center font-semibold tabular-nums tracking-tight text-text-primary outline-none ${valueSizeClass}`}
          placeholder={placeholder}
        />
        <button
          onClick={() => handleStep(1)}
          onTouchStart={() => startLongPressWithRef(1)}
          onTouchEnd={clearTimers}
          onTouchCancel={clearTimers}
          onMouseDown={() => startLongPressWithRef(1)}
          onMouseUp={clearTimers}
          onMouseLeave={clearTimers}
          className={`${stepButtonClass} rounded-r-[0.875rem]`}
          aria-label={"Increase "+label}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            className="h-4 w-4"
          >
            <path d="M12 5v14m7-7H5" />
          </svg>
        </button>
      </div>
      {prevHint && (
        <button
          onClick={onPrevTap}
          className="relative min-h-7 w-full rounded-lg px-1 py-1.5 text-center text-[11px] tabular-nums leading-none text-text-muted transition-colors after:absolute after:inset-x-0 after:top-0 after:-bottom-1.5 after:content-[''] active:text-text-primary"
        >
          {prevHint}
        </button>
      )}
    </div>
  );
}
