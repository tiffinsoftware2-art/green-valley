import type { Request } from "express";
import { z } from "zod";

/** First IP of x-forwarded-for (the frontend / proxy appends the visitor's address), else the socket address. */
export function clientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || (req.headers["x-real-ip"] as string | undefined) || req.socket.remoteAddress || "unknown";
}

/** First validation message of a Zod error. */
export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";

/** Form checkboxes arrive as "on" (HTML) or true (JSON). */
export const isOn = (v: unknown) => v === "on" || v === true || v === "true";

/** Body of a request as a plain object (never null/array). */
export const bodyOf = (req: Request): Record<string, unknown> =>
  req.body && typeof req.body === "object" && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};
