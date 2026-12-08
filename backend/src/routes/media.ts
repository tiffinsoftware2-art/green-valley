import { Router } from "express";
import { db } from "../db";
import { getUser } from "../auth";
import { isInline, readStored } from "../files";

/** Authenticated file downloads and camera streams. Opened by the browser (via the frontend's /files and /stream paths). */
export const mediaRoutes = Router();

// Every download is authenticated and authorised here. Files are never served as static assets.
mediaRoutes.get("/files/:id", async (req, res) => {
  const user = await getUser(req);
  if (!user) return void res.status(401).send("Unauthorized");

  const doc = await db.get("documents", String(req.params.id));
  const allowed = doc && (user.role !== "investor" || doc.user_id === null || doc.user_id === user.id);
  if (!doc || !allowed) return void res.status(404).send("Not found"); // same answer for "missing" and "not yours"

  let data: Buffer;
  try { data = await readStored(doc.stored_name); } catch { return void res.status(404).send("Not found"); }

  await db.insert("audit_log", { user_id: user.id, action: "download", target: doc.id });
  res.set({
    "Content-Type": doc.mime,
    "Content-Length": String(data.length),
    "Content-Disposition": `${isInline(doc.mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(doc.file_name)}`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "Cache-Control": "private, no-store",
  });
  res.send(data);
});

// Cattle photos: the animal's owner, staff and admins only. Same "not found" answer for missing and "not yours".
mediaRoutes.get("/photos/:id", async (req, res) => {
  const user = await getUser(req);
  if (!user) return void res.status(401).send("Unauthorized");

  const photo = await db.get("cattle_photos", String(req.params.id));
  const animal = photo && (await db.get("cattle", photo.cattle_id));
  const allowed = animal && (user.role !== "investor" || animal.user_id === user.id);
  if (!photo || !allowed) return void res.status(404).send("Not found");

  let data: Buffer;
  try { data = await readStored(photo.stored_name); } catch { return void res.status(404).send("Not found"); }
  res.set({
    "Content-Type": photo.mime,
    "Content-Length": String(data.length),
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(photo.file_name)}`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "Cache-Control": "private, max-age=3600",
  });
  res.send(data);
});

// Authenticated pass-through to the camera gateway (MediaMTX / go2rtc / NVR HLS).
// The gateway address and any credentials stay on the server; the browser only ever sees /stream/<id>/...
const TYPES: Record<string, string> = {
  m3u8: "application/vnd.apple.mpegurl", ts: "video/mp2t", m4s: "video/mp4", mp4: "video/mp4",
  cmfv: "video/mp4", cmfa: "audio/mp4", aac: "audio/aac", m4a: "audio/mp4", mp3: "audio/mpeg",
};

mediaRoutes.get("/stream/:id/*path", async (req, res) => {
  const user = await getUser(req);
  if (!user) return void res.status(401).send("Unauthorized");

  const cam = await db.get("cameras", String(req.params.id));
  if (!cam || (!cam.active && user.role === "investor")) return void res.status(404).send("Not found");

  const path = (req.params as unknown as { path: string[] }).path;
  const rel = path.join("/");
  const ext = rel.split(".").pop()?.toLowerCase() ?? "";
  if (!/^[\w\-./]+$/.test(rel) || path.some((s) => s === ".." || s === "." || s === "") || !TYPES[ext])
    return void res.status(400).send("Bad request");

  let target: URL;
  const upstream = new URL(cam.upstream_url);
  if (rel === "live.m3u8") {
    target = upstream; // reserved name = the camera's main playlist
  } else {
    const baseDir = new URL("./", upstream);
    target = new URL(rel, baseDir);
    if (!target.href.startsWith(baseDir.href)) return void res.status(400).send("Bad request");
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    if (qs && /^\?[\w=&%.\-]*$/.test(qs)) target.search = qs;
  }

  let upstreamRes: Response;
  try {
    const range = req.headers.range;
    upstreamRes = await fetch(target, { signal: AbortSignal.timeout(10_000), headers: range ? { Range: range } : {} });
  } catch {
    return void res.status(502).send("Camera unavailable");
  }
  if (!upstreamRes.ok && upstreamRes.status !== 206) return void res.status(upstreamRes.status === 404 ? 404 : 502).send("Camera unavailable");

  res.status(upstreamRes.status).set({ "Content-Type": TYPES[ext], "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const h of ["content-length", "content-range", "accept-ranges"]) {
    const v = upstreamRes.headers.get(h);
    if (v) res.set(h, v);
  }
  // Buffer instead of piping so a camera hiccup can never leave a half-open socket.
  res.send(Buffer.from(await upstreamRes.arrayBuffer()));
});
