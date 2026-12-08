import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { api, apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import { byDate, cycle, growth, kg, todayBD, totalCost } from "@/lib/cattle";
import ActionForm from "@/components/FormMsg";
import ConfirmDeleteForm from "@/components/ConfirmDeleteForm";
import Field from "@/components/Field";
import { addCattleRecord, deleteCattle, deleteCattleRecord, updateCattle, uploadCattlePhoto } from "@/app/(app)/admin/actions";
import AnimalFields, { type InvestmentRef, type Investor } from "../AnimalFields";

export const metadata = { title: "Animal — Admin" };

const GROUPS: Record<string, string> = { purchase: "Purchase evidence", weekly: "Weekly", monthly: "Monthly", other: "Other" };

/** Delete button for one record of this animal. */
function DeleteRecord({ cid, kind, record, what }: { cid: string; kind: string; record: string; what: string }) {
  return <ConfirmDeleteForm action={deleteCattleRecord} id={cid} extra={{ kind, record }} label="Delete" confirmText={`Delete this ${what}?`} />;
}

export default async function AdminAnimal({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["staff", "admin"]);
  const { id } = await params;
  const res = await api<{ animal: Row; weights: Row[]; logs: Row[]; photos: Row[]; health: Row[] }>(`/api/admin/cattle/${encodeURIComponent(id)}`);
  if (res.status === 401) redirect("/login");
  if (res.status === 404) notFound();
  if (res.status !== 200) throw new Error(`Backend responded ${res.status}`);
  const { animal: a, weights, logs, photos, health } = res.data;
  const { investors, investments } = await apiGet<{ investors: Investor[]; investments: InvestmentRef[] }>("/api/admin/cattle");

  const isAdmin = user.role === "admin";
  const owner = investors.find((u) => u.id === a.user_id);
  const g = growth(a, weights);
  const c = cycle(a);
  const today = todayBD();
  const hidden = (kind: string) => <><input type="hidden" name="id" value={a.id} /><input type="hidden" name="kind" value={kind} /></>;

  return (
    <>
      <p><Link href="/admin/cattle">← All animals</Link></p>
      <div className="panel-title">
        <small>ANIMAL</small>
        <h2>{a.tag} <span className={`pill ${a.status === "active" ? "" : "off"}`}>{a.status}</span></h2>
        <p>Owner: <b>{owner ? `${owner.name} (${owner.email})` : "Unknown"}</b> · Shed {a.shed ?? "—"} · {a.breed ?? "breed not recorded"}</p>
      </div>

      <div className="stat-row">
        <div>Purchase price<b>{bdt(a.purchase_price_bdt)}</b></div>
        <div>Start weight<b>{kg(a.initial_weight_kg)}</b></div>
        <div>Latest weight<b>{kg(g.latest)}</b></div>
        <div>Weight gained<b>{g.gain === null ? "—" : `+${kg(g.gain)}`}</b></div>
        <div>Avg daily gain<b>{g.adg === null ? "—" : `${g.adg.toFixed(2)} kg/day`}</b></div>
        <div>Recorded costs<b>{bdt(totalCost(logs))}</b></div>
        <div>Cycle<b>{c ? `Day ${c.day} of ${c.length}` : "—"}</b></div>
      </div>

      <div className="cattle-sections">
        <section>
          <ActionForm action={addCattleRecord} submit="Record weight" className="panel-form">
            <h3>Weighings</h3>
            {hidden("weights")}
            <div className="form-cols">
              <Field label="Date" required><input name="date" type="date" required defaultValue={today} /></Field>
              <Field label="Weight (kg)" required><input name="weight_kg" type="number" step="0.1" min={0} required /></Field>
            </div>
            <Field label="Note"><input name="note" maxLength={300} placeholder="e.g. Day 30 weighing" /></Field>
          </ActionForm>
          {weights.length === 0 ? <div className="empty">No weighings yet.</div> : (
            <table className="data-table">
              <thead><tr><th>Date</th><th>Weight</th><th>Note</th><th></th></tr></thead>
              <tbody>{byDate(weights).reverse().map((w) => (
                <tr key={w.id}><td>{dateOnly(w.date)}</td><td>{kg(w.weight_kg)}</td><td>{w.note ?? ""}</td>
                  <td><DeleteRecord cid={a.id} kind="weights" record={w.id} what="weighing" /></td></tr>
              ))}</tbody>
            </table>
          )}
        </section>

        <section>
          <ActionForm action={addCattleRecord} submit="Add entry" className="panel-form">
            <h3>Daily feed & costs</h3>
            {hidden("logs")}
            <div className="form-cols">
              <Field label="Date" required><input name="date" type="date" required defaultValue={today} /></Field>
              <Field label="Item" required><input name="item" maxLength={60} required placeholder="e.g. Green grass, Medicine" /></Field>
              <Field label="Quantity"><input name="quantity" maxLength={30} placeholder="e.g. 12 kg" /></Field>
              <Field label="Cost (BDT)"><input name="cost_bdt" type="number" min={0} placeholder="e.g. 60" /></Field>
            </div>
            <Field label="Note"><input name="note" maxLength={300} placeholder="e.g. Water available, health normal" /></Field>
          </ActionForm>
          {logs.length === 0 ? <div className="empty">No feed or cost entries yet.</div> : (
            <div className="table-scroll"><table className="data-table">
              <thead><tr><th>Date</th><th>Item</th><th>Qty</th><th>Cost</th><th></th></tr></thead>
              <tbody>{byDate(logs).reverse().map((l) => (
                <tr key={l.id}><td>{dateOnly(l.date)}</td><td>{l.item}{l.note && <><br /><small>{l.note}</small></>}</td><td>{l.quantity ?? ""}</td><td>{bdt(l.cost_bdt)}</td>
                  <td><DeleteRecord cid={a.id} kind="logs" record={l.id} what="entry" /></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>

        <section>
          <ActionForm action={uploadCattlePhoto} submit="Upload photo" className="panel-form">
            <h3>Photos</h3>
            <input type="hidden" name="id" value={a.id} />
            <div className="form-cols">
              <Field label="Group" required>
                <select name="grp" defaultValue="weekly">
                  {Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Label" required hint="e.g. Front view, Ear tag, Week 3, Month 1 scale reading">
                <input name="label" maxLength={60} required />
              </Field>
            </div>
            <Field label="Photo (PNG or JPG, max 15 MB)" required><input name="file" type="file" accept=".png,.jpg,.jpeg" required /></Field>
          </ActionForm>
          {photos.length === 0 ? <div className="empty">No photos yet.</div> : (
            <div className="photo-grid">{photos.map((p) => (
              <figure key={p.id}>
                <a href={`/photos/${p.id}`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo, served by the backend */}
                  <img src={`/photos/${p.id}`} alt={p.label} loading="lazy" />
                </a>
                <figcaption><span><b>{p.label}</b><br /><small>{GROUPS[p.grp] ?? p.grp} · {dateOnly(p.created_at)}</small></span>
                  <DeleteRecord cid={a.id} kind="photos" record={p.id} what="photo" /></figcaption>
              </figure>
            ))}</div>
          )}
        </section>

        <section>
          <ActionForm action={addCattleRecord} submit="Add record" className="panel-form">
            <h3>Health & risk</h3>
            {hidden("health")}
            <div className="form-cols">
              <Field label="Date" required><input name="date" type="date" required defaultValue={today} /></Field>
              <Field label="Check / item" required><input name="item" maxLength={80} required placeholder="e.g. Vaccination, Vet check" /></Field>
              <Field label="Status" required><input name="status" maxLength={40} required placeholder="e.g. Done, Normal, Under treatment" /></Field>
            </div>
            <Field label="Action / note"><input name="action" maxLength={200} placeholder="e.g. FMD dose 1 given" /></Field>
          </ActionForm>
          {health.length === 0 ? <div className="empty">No health records yet.</div> : (
            <table className="data-table">
              <thead><tr><th>Date</th><th>Check</th><th>Status</th><th>Action</th><th></th></tr></thead>
              <tbody>{byDate(health).reverse().map((h) => (
                <tr key={h.id}><td>{dateOnly(h.date)}</td><td>{h.item}</td><td>{h.status}</td><td>{h.action ?? ""}</td>
                  <td><DeleteRecord cid={a.id} kind="health" record={h.id} what="health record" /></td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
      </div>

      {isAdmin && (
        <>
          <ActionForm action={updateCattle} submit="Save changes" className="panel-form" resetOnOk={false}>
            <h3>Edit animal</h3>
            <input type="hidden" name="id" value={a.id} />
            <AnimalFields a={a} investors={investors} investments={investments} />
          </ActionForm>
          <ConfirmDeleteForm
            action={deleteCattle}
            id={a.id}
            label="Delete animal"
            confirmText={`Permanently delete ${a.tag} with all its weighings, logs, photos and health records? This cannot be undone.`}
          />
        </>
      )}
    </>
  );
}
