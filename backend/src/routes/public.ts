import { Router } from "express";
import { db } from "../db";
import { emailConfigured, planEmailConfigured, sendPlanRequestEmail, sendVisitEmail } from "../email";
import { planFieldErrors, planRequestSchema } from "../planSchema";
import { rateLimit } from "../rateLimit";
import { getSetting } from "../settings";
import { saveVisitRequest } from "../visit-store";
import { fieldErrors, visitSchema } from "../visitSchema";
import { bodyOf, clientIp } from "../util";

export const publicRoutes = Router();

const sendFailed = {
  ok: false, code: "sendFailed",
  error: "Sorry, we couldn't send your request right now. Please try again shortly or contact us directly.",
};
const rateLimited = { ok: false, code: "rateLimited", error: "Too many requests. Please try again in a few minutes." };

// ---- farm visit request (public form) ----
publicRoutes.post("/visit", async (req, res) => {
  const body = bodyOf(req);

  // 1. Honeypot: bots fill the hidden "company" field. Pretend success, do nothing.
  if (typeof body.company === "string" && body.company.trim() !== "") return void res.json({ ok: true });

  // 2. Rate limit (in-memory, per instance).
  const ip = clientIp(req);
  const limit = rateLimit(ip);
  if (!limit.ok) return void res.status(429).set("Retry-After", String(limit.retryAfter)).json(rateLimited);

  const result = visitSchema.safeParse(body);
  if (!result.success) {
    return void res.status(400).json({
      ok: false, code: "checkFields", error: "Please check the highlighted fields.",
      // Message keys (frontend messages "visit.errors.<key>"), translated by the client.
      fieldErrors: fieldErrors(result.error),
    });
  }
  const visit = result.data;

  // 3. Save to the database (system of record; the admin panel reads from here).
  try {
    await saveVisitRequest({
      full_name: visit.name, mobile: visit.phone, email: visit.email || null, interest: visit.interest,
      visit_date: visit.preferredDate || null, guests: visit.guests, message: visit.message || null,
      organization: visit.organization || null, locale: visit.locale,
    });
  } catch (err) {
    console.error("[visit] database save failed", err);
    return void res.status(500).json(sendFailed);
  }

  // 4. Optional staff e-mail. A failure never fails the request.
  if (emailConfigured()) {
    try { await sendVisitEmail(visit, ip); } catch (err) { console.error("[visit] e-mail notification failed (request was saved)", err); }
  }
  res.json({ ok: true });
});

// ---- investment package request (public form; e-mail is the only delivery channel) ----
publicRoutes.post("/plan-request", async (req, res) => {
  const body = bodyOf(req);
  if (typeof body.company === "string" && body.company.trim() !== "") return void res.json({ ok: true });

  const ip = clientIp(req);
  const limit = rateLimit(`plan:${ip}`); // separate bucket from the visit form
  if (!limit.ok) return void res.status(429).set("Retry-After", String(limit.retryAfter)).json(rateLimited);

  const result = planRequestSchema.safeParse(body);
  if (!result.success) {
    return void res.status(400).json({
      ok: false, code: "checkFields", error: "Please check the highlighted fields.", fieldErrors: planFieldErrors(result.error),
    });
  }

  // A missing key or failed send must fail the request, otherwise the investor would think we received it.
  if (!planEmailConfigured()) {
    console.error("[plan-request] no e-mail provider is configured — cannot e-mail the request", { ...result.data, ip });
    return void res.status(500).json(sendFailed);
  }
  try {
    await sendPlanRequestEmail(result.data, ip);
  } catch (err) {
    console.error("[plan-request] e-mail failed", err, { ...result.data, ip });
    return void res.status(500).json(sendFailed);
  }
  res.json({ ok: true });
});

// ---- data the public website reads ----
/** Published project updates, newest first. */
publicRoutes.get("/public/updates", async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 4));
  const rows = await db.list("project_updates", { published: true }, limit);
  res.json({
    updates: rows.map((r) => ({
      id: String(r.id),
      date: String(r.created_at).slice(0, 10),
      title: String(r.title),
      text: String(r.body),
      percent: Math.min(100, Math.max(0, Number(r.progress_pct) || 0)),
    })),
  });
});

/** The public farm video link set in Admin → Live & Video (raw; the frontend validates before embedding). */
publicRoutes.get("/public/video", async (_req, res) => {
  res.json({ url: await getSetting("public_video_url") });
});
