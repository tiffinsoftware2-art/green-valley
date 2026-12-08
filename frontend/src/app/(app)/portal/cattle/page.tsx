import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import { cycle, growth, kg, weightPoints } from "@/lib/cattle";
import { selectedAnimal } from "@/lib/portal-cattle";
import { AnimalPicker, Card, DataTable, Gallery, Metric, NoAnimals, WeightChart } from "@/components/portal/ui";

export const metadata = { title: "My cattle — Trishal Green Valley" };

const STATUS: Record<string, string> = { active: "Active", sold: "Sold", dead: "Died" };

export default async function MyCattle({ searchParams }: { searchParams: Promise<{ animal?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick } = await searchParams;
  const { animal: a, weights, photos, health, options } = await selectedAnimal(pick);
  if (!a) return <NoAnimals />;

  const g = growth(a, weights);
  const c = cycle(a);
  const lastHealth = health.slice().sort((x, y) => String(y.date).localeCompare(String(x.date)))[0];

  return (
    <>
      <AnimalPicker value={a.id} options={options} />
      <div className="tp-grid">
        <Metric label="Purchase price" value={bdt(a.purchase_price_bdt)} />
        <Metric label="Initial weight" value={kg(a.initial_weight_kg)} />
        <Metric label="Latest weight" value={kg(g.latest)} note={g.lastDate ? `Weighed ${dateOnly(g.lastDate)}` : undefined} />
        <Metric label="Average daily gain" value={g.adg === null ? "—" : `${g.adg.toFixed(2)} kg/day`} />
      </div>
      <Card title="Growth">
        <WeightChart points={weightPoints(a, weights)} />
        <small>Measured points only; no projected weights.</small>
      </Card>
      <Card title="Purchase evidence">
        <Gallery photos={photos.filter((p) => p.grp === "purchase")} empty="Purchase photos not uploaded yet." />
      </Card>
      <Card title="Animal details">
        <DataTable
          heads={["Field", "Value"]}
          rows={[
            ["Ear tag", a.tag],
            ["Shed", a.shed ?? "—"],
            ["Purchase date", dateOnly(a.purchase_date)],
            ["Breed / age", a.breed ?? "Awaiting verified record"],
            ["Status", STATUS[a.status] ?? a.status],
            ["Feeding cycle", c ? `Day ${c.day} of ${c.length}` : "Not started"],
            ["Latest health record", lastHealth ? `${lastHealth.item}: ${lastHealth.status} (${dateOnly(lastHealth.date)})` : "None recorded"],
            ...(a.status === "sold" && a.sale_price_bdt != null ? [["Sale price", bdt(a.sale_price_bdt)]] : []),
            ...(a.notes ? [["Notes", a.notes]] : []),
          ]}
        />
      </Card>
    </>
  );
}
