import "server-only";
import { cache } from "react";
import { apiGet, type Row } from "@/lib/api";

export type CattleData = { cattle: Row[]; weights: Row[]; logs: Row[]; photos: Row[]; health: Row[] };

/** The signed-in investor's animals and all their records (once per request). */
export const getCattle = cache(() => apiGet<CattleData>("/api/portal/cattle"));

/** Like getCattle(), but an unreachable backend gives "no animals" instead of an error page (used by the layout). */
export async function getCattleSafe(): Promise<CattleData | null> {
  try { return await getCattle(); } catch { return null; }
}

/** The animal chosen with ?animal=<id> (else the first one) and only its records. */
export async function selectedAnimal(animalId?: string) {
  const data = await getCattle();
  const animal = data.cattle.find((c) => c.id === animalId) ?? data.cattle[0] ?? null;
  const mine = (rows: Row[]) => (animal ? rows.filter((r) => r.cattle_id === animal.id) : []);
  return {
    data,
    animal,
    weights: mine(data.weights),
    logs: mine(data.logs),
    photos: mine(data.photos),
    health: mine(data.health),
    options: data.cattle.map((c) => ({ value: c.id, label: c.tag })),
  };
}
