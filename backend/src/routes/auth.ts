import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import {
  clearThrottle, createFirstAdmin, getPasswordHash, hasUsers, requireAuth, seedDemoData, setPassword, signSession, throttled, verifyPassword,
} from "../auth";
import { IS_PROD } from "../config";
import { bodyOf, clientIp, firstIssue, isOn } from "../util";

export const authRoutes = Router();

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
const generic = { ok: false, message: "Incorrect email or password." };

/** Whether any account exists yet (decides between /setup and /login). */
authRoutes.get("/status", async (_req, res) => {
  res.json({ hasUsers: await hasUsers() });
});

/** Returns a session token; the frontend stores it in its own httpOnly cookie. */
authRoutes.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.json(generic);
  const { email, password } = parsed.data;

  const key = `${clientIp(req)}|${email}`;
  if (throttled(key)) return void res.json({ ok: false, message: "Too many attempts. Please wait 15 minutes and try again." });

  if (!(await hasUsers())) return void res.json({ ok: false, setup: true, message: "No accounts yet." });
  const user = await db.find("users", { email });
  // Always run a hash comparison so timing does not reveal whether the email exists.
  const hash = user ? await getPasswordHash(user.id) : null;
  const ok = hash ? await verifyPassword(password, hash) : (await verifyPassword(password, "scrypt$00$00"), false);
  if (!user || !ok || !user.active) return void res.json(generic);

  clearThrottle(key);
  const token = await signSession({ id: user.id, role: user.role, name: user.name });
  res.json({ ok: true, token, role: user.role, must_change_password: !!user.must_change_password });
});

/** The signed-in user (401 if the token is missing, expired, or the account is disabled). */
authRoutes.get("/me", requireAuth(), (req, res) => {
  res.json({ user: req.user });
});

const pwSchema = z.object({
  current: z.string().min(1),
  next: z.string().min(8, "New password must be at least 8 characters").max(200),
  confirm: z.string(),
}).refine((d) => d.next === d.confirm, { message: "Passwords do not match", path: ["confirm"] });

authRoutes.post("/change-password", requireAuth(), async (req, res) => {
  const u = req.user!;
  const parsed = pwSchema.safeParse(bodyOf(req));
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  const hash = await getPasswordHash(u.id);
  if (!hash || !(await verifyPassword(parsed.data.current, hash))) return void res.json({ ok: false, message: "Current password is incorrect." });
  await setPassword(u.id, parsed.data.next);
  await db.update("users", u.id, { must_change_password: false });
  res.json({ ok: true, message: "Password updated." });
});

const setupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(10, "Password must be at least 10 characters").max(200),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, { message: "Passwords do not match", path: ["confirm"] });

/** First-run only: creates the admin account and signs it in. */
authRoutes.post("/setup", async (req, res) => {
  if (await hasUsers()) return void res.json({ ok: false, alreadySetUp: true, message: "Setup is already done." });
  const body = bodyOf(req);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) return void res.json({ ok: false, message: firstIssue(parsed.error) });
  const admin = await createFirstAdmin(parsed.data.name, parsed.data.email, parsed.data.password);
  if (!admin) return void res.json({ ok: false, alreadySetUp: true, message: "Setup is already done." });
  if (isOn(body.demo) && !IS_PROD) await seedDemoData();
  const token = await signSession({ id: admin.id, role: admin.role, name: admin.name });
  res.json({ ok: true, token, role: admin.role });
});
