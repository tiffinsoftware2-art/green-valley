import express from "express";
import { syncAdminFromEnv } from "./auth";
import { FRONTEND_URL, HOST, IS_PROD, PORT, authSecret } from "./config";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { cattleRoutes } from "./routes/cattle";
import { mediaRoutes } from "./routes/media";
import { portalRoutes } from "./routes/portal";
import { publicRoutes } from "./routes/public";

authSecret(); // create data/.auth-secret now (if needed) instead of on the first login
await syncAdminFromEnv(); // ADMIN_EMAIL / ADMIN_PASSWORD from the server's .env, if set

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// The browser never calls this server directly: the frontend proxies /api, /files and /stream to it
// (see frontend/next.config.mjs), and its own server code calls it with the visitor's session token.
app.get("/health", (_req, res) => void res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/portal", portalRoutes);
app.use("/api/admin/cattle", cattleRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", publicRoutes);
app.use(mediaRoutes); // /files/:id, /photos/:id and /stream/:id/*

app.use((_req, res) => void res.status(404).json({ ok: false, message: "Not found." }));
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[backend] unhandled error", err);
  res.status(500).json({ ok: false, message: "Server error." });
});

app.listen(PORT, HOST, () => {
  console.log(`Backend API listening on http://${HOST}:${PORT} (${IS_PROD ? "production" : "development"}); frontend: ${FRONTEND_URL}`);
});
