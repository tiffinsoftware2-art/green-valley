import type { Row } from "@/lib/api";

/** Cattle calculations shared by the admin pages and the investor portal. Only recorded values; nothing projected. */

const DAY = 86_400_000;
const toDay = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Whole days from a to b (YYYY-MM-DD). */
export const daysBetween = (a: string, b: string) => Math.round((toDay(b) - toDay(a)) / DAY);

/** Today's date in Bangladesh as YYYY-MM-DD. */
export const todayBD = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

/** Records sorted oldest → newest by their date (then creation time). */
export const byDate = <T extends Row>(rows: T[]) =>
  [...rows].sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.created_at).localeCompare(String(y.created_at)));

/** The animal's start date: cycle start, else purchase date. */
export const startDate = (a: Row): string | null => a.cycle_start ?? a.purchase_date ?? null;

/** Weight points for the chart: the purchase weight first (if known), then every weighing. */
export function weightPoints(a: Row, weights: Row[]) {
  const pts: { date: string; kg: number }[] = [];
  const start = a.purchase_date ?? a.cycle_start;
  if (a.initial_weight_kg && start) pts.push({ date: start, kg: Number(a.initial_weight_kg) });
  for (const w of byDate(weights)) pts.push({ date: w.date, kg: Number(w.weight_kg) });
  return pts;
}

/** Latest weight, weight gained and average daily gain (kg/day) from the recorded points. */
export function growth(a: Row, weights: Row[]) {
  const pts = weightPoints(a, weights);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const latest = last?.kg ?? null;
  const gain = first && last && pts.length > 1 ? last.kg - first.kg : null;
  const days = first && last ? daysBetween(first.date, last.date) : 0;
  const adg = gain !== null && days > 0 ? gain / days : null;
  return { latest, gain, adg, lastDate: last?.date ?? null };
}

/** Day of the feeding cycle (1-based, capped at its length) and days remaining. Null when no start date. */
export function cycle(a: Row, today = todayBD()) {
  const start = startDate(a);
  if (!start) return null;
  const length = Number(a.cycle_days) || 120;
  const day = Math.min(Math.max(daysBetween(start, today) + 1, 0), length);
  return { day, length, remaining: length - day, pct: Math.round((day / length) * 100) };
}

/** Sum of cost_bdt over log rows. */
export const totalCost = (logs: Row[]) => logs.reduce((s, l) => s + Number(l.cost_bdt || 0), 0);

/** Format kg with at most one decimal. */
export const kg = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 10) / 10} kg`);
