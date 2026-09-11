import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import { loadEnvironment } from "../config/env.js";
import User from "../models/User.js";
import {
  getRitualByDay,
  getRitualMonthKey,
} from "../services/dataLoader.js";
import {
  normalizeEmail,
  normalizePseudo,
  validatePassword,
} from "../utils/accountValidation.js";
import { getParisCalendarDate } from "../utils/parisDate.js";
import { isEntitlementActive } from "../services/revenueCat.js";

test("la configuration refuse les secrets absents ou trop courts", () => {
  assert.throws(() => loadEnvironment({}), /MONGO_URI/);
  assert.throws(
    () => loadEnvironment({ MONGO_URI: "mongodb://localhost/test", JWT_SECRET: "court" }),
    /32 caractères/
  );
  assert.throws(
    () =>
      loadEnvironment({
        NODE_ENV: "production",
        MONGO_URI: "mongodb://localhost/test",
        JWT_SECRET: "a".repeat(32),
      }),
    /REVENUECAT_SECRET_API_KEY/
  );
  assert.throws(
    () =>
      loadEnvironment({
        MONGO_URI: "mongodb://localhost/test",
        JWT_SECRET: "a".repeat(32),
        REVENUECAT_SECRET_API_KEY: "appl_public_key",
      }),
    /clé secrète/
  );
});

test("la configuration limite explicitement les origines web", () => {
  const config = loadEnvironment({
    MONGO_URI: "mongodb://localhost/test",
    JWT_SECRET: "a".repeat(32),
    CORS_ORIGINS: "https://loryane.com, https://app.loryane.com",
    PORT: "5050",
  });

  assert.deepEqual([...config.corsOrigins], [
    "https://loryane.com",
    "https://app.loryane.com",
  ]);
});

test("les entrées de compte sont normalisées et bornées", () => {
  assert.equal(normalizeEmail("  TEST@Example.COM "), "test@example.com");
  assert.equal(normalizePseudo("  Loryane  "), "Loryane");
  assert.equal(validatePassword("mot-de-passe-solide"), "mot-de-passe-solide");
  assert.throws(() => normalizeEmail("pas-un-email"), /invalide/);
  assert.throws(() => validatePassword("court"), /10 et 128/);
});

test("le mot de passe est exclu des lectures MongoDB par défaut", () => {
  assert.equal(User.schema.path("password").options.select, false);
  const identityIndex = User.schema.indexes().find(([fields]) => fields.loryaneId === 1);
  assert.equal(identityIndex?.[1].unique, true);
  assert.deepEqual(identityIndex?.[1].partialFilterExpression, {
    loryaneId: { $type: "string" },
  });
});

test("le chargeur bloque les traversées de répertoires", () => {
  assert.equal(getRitualByDay("../../package", 1), null);
  assert.equal(getRitualByDay("01_Janvier_Renaissance", 0), null);
  assert.match(getRitualMonthKey(1), /^01_/);
});

test("le jour éditorial suit le fuseau Europe/Paris", () => {
  assert.deepEqual(getParisCalendarDate(new Date("2026-07-31T22:30:00Z")), {
    year: 2026,
    month: 8,
    day: 1,
  });
  assert.deepEqual(getParisCalendarDate(new Date("2026-12-31T23:30:00Z")), {
    year: 2027,
    month: 1,
    day: 1,
  });
});

test("un droit RevenueCat expiré ne donne pas accès au contenu premium", () => {
  const now = Date.parse("2026-09-11T12:00:00Z");
  assert.equal(isEntitlementActive({ expires_date: null }, now), true);
  assert.equal(
    isEntitlementActive({ expires_date: "2026-09-12T12:00:00Z" }, now),
    true
  );
  assert.equal(
    isEntitlementActive({ expires_date: "2026-09-10T12:00:00Z" }, now),
    false
  );
  assert.equal(isEntitlementActive(undefined, now), false);
});

test("l’API bloque une origine inconnue et ne réexpose pas les fichiers internes", async (context) => {
  process.env.MONGO_URI = "mongodb://127.0.0.1:27017/loryane-test";
  process.env.JWT_SECRET = "t".repeat(32);
  process.env.CORS_ORIGINS = "https://loryane.com";

  const { default: app } = await import("../server.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  assert.equal(typeof address, "object");

  const blockedOrigin = await httpRequest(address.port, "/api/health", {
    Origin: "https://example.invalid",
  });
  assert.equal(blockedOrigin.status, 403);
  assert.equal(blockedOrigin.headers["x-powered-by"], undefined);

  const traversal = await httpRequest(
    address.port,
    "/api/rituals/%2e%2e%2f%2e%2e%2fpackage"
  );
  assert.equal(traversal.status, 404);
  assert.doesNotMatch(traversal.body, /dependencies|mongoose|express-rate-limit/);
});

function httpRequest(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: "127.0.0.1", port, path, headers, method: "GET" },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => {
          resolve({ status: response.statusCode, headers: response.headers, body });
        });
      }
    );
    request.on("error", reject);
    request.end();
  });
}
