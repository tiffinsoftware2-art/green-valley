import type { Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { selectedAnimal } from "@/lib/portal-cattle";
import { AnimalPicker, Card, Gallery, NoAnimals } from "@/components/portal/ui";

export const metadata = { title: "Weekly photos — Trishal Green Valley" };

const oldestFirst = (a: Row, b: Row) => String(a.created_at).localeCompare(String(b.created_at));

export default async function WeeklyPhotos({ searchParams }: { searchParams: Promise<{ animal?: string }> }) {
  await requireUser(["investor"]);
  const { animal: pick } = await searchParams;
  const { animal: a, photos, options } = await selectedAnimal(pick);
  if (!a) return <NoAnimals />;

  const weekly = photos.filter((p) => p.grp === "weekly").sort(oldestFirst);
  const other = photos.filter((p) => p.grp === "other").sort(oldestFirst);
  return (
    <>
      <AnimalPicker value={a.id} options={options} />
      <Card title="Weekly photo evidence">
        <Gallery photos={weekly} empty="No weekly photos uploaded yet." />
      </Card>
      {other.length > 0 && (
        <Card title="Other photos">
          <Gallery photos={other} />
        </Card>
      )}
    </>
  );
}
