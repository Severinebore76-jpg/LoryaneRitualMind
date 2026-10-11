import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import http from "node:http";
import test from "node:test";
import { createRequire } from "node:module";

const { version: serviceVersion } = createRequire(import.meta.url)("../package.json");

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
    FOUNDER_EMAIL: "  SeverineBore@icloud.com ",
    PORT: "5050",
  });

  assert.deepEqual([...config.corsOrigins], [
    "https://loryane.com",
    "https://app.loryane.com",
  ]);
  assert.equal(config.founderEmail, "severinebore@icloud.com");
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
    headers: { Origin: "https://example.invalid" },
  });
  assert.equal(blockedOrigin.status, 403);
  assert.equal(blockedOrigin.headers["x-powered-by"], undefined);

  const traversal = await httpRequest(
    address.port,
    "/api/rituals/%2e%2e%2f%2e%2e%2fpackage"
  );
  assert.equal(traversal.status, 404);
  assert.doesNotMatch(traversal.body, /dependencies|mongoose|express-rate-limit/);

  const health = await httpRequest(address.port, "/api/health");
  assert.equal(health.status, 503);
  assert.deepEqual(JSON.parse(health.body), {
    status: "degraded",
    service: "loryane-api",
    version: serviceVersion,
    database: "unavailable",
  });
  assert.equal(health.headers["cache-control"], "no-store");
  assert.match(health.headers["x-request-id"], /^[0-9a-f-]{36}$/);
});

test("les parcours essentiels de compte et l’accès fondatrice restent fonctionnels", async (context) => {
  process.env.MONGO_URI = "mongodb://127.0.0.1:27017/loryane-test";
  process.env.JWT_SECRET = "t".repeat(32);
  process.env.REVENUECAT_SECRET_API_KEY = "sk_test_revenuecat";

  const { default: app } = await import("../server.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  assert.equal(typeof address, "object");

  const originalMethods = {
    create: User.create,
    deleteOne: User.deleteOne,
    exists: User.exists,
    findById: User.findById,
    findByIdAndUpdate: User.findByIdAndUpdate,
    findOne: User.findOne,
    fetch: globalThis.fetch,
  };
  context.after(() => {
    User.create = originalMethods.create;
    User.deleteOne = originalMethods.deleteOne;
    User.exists = originalMethods.exists;
    User.findById = originalMethods.findById;
    User.findByIdAndUpdate = originalMethods.findByIdAndUpdate;
    User.findOne = originalMethods.findOne;
    globalThis.fetch = originalMethods.fetch;
  });

  let storedUser;
  const identityCollection = {
    updateOne: async () => ({ modifiedCount: 0 }),
    findOne: async () => ({
      loryaneId: storedUser.loryaneId,
      role: storedUser.role,
    }),
  };
  User.exists = async () => null;
  User.create = async (input) => {
    storedUser = {
      constructor: { collection: identityCollection },
      _id: "507f1f77bcf86cd799439011",
      loryaneId: "c640bf77-12e4-4fef-a7c2-432a7ced2430",
      avatar: null,
      isFreemium: true,
      role: "user",
      ...input,
    };
    return storedUser;
  };

  const registration = await httpRequest(address.port, "/api/auth/register", {
    method: "POST",
    body: {
      email: "  Fondatrice@Example.com ",
      password: "mot-de-passe-tres-solide",
      pseudo: " Loryane ",
      role: "founder",
      isFreemium: false,
    },
  });
  assert.equal(registration.status, 201);
  const registrationBody = JSON.parse(registration.body);
  assert.equal(registrationBody.user.email, "fondatrice@example.com");
  assert.equal(registrationBody.user.pseudo, "Loryane");
  assert.equal(registrationBody.user.role, "user");
  assert.equal(registrationBody.user.isFreemium, true);
  assert.equal("password" in registrationBody.user, false);
  assert.match(registrationBody.token, /^[\w-]+\.[\w-]+\.[\w-]+$/);
  assert.notEqual(storedUser.password, "mot-de-passe-tres-solide");
  assert.match(storedUser.password, /^\$2/);

  User.findOne = () => ({ select: async () => storedUser });
  const badLogin = await httpRequest(address.port, "/api/auth/login", {
    method: "POST",
    body: {
      email: "fondatrice@example.com",
      password: "mot-de-passe-incorrect",
    },
  });
  assert.equal(badLogin.status, 401);

  const login = await httpRequest(address.port, "/api/auth/login", {
    method: "POST",
    body: {
      email: "fondatrice@example.com",
      password: "mot-de-passe-tres-solide",
    },
  });
  assert.equal(login.status, 200);
  const loginBody = JSON.parse(login.body);
  assert.equal(loginBody.user.loryaneId, storedUser.loryaneId);
  assert.equal("password" in loginBody.user, false);

  const unauthenticatedPremium = await httpRequest(
    address.port,
    "/api/rituals/today/premium"
  );
  assert.equal(unauthenticatedPremium.status, 401);

  storedUser.role = "founder";
  User.findById = () => ({ select: async () => storedUser });
  const founderPremium = await httpRequest(
    address.port,
    "/api/rituals/today/premium",
    { headers: { Authorization: `Bearer ${loginBody.token}` } }
  );
  assert.equal(founderPremium.status, 200);
  assert.equal(JSON.parse(founderPremium.body).success, true);

  let receivedUpdate;
  User.findByIdAndUpdate = async (_id, update) => {
    receivedUpdate = update;
    Object.assign(storedUser, update);
    return storedUser;
  };
  const update = await httpRequest(address.port, "/api/auth/profile", {
    method: "PUT",
    headers: { Authorization: `Bearer ${loginBody.token}` },
    body: { pseudo: "Nouvelle Loryane", role: "user", isFreemium: false },
  });
  assert.equal(update.status, 200);
  assert.deepEqual(receivedUpdate, { pseudo: "Nouvelle Loryane" });
  assert.equal(JSON.parse(update.body).user.role, "founder");

  const protectedEmailUpdate = await httpRequest(
    address.port,
    "/api/auth/profile",
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${loginBody.token}` },
      body: { email: "autre-adresse@example.com" },
    }
  );
  assert.equal(protectedEmailUpdate.status, 403);
  assert.equal(storedUser.email, "fondatrice@example.com");

  const revenueCatDeletions = [];
  globalThis.fetch = async (url, options) => {
    revenueCatDeletions.push({ url: String(url), method: options?.method });
    return { ok: true, status: 200 };
  };
  let databaseDeletion;
  User.deleteOne = async (query) => {
    databaseDeletion = query;
    return { deletedCount: 1 };
  };

  const protectedDeletion = await httpRequest(address.port, "/api/auth/profile", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(protectedDeletion.status, 403);
  assert.equal(revenueCatDeletions.length, 0);
  assert.equal(databaseDeletion, undefined);

  storedUser.role = "user";
  const deletion = await httpRequest(address.port, "/api/auth/profile", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(deletion.status, 204);
  assert.equal(revenueCatDeletions.length, 2);
  assert.ok(revenueCatDeletions.every(({ method }) => method === "DELETE"));
  assert.ok(
    revenueCatDeletions.some(({ url }) =>
      url.endsWith(encodeURIComponent(storedUser.loryaneId))
    )
  );
  assert.ok(
    revenueCatDeletions.some(({ url }) =>
      url.endsWith(encodeURIComponent(storedUser.email))
    )
  );
  assert.deepEqual(databaseDeletion, { _id: storedUser._id });
});

function httpRequest(port, path, options = {}) {
  return new Promise((resolve, reject) => {
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const headers = { ...options.headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(body);
    }

    const request = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        headers,
        method: options.method ?? "GET",
      },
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
    request.end(body);
  });
}
