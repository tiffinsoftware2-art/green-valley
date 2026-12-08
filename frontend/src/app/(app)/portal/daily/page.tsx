import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { bdt, dateOnly } from "@/lib/format";
import { todayBD, totalCost } from "@/lib/cattle";
import { selectedAnimal } from "@/lib/portal-cattle";
import { ParamDate } from "@/components/portal/controls";
import { AnimalPicker, Card, DataTable, NoAnimals } from "@/components/portal/ui";

export const metadata = { title: "Daily log — Trishal Green Valley" };

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export default async function DailyLog({ searchParams }: { searchParams: Promise<{ animal?: string; date?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick, date: askedDate } = await searchParams;
  const { animal: a, logs, options } = await selectedAnimal(pick);
  if (!a) return <NoAnimals />;

  const days = [...new Set(logs.map((l) => String(l.date)))].sort().reverse(); // newest first
  const date = isDate(askedDate) ? askedDate! : days[0] ?? todayBD();
  const rows = logs.filter((l) => l.date === date).sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)));
  const notes = rows.map((r) => r.note).filter(Boolean);

  return (
    <>
      <AnimalPicker value={a.id} options={options} reset={["date"]} />
      <Card title="Daily feed & expense register">
        <ParamDate name="date" label="Date" value={date} />
        {days.length > 0 && (
          <p className="tp-days">
            <small>Recorded days:</small>{" "}
            {days.slice(0, 14).map((d) => (
              <Link key={d} className={`tp-btn tp-btn-sm${d === date ? " tp-btn-solid" : ""}`} href={`/portal/daily?animal=${a.id}&date=${d}`} scroll={false}>
                {dateOnly(d)}
              </Link>
            ))}
          </p>
        )}
        {rows.length === 0 ? (
          <p className="tp-muted">No record for {dateOnly(date)}.</p>
        ) : (
          <>
            <DataTable
              heads={["Feed / activity", "Quantity", "Cost"]}
              rows={[
                ...rows.map((r) => [r.item, r.quantity ?? "—", bdt(r.cost_bdt)]),
                [<b key="t">Total</b>, "", <b key="c">{bdt(totalCost(rows))}</b>],
              ]}
            />
            {notes.length > 0 && <p>{notes.join(" · ")}</p>}
          </>
        )}
      </Card>
      <Card title="All recorded costs for this animal">
        <p>{bdt(totalCost(logs))} over {days.length} recorded day{days.length === 1 ? "" : "s"}.</p>
      </Card>
    </>
  );
}
