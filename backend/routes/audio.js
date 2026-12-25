import { Router } from "express";
import { protect } from "../middlewares/authMiddleware.js";
import { requirePremium } from "../middlewares/premiumMiddleware.js";
import { deviceAccess } from "../services/audioPurchase.js";
import { createMeditationSigner, practiceLink } from "../services/loryaneR2.mjs";
import { getParisCalendarDate } from "../utils/parisDate.js";

const router = Router();
const expiresInSeconds = 30 * 60;

// Le lien est confidentiel. Ne pas le mettre en cache, même côté proxy.
router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

function unavailable(res) {
  return res.status(503).json({
    success: false,
    message: "L’audio est temporairement indisponible.",
  });
}

// Reprend les droits existants des comptes connectés, y compris la fondatrice.
// Une panne RevenueCat ne doit pas être interprétée comme un abonnement expiré.
function checkAccess(req, res, next) {
  req.freshEntitlement = true;
  return requirePremium(req, res, (error) => error ? unavailable(res) : next());
}

// Aucune identité de compte fournie par le client ne suffit pour lire un audio.
async function authorize(req, res, next) {
  if (!Object.hasOwn(req.body ?? {}, "purchase")) return protect(req, res, () => checkAccess(req, res, next));
  if (req.get("authorization")) return res.status(400).json({ success: false });
  try {
    if (!(await deviceAccess(req.body.purchase))) return res.status(403).json({ success: false });
  } catch { return unavailable(res); }
  return next();
}

router.get("/status", (_req, res) => res.json({ audio: "r2-v1" }));

// Le client ne choisit ni la clé R2, ni la durée du lien, ni le mois.
router.post("/meditation", authorize, async (req, res) => {
  if (Object.keys(req.query).length || Object.keys(req.body ?? {}).some(k => k !== "purchase")) {
    return res.status(400).json({ success: false, message: "Aucun paramètre attendu." });
  }
  try {
    const { month } = getParisCalendarDate();
    // Initialisation à la demande : la configuration R2 ne conditionne pas
    // le démarrage du reste de l'API.
    const sign = createMeditationSigner();
    const url = await sign(month, expiresInSeconds);
    return res.json({ success: true, month, url, expiresInSeconds });
  } catch {
    // Ne jamais transmettre l'URL ou les secrets au journal des erreurs.
    return unavailable(res);
  }
});

export function practiceAllowed(id, today = getParisCalendarDate(), founder = false) {
  if (typeof id !== "string") return false;
  const month = today.year + "-" + String(today.month).padStart(2, "0");
  if (/^decouverte-2027-(0[1-9]|1[0-2])$/.test(id)) return founder || id === "decouverte-" + month;
  if (!/^2027-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(id)) return false;
  if (new Date(id + "T12:00:00Z").toISOString().slice(0, 10) !== id) return false;
  return founder || id <= month + "-" + String(today.day).padStart(2, "0");
}

router.post("/ritual", (req, res, next) => {
  const id = req.body?.trackId;
  if (typeof id !== "string" || Object.keys(req.query).length ||
      Object.keys(req.body).some(k => !["trackId","purchase"].includes(k))) return res.status(400).json({ success: false });
  if (id.startsWith("decouverte-") && !req.get("authorization") && !req.body.purchase) return next();
  return authorize(req, res, next);
}, async (req, res) => {
  const { trackId } = req.body;
  if (!practiceAllowed(trackId, getParisCalendarDate(), req.user?.role === "founder")) return res.status(404).json({ success: false });
  try {
    const url = await practiceLink(trackId);
    if (!url) return res.status(404).json({ success: false });
    return res.json({ success: true, trackId, url, expiresInSeconds });
  } catch { return unavailable(res); }
});

export default router;
