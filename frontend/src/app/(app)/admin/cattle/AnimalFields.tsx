import type { Row } from "@/lib/api";
import { bdt } from "@/lib/format";
import { planInfo } from "@/data/plans";
import Field from "@/components/Field";

export type Investor = { id: string; name: string; email: string };
export type InvestmentRef = { id: string; user_id: string; plan: string | null; category: string; amount_bdt: number };

/** "Capital Plan · Option 1 — ৳50,000" for the investment dropdown. */
export function investmentLabel(i: InvestmentRef) {
  const p = planInfo(i.plan);
  return `${p ? `${p.planName.replace("Green Valley ", "")} · ${p.name}` : i.category} — ${bdt(i.amount_bdt)}`;
}

/** Inputs for creating or editing an animal. `a` = the animal being edited (empty when creating). */
export default function AnimalFields({ a = {}, investors, investments }: { a?: Row; investors: Investor[]; investments: InvestmentRef[] }) {
  const owner = (id: string) => investors.find((u) => u.id === id)?.name ?? "Unknown";
  return (
    <>
      <div className="form-cols">
        <Field label="Investor (owner)" required>
          <select name="user_id" required defaultValue={a.user_id ?? ""}>
            <option value="" disabled>Select investor…</option>
            {investors.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
          </select>
        </Field>
        <Field label="Linked investment" hint="Optional. Must belong to the same investor.">
          <select name="investment_id" defaultValue={a.investment_id ?? ""}>
            <option value="">— none —</option>
            {investments.map((i) => <option key={i.id} value={i.id}>{owner(i.user_id)}: {investmentLabel(i)}</option>)}
          </select>
        </Field>
        <Field label="Ear tag" required hint="Unique, e.g. TGV-C-00001.">
          <input name="tag" required maxLength={40} defaultValue={a.tag ?? ""} placeholder="TGV-C-00001" />
        </Field>
        <Field label="Shed"><input name="shed" maxLength={40} defaultValue={a.shed ?? ""} placeholder="e.g. A" /></Field>
        <Field label="Breed / age"><input name="breed" maxLength={60} defaultValue={a.breed ?? ""} placeholder="e.g. Local, 2 years" /></Field>
        <Field label="Purchase date"><input name="purchase_date" type="date" defaultValue={a.purchase_date ?? ""} /></Field>
        <Field label="Purchase price (BDT)"><input name="purchase_price_bdt" type="number" min={0} defaultValue={a.purchase_price_bdt ?? ""} placeholder="e.g. 110000" /></Field>
        <Field label="Weight at purchase (kg)"><input name="initial_weight_kg" type="number" min={0} step="0.1" defaultValue={a.initial_weight_kg ?? ""} placeholder="e.g. 220" /></Field>
        <Field label="Cycle start" hint="Defaults to the purchase date."><input name="cycle_start" type="date" defaultValue={a.cycle_start ?? ""} /></Field>
        <Field label="Cycle length (days)"><input name="cycle_days" type="number" min={1} max={1000} defaultValue={a.cycle_days ?? 120} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={a.status ?? "active"}>
            <option value="active">Active</option><option value="sold">Sold</option><option value="dead">Dead</option>
          </select>
        </Field>
        <Field label="Sale price (BDT)" hint="Only once sold."><input name="sale_price_bdt" type="number" min={0} defaultValue={a.sale_price_bdt ?? ""} /></Field>
      </div>
      <Field label="Notes"><textarea name="notes" rows={2} maxLength={1000} defaultValue={a.notes ?? ""} /></Field>
    </>
  );
}
