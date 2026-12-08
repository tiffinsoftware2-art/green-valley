import Link from "next/link";
import { apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import { byDate, cycle, growth, kg, startDate, todayBD, totalCost, weightPoints } from "@/lib/cattle";
import { selectedAnimal } from "@/lib/portal-cattle";
import { AnimalPicker, Card, DataTable, Metric, WeightChart } from "@/components/portal/ui";

export const metadata = { title: "Overview — Trishal Green Valley" };

/** Next 30-day review of an animal's cycle after today. */
function nextMonthlyReview(a: Row, today: string) {
  const start = startDate(a);
  if (!start) return null;
  const c = cycle(a, today);
  if (!c || c.remaining <= 0) return null;
  const n = Math.floor((c.day - 1) / 30) + 1; // month number we are in
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n * 30);
  return { month: n + 1, date: d.toISOString().slice(0, 10) };
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ animal?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick } = await searchParams;
  const [sel, { investments: inv }] = await Promise.all([
    selectedAnimal(pick),
    apiGet<{ investments: Row[] }>("/api/portal/investments"),
  ]);
  const { data, animal, weights } = sel;
  const today = todayBD();

  const per = data.cattle.map((c) => ({ c, g: growth(c, data.weights.filter((w) => w.cattle_id === c.id)) }));
  const gained = per.reduce((s, p) => s + (p.g.gain ?? 0), 0);
  const purchase = data.cattle.reduce((s, c) => s + Number(c.purchase_price_bdt || 0), 0);

  const lastWeigh = byDate(data.weights).pop();
  const lastHealth = byDate(data.health).pop();
  const tagOf = (id: string) => data.cattle.find((c) => c.id === id)?.tag ?? "";
  const review = animal ? nextMonthlyReview(animal, today) : null;

  const active = inv.filter((i) => i.status === "active");
  const invested = inv.reduce((s, i) => s + Number(i.amount_bdt), 0);
  const dist = inv.reduce((s, i) => s + Number(i.distributions_bdt), 0);
  const nextInvReview = active.map((i) => i.next_review).filter((d) => d && d >= today).sort()[0];

  return (
    <>
      {data.cattle.length > 0 && (
        <>
          <div className="tp-grid">
            <Metric label="My cattle" value={data.cattle.length} />
            <Metric label="Purchase value" value={bdt(purchase)} />
            <Metric label="Weight gained" value={kg(gained)} />
            <Metric label="Operating costs" value={bdt(totalCost(data.logs))} note="Recorded so far" />
          </div>
          <div className="tp-two">
            <Card title="My cattle portfolio">
              <DataTable
                heads={["Animal", "Weight", "Gain"]}
                rows={per.map(({ c, g }) => [
                  <Link key={c.id} className="tp-btn tp-btn-sm" href={`/portal/cattle?animal=${c.id}`}>{c.tag}</Link>,
                  kg(g.latest),
                  g.gain === null ? "—" : `+${kg(g.gain)}`,
                ])}
              />
            </Card>
            <Card title="Growth overview">
              {animal && <AnimalPicker value={animal.id} options={sel.options} />}
              {animal && <WeightChart points={weightPoints(animal, weights)} />}
              <small>Measured points only; no projected weights.</small>
            </Card>
          </div>
          <div className="tp-grid">
            <Card title="Latest update">
              {lastWeigh ? <p>Weighing recorded for {tagOf(lastWeigh.cattle_id)}: {kg(lastWeigh.weight_kg)} · {dateOnly(lastWeigh.date)}</p> : <p className="tp-muted">No weighing recorded yet.</p>}
            </Card>
            <Card title="Next milestone">
              {review ? <p>Month {review.month} review for {animal!.tag} · {dateOnly(review.date)}</p> : <p className="tp-muted">No upcoming review in the current cycle.</p>}
            </Card>
            <Card title="Risk watch">
              {lastHealth ? <p>{tagOf(lastHealth.cattle_id)}: {lastHealth.item} — {lastHealth.status} · {dateOnly(lastHealth.date)}</p> : <p className="tp-muted">No health issues recorded.</p>}
            </Card>
          </div>
        </>
      )}
      {data.cattle.length === 0 && (
        <section className="tp-card">
          <h2>No animals recorded yet</h2>
          <p className="tp-muted">Your animals, their weights, feed, photos and health records appear here once the farm team records them.</p>
        </section>
      )}

      <div className="tp-grid">
        <Metric label="Total investment" value={bdt(invested)} note={`${inv.length} record(s)`} />
        <Metric label="Active packages" value={active.length} note={`${inv.length - active.length} closed`} />
        <Metric label="Distribution received" value={bdt(dist)} note="As recorded by the team" />
        <Metric label="Next investment review" value={nextInvReview ? dateOnly(nextInvReview) : "—"} />
      </div>
    </>
  );
}
