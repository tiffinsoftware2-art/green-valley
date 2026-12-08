import { requireUser } from "@/lib/auth";
import { dateOnly } from "@/lib/format";
import { selectedAnimal } from "@/lib/portal-cattle";
import { AnimalPicker, Card, DataTable, NoAnimals } from "@/components/portal/ui";

export const metadata = { title: "Health & risk — Trishal Green Valley" };

export default async function Health({ searchParams }: { searchParams: Promise<{ animal?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick } = await searchParams;
  const { animal: a, health, options } = await selectedAnimal(pick);
  if (!a) return <NoAnimals />;

  const rows = health.slice().sort((x, y) => String(y.date).localeCompare(String(x.date)));
  return (
    <>
      <AnimalPicker value={a.id} options={options} />
      <Card title="Health and risk register">
        {rows.length === 0
          ? <p className="tp-muted">No health records yet. Vet checks, vaccinations and treatments appear here once recorded.</p>
          : <DataTable heads={["Date", "Record", "Status", "Action"]} rows={rows.map((h) => [dateOnly(h.date), h.item, h.status, h.action ?? "—"])} />}
      </Card>
      <Card title="Animal status">
        <p>
          {a.status === "active" && "Active in the feeding cycle."}
          {a.status === "sold" && "Sold."}
          {a.status === "dead" && "This animal died. Contact support for details of how the loss is handled under your contract."}
        </p>
      </Card>
    </>
  );
}
