import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getParisCalendarDate } from "../utils/parisDate.js";
import { createMeditationSigner } from "../services/loryaneR2.mjs";

// Processus de test isolé par node --test. Clés fictives, aucune connexion à R2,
// à la base de production ou à RevenueCat. Seul le serveur HTTP local est joint.
const localFetch = globalThis.fetch;
const config = {
  NODE_ENV: "test",
  MONGO_URI: "mongodb://127.0.0.1:27017/loryane-audio-test",
  JWT_SECRET: randomUUID(),
  REVENUECAT_SECRET_API_KEY: "sk_test_" + randomUUID(),
  R2_ACCOUNT_ID: "a".repeat(32),
  R2_ACCESS_KEY_ID: "b".repeat(32),
  R2_SECRET_ACCESS_KEY: "c".repeat(64),
  R2_BUCKET_NAME: "loryane-ritual-mind-audio",
};
const names = ["Janvier", "Fevrier", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Aout", "Septembre", "Octobre", "Novembre", "Decembre"];
const identities = new Map(
  ["active", "expired", "founder", "offline"].map((id) => [id, randomUUID()])
);
let server;
let endpoint;
let calls = 0;
const originalFind = User.findById;
const originalEnv = { ...process.env };

before(async () => {
  Object.assign(process.env, config);
  User.findById = (id) => ({
    select: async () => {
      if (!identities.has(id)) return null;
      const identity = {
        role: id === "founder" ? "founder" : "user",
        loryaneId: identities.get(id),
      };
      return { _id: id, tokenVersion: 0, ...identity, constructor: { collection: {
        updateOne: async () => ({}), findOne: async () => identity,
      } } };
    },
  });
  globalThis.fetch = async (target) => {
    calls++;
    const id = [...identities].find(([, uuid]) =>
      target === "https://api.revenuecat.com/v1/subscribers/" + uuid
    )?.[0];
    if (!id || id === "offline") return new Response(null, { status: 503 });
    const expires_date = id === "active" ? "2099-01-01T00:00:00Z" : "2000-01-01T00:00:00Z";
    return Response.json({ subscriber: { entitlements: {
      "Loryane Ritual Mind Pro": { expires_date },
    } } });
  };
  const { default: app } = await import("../server.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  endpoint = "http://127.0.0.1:" + server.address().port + "/api/audio/meditation";
});

after(async () => {
  globalThis.fetch = localFetch;
  User.findById = originalFind;
  if (server) await new Promise((resolve) => server.close(resolve));
  for (const key of Object.keys(config)) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

async function request(id, status, body, route = "meditation") {
  const headers = { "Content-Type": "application/json" };
  if (id) {
    headers.Authorization = "Bearer " + jwt.sign({ id, version: 0 }, config.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "1m" });
  }
  const res = await localFetch(endpoint.replace("meditation", route), {
    method: "POST", headers, body: JSON.stringify(body), redirect: "error",
  });
  assert.equal(res.status, status);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const data = await res.json();
  if (status !== 200) assert.equal("url" in data, false);
  return data;
}

function checkLink(href, month) {
  const url = new URL(href);
  assert.equal(url.origin, "https://" + config.R2_ACCOUNT_ID + ".r2.cloudflarestorage.com");
  const file = String(month).padStart(2, "0") + "_" + names[month-1] + ".mp3";
  assert.equal(url.pathname, "/" + config.R2_BUCKET_NAME + "/meditations/" + file);
  assert.equal(url.searchParams.get("X-Amz-Expires"), "1800");
  assert.ok(url.searchParams.has("X-Amz-Signature"));
  assert.ok(!href.includes(config.R2_SECRET_ACCESS_KEY));
}

test("sans session, aucun lien premium", () => request(null, 401));
test("compte sans droit actif, aucun lien", () => request("expired", 403));
test("abonnement actif, seul le mois courant est servi", async () => {
  const data = await request("active", 200);
  assert.equal(data.month, getParisCalendarDate().month);
  assert.equal(data.expiresInSeconds, 1800);
  checkLink(data.url, data.month);
});
test("la fondatrice conserve son accès sans consultation de RevenueCat", async () => {
  const previous = calls;
  const data = await request("founder", 200);
  assert.equal(calls, previous);
  checkLink(data.url, getParisCalendarDate().month);
});
test("la sélection de fichier par le client est refusée", () =>
  request("active", 400, { month: 7 }));
test("RevenueCat indisponible, erreur temporaire sans lien", () => request("offline", 503));
test("configuration R2 manquante, erreur temporaire sans lien", async () => {
  delete process.env.R2_SECRET_ACCESS_KEY;
  try { await request("founder", 503); }
  finally { process.env.R2_SECRET_ACCESS_KEY = config.R2_SECRET_ACCESS_KEY; }
});
test("les douze fichiers mensuels correspondent au catalogue", async () => {
  const sign = createMeditationSigner(config);
  for (let month = 1; month <= 12; month++) checkLink(await sign(month), month);
});

test("route déployable identifiable, sans information privée", async () => {
  const r = await localFetch(endpoint.replace("meditation","status"));
  assert.deepEqual(await r.json(), { audio: "r2-v1" });
});

test("lien quotidien réservé aux personnes autorisées, pas de chemin au choix", async () => {
  await request(null, 401, { trackId: "2027-01-03" }, "ritual");
  await request("expired", 403, { trackId: "2027-01-03" }, "ritual");
  await request("founder", 404, { trackId: "../../meditations" }, "ritual");
  await request("founder", 404, { trackId: "2027-02-29" }, "ritual");
  await request(null, 404, { trackId: "decouverte-../.." }, "ritual");
  await request("founder", 400, { trackId: "2027-01-03", file: "x" }, "ritual");
});
test("date d'origine pour une relecture, découverte du mois, aucun futur", async () => {
  const { practiceAllowed } = await import("../routes/audio.js");
  const today = { year: 2027, month: 3, day: 1 };
  for (const id of ["2027-01-01","2027-03-01","decouverte-2027-03"]) assert.ok(practiceAllowed(id, today));
  for (const id of ["2027-03-02","2027-02-29","decouverte-2027-01","2027-13-01"]) assert.ok(!practiceAllowed(id, today));
});
test("pratique manquante, panne, puis MP3 disponible et signé", async () => {
  const prev = globalThis.fetch;
  try {
    for (const [trackId, path] of [["2027-01-03","rituels/2027/01/03.mp3"],["decouverte-2027-01","decouvertes/2027/01.mp3"]]) {
      for (const status of [404, 403, 200]) {
        let head;
        globalThis.fetch = async req => { head = req; return new Response(null, {status, headers:{"content-length":"123456"}}); };
        const data = await request("founder",status === 403 ? 503 : status,{trackId},"ritual");
        assert.equal(head.method, "HEAD");
        assert.ok(head.url.endsWith("/" + path));
        if (status === 200) {
          assert.equal(data.trackId, trackId);
          assert.equal(new URL(data.url).pathname, "/" + config.R2_BUCKET_NAME + "/" + path);
          assert.ok(new URL(data.url).searchParams.has("X-Amz-Signature"));
        }
      }
    }
  } finally { globalThis.fetch = prev; }
});
test("ni un identifiant RevenueCat ni un justificatif inventé ne donnent accès", async () => {
  const customer = "$RCAnonymousID:" + "a".repeat(32);
  await request(null,403,{purchase:{customer}});
  await request(null,403,{purchase:{customer,store:"app_store",proof:"a".repeat(100)}});
  await request("founder",400,{purchase:{customer}});
});
test("preuve de la boutique liée à la transaction RevenueCat sans création de compte", async () => {
  const { deviceAccess } = await import("../services/audioPurchase.js");
  const previous = globalThis.fetch;
  const customer = "$RCAnonymousID:" + "a".repeat(32);
  const proof = "x".repeat(128);
  const exp = Date.now()+60000;
  const apple = async () => ({ productId:"monthly", transactionId:"123", bundleId:"com.loryane.ritualmind",
    environment:"Production", expiresDate:exp });
  const play = async () => ({ subscriptionState:"SUBSCRIPTION_STATE_ACTIVE", lineItems:[
    {productId:"monthly", latestSuccessfulOrderId:"123", expiryTime:new Date(exp).toISOString()}] });
  try {
    for (const store of ["app_store","play_store"]) {
      const record = {store,store_transaction_id:"123",is_sandbox:false};
      const entitlement = {expires_date:new Date(exp).toISOString(),product_identifier:"monthly"};
      globalThis.fetch = async () => Response.json({subscriber:{entitlements:{"Loryane Ritual Mind Pro":entitlement},
        subscriptions:{monthly:record}}});
      const run = () => deviceAccess({customer,proof,store}, apple, play);
      assert.equal(await run(), true);
      record.store_transaction_id = "456";
      assert.equal(await run(),false);
      record.store_transaction_id = "123";
      entitlement.expires_date = "2021-12-01T00:00:00Z";
      assert.equal(await run(),false);
    }
  } finally { globalThis.fetch = previous; }
});
