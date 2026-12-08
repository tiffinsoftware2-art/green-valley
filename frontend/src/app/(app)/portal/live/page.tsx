import { apiGet, type Row } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import CameraPlayer from "@/components/CameraPlayer";

export const metadata = { title: "Live Farm — Trishal Green Valley" };

export default async function Live() {
  await requireUser(["investor"]);
  const { cameras: cams } = await apiGet<{ cameras: Row[] }>("/api/portal/cameras"); // also records the visit in the audit log
  return (
    <>
      <div className="panel-title"><small>LIVE FARM</small><h2>Live camera access</h2>
        <p>Streams are private to signed-in investors. If a camera shows offline, it reconnects automatically.</p></div>
      {cams.length === 0 ? <div className="empty">No cameras are available right now.</div> : (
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
    </>
  );
}
