"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

/** The portal's tab bar. Keeps ?animal=… when switching tabs so the chosen animal stays selected. */
export function TabNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const animal = useSearchParams().get("animal");
  return (
    <nav className="tp-tabs" aria-label="Portal sections">
      {items.map((i) => {
        const active = i.href === "/portal" ? path === "/portal" : path.startsWith(i.href);
        const href = animal ? `${i.href}?animal=${encodeURIComponent(animal)}` : i.href;
        return <Link key={i.href} href={href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>{i.label}</Link>;
      })}
    </nav>
  );
}

/** Sets one ?param=value in the URL (other params kept; `reset` ones removed). */
function useSetParam() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  return (name: string, value: string, reset: string[] = []) => {
    const q = new URLSearchParams(params.toString());
    if (value) q.set(name, value); else q.delete(name);
    for (const r of reset) q.delete(r);
    router.push(`${path}?${q.toString()}`, { scroll: false });
  };
}

/** A labelled dropdown that changes a URL parameter (animal, month…). */
export function ParamSelect({ name, label, value, options, reset }: {
  name: string; label: string; value: string; options: { value: string; label: string }[]; reset?: string[];
}) {
  const set = useSetParam();
  return (
    <label className="tp-label">{label}{" "}
      <select className="tp-select" value={value} onChange={(e) => set(name, e.target.value, reset)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** A labelled date input that changes a URL parameter. */
export function ParamDate({ name, label, value }: { name: string; label: string; value: string }) {
  const set = useSetParam();
  return (
    <label className="tp-label">{label}{" "}
      <input className="tp-input tp-date" type="date" value={value} onChange={(e) => e.target.value && set(name, e.target.value)} />
    </label>
  );
}

/** Downloads the given rows as a CSV file (built in the browser). */
export function CsvButton({ filename, rows }: { filename: string; rows: (string | number)[][] }) {
  const download = () => {
    const cell = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = rows.map((r) => r.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <button type="button" className="tp-btn" onClick={download}>Download CSV report</button>;
}

export function PrintButton() {
  return <button type="button" className="tp-btn" onClick={() => window.print()}>Print / Save PDF</button>;
}

const taka = (n: number) => "৳" + Math.round(n).toLocaleString("en-IN");

/**
 * Settlement illustration: the investor enters an expected sale price; purchase totals and costs come from the
 * farm records. Profit is split 50/50 between the investor and Green Valley.
 */
export function SettlementCalc({ animals, purchaseTotal, recordedCostPerAnimal }: {
  animals: number; purchaseTotal: number; recordedCostPerAnimal: number;
}) {
  const [sale, setSale] = useState("");
  const [feed, setFeed] = useState(String(Math.round(recordedCostPerAnimal)));
  const [ops, setOps] = useState("0");
  const num = (s: string) => Math.max(0, Number(s) || 0);
  const cost = purchaseTotal + animals * (num(feed) + num(ops));
  const sales = animals * num(sale);
  const profit = sales - cost;
  const share = Math.max(0, profit) / 2;
  return (
    <>
      <label className="tp-label">Expected sale price per animal (BDT)
        <input className="tp-input" type="number" min={0} inputMode="numeric" value={sale} placeholder="e.g. 165000" onChange={(e) => setSale(e.target.value)} />
      </label>
      <label className="tp-label">Full-cycle feed cost per animal (BDT)
        <input className="tp-input" type="number" min={0} inputMode="numeric" value={feed} onChange={(e) => setFeed(e.target.value)} />
        <small>Pre-filled with the costs recorded so far: {taka(recordedCostPerAnimal)} per animal.</small>
      </label>
      <label className="tp-label">Full-cycle other cost per animal (BDT)
        <input className="tp-input" type="number" min={0} inputMode="numeric" value={ops} onChange={(e) => setOps(e.target.value)} />
      </label>
      <div className="tp-scroll">
        <table className="tp-table">
          <thead><tr><th>Item</th><th>Amount</th></tr></thead>
          <tbody>
            <tr><td>Purchase cost ({animals} animal{animals === 1 ? "" : "s"})</td><td>{taka(purchaseTotal)}</td></tr>
            <tr><td>Total cost</td><td>{taka(cost)}</td></tr>
            <tr><td>Sale proceeds</td><td>{taka(sales)}</td></tr>
            <tr><td><b>Net profit / loss</b></td><td><b>{taka(profit)}</b></td></tr>
            <tr><td>Investor profit 50%</td><td>{taka(share)}</td></tr>
            <tr><td>Green Valley profit 50%</td><td>{taka(share)}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
