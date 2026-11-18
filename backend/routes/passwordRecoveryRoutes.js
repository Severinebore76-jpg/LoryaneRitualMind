import express from "express";
import { rateLimit } from "express-rate-limit";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createPasswordRecoveryHandlers } from "../controllers/passwordRecoveryController.js";

const publicDirectory = fileURLToPath(new URL("../public/password-recovery/", import.meta.url));

export function createPasswordRecoveryRouter({ service, limits = {} } = {}) {
  const router = express.Router();
  const handlers = createPasswordRecoveryHandlers(service);
  const common = { windowMs: 20 * 60_000, standardHeaders: "draft-8", legacyHeaders: false, message: { message: "Trop de demandes. Réessayez dans quelques minutes." } };
  const ipLimiter = rateLimit({ ...common, limit: limits.ip ?? 10 });
  const emailLimiter = rateLimit({ ...common, limit: limits.email ?? 3,
    keyGenerator(req) {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "invalid";
      return createHash("sha256").update(email).digest("hex");
    },
  });
  const resetLimiter = rateLimit({ ...common, limit: limits.reset ?? 10 });
  router.post("/forgot-password", ipLimiter, emailLimiter, handlers.forgot);
  router.post("/reset-password", resetLimiter, handlers.reset);
  router.use((req, res, next) => {
    if (!req.path.startsWith("/reset-password")) return next();
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" });
    next();
  });
  router.get("/reset-password", (_req, res) => res.sendFile("index.html", { root: publicDirectory }));
  router.get("/reset-password/reset.js", (_req, res) => res.sendFile("reset.js", { root: publicDirectory }));
  router.get("/reset-password/reset.css", (_req, res) => res.sendFile("reset.css", { root: publicDirectory }));
  return router;
}
