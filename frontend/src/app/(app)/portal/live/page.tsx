import { apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import CameraPlayer from "@/components/CameraPlayer";
import { Card } from "@/components/portal/ui";

export const metadata = { title: "Live Farm — Trishal Green Valley" };

export default async function Live() {
  await requireUser(["investor"]);
  const { cameras: cams } = await apiGet<{ cameras: Row[] }>("/api/portal/cameras"); // also records the visit in the audit log
  return (
    <Card title="Live farm · Private CCTV">
      <p className="tp-muted">Streams are private to signed-in investors. If a camera shows offline, it reconnects automatically.</p>
      {cams.length === 0 ? <div className="tp-photo tp-photo-empty" style={{ height: 260 }}>No cameras are connected right now.</div> : (
        <div className="camera-grid">
          {cams.map((c) => (
            <article key={c.id}>
              <CameraPlayer id={c.id} name={c.name} />
              <h3>{c.name}</h3>
              {c.description && <p>{c.description}</p>}
            </article>
          ))}
        </div>
      )}
    </Card>
  );
}
