import type { ReactNode } from "react";
import type { Row } from "@/lib/api";
import { ParamSelect } from "./controls";

/** Building blocks of the investor portal (the "tp-" look). */

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return <div className="tp-card"><small>{label}</small><div className="tp-metric">{value}</div>{note && <small>{note}</small>}</div>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="tp-card"><h2>{title}</h2>{children}</section>;
}

export function DataTable({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  return (
    <div className="tp-scroll">
      <table className="tp-table">
        <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Shown on cattle tabs when no animal is linked to the investor yet. */
export function NoAnimals() {
  return (
    <section className="tp-card">
      <h2>No animals recorded yet</h2>
      <p className="tp-muted">Your animals appear here once the farm team records them. Your investment details are under “My investment”.</p>
    </section>
  );
}

/** Animal dropdown (changes ?animal=…). Hidden when there is only one animal. */
export function AnimalPicker({ value, options, reset }: { value: string; options: { value: string; label: string }[]; reset?: string[] }) {
  if (options.length < 2) return <p className="tp-label">Animal ID <b>{options[0]?.label}</b></p>;
  return <ParamSelect name="animal" label="Animal ID" value={value} options={options} reset={reset} />;
}

const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Line chart of recorded weights (no projection). */
export function WeightChart({ points }: { points: { date: string; kg: number }[] }) {
  if (points.length === 0) return <p className="tp-muted">No weighings recorded yet.</p>;
  const W = 400, H = 180, L = 50, R = 20, T = 28, B = 30;
  const t = points.map((p) => Date.parse(`${p.date}T00:00:00Z`));
  const t0 = Math.min(...t), t1 = Math.max(...t);
  const k0 = Math.min(...points.map((p) => p.kg)), k1 = Math.max(...points.map((p) => p.kg));
  const pad = Math.max((k1 - k0) * 0.15, 5);
  const x = (v: number) => (t1 === t0 ? (L + W - R) / 2 : L + ((v - t0) / (t1 - t0)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - (k0 - pad)) / (k1 - k0 + 2 * pad)) * (H - T - B);
  const pts = points.map((p, i) => ({ x: x(t[i]), y: y(p.kg), ...p }));
  const first = pts[0], last = pts[pts.length - 1];
  return (
    <svg className="tp-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Weight went from ${first.kg} kg on ${first.date} to ${last.kg} kg on ${last.date}`}>
      <path d={`M${L - 5} ${T - 10} V${H - B} H${W - R + 5}`} fill="none" stroke="#b6c5b2" />
      {pts.length > 1 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#44834d" strokeWidth={3} />}
      {pts.map((p) => <circle key={`${p.date}-${p.kg}-${p.x}`} cx={p.x} cy={p.y} r={4} fill="#44834d"><title>{`${p.date}: ${p.kg} kg`}</title></circle>)}
      <text x={first.x} y={first.y - 10} fontSize={12} textAnchor="start">{first.kg} kg</text>
      {pts.length > 1 && <text x={last.x} y={last.y - 10} fontSize={12} textAnchor="end">{last.kg} kg</text>}
      <text x={L - 5} y={H - 8} fontSize={11}>{short(first.date)}</text>
      {pts.length > 1 && <text x={W - R} y={H - 8} fontSize={11} textAnchor="end">{short(last.date)}</text>}
    </svg>
  );
}

/** Photo grid. Photos are served by /photos/<id> to the owner only. */
export function Gallery({ photos, empty = "Photo evidence not uploaded yet." }: { photos: Row[]; empty?: string }) {
  if (photos.length === 0) return <div className="tp-photo tp-photo-empty">{empty}</div>;
  return (
    <div className="tp-gallery">
      {photos.map((p) => (
        <figure key={p.id}>
          <a className="tp-photo" href={`/photos/${p.id}`} target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element -- private photo served by the backend */}
            <img src={`/photos/${p.id}`} alt={p.label} loading="lazy" />
          </a>
          <figcaption><b>{p.label}</b></figcaption>
        </figure>
      ))}
    </div>
  );
}
