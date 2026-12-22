import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** Small line with a dot at the end. The number next to it carries the meaning. */
export function Sparkline({ values, width = 72, height = 26 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <span style={{ width }} />;
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const x = (i: number) => 4 + (i / (values.length - 1)) * (width - 8);
  const y = (v: number) => (range ? height - 4 - ((v - low) / range) * (height - 8) : height / 2);
  return (
    <svg width={width} height={height} aria-hidden="true" className="shrink-0">
      <polyline points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke="var(--ink-3)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={4} fill="var(--ink)" />
    </svg>
  );
}

export interface ChartPoint {
  /** Position on the time line, in ms */
  at: number;
  value: number;
  /** Shown for the picked point */
  date: string;
  detail: string;
}

function niceTicks(low: number, high: number): number[] {
  const rough = (high - low || high || 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= rough) ?? rough;
  const ticks: number[] = [];
  for (let t = Math.floor(low / step) * step; t < high + step; t += step) ticks.push(Number(t.toFixed(4)));
  return ticks;
}

const HEIGHT = 200;
const TOP = 10;
const BOTTOM = HEIGHT - 26;

/** Line for a value over time, bars for totals. Slide a finger or use the arrow keys to read each session. */
export function Chart({ points, kind, label, unit }: { points: ChartPoint[]; kind: "line" | "bars"; label: string; unit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const index = picked !== null && picked < points.length ? picked : points.length - 1;
  const current = points[index];
  const values = points.map((p) => p.value);
  const ticks = niceTicks(kind === "bars" ? 0 : Math.min(...values), Math.max(...values));
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const left = 8 + Math.max(...ticks.map((t) => t.toLocaleString("en-US").length)) * 7;
  const right = width - 8;
  const slot = (right - left) / points.length;
  const bar = Math.min(24, Math.max(2, slot - 2));
  const start = points[0].at;
  const span = points[points.length - 1].at - start;
  const x = (i: number) => (kind === "bars" || !span ? left + slot * (i + 0.5) : left + 8 + ((points[i].at - start) / span) * (right - left - 16));
  const y = (v: number) => BOTTOM - ((v - low) / (high - low || 1)) * (BOTTOM - TOP);

  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setPicked(points.reduce((best, _, i) => (Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best), 0));
  };
  const step = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(points.length - 1, index + (e.key === "ArrowLeft" ? -1 : 1))));
  };

  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite"><span className="num text-[32px] leading-none">{current.value.toLocaleString("en-US")}</span> <span className="text-ink-3">{unit}</span>
        <span className="meta block">{current.date}. {current.detail}</span></p>
      <div ref={box} style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            className="chart block touch-pan-y" width={width} height={HEIGHT} role="img" tabIndex={0}
            aria-label={`${label}, ${points.length} sessions, from ${values[0]} to ${values[values.length - 1]} ${unit}. Use the arrow keys to read each session.`}
            onPointerDown={scrub} onPointerMove={scrub} onPointerLeave={(e) => { if (e.pointerType === "mouse") setPicked(null); }} onKeyDown={step}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text x={left - 8} y={y(t) + 4} textAnchor="end" className="tnum">{t.toLocaleString("en-US")}</text>
              </g>
            ))}
            {kind === "bars" ? points.map((p, i) => {
              const tall = Math.max(0, BOTTOM - y(p.value));
              const r = Math.min(4, bar / 2, tall);
              const l = x(i) - bar / 2;
              return <path key={i} d={`M${l} ${BOTTOM}v${-(tall - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${tall - r}z`} fill={i === index ? "var(--ink)" : "var(--muscle)"} />;
            }) : (
              <>
                <line x1={x(index)} x2={x(index)} y1={TOP} y2={BOTTOM} stroke="var(--ink-3)" />
                <polyline points={points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={x(index)} cy={y(current.value)} r={5} fill="var(--ink)" stroke="var(--bg)" strokeWidth={2} />
              </>
            )}
            <text x={left} y={HEIGHT - 6}>{points[0].date}</text>
            {points.length > 1 && <text x={right} y={HEIGHT - 6} textAnchor="end">{points[points.length - 1].date}</text>}
          </svg>
        )}
      </div>
    </div>
  );
}
