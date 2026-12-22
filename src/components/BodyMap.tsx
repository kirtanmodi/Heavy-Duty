import { memo } from "react";
import { muscleLabel, type MuscleId } from "../lib/coach";
import { backPaths, frontPaths, type BodyPart } from "./bodyPaths";

/** Paths of one muscle, grouped so each muscle is one element and one tap target */
const group = (parts: BodyPart[]) => {
  const map = new Map<BodyPart[0], string>();
  for (const [part, d] of parts) map.set(part, (map.get(part) ?? "") + d);
  return [...map];
};
const views = { front: group(frontPaths), back: group(backPaths) };

interface BodyMapProps {
  view: "front" | "back";
  /** Class per muscle: hot, warm, cold, today, help. Anything else is neutral. */
  look: Partial<Record<MuscleId, string>>;
  onPick?: (id: MuscleId) => void;
  describe?: (id: MuscleId) => string;
  label?: string;
}

export const BodyMap = memo(function BodyMap({ view, look, onPick, describe, label }: BodyMapProps) {
  return (
    <svg viewBox="-90 6 180 408" className="body-map" role={onPick ? "group" : label ? "img" : undefined} aria-label={label} aria-hidden={onPick || label ? undefined : true}>
      {views[view].map(([part, d]) => {
        const shape = (
          <>
            <path d={d} className={part === "skin" ? "skin" : look[part]} />
            <path d={d} className={part === "skin" ? "skin" : look[part]} transform="scale(-1 1)" />
          </>
        );
        if (part === "skin" || !onPick) return <g key={part}>{shape}</g>;
        return (
          <g
            key={part} role="button" tabIndex={0} aria-label={describe?.(part) ?? muscleLabel(part)}
            onClick={() => onPick(part)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(part); } }}
          >
            {shape}
          </g>
        );
      })}
    </svg>
  );
});
