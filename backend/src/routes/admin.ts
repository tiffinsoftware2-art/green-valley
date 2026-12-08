import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { db } from "../db";
import { FRONTEND_URL } from "../config";
import { generateTempPassword, requireAuth, setPassword } from "../auth";
import { CATEGORIES, STAGES } from "../constants";
import { planEmailConfigured, sendInvestorCredentialsEmail } from "../email";
import { ALLOWED_LABEL, MAX_BYTES, deleteStored, storeUpload } from "../files";
import { planKeys } from "../plans";
import { clearSetting, getSetting, setSetting } from "../settings";
import { parsePublicVideo } from "../video";
import { bodyOf, firstIssue, isOn } from "../util";
import { deleteCattlePhotoFiles } from "./cattle";

/** Admin panel API. Staff may use the shared sections; everything else is admin only. */
export const adminRoutes = Router();

const staff = requireAuth("staff", "admin");
const adminOnly = requireAuth("admin");

const VISIT_STATUSES = ["new", "contacted", "scheduled", "done", "cancelled"];

// ---------------------------------------------------------------- visit requests (staff + admin)
adminRoutes.get("/overview", staff, async (_req, res) => {
  const [visits, openTickets, investors] = await Promise.all([
    db.list("visit_requests"), db.list("tickets", { status: "open" }), db.list("users", { role: "investor" }),
  ]);
  res.json({ visits, openTicketCount: openTickets.length, investorCount: investors.length });
});

adminRoutes.patch("/visits/:id", staff, async (req, res) => {
  const status = String(bodyOf(req).status ?? "");
  if (!VISIT_STATUSES.includes(status)) return void res.status(400).json({ ok: false, message: "Invalid status." });
  await db.update("visit_requests", String(req.params.id), { status });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- project updates (staff + admin)
adminRoutes.get("/updates", staff, async (_req, res) => {
  res.json({ updates: await db.list("project_updates") });
});

const updateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(3000),
  progress_pct: z.coerce.number().int().min(0).max(100),
});
adminRoutes.post("/updates", staff, async (req, res) => {
  const body = bodyOf(req);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  await db.insert("project_updates", { ...parsed.data, published: isOn(body.published) });
  res.json({ ok: true, message: "Update saved." });
});
adminRoutes.post("/updates/:id/toggle", staff, async (req, res) => {
  const id = String(req.params.id);
  const row = await db.get("project_updates", id);
  if (row) await db.update("project_updates", id, { published: !row.published });
  res.json({ ok: true });
});
adminRoutes.delete("/updates/:id", staff, async (req, res) => {
  await db.remove("project_updates", String(req.params.id));
  res.json({ ok: true });
});

// ---------------------------------------------------------------- support tickets (staff + admin)
adminRoutes.get("/tickets", staff, async (_req, res) => {
  const [tickets, users] = await Promise.all([db.list("tickets"), db.list("users")]);
  const name = (id: string) => users.find((u) => u.id === id)?.name ?? "Unknown";
  res.json({ tickets: tickets.map((t) => ({ ...t, user_name: name(t.user_id) })) });
});
adminRoutes.post("/tickets/:id/reply", staff, async (req, res) => {
  const body = bodyOf(req);
  const reply = String(body.reply ?? "").trim().slice(0, 2000);
  const close = isOn(body.close);
  if (!reply && !close) return void res.json({ ok: true });
  await db.update("tickets", String(req.params.id), { ...(reply ? { reply } : {}), status: close ? "closed" : "answered" });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- investors (admin)
adminRoutes.get("/investors", adminOnly, async (_req, res) => {
  const [users, investments] = await Promise.all([db.list("users", { role: "investor" }), db.list("investments")]);
  res.json({ users, investments });
});

const investorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  mobile: z.string().trim().max(20).optional(),
});

/** The login link put in e-mails: the address the admin is using (sent by the frontend), else FRONTEND_URL. */
function loginUrlFrom(body: Record<string, unknown>) {
  try {
    const u = new URL(String(body.loginUrl ?? ""));
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
  } catch { /* fall through */ }
  return `${FRONTEND_URL}/login`;
}

/** E-mails login details to an investor. Returns "sent", "failed" or "off" (no e-mail configured). */
async function emailCredentials(opts: { to: string; name: string; password: string; reason: "new" | "reset"; loginUrl: string }) {
  if (!planEmailConfigured()) return "off" as const;
  try {
    await sendInvestorCredentialsEmail(opts);
    return "sent" as const;
  } catch (err) {
    console.error("[credentials] e-mail failed", err);
    return "failed" as const;
  }
}

/** Admin-facing result line. The password is always shown once, so it can be shared by hand if e-mail failed. */
function credentialsNote(mailed: "sent" | "failed" | "off" | null, email: string, temp: string) {
  const pw = `Temporary password (shown once): ${temp}`;
  if (mailed === "sent") return `Login details e-mailed to ${email}. ${pw}`;
  if (mailed === "failed") return `E-mail to ${email} FAILED — share the login yourself. ${pw}`;
  if (mailed === "off") return `E-mail is not set up (GMAIL_USER / GMAIL_APP_PASSWORD) — share the login yourself. ${pw}`;
  return `${pw} — share it securely.`;
}

adminRoutes.post("/investors", adminOnly, async (req, res) => {
  const body = bodyOf(req);
  const parsed = investorSchema.safeParse(body);
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  if (await db.find("users", { email: parsed.data.email })) return void res.json({ ok: false, message: "That email already has an account." });
  const temp = generateTempPassword();
  const created = await db.insert("users", {
    ...parsed.data, mobile: parsed.data.mobile || null, role: "investor", active: true, must_change_password: true,
  });
  await setPassword(created.id, temp);
  const mailed = isOn(body.send_email)
    ? await emailCredentials({ to: created.email, name: created.name, password: temp, reason: "new", loginUrl: loginUrlFrom(body) })
    : null;
  res.json({ ok: true, message: `Account created. ${credentialsNote(mailed, created.email, temp)}` });
});

adminRoutes.post("/users/:id/toggle-active", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) return void res.json({ ok: true }); // never lock yourself out
  const row = await db.get("users", id);
  if (row) await db.update("users", id, { active: !row.active });
  res.json({ ok: true });
});

/**
 * Permanently deletes an investor: their login, investments, support tickets, personal documents and cattle records
 * (including the stored files). Shared documents (visible to all investors) are kept.
 */
adminRoutes.delete("/investors/:id", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  const row = await db.get("users", id);
  if (!row || row.role !== "investor") return void res.json({ ok: true }); // never delete admin/staff accounts from here
  const docs = await db.list("documents", { user_id: id });
  const cattle = await db.list("cattle", { user_id: id });
  await deleteCattlePhotoFiles(cattle.map((c) => c.id));
  await db.remove("users", id); // foreign keys cascade to credentials, investments, tickets, documents, cattle (+ their records)
  for (const d of docs) await deleteStored(d.stored_name);
  await db.insert("audit_log", { user_id: req.user!.id, action: "delete_investor", target: `${row.email} (${row.name})` });
  res.json({ ok: true });
});

adminRoutes.post("/users/:id/reset-password", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  const body = bodyOf(req);
  const row = await db.get("users", id);
  if (!row) return void res.json({ ok: false, message: "User not found." });
  const temp = generateTempPassword();
  await setPassword(id, temp);
  await db.update("users", id, { must_change_password: true });
  const mailed = isOn(body.send_email) && row.role === "investor"
    ? await emailCredentials({ to: row.email, name: row.name, password: temp, reason: "reset", loginUrl: loginUrlFrom(body) })
    : null;
  res.json({ ok: true, message: `Password reset. ${credentialsNote(mailed, row.email, temp)}` });
});

// ---------------------------------------------------------------- investments (admin)
const isoDate = z.union([z.literal(""), z.iso.date("Enter a valid date.")]).optional();

const investmentSchema = z.object({
  user_id: z.string().min(1),
  plan: z.enum(planKeys, "Select the package the investor purchased."),
  start_date: isoDate,
  category: z.enum(CATEGORIES as [string, ...string[]]),
  amount_bdt: z.coerce.number().int().min(1).max(10_000_000_000),
  stage: z.enum(STAGES as [string, ...string[]]),
  next_review: z.string().optional(),
});
adminRoutes.post("/investments", adminOnly, async (req, res) => {
  const parsed = investmentSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  const owner = await db.get("users", parsed.data.user_id);
  if (!owner || owner.role !== "investor") return void res.json({ ok: false, message: "Select a valid investor." });
  await db.insert("investments", {
    ...parsed.data, next_review: parsed.data.next_review || null, start_date: parsed.data.start_date || null,
    distributions_bdt: 0, status: "active",
  });
  res.json({ ok: true, message: "Investment recorded." });
});

const editSchema = z.object({
  plan: z.union([z.literal(""), z.enum(planKeys)], "Select a valid package.").optional(),
  start_date: isoDate,
  stage: z.enum(STAGES as [string, ...string[]]),
  distributions_bdt: z.coerce
    .number("Distributions must be a number.")
    .int("Distributions must be a whole number of taka.")
    .min(0, "Distributions cannot be negative.")
    .max(10_000_000_000, "Distributions amount is too large."),
  next_review: z.string().optional(),
});
adminRoutes.patch("/investments/:id", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  const p = editSchema.safeParse(bodyOf(req));
  if (!p.success) return void res.json({ ok: false, message: firstIssue(p.error) });
  if (!(await db.get("investments", id))) return void res.json({ ok: false, message: "Investment not found." });
  await db.update("investments", id, {
    plan: p.data.plan || null, start_date: p.data.start_date || null,
    stage: p.data.stage, distributions_bdt: p.data.distributions_bdt, next_review: p.data.next_review || null,
    status: p.data.stage === "Closed" ? "closed" : "active",
  });
  res.json({ ok: true, message: "Saved." });
});

// ---------------------------------------------------------------- documents & reports (staff + admin)
adminRoutes.get("/documents", staff, async (_req, res) => {
  const [docs, users, log] = await Promise.all([
    db.list("documents"), db.list("users", { role: "investor" }), db.list("audit_log", { action: "download" }),
  ]);
  const downloads: Record<string, number> = {};
  for (const l of log) downloads[l.target] = (downloads[l.target] ?? 0) + 1;
  res.json({
    allowed: ALLOWED_LABEL,
    documents: docs.map(({ stored_name: _s, ...d }) => ({ ...d, downloads: downloads[d.id] ?? 0 })),
    investors: users.map((u) => ({ id: u.id, name: u.name, email: u.email })),
  });
});

const docSchema = z.object({
  title: z.string().trim().min(2, "Title is too short").max(150),
  kind: z.enum(["report", "document"]),
  audience: z.string().min(1), // "all" or an investor id
});
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

adminRoutes.post(
  "/documents",
  staff,
  (req: Request, res: Response, next: NextFunction) =>
    upload.single("file")(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") return void res.json({ ok: false, message: "File is larger than 15 MB." });
      if (err) return next(err);
      next();
    }),
  async (req, res) => {
    const parsed = docSchema.safeParse(bodyOf(req));
    if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
    let user_id: string | null = null;
    if (parsed.data.audience !== "all") {
      const owner = await db.get("users", parsed.data.audience);
      if (!owner || owner.role !== "investor") return void res.json({ ok: false, message: "Select a valid investor." });
      user_id = owner.id;
    }
    const f = req.file;
    const stored = await storeUpload(f ? { name: f.originalname, size: f.size, buffer: f.buffer } : undefined);
    if ("error" in stored) return void res.json({ ok: false, message: stored.error });
    await db.insert("documents", {
      title: parsed.data.title, kind: parsed.data.kind, user_id, uploaded_by: req.user!.id,
      file_name: stored.file_name, stored_name: stored.stored_name, mime: stored.mime, size: stored.size,
    });
    res.json({ ok: true, message: "Uploaded." });
  },
);

adminRoutes.delete("/documents/:id", staff, async (req, res) => {
  const doc = await db.get("documents", String(req.params.id));
  if (doc) {
    await db.remove("documents", doc.id);
    await deleteStored(doc.stored_name);
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------- public video + cameras (admin)
adminRoutes.get("/live", adminOnly, async (_req, res) => {
  const [video, cameras] = await Promise.all([getSetting("public_video_url"), db.list("cameras")]);
  res.json({ video, cameras: cameras.sort((a, b) => a.sort_order - b.sort_order) });
});

adminRoutes.put("/settings/public-video", adminOnly, async (req, res) => {
  const raw = String(bodyOf(req).url ?? "").trim();
  if (!raw) {
    await clearSetting("public_video_url");
    return void res.json({ ok: true, message: "Public video removed." });
  }
  if (!parsePublicVideo(raw)) return void res.json({ ok: false, message: "Use a YouTube or Vimeo link, or a direct https link ending in .mp4." });
  await setSetting("public_video_url", raw);
  res.json({ ok: true, message: "Public video saved. It appears on the home page within a minute." });
});

const cameraSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional(),
  upstream_url: z.string().trim().max(500),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
});
adminRoutes.post("/cameras", adminOnly, async (req, res) => {
  const parsed = cameraSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  let u: URL;
  try { u = new URL(parsed.data.upstream_url); } catch { return void res.json({ ok: false, message: "Enter a valid stream address (http://…/index.m3u8)." }); }
  if (u.protocol !== "http:" && u.protocol !== "https:") return void res.json({ ok: false, message: "Only http/https HLS addresses are supported." });
  if (u.username || u.password) return void res.json({ ok: false, message: "Do not put a username/password in the address. Keep camera logins inside the stream gateway config." });
  if (!/\.m3u8$/i.test(u.pathname)) return void res.json({ ok: false, message: "The address must end in .m3u8 (an HLS playlist)." });
  if (/^169\.254\./.test(u.hostname)) return void res.json({ ok: false, message: "That address is not allowed." });
  await db.insert("cameras", { ...parsed.data, description: parsed.data.description || null, active: true });
  res.json({ ok: true, message: "Camera added." });
});
adminRoutes.post("/cameras/:id/toggle", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  const row = await db.get("cameras", id);
  if (row) await db.update("cameras", id, { active: !row.active });
  res.json({ ok: true });
});
adminRoutes.delete("/cameras/:id", adminOnly, async (req, res) => {
  await db.remove("cameras", String(req.params.id));
  res.json({ ok: true });
});
