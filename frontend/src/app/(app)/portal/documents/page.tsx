import { apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { dateOnly } from "@/lib/format";
import { Card, DataTable } from "@/components/portal/ui";

export const metadata = { title: "Documents — Trishal Green Valley" };

/** Your own files plus those shared with all investors, newest first. */
function DocTable({ docs }: { docs: Row[] }) {
  if (docs.length === 0) return <p className="tp-muted">Nothing uploaded yet.</p>;
  return (
    <DataTable
      heads={["Document", "Added", "Size", ""]}
      rows={docs.map((d) => [
        d.title,
        dateOnly(d.created_at),
        `${(d.size / 1024).toFixed(0)} KB`,
        <a key={d.id} className="tp-btn tp-btn-sm" href={`/files/${d.id}`} target="_blank" rel="noopener">Open</a>,
      ])}
    />
  );
}

export default async function Documents() {
  await requireUser(["investor"]);
  const [{ documents: reports }, { documents: docs }] = await Promise.all([
    apiGet<{ documents: Row[] }>("/api/portal/documents?kind=report"),
    apiGet<{ documents: Row[] }>("/api/portal/documents?kind=document"),
  ]);
  return (
    <>
      <Card title="Reports"><DocTable docs={reports} /></Card>
      <Card title="Document register"><p className="tp-muted">Agreements, invoices, certificates and statements.</p><DocTable docs={docs} /></Card>
    </>
  );
}
