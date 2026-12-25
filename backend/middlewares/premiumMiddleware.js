import { hasRevenueCatPremium } from "../services/revenueCat.js";

export async function requirePremium(req, res, next) {
  try {
    if (req.user.role === "founder") return next();

    if (!(await hasRevenueCatPremium(req.user.loryaneId, { fresh: req.freshEntitlement === true }))) {
      return res.status(403).json({ message: "Un abonnement Loryane+ actif est requis." });
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
