import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import { cycle, kg, startDate, totalCost, weightPoints } from "@/lib/cattle";
import { selectedAnimal } from "@/lib/portal-cattle";
import { CsvButton, ParamSelect, PrintButton } from "@/components/portal/controls";
import { AnimalPicker, Card, DataTable, Gallery, NoAnimals, WeightChart } from "@/components/portal/ui";

export const metadata = { title: "Monthly reports — Trishal Green Valley" };

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default async function Monthly({ searchParams }: { searchParams: Promise<{ animal?: string; month?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick, month: askedMonth } = await searchParams;
  const { animal: a, weights, logs, photos, options } = await selectedAnimal(pick);
  if (!a) return <NoAnimals />;

  const start = startDate(a);
  if (!start) {
    return (
      <>
        <AnimalPicker value={a.id} options={options} />
        <Card title="Monthly analysis"><p className="tp-muted">The feeding cycle start has not been recorded for {a.tag} yet.</p></Card>
      </>
    );
  }

  // Months are 30-day windows from the cycle start.
  const months = Math.max(1, Math.ceil((Number(a.cycle_days) || 120) / 30));
  const current = Math.min(months, Math.max(1, Math.ceil((cycle(a)?.day ?? 1) / 30)));
  const m = Math.min(months, Math.max(1, Number(askedMonth) || current));
  const from = addDays(start, (m - 1) * 30);
  const to = addDays(start, m * 30); // exclusive
  const inMonth = (d: string) => d >= from && d < to;

  const all = weightPoints(a, weights);
  const before = all.filter((p) => p.date < from).pop();
  const within = all.filter((p) => inMonth(p.date));
  const chartPts = before ? [before, ...within] : within;
  const opening = before ?? within[0];
  const closing = within[within.length - 1];
  const gain = opening && closing && closing !== opening ? closing.kg - opening.kg : null;

  const monthLogs = logs.filter((l) => inMonth(String(l.date)));
  const cost = totalCost(monthLogs);
  const byItem = new Map<string, number>();
  for (const l of monthLogs) byItem.set(l.item, (byItem.get(l.item) ?? 0) + Number(l.cost_bdt || 0));
  const perKg = gain && gain > 0 ? Math.round(cost / gain) : null;

  const monthPhotos = photos.filter((p) => p.grp === "monthly" && (new RegExp(`month\\s*${m}\\b`, "i").test(p.label) || inMonth(String(p.created_at).slice(0, 10))));
  const hasData = within.length > 0 || monthLogs.length > 0 || monthPhotos.length > 0;

  const csv: (string | number)[][] = [
    ["Animal", "Month", "From", "To", "Opening kg", "Closing kg", "Gain kg", "Total expense BDT", "Cost per kg gained BDT"],
    [a.tag, m, from, addDays(to, -1), opening?.kg ?? "", closing?.kg ?? "", gain ?? "", cost, perKg ?? ""],
    [],
    ["Date", "Item", "Quantity", "Cost BDT"],
    ...monthLogs.slice().sort((x, y) => String(x.date).localeCompare(String(y.date))).map((l) => [l.date, l.item, l.quantity ?? "", l.cost_bdt]),
  ];

  return (
    <>
      <AnimalPicker value={a.id} options={options} reset={["month"]} />
      <Card title={`Monthly analysis · ${a.tag} · Month ${m}`}>
        <ParamSelect name="month" label="Month" value={String(m)}
          options={Array.from({ length: months }, (_, i) => ({ value: String(i + 1), label: `Month ${i + 1}` }))} />
        <p className="tp-muted">{dateOnly(from)} – {dateOnly(addDays(to, -1))}</p>
        {!hasData ? <p>No verified data for this month.</p> : (
          <>
            <WeightChart points={chartPts} />
            <DataTable
              heads={["Metric", "Recorded"]}
              rows={[
                ["Opening weight", opening ? `${kg(opening.kg)} (${dateOnly(opening.date)})` : "—"],
                ["Closing weight", closing ? `${kg(closing.kg)} (${dateOnly(closing.date)})` : "—"],
                ["Weight gain", gain === null ? "—" : kg(gain)],
                ...[...byItem].map(([item, v]) => [item, bdt(v)]),
                [<b key="t">Total expense</b>, <b key="c">{bdt(cost)}</b>],
                ["Cost per kg gained", perKg === null ? "—" : bdt(perKg)],
              ]}
            />
            <p className="tp-actions">
              <CsvButton filename={`${a.tag}-month${m}.csv`} rows={csv} /> <PrintButton />
            </p>
          </>
        )}
      </Card>
      <Card title="Monthly evidence">
        <Gallery photos={monthPhotos} empty={`No Month ${m} photos uploaded yet.`} />
      </Card>
    </>
  );
}
