import { normalizeEmail } from "../utils/accountValidation.js";
import { loadRecoveryMailConfiguration } from "../services/recoveryMail.js";

const DEFAULT_CORS_ORIGINS = [
  "https://loryane.com",
  "https://www.loryane.com",
];

export function loadEnvironment(environment = process.env) {
  const mongoUri = environment.MONGO_URI?.trim();
  const jwtSecret = environment.JWT_SECRET?.trim();
  const revenueCatSecret = environment.REVENUECAT_SECRET_API_KEY?.trim();
  const founderEmail = environment.FOUNDER_EMAIL?.trim()
    ? normalizeEmail(environment.FOUNDER_EMAIL)
    : null;

  if (!mongoUri) {
    throw new Error("La variable MONGO_URI est obligatoire.");
  }

  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error("JWT_SECRET doit contenir au moins 32 caractères.");
  }

  if (environment.NODE_ENV === "production" && !revenueCatSecret) {
    throw new Error("REVENUECAT_SECRET_API_KEY est obligatoire en production.");
  }

  if (/^(appl|goog)_/.test(revenueCatSecret ?? "")) {
    throw new Error("REVENUECAT_SECRET_API_KEY doit être une clé secrète, pas une clé SDK publique.");
  }

  const rawOrigins = environment.CORS_ORIGINS?.split(",") ?? DEFAULT_CORS_ORIGINS;
  const corsOrigins = new Set(rawOrigins.map((origin) => origin.trim()).filter(Boolean));
  const parsedPort = Number.parseInt(environment.PORT ?? "5050", 10);

  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65_535) {
    throw new Error("PORT doit être un entier compris entre 1 et 65535.");
  }

  return {
    corsOrigins,
    founderEmail,
    isProduction: environment.NODE_ENV === "production",
    jwtSecret,
    mongoUri,
    port: parsedPort,
    revenueCatSecret,
    publicApiOrigin: loadRecoveryMailConfiguration(environment).origin,
  };
}
