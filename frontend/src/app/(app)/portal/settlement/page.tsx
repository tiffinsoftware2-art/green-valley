import { requireUser } from "@/lib/auth";
import { bdt } from "@/lib/format";
import { totalCost } from "@/lib/cattle";
import { getCattle } from "@/lib/portal-cattle";
import { SettlementCalc } from "@/components/portal/controls";
import { Card, DataTable, NoAnimals } from "@/components/portal/ui";

export const metadata = { title: "Settlement — Trishal Green Valley" };

export default async function Settlement() {
  await requireUser(["investor"]);
  const data = await getCattle();
  if (data.cattle.length === 0) return <NoAnimals />;

  const n = data.cattle.length;
  const purchase = data.cattle.reduce((s, c) => s + Number(c.purchase_price_bdt || 0), 0);
  const recorded = totalCost(data.logs);
  const sold = data.cattle.filter((c) => c.status === "sold" && c.sale_price_bdt != null);

  return (
    <>
      <Card title="Settlement simulator">
        <p className="tp-notice">Illustration only. Purchase prices and costs come from the farm records; the sale price is your estimate.
          Loss allocation and funding responsibility are defined by your contract.</p>
        <SettlementCalc animals={n} purchaseTotal={purchase} recordedCostPerAnimal={recorded / n} />
      </Card>
      {sold.length > 0 && (
        <Card title="Recorded sales">
          <DataTable
            heads={["Animal", "Purchase price", "Recorded costs", "Sale price"]}
            rows={sold.map((c) => [
              c.tag, bdt(c.purchase_price_bdt), bdt(totalCost(data.logs.filter((l) => l.cattle_id === c.id))), bdt(c.sale_price_bdt),
            ])}
          />
        </Card>
      )}
    </>
  );
}
