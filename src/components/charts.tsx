"use client";
/**
 * Small charts drawn with SVG and CSS (no chart library).
 * Time runs in reading direction: bars use flex (they follow dir automatically);
 * SVG time charts are drawn left→right and mirrored with `.rtl-flip` in Arabic.
 */
import type { CSSProperties, ReactNode } from "react";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Line with a soft area under it; values are 0..max. */
export function Spark({ values, max, height = 44, color = "var(--c, var(--lapis))", label }: {
  values: number[]; max?: number; height?: number; color?: string; label: string;
}) {
  const W = 200, H = height, pad = 4;
  const m = max ?? Math.max(1, ...values);
  if (values.length < 2) return null;
  const pts = values.map((v, i) => [pad + (i * (W - 2 * pad)) / (values.length - 1), H - pad - clamp01(v / m) * (H - 2 * pad)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const area = `${line}L${pts.at(-1)![0]},${H}L${pts[0][0]},${H}Z`;
  const [lx, ly] = pts.at(-1)!;
  return (
    <svg className="spark rtl-flip" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} style={{ "--sc": color } as CSSProperties}>
      <path className="spark-area" d={area} />
      <path className="spark-line" d={line} vectorEffect="non-scaling-stroke" />
      <circle className="spark-dot" cx={lx} cy={ly} r="3.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface BarDatum { v: number | null; label?: string; title?: string; hi?: boolean; color?: string }

/** Vertical bars (HTML, so they follow reading direction). v is 0..max; null = not applicable. */
export function Bars({ data, max, height = 56, label, showLabels = true }: {
  data: BarDatum[]; max?: number; height?: number; label: string; showLabels?: boolean;
}) {
  const m = max ?? Math.max(1, ...data.map((d) => d.v ?? 0));
  return (
    <div className="bars" role="img" aria-label={label}>
      <div className="bars-plot" style={{ height }}>
        {data.map((d, i) => (
          <span key={i} className={`bar-col${d.hi ? " hi" : ""}${d.v === null ? " na" : ""}`} title={d.title}
            style={{ "--h": `${d.v === null ? 0 : Math.max(d.v > 0 ? 6 : 2, clamp01(d.v / m) * 100)}%`, ...(d.color ? { "--bc": d.color } : {}) } as CSSProperties} />
        ))}
      </div>
      {showLabels && <div className="bars-labels">{data.map((d, i) => <span key={i} className={d.hi ? "hi" : ""}>{d.label}</span>)}</div>}
    </div>
  );
}

export interface Segment { id: string; value: number; color: string; label: string }

/** Ring split into segments (e.g. share by life area). */
export function Donut({ segments, size = 92, thickness = 12, center, label }: {
  segments: Segment[]; size?: number; thickness?: number; center?: ReactNode; label: string;
}) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const r = (size - thickness) / 2, C = 2 * Math.PI * r, gap = segments.length > 1 ? 2.5 : 0;
  let off = 0;
  return (
    <div className="donut" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="donut-track" strokeWidth={thickness} />
        {total > 0 && segments.filter((s) => s.value > 0).map((s) => {
          const len = (s.value / total) * C;
          const el = (
            <circle key={s.id} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
              strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-off} />
          );
          off += len;
          return el;
        })}
      </svg>
      {center && <div className="donut-center">{center}</div>}
    </div>
  );
}

/** Progress ring with content in the middle. value 0..1. */
export function RingMeter({ value, size = 64, thickness = 7, color = "var(--c, var(--turq))", children, label }: {
  value: number; size?: number; thickness?: number; color?: string; children?: ReactNode; label: string;
}) {
  const r = (size - thickness) / 2, C = 2 * Math.PI * r;
  return (
    <div className="ringm" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="donut-track" strokeWidth={thickness} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - clamp01(value))} className="ringm-val" />
      </svg>
      {children !== undefined && <div className="donut-center">{children}</div>}
    </div>
  );
}

/** Segmented meter, e.g. a 1–10 rating as 10 ticks. */
export function Ticks({ value, of = 10, label, color = "var(--c, var(--lapis))" }: { value: number; of?: number; label: string; color?: string }) {
  return (
    <div className="ticks" role="img" aria-label={label} style={{ "--tc": color } as CSSProperties}>
      {Array.from({ length: of }, (_, i) => <i key={i} className={i < Math.round(value) ? "on" : ""} />)}
    </div>
  );
}

/** Horizontal stacked share bar with a direct-labelled legend. */
export function ShareBar({ segments, label }: { segments: Segment[]; label: string }) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div className="share" role="img" aria-label={label}>
      <div className="share-bar">{segments.map((s) => <span key={s.id} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} title={`${s.label}: ${s.value}`} />)}</div>
      <div className="share-legend">{segments.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.label} <b className="num">{s.value}</b></span>)}</div>
    </div>
  );
}

/** A number with its own small chart. The chart comes first: the shape is read before the figure. */
export function Metric({ label, value, unit, chart, foot, tone }: {
  label: string; value: ReactNode; unit?: ReactNode; chart?: ReactNode; foot?: ReactNode; tone?: string;
}) {
  return (
    <div className="metric" style={tone ? ({ "--c": tone } as CSSProperties) : undefined}>
      <div className="metric-label">{label}</div>
      {(value !== "" || chart) && (
        <div className="metric-row">
          <div className="metric-value num">{value}{unit && <small>{unit}</small>}</div>
          {chart && <div className="metric-chart">{chart}</div>}
        </div>
      )}
      {foot && <div className="metric-foot">{foot}</div>}
    </div>
  );
}
