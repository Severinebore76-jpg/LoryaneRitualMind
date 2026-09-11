import express from "express";

import { getTodayRitual } from "../controllers/ritualsController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { requirePremium } from "../middlewares/premiumMiddleware.js";

const router = express.Router();

// Compatibilité temporaire avec le binaire App Store 1.0.7, qui n'envoie pas
// encore de jeton sur cette route. À retirer après adoption de la 1.0.8.
router.get("/today", (req, res) => {
  res.set("Deprecation", "true");
  res.set("Sunset", "Wed, 11 Mar 2027 00:00:00 GMT");
  return getTodayRitual(req, res);
});
router.get("/today/premium", protect, requirePremium, getTodayRitual);

export default router;
