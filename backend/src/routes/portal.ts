import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { requireAuth } from "../auth";
import { bodyOf, firstIssue } from "../util";

/** Everything the investor portal reads/writes. Always scoped to the signed-in investor. */
export const portalRoutes = Router();
portalRoutes.use(requireAuth("investor"));

portalRoutes.get("/investments", async (req, res) => {
  res.json({ investments: await db.list("investments", { user_id: req.user!.id }) });
});

/** Published updates, newest first (optional ?limit=). */
portalRoutes.get("/updates", async (req, res) => {
  const limit = Number(req.query.limit) || undefined;
  res.json({ updates: await db.list("project_updates", { published: true }, limit) });
});

portalRoutes.get("/tickets", async (req, res) => {
  res.json({ tickets: await db.list("tickets", { user_id: req.user!.id }) });
});

const ticketSchema = z.object({
  category: z.enum(["Investment", "Report", "Document", "Technical", "Other"]),
  subject: z.string().trim().min(3, "Subject is too short").max(120),
  message: z.string().trim().min(5, "Please describe your question").max(2000),
});
portalRoutes.post("/tickets", async (req, res) => {
  const parsed = ticketSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  await db.insert("tickets", { user_id: req.user!.id, ...parsed.data, status: "open", reply: null });
  res.json({ ok: true, message: "Ticket submitted. Our team will reply here." });
});

/** Documents of one kind: the investor's own plus those shared with all investors, newest first. */
portalRoutes.get("/documents", async (req, res) => {
  const kind = req.query.kind === "document" ? "document" : "report";
  const [mine, shared] = await Promise.all([
    db.list("documents", { kind, user_id: req.user!.id }),
    db.list("documents", { kind, user_id: null }),
  ]);
  const documents = [...mine, ...shared].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  res.json({ documents: documents.map(({ stored_name: _s, ...d }) => d) });
});

/**
 * The investor's own animals with all their records (weighings, daily feed/costs, photos, health).
 * One call so every portal tab can work from the same data. Photos are fetched separately via /photos/:id.
 */
portalRoutes.get("/cattle", async (req, res) => {
  const cattle = (await db.list("cattle", { user_id: req.user!.id })).sort((a, b) => String(a.tag).localeCompare(String(b.tag)));
  const per = await Promise.all(cattle.map(async ({ id: cattle_id }) => {
    const [weights, logs, photos, health] = await Promise.all([
      db.list("cattle_weights", { cattle_id }), db.list("cattle_logs", { cattle_id }),
      db.list("cattle_photos", { cattle_id }), db.list("cattle_health", { cattle_id }),
    ]);
    return { weights, logs, health, photos: photos.map(({ stored_name: _s, uploaded_by: _u, ...p }) => p) };
  }));
  res.json({
    cattle,
    weights: per.flatMap((p) => p.weights),
    logs: per.flatMap((p) => p.logs),
    photos: per.flatMap((p) => p.photos),
    health: per.flatMap((p) => p.health),
  });
});

/** Active cameras (the stream address stays on the server). Opening this page is recorded in the audit log. */
portalRoutes.get("/cameras", async (req, res) => {
  const cams = (await db.list("cameras", { active: true })).sort((a, b) => a.sort_order - b.sort_order);
  await db.insert("audit_log", { user_id: req.user!.id, action: "view_live", target: "live" });
  res.json({ cameras: cams.map(({ upstream_url: _u, ...c }) => c) });
});
