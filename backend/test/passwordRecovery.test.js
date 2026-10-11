import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import http from "node:http";
import test from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { createPasswordRecoveryRouter } from "../routes/passwordRecoveryRoutes.js";
import { createPasswordRecoveryService, RECOVERY_MESSAGE, tokenDigest } from "../services/passwordRecovery.js";
import { createRecoveryMailer, loadRecoveryMailConfiguration, RecoveryUnavailableError, resetPasswordMail } from "../services/recoveryMail.js";
import { hashPassword } from "../utils/hashPassword.js";
import { comparePassword } from "../utils/comparePassword.js";
import generateToken from "../utils/generationToken.js";
import { protect } from "../middlewares/authMiddleware.js";
import { loginUser, updateUserProfile } from "../controllers/authController.js";

function fixture(options = {}) {
  let time = Date.parse("2026-10-10T12:00:00Z");
  const sent = [];
  const events = [];
  const calls = [];
  const record = { _id: "507f1f77bcf86cd799439011", email: "sev@example.com", loryaneId: "original-loryane-id", role: "founder", pseudo: "Sev", isFreemium: false, avatar: null, tokenVersion: 0, password: "old-hash" };
  function matches(query) {
    if (query.email !== undefined && query.email !== record.email) return false;
    if (query._id !== undefined && query._id !== record._id) return false;
    if (query.passwordResetHash !== undefined && query.passwordResetHash !== record.passwordResetHash) return false;
    if (query.passwordResetExpiresAt && !(record.passwordResetExpiresAt > query.passwordResetExpiresAt.$gt)) return false;
    return true;
  }
  function update(query, changes) {
    calls.push({ query, changes });
    if (!matches(query)) return null;
    Object.assign(record, changes.$set);
    for (const [key, increment] of Object.entries(changes.$inc ?? {})) record[key] = (record[key] ?? 0) + increment;
    for (const key of Object.keys(changes.$unset ?? {})) delete record[key];
    return { ...record };
  }
  const users = { findOneAndUpdate: async (query, changes) => update(query, changes), updateOne: async (query, changes) => update(query, changes) };
  const mailer = { origin: "https://loryaneritualmind.onrender.com", ensureReady: async () => {}, send: async (message) => { sent.push(message); }, ...options.mailer };
  const service = createPasswordRecoveryService({ users, mailer, now: () => time, responseDelayMs: 0, log: (event) => events.push(event), ...options.service });
  const token = () => new URL(sent.findLast((message) => message.subject.includes("Réinitialiser")).text.match(/https:\/\/[^\s]+/)[0]).hash.slice(7);
  return { service, record, users, mailer, sent, events, calls, token, advance: (milliseconds) => { time += milliseconds; } };
}

test("la récupération utilise un secret aléatoire, stocke seulement son empreinte et préserve le compte", async () => {
  const f = fixture();
  const before = { ...f.record };
  assert.equal(await f.service.request("sev@example.com"), RECOVERY_MESSAGE);
  await f.service.waitForIdle();
  assert.equal(f.sent.length, 1);
  const token = f.token();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(f.record.passwordResetHash, tokenDigest(token));
  assert.notEqual(f.record.passwordResetHash, token);
  assert.equal(f.record.passwordResetExpiresAt.getTime(), Date.parse("2026-10-10T12:20:00Z"));
  assert.match(f.sent[0].text, /reset-password#token=/);
  assert.doesNotMatch(f.sent[0].text, /\?token=/);
  assert.doesNotMatch(f.sent[0].html, /href=/);
  assert.equal(f.record.password, before.password);
  assert.equal(f.record.loryaneId, before.loryaneId);
  assert.equal(f.record.role, before.role);
});

test("une adresse inconnue obtient le même message sans e-mail ni nouveau compte", async () => {
  const f = fixture();
  assert.equal(await f.service.request("unknown@example.com"), RECOVERY_MESSAGE);
  await f.service.waitForIdle();
  assert.equal(f.sent.length, 0);
  assert.equal(f.record.passwordResetHash, undefined);
  assert.equal(f.record.email, "sev@example.com");
});

test("une nouvelle demande invalide le précédent lien", async () => {
  const f = fixture();
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const first = f.token();
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const second = f.token();
  assert.notEqual(first, second);
  await assert.rejects(f.service.reset(first, "password-new-valid"), /invalide ou a expiré/);
  await f.service.reset(second, "password-new-valid");
  assert.equal(f.record.tokenVersion, 1);
});

test("le nouveau mot de passe remplace l’ancien et le lien est à usage unique", async () => {
  const f = fixture();
  f.record.password = await hashPassword("password-old-valid");
  const stable = { id: f.record._id, loryaneId: f.record.loryaneId, role: f.record.role, pseudo: f.record.pseudo, isFreemium: f.record.isFreemium };
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const token = f.token();
  await f.service.reset(token, "password-new-valid");
  await f.service.waitForIdle();
  assert.equal(await comparePassword("password-old-valid", f.record.password), false);
  assert.equal(await comparePassword("password-new-valid", f.record.password), true);
  assert.equal(f.record.passwordResetHash, undefined);
  assert.equal(f.record.passwordResetExpiresAt, undefined);
  assert.equal(f.record.tokenVersion, 1);
  assert.deepEqual({ id: f.record._id, loryaneId: f.record.loryaneId, role: f.record.role, pseudo: f.record.pseudo, isFreemium: f.record.isFreemium }, stable);
  await assert.rejects(f.service.reset(token, "another-password-new"), /invalide ou a expiré/);
  assert.equal(f.sent.length, 2);
  assert.match(f.sent[1].subject, /a été modifié/);
  assert.doesNotMatch(f.sent[1].text, /password-new-valid|password-old-valid|reset-password#token/);
});

test("un lien expiré, malformé ou sans mot de passe valide ne modifie rien", async () => {
  const f = fixture();
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const token = f.token();
  await assert.rejects(f.service.reset(token, "court"), /10 et 128/);
  assert.equal(f.record.password, "old-hash");
  await assert.rejects(f.service.reset("a".repeat(63), "password-new-valid"), /invalide/);
  await assert.rejects(f.service.reset({ $gt: "" }, "password-new-valid"), /invalide/);
  f.advance(20 * 60_000);
  await assert.rejects(f.service.reset(token, "password-new-valid"), /invalide ou a expiré/);
  assert.equal(f.record.password, "old-hash");
  assert.equal(f.record.tokenVersion, 0);
});

test("deux utilisations simultanées ne peuvent réussir qu’une fois", async () => {
  const f = fixture({ service: { hash: async (password) => password } });
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const outcomes = await Promise.allSettled([f.service.reset(f.token(), "first-new-password"), f.service.reset(f.token(), "second-new-password")]);
  assert.equal(outcomes.filter(({ status }) => status === "fulfilled").length, 1);
  assert.equal(outcomes.filter(({ status }) => status === "rejected").length, 1);
  assert.equal(f.record.tokenVersion, 1);
});

test("l’indisponibilité globale des e-mails est explicite avant toute recherche de compte", async () => {
  const f = fixture({ mailer: { ensureReady: async () => { throw new RecoveryUnavailableError(); } } });
  await assert.rejects(f.service.request(f.record.email), /temporairement indisponible/);
  await assert.rejects(f.service.request("unknown@example.com"), /temporairement indisponible/);
  assert.equal(f.calls.length, 0);
  assert.equal(f.sent.length, 0);
});

test("un échec de livraison ne révèle pas le compte, retire le lien et ne journalise aucun secret", async () => {
  const f = fixture({ mailer: { send: async () => { throw new Error("secret-key user@example.com sensitive-token"); } } });
  assert.equal(await f.service.request(f.record.email), RECOVERY_MESSAGE);
  await f.service.waitForIdle();
  assert.equal(f.record.passwordResetHash, undefined);
  assert.equal(f.record.password, "old-hash");
  assert.deepEqual(f.events, ["password_recovery_delivery_failed"]);
  assert.doesNotMatch(JSON.stringify(f.events), /secret-key|user@example.com|sensitive-token/);
});

test("la réponse n’attend pas une recherche de compte et la file d’envoi est bornée", async () => {
  let unblock;
  const gate = new Promise((resolve) => { unblock = resolve; });
  const f = fixture({ service: { users: { findOneAndUpdate: async () => { await gate; return null; } } } });
  assert.equal(await f.service.request("slow@example.com"), RECOVERY_MESSAGE);
  for (let i = 0; i < 24; i += 1) await f.service.request(`slow${i}@example.com`);
  await assert.rejects(f.service.request("overflow@example.com"), /indisponible/);
  unblock();
  await f.service.waitForIdle();
});

test("les champs de réinitialisation et de session restent privés dans les profils", () => {
  for (const name of ["passwordResetHash", "passwordResetExpiresAt", "tokenVersion"]) assert.equal(User.schema.path(name).options.select, false);
  const user = new User({ email: "sev@example.com", password: "hashed", passwordResetHash: "secret", passwordResetExpiresAt: new Date(), tokenVersion: 2 });
  const output = user.toJSON();
  for (const name of ["password", "passwordResetHash", "passwordResetExpiresAt", "tokenVersion"]) assert.equal(name in output, false);
});

test("l’origine du lien est fixe, HTTPS en production, et n’utilise pas un en-tête Host", () => {
  const c = loadRecoveryMailConfiguration({ NODE_ENV: "production", BREVO_API_KEY: "test", EMAIL_FROM_ADDRESS: "no-reply@loryane.com" });
  assert.equal(c.origin, "https://loryaneritualmind.onrender.com");
  assert.equal(c.configured, true);
  for (const bad of ["http://evil.example", "https://x.example/path", "https://user:password@x.example", "https://x.example/#token=secret", "javascript:alert(1)"]) {
    assert.throws(() => loadRecoveryMailConfiguration({ NODE_ENV: "production", PUBLIC_API_ORIGIN: bad }), /origine HTTPS/);
  }
  assert.equal(loadRecoveryMailConfiguration({ PUBLIC_API_ORIGIN: "http://127.0.0.1:5050" }).origin, "http://127.0.0.1:5050");
  assert.equal(loadRecoveryMailConfiguration({}).configured, false);
  const smtp = loadRecoveryMailConfiguration({ EMAIL_FROM_ADDRESS: "no-reply@loryane.com", MAILER_DSN: "smtp://testuser:fake-key@smtp-relay.brevo.com:587" });
  assert.equal(smtp.smtp.requireTLS, true);
  assert.equal(smtp.smtp.tls.rejectUnauthorized, true);
  assert.equal(smtp.smtp.host, "smtp-relay.brevo.com");
  assert.equal(smtp.configured, true);
});

test("l’envoi Brevo utilise l’API officielle et refuse un service transactionnel désactivé", async () => {
  const configuration = loadRecoveryMailConfiguration({ BREVO_API_KEY: "not-a-real-key", EMAIL_FROM_ADDRESS: "no-reply@loryane.com" });
  const requests = [];
  const mailer = createRecoveryMailer({ configuration, fetch: async (url, options) => { requests.push({ url, options }); return { ok: true, json: async () => ({ relay: { enabled: true } }) }; } });
  await mailer.ensureReady();
  await mailer.ensureReady();
  await mailer.send(resetPasswordMail("sev@example.com", "https://loryaneritualmind.onrender.com/api/auth/reset-password#token=" + "a".repeat(64)));
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://api.brevo.com/v3/account");
  assert.equal(requests[1].url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(requests[1].options.headers["api-key"], "not-a-real-key");
  const payload = JSON.parse(requests[1].options.body);
  assert.equal(payload.sender.email, "no-reply@loryane.com");
  assert.deepEqual(payload.to, [{ email: "sev@example.com" }]);
  assert.doesNotMatch(payload.htmlContent, /href=/);
  const disabled = createRecoveryMailer({ configuration, fetch: async () => ({ ok: true, json: async () => ({ relay: { enabled: false } }) }) });
  await assert.rejects(disabled.ensureReady(), /indisponible/);
  const rejected = createRecoveryMailer({ configuration, fetch: async () => ({ ok: false }) });
  await assert.rejects(rejected.ensureReady(), /indisponible/);
  const absent = createRecoveryMailer({ configuration: loadRecoveryMailConfiguration({}) });
  await assert.rejects(absent.ensureReady(), /indisponible/);
});

async function httpRequest(port, path, { body, headers = {}, method = "GET" } = {}) {
  const serialized = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, path, method, headers: serialized === undefined ? headers : { ...headers, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(serialized) } }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (part) => { body += part; });
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
    });
    request.on("error", reject);
    request.end(serialized);
  });
}

async function serve(context, service, limits) {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", createPasswordRecoveryRouter({ service, limits }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  return { app, port: server.address().port };
}

test("le parcours HTTP complet conserve l’identité et refuse les anciens mots de passe et sessions", async (context) => {
  process.env.JWT_SECRET = "t".repeat(32);
  const f = fixture();
  f.record.password = await hashPassword("password-old-valid");
  f.record.constructor = { collection: { updateOne: async () => ({ modifiedCount: 0 }), findOne: async () => ({ loryaneId: f.record.loryaneId, role: f.record.role }) } };
  const oldFindOne = User.findOne;
  const oldFindById = User.findById;
  context.after(() => { User.findOne = oldFindOne; User.findById = oldFindById; });
  User.findOne = ({ email }) => ({ select: async () => email === f.record.email ? f.record : null });
  User.findById = () => ({ select: async () => f.record });
  const { app, port } = await serve(context, f.service);
  app.post("/api/auth/login", loginUser);
  app.get("/api/auth/profile", protect, (_req, res) => res.json({ id: _req.user.loryaneId }));
  const loginBefore = await httpRequest(port, "/api/auth/login", { method: "POST", body: { email: f.record.email, password: "password-old-valid" } });
  assert.equal(loginBefore.status, 200);
  const beforeToken = JSON.parse(loginBefore.body).token;
  const legacyToken = jwt.sign({ id: f.record._id }, process.env.JWT_SECRET, { algorithm: "HS256" });
  for (const token of [beforeToken, legacyToken]) assert.equal((await httpRequest(port, "/api/auth/profile", { headers: { Authorization: `Bearer ${token}` } })).status, 200);
  const request = await httpRequest(port, "/api/auth/forgot-password", { method: "POST", body: { email: "  SEV@Example.COM " } });
  assert.equal(request.status, 202);
  assert.equal(JSON.parse(request.body).message, RECOVERY_MESSAGE);
  await f.service.waitForIdle();
  const reset = await httpRequest(port, "/api/auth/reset-password", { method: "POST", body: { token: f.token(), password: "password-new-valid" } });
  assert.equal(reset.status, 200);
  assert.doesNotMatch(reset.body, /token|original-loryane-id|founder/);
  for (const token of [beforeToken, legacyToken]) assert.equal((await httpRequest(port, "/api/auth/profile", { headers: { Authorization: `Bearer ${token}` } })).status, 401);
  const oldLogin = await httpRequest(port, "/api/auth/login", { method: "POST", body: { email: f.record.email, password: "password-old-valid" } });
  assert.equal(oldLogin.status, 401);
  const newLogin = await httpRequest(port, "/api/auth/login", { method: "POST", body: { email: f.record.email, password: "password-new-valid" } });
  assert.equal(newLogin.status, 200);
  const body = JSON.parse(newLogin.body);
  assert.equal(body.user.loryaneId, "original-loryane-id");
  assert.equal(body.user.role, "founder");
  assert.equal(body.user.pseudo, "Sev");
  assert.equal(jwt.verify(body.token, process.env.JWT_SECRET).version, 1);
  assert.equal((await httpRequest(port, "/api/auth/profile", { headers: { Authorization: `Bearer ${body.token}` } })).status, 200);
});

test("le formulaire web et ses ressources sont locaux, sans cache, sans jeton dans l’HTML", async (context) => {
  const f = fixture();
  const { port } = await serve(context, f.service);
  const page = await httpRequest(port, "/api/auth/reset-password?token=secret-that-must-not-render");
  assert.equal(page.status, 200);
  assert.equal(page.headers["cache-control"], "no-store");
  assert.equal(page.headers["referrer-policy"], "no-referrer");
  assert.match(page.headers["content-security-policy"], /script-src 'self'/);
  assert.doesNotMatch(page.body, /secret-that-must-not-render|https?:\/\//);
  assert.match(page.body, /autocomplete="new-password"/);
  const script = await httpRequest(port, "/api/auth/reset-password/reset.js");
  assert.equal(script.status, 200);
  assert.match(script.body, /history.replaceState/);
  assert.match(script.body, /password !== confirmation/);
  const css = await httpRequest(port, "/api/auth/reset-password/reset.css");
  assert.equal(css.status, 200);
});

test("la récupération limite séparément l’adresse et l’IP sans stocker l’adresse en clé de limite", async (context) => {
  const f = fixture();
  const { port } = await serve(context, f.service, { email: 2, ip: 4 });
  const request = (email) => httpRequest(port, "/api/auth/forgot-password", { method: "POST", body: { email } });
  assert.equal((await request("sev@example.com")).status, 202);
  assert.equal((await request(" SEV@EXAMPLE.COM ")).status, 202);
  assert.equal((await request("sev@example.com")).status, 429);
  assert.equal((await request("another@example.com")).status, 202);
  assert.equal((await request("new@example.com")).status, 429);
  const invalid = await httpRequest(port, "/api/auth/reset-password", { method: "POST", body: { token: "invalid", password: "long-password" } });
  assert.equal(invalid.status, 400);
});

test("le SMTP Brevo existant utilise TLS et le même expéditeur sans accès aux fichiers", async () => {
  const configuration = loadRecoveryMailConfiguration({ EMAIL_FROM_ADDRESS: "no-reply@loryane.com", EMAIL_FROM_NAME: "LORYANE®", MAILER_DSN: "smtp://fake-user:fake-secret@smtp-relay.brevo.com:587" });
  const sent = [];
  let verifications = 0;
  let transportOptions;
  const mailer = createRecoveryMailer({ configuration, createTransport(options) {
    transportOptions = options;
    return { verify: async () => { verifications += 1; }, sendMail: async (message) => { sent.push(message); } };
  } });
  await mailer.ensureReady();
  await mailer.ensureReady();
  await mailer.send(resetPasswordMail("sev@example.com", "https://loryaneritualmind.onrender.com/api/auth/reset-password#token=" + "a".repeat(64)));
  assert.equal(verifications, 1);
  assert.equal(transportOptions.host, "smtp-relay.brevo.com");
  assert.equal(transportOptions.requireTLS, true);
  assert.equal(transportOptions.tls.rejectUnauthorized, true);
  assert.equal(sent[0].from.address, "no-reply@loryane.com");
  assert.equal(sent[0].from.name, "LORYANE®");
  assert.equal(sent[0].disableFileAccess, true);
  assert.equal(sent[0].disableUrlAccess, true);
  assert.doesNotMatch(sent[0].html, /href=/);
  const unavailable = createRecoveryMailer({ configuration, createTransport: () => ({ verify: async () => { throw new Error("fake-secret smtp-user@example.com"); } }) });
  await assert.rejects(unavailable.ensureReady(), (error) => error instanceof RecoveryUnavailableError && !error.message.includes("fake-secret"));
});

test("changer l’adresse du profil invalide atomiquement un lien envoyé à l’ancienne adresse", async (context) => {
  process.env.JWT_SECRET = "t".repeat(32);
  const f = fixture();
  f.record.role = "user";
  f.record.constructor = { collection: { updateOne: async () => ({ modifiedCount: 0 }), findOne: async () => ({ loryaneId: f.record.loryaneId, role: f.record.role }) } };
  const originals = { findById: User.findById, findByIdAndUpdate: User.findByIdAndUpdate };
  context.after(() => Object.assign(User, originals));
  User.findById = () => ({ select: async () => f.record });
  User.findByIdAndUpdate = async (id, changes) => f.users.findOneAndUpdate({ _id: id }, changes);
  const { app, port } = await serve(context, f.service);
  app.put("/api/auth/profile", protect, updateUserProfile);
  await f.service.request(f.record.email);
  await f.service.waitForIdle();
  const token = f.token();
  const response = await httpRequest(port, "/api/auth/profile", { method: "PUT", headers: { Authorization: `Bearer ${generateToken(f.record._id)}` }, body: { email: "new@example.com" } });
  assert.equal(response.status, 200);
  assert.equal(f.record.email, "new@example.com");
  assert.equal(f.record.passwordResetHash, undefined);
  const reset = await httpRequest(port, "/api/auth/reset-password", { method: "POST", body: { token, password: "password-new-valid" } });
  assert.equal(reset.status, 400);
  assert.equal(f.record.password, "old-hash");
  assert.equal(f.record.tokenVersion, 0);
});

test("la page fonctionne dans Safari sans AbortSignal.timeout et vérifie la confirmation", async () => {
  const script = await readFile(new URL("../public/password-recovery/reset.js", import.meta.url), "utf8");
  const handlers = {};
  const elements = Object.fromEntries(["reset-form", "status", "intro", "submit", "password", "confirmation", "h1", "help", "request-section", "request-form", "request-submit", "request-status", "request-email"].map((id) => [id, { hidden: id === "reset-form", value: "", textContent: "", disabled: false }]));
  elements["reset-form"].addEventListener = (name, handler) => { handlers[name] = handler; };
  elements["request-form"].addEventListener = () => {};
  elements["reset-form"].reset = () => { elements.password.value = ""; elements.confirmation.value = ""; };
  const requests = [];
  let replacedAddress;
  const token = "a".repeat(64);
  const sandbox = {
    URLSearchParams, AbortController,
    // Safari versions before static timeout support still expose the base controller.
    AbortSignal: {},
    document: { getElementById: (id) => elements[id], querySelector: () => elements.h1 },
    window: { location: { hash: `#token=${token}`, pathname: "/api/auth/reset-password" }, history: { replaceState: (_state, _unused, address) => { replacedAddress = address; } }, setTimeout, clearTimeout },
    fetch: async (url, options) => { requests.push({ url, options }); return { ok: true, status: 200, json: async () => ({ message: "Mot de passe modifié" }) }; },
  };
  vm.runInNewContext(script, sandbox);
  assert.equal(replacedAddress, "/api/auth/reset-password");
  assert.equal(elements["reset-form"].hidden, false);
  elements.password.value = "password-new-valid";
  elements.confirmation.value = "different-new-valid";
  await handlers.submit({ preventDefault() {} });
  assert.equal(requests.length, 0);
  assert.match(elements.status.textContent, /ne correspondent pas/);
  elements.confirmation.value = elements.password.value;
  await handlers.submit({ preventDefault() {} });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "/api/auth/reset-password");
  assert.deepEqual(JSON.parse(requests[0].options.body), { token, password: "password-new-valid" });
  assert.equal(elements["reset-form"].hidden, true);
  assert.equal(elements.password.value, "");
  assert.equal(elements.h1.textContent, "Mot de passe modifié");
  assert.match(elements.status.textContent, /retourner dans l’application/);
});
