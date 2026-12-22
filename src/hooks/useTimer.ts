import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Rest timer keyed to a clock time, so it stays right when the phone locks or
 * the app is in the background. The owner renders only on start and stop. Use
 * useCountdown in a small child to show the seconds.
 */
export function useTimer(onComplete: () => void) {
  const [running, setRunning] = useState<{ endsAt: number; seconds: number } | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  const done = useRef(onComplete);
  useEffect(() => {
    done.current = onComplete;
  });
  useEffect(() => () => clearTimeout(timeout.current), []);

  const stop = useCallback(() => {
    clearTimeout(timeout.current);
    setRunning(null);
  }, []);
  const start = useCallback((seconds: number) => {
    clearTimeout(timeout.current);
    setRunning({ endsAt: Date.now() + seconds * 1000, seconds });
    timeout.current = window.setTimeout(() => {
      setRunning(null);
      done.current();
    }, seconds * 1000);
  }, []);
  return { running, start, stop };
}

/** Whole seconds left until `endsAt`. Wakes once a second, on the second. */
export function useCountdown(endsAt: number) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
  useEffect(() => {
    let id: number | undefined;
    const tick = () => {
      const ms = endsAt - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms > 0) id = window.setTimeout(tick, ms % 1000 || 1000);
    };
    tick();
    return () => clearTimeout(id);
  }, [endsAt]);
  return left;
}
