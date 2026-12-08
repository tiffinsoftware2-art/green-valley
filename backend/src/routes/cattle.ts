import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { db, type Table } from "../db";
import { requireAuth } from "../auth";
import { MAX_BYTES, deleteStored, storeUpload } from "../files";
import { bodyOf, firstIssue } from "../util";

/**
 * Cattle tracking (admin panel). Mounted at /api/admin/cattle.
 * Admins create animals and decide who owns them; staff and admins record weighings, daily feed/costs, photos and health.
 */
export const cattleRoutes = Router();

const staff = requireAuth("staff", "admin");
const adminOnly = requireAuth("admin");

const STATUSES = ["active", "sold", "dead"] as const;
export const PHOTO_GROUPS = ["purchase", "weekly", "monthly", "other"] as const;

// Form fields arrive as strings; "" means "not given".
const blank = (v: unknown) => (v === "" || v === null ? undefined : v);
const date = (msg: string) => z.iso.date(msg);
const optDate = z.preprocess(blank, z.iso.date("Enter a valid date.").optional());
const optText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const money = (label: string) => z.coerce.number(`${label} must be a number.`).int(`${label} must be whole taka.`).min(0, `${label} cannot be negative.`).max(10_000_000_000);
const kg = z.coerce.number("Weight must be a number.").positive("Weight must be more than 0.").max(3000, "Weight looks too large.");

/** Photos are images only (PNG / JPG). */
const isImageName = (name: string) => /\.(png|jpe?g)$/i.test(name);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });
const oneFile = (req: Request, res: Response, next: NextFunction) =>
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") return void res.json({ ok: false, message: "Photo is larger than 15 MB." });
    if (err) return next(err);
    next();
  });

/** Deletes an animal's stored photo files (rows go with the animal through ON DELETE CASCADE). */
export async function deleteCattlePhotoFiles(cattleIds: string[]) {
  for (const cattle_id of cattleIds) {
    for (const p of await db.list("cattle_photos", { cattle_id })) await deleteStored(p.stored_name);
  }
}

// ---------------------------------------------------------------- list + one animal
cattleRoutes.get("/", staff, async (_req, res) => {
  const [cattle, users, investments] = await Promise.all([
    db.list("cattle"), db.list("users", { role: "investor" }), db.list("investments"),
  ]);
  res.json({
    cattle: cattle.sort((a, b) => String(a.tag).localeCompare(String(b.tag))),
    investors: users.map((u) => ({ id: u.id, name: u.name, email: u.email })),
    investments: investments.map((i) => ({ id: i.id, user_id: i.user_id, plan: i.plan, category: i.category, amount_bdt: i.amount_bdt })),
  });
});

cattleRoutes.get("/:id", staff, async (req, res) => {
  const animal = await db.get("cattle", String(req.params.id));
  if (!animal) return void res.status(404).json({ ok: false, message: "Animal not found." });
  const cattle_id = animal.id;
  const [weights, logs, photos, health] = await Promise.all([
    db.list("cattle_weights", { cattle_id }), db.list("cattle_logs", { cattle_id }),
    db.list("cattle_photos", { cattle_id }), db.list("cattle_health", { cattle_id }),
  ]);
  res.json({ animal, weights, logs, health, photos: photos.map(({ stored_name: _s, ...p }) => p) });
});

// ---------------------------------------------------------------- create / edit / delete an animal (admin)
const animalSchema = z.object({
  user_id: z.string().min(1, "Select the investor who owns this animal."),
  investment_id: optText(64),
  tag: z.string().trim().min(1, "Enter the ear tag.").max(40),
  shed: optText(40),
  breed: optText(60),
  purchase_date: optDate,
  purchase_price_bdt: z.preprocess(blank, money("Purchase price").optional()),
  initial_weight_kg: z.preprocess(blank, kg.optional()),
  cycle_start: optDate,
  cycle_days: z.preprocess(blank, z.coerce.number().int().min(1).max(1000).optional()),
  status: z.preprocess(blank, z.enum(STATUSES).optional()),
  sale_price_bdt: z.preprocess(blank, money("Sale price").optional()),
  notes: optText(1000),
});

/** Checks owner + optional investment; returns the row to store or an error message. */
async function animalRow(input: unknown, selfId?: string) {
  const p = animalSchema.safeParse(input);
  if (!p.success) return { error: firstIssue(p.error) };
  const d = p.data;
  const owner = await db.get("users", d.user_id);
  if (!owner || owner.role !== "investor") return { error: "Select a valid investor." };
  if (d.investment_id) {
    const inv = await db.get("investments", d.investment_id);
    if (!inv || inv.user_id !== owner.id) return { error: "That investment does not belong to this investor." };
  }
  const clash = await db.find("cattle", { tag: d.tag });
  if (clash && clash.id !== selfId) return { error: `Ear tag ${d.tag} is already used.` };
  return {
    row: {
      user_id: owner.id, investment_id: d.investment_id ?? null, tag: d.tag, shed: d.shed ?? null, breed: d.breed ?? null,
      purchase_date: d.purchase_date ?? null, purchase_price_bdt: d.purchase_price_bdt ?? 0,
      initial_weight_kg: d.initial_weight_kg ?? null, cycle_start: d.cycle_start ?? d.purchase_date ?? null,
      cycle_days: d.cycle_days ?? 120, status: d.status ?? "active", sale_price_bdt: d.sale_price_bdt ?? null, notes: d.notes ?? null,
    },
  };
}

cattleRoutes.post("/", adminOnly, async (req, res) => {
  const r = await animalRow(bodyOf(req));
  if ("error" in r) return void res.json({ ok: false, message: r.error });
  const created = await db.insert("cattle", r.row);
  res.json({ ok: true, message: `Animal ${created.tag} added.`, id: created.id });
});

cattleRoutes.patch("/:id", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  if (!(await db.get("cattle", id))) return void res.json({ ok: false, message: "Animal not found." });
  const r = await animalRow(bodyOf(req), id);
  if ("error" in r) return void res.json({ ok: false, message: r.error });
  await db.update("cattle", id, r.row);
  res.json({ ok: true, message: "Saved." });
});

cattleRoutes.delete("/:id", adminOnly, async (req, res) => {
  const id = String(req.params.id);
  const row = await db.get("cattle", id);
  if (row) {
    await deleteCattlePhotoFiles([id]);
    await db.remove("cattle", id); // weights, logs, photos, health go with it
    await db.insert("audit_log", { user_id: req.user!.id, action: "delete_cattle", target: row.tag });
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------- records (staff + admin)
const weightSchema = z.object({
  date: date("Enter the weighing date."),
  weight_kg: kg,
  note: optText(300),
});
const logSchema = z.object({
  date: date("Enter the date."),
  item: z.string().trim().min(1, "Enter the feed or expense item.").max(60),
  quantity: optText(30),
  cost_bdt: z.preprocess((v) => blank(v) ?? 0, money("Cost")),
  note: optText(300),
});
const healthSchema = z.object({
  date: date("Enter the date."),
  item: z.string().trim().min(1, "Enter what was checked (e.g. Vaccination).").max(80),
  status: z.string().trim().min(1, "Enter the status.").max(40),
  action: optText(200),
});

/** POST /:id/<kind> — adds one record to an existing animal. */
function addRecord(table: Table, schema: z.ZodType<Record<string, unknown>>, done: string) {
  return async (req: Request, res: Response) => {
    const cattle_id = String(req.params.id);
    if (!(await db.get("cattle", cattle_id))) return void res.json({ ok: false, message: "Animal not found." });
    const p = schema.safeParse(bodyOf(req));
    if (!p.success) return void res.json({ ok: false, message: firstIssue(p.error) });
    const row: Record<string, unknown> = { cattle_id };
    for (const [k, v] of Object.entries(p.data)) row[k] = v ?? null;
    await db.insert(table, row);
    res.json({ ok: true, message: done });
  };
}
cattleRoutes.post("/:id/weights", staff, addRecord("cattle_weights", weightSchema, "Weight recorded."));
cattleRoutes.post("/:id/logs", staff, addRecord("cattle_logs", logSchema, "Log entry added."));
cattleRoutes.post("/:id/health", staff, addRecord("cattle_health", healthSchema, "Health record added."));

const photoSchema = z.object({
  label: z.string().trim().min(1, "Enter a label (e.g. Front view, Week 3).").max(60),
  grp: z.enum(PHOTO_GROUPS, "Select the photo group."),
});
cattleRoutes.post("/:id/photos", staff, oneFile, async (req, res) => {
  const cattle_id = String(req.params.id);
  if (!(await db.get("cattle", cattle_id))) return void res.json({ ok: false, message: "Animal not found." });
  const p = photoSchema.safeParse(bodyOf(req));
  if (!p.success) return void res.json({ ok: false, message: firstIssue(p.error) });
  const f = req.file;
  if (f && !isImageName(f.originalname)) return void res.json({ ok: false, message: "Photos must be PNG or JPG." });
  const stored = await storeUpload(f ? { name: f.originalname, size: f.size, buffer: f.buffer } : undefined);
  if ("error" in stored) return void res.json({ ok: false, message: stored.error });
  await db.insert("cattle_photos", { cattle_id, ...p.data, ...stored, uploaded_by: req.user!.id });
  res.json({ ok: true, message: "Photo uploaded." });
});

/** DELETE /records/<kind>/<id> — removes one weighing, log entry, health record or photo. */
const RECORD_TABLES: Record<string, Table> = {
  weights: "cattle_weights", logs: "cattle_logs", health: "cattle_health", photos: "cattle_photos",
};
cattleRoutes.delete("/records/:kind/:id", staff, async (req, res) => {
  const table = RECORD_TABLES[String(req.params.kind)];
  if (!table) return void res.status(400).json({ ok: false, message: "Unknown record type." });
  const row = await db.get(table, String(req.params.id));
  if (row) {
    await db.remove(table, row.id);
    if (table === "cattle_photos") await deleteStored(row.stored_name);
  }
  res.json({ ok: true });
});
