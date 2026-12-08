import Link from "next/link";
import { apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import ActionForm from "@/components/FormMsg";
import { createCattle } from "@/app/(app)/admin/actions";
import AnimalFields, { type InvestmentRef, type Investor } from "./AnimalFields";

export const metadata = { title: "Cattle — Admin" };

export default async function AdminCattle() {
  const user = await requireUser(["staff", "admin"]);
  const { cattle, investors, investments } = await apiGet<{ cattle: Row[]; investors: Investor[]; investments: InvestmentRef[] }>("/api/admin/cattle");
  const owner = (id: string) => investors.find((u) => u.id === id)?.name ?? "Unknown";

  return (
    <>
      <div className="panel-title">
        <small>CATTLE</small><h2>Animals & farm records</h2>
        <p>
          Each animal belongs to one investor, who sees it in their portal. Open an animal to record weighings,
          daily feed and costs, photos and health checks.{user.role !== "admin" && " Only admins can add or edit animals."}
        </p>
      </div>

      {user.role === "admin" && (
        <ActionForm action={createCattle} submit="Add animal" className="panel-form">
          <h3>Add an animal</h3>
          {investors.length === 0 && <p className="field-hint">Create an investor account first (Investors page).</p>}
          <AnimalFields investors={investors} investments={investments} />
        </ActionForm>
      )}

      <h3 className="list-title">All animals ({cattle.length})</h3>
      {cattle.length === 0 ? <div className="empty">No animals recorded yet.</div> : (
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Ear tag</th><th>Investor</th><th>Shed</th><th>Purchased</th><th>Price</th><th>Start weight</th><th>Status</th><th></th></tr></thead>
          <tbody>{cattle.map((c) => (
            <tr key={c.id}>
              <td><Link href={`/admin/cattle/${c.id}`}><b>{c.tag}</b></Link></td>
              <td>{owner(c.user_id)}</td>
              <td>{c.shed ?? "—"}</td>
              <td>{dateOnly(c.purchase_date)}</td>
              <td>{bdt(c.purchase_price_bdt)}</td>
              <td>{c.initial_weight_kg ? `${c.initial_weight_kg} kg` : "—"}</td>
              <td><span className={`pill ${c.status === "active" ? "" : "off"}`}>{c.status}</span></td>
              <td><Link className="mini-btn" href={`/admin/cattle/${c.id}`}>Open →</Link></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
