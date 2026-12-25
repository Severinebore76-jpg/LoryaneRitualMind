import { Router } from "express";
import { protect } from "../middlewares/authMiddleware.js";
import { requirePremium } from "../middlewares/premiumMiddleware.js";
import { createMeditationSigner } from "../services/loryaneR2.mjs";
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
    message: "La méditation audio est temporairement indisponible.",
  });
}

// Reprend les droits existants des comptes connectés, y compris la fondatrice.
// Une panne RevenueCat ne doit pas être interprétée comme un abonnement expiré.
function checkAccess(req, res, next) {
  return requirePremium(req, res, (error) => error ? unavailable(res) : next());
}

// Le client ne choisit ni la clé R2, ni la durée du lien, ni le mois.
router.post("/meditation", protect, checkAccess, async (req, res) => {
  if (Object.keys(req.query).length || (req.body && Object.keys(req.body).length)) {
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

export default router;
