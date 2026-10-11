import assert from "node:assert/strict";
import test from "node:test";
import { createPasswordRecoveryService } from "../services/passwordRecovery.js";
import { RecoveryUnavailableError } from "../services/recoveryMail.js";

process.env.MONGO_URI = "mongodb://127.0.0.1:27017/loryane-test";
process.env.JWT_SECRET = "t".repeat(32);
const { createGracefulShutdown } = await import("../server.js");

function deferred() {
  let resolve;
  const promise = new Promise((fulfill) => { resolve = fulfill; });
  return { promise, resolve };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

function fixture({ ready = async () => {}, send = async () => {}, hash = async () => "new-hash" } = {}) {
  let updates = 0;
  const service = createPasswordRecoveryService({
    users: {
      findOneAndUpdate: async () => { updates += 1; return { _id: "test-user", email: "test@example.invalid" }; },
      updateOne: async () => {},
    },
    mailer: { origin: "https://loryaneritualmind.onrender.com", ensureReady: ready, send },
    responseDelayMs: 0, hash, log: () => {},
  });
  return { service, updates: () => updates };
}

test("l’arrêt attend un e-mail déjà accepté avant de fermer la base et sortir", async () => {
  const delivery = deferred();
  const order = [];
  const f = fixture({ send: async () => { await delivery.promise; order.push("mail"); } });
  await f.service.request("test@example.invalid");
  const exits = [];
  const shutdown = createGracefulShutdown({
    server: { close: (callback) => { order.push("http"); callback(); } },
    stopAccepting: () => { order.push("stop"); f.service.stopAccepting(); },
    drain: () => f.service.waitForIdle(),
    disconnect: async () => { order.push("db"); },
    exit: (code) => { exits.push(code); order.push("exit"); },
    log: () => {}, maxWaitMs: 1_000,
  });
  const completion = shutdown();
  await tick();
  assert.deepEqual(order, ["stop", "http"]);
  assert.deepEqual(exits, []);
  await assert.rejects(f.service.request("late@example.invalid"), RecoveryUnavailableError);
  delivery.resolve();
  assert.equal(await completion, 0);
  assert.deepEqual(order, ["stop", "http", "mail", "db", "exit"]);
  assert.deepEqual(exits, [0]);
});

test("l’arrêt refuse une demande dont la vérification fournisseur était encore en cours", async () => {
  const readiness = deferred();
  let readinessCalls = 0;
  const f = fixture({ ready: async () => { readinessCalls += 1; await readiness.promise; } });
  const pending = f.service.request("test@example.invalid");
  const rejected = assert.rejects(pending, RecoveryUnavailableError);
  f.service.stopAccepting();
  f.service.stopAccepting();
  await assert.rejects(f.service.request("later@example.invalid"), RecoveryUnavailableError);
  await assert.rejects(f.service.reset("a".repeat(64), "valid-new-password"), RecoveryUnavailableError);
  readiness.resolve();
  await rejected;
  await f.service.waitForIdle();
  assert.equal(readinessCalls, 1);
  assert.equal(f.updates(), 0);
});

test("la fermeture HTTP précède le drainage des notifications d’une réinitialisation en cours", async () => {
  const hashing = deferred();
  const delivery = deferred();
  const sent = [];
  const f = fixture({ hash: async () => { await hashing.promise; return "new-hash"; }, send: async (message) => { await delivery.promise; sent.push(message.subject); } });
  const reset = f.service.reset("a".repeat(64), "valid-new-password");
  let closeHTTP;
  const exits = [];
  const shutdown = createGracefulShutdown({
    server: { close: (callback) => { closeHTTP = callback; } },
    stopAccepting: () => f.service.stopAccepting(),
    drain: () => f.service.waitForIdle(), disconnect: async () => {},
    exit: (code) => exits.push(code), log: () => {}, maxWaitMs: 1_000,
  });
  const completion = shutdown();
  hashing.resolve();
  await reset;
  closeHTTP();
  await tick();
  assert.deepEqual(exits, []);
  delivery.resolve();
  assert.equal(await completion, 0);
  assert.deepEqual(sent, ["Loryane — Votre mot de passe a été modifié"]);
  assert.deepEqual(exits, [0]);
});

test("plusieurs signaux partagent la même fermeture et une seule sortie", async () => {
  const pending = deferred();
  let stops = 0;
  let closes = 0;
  let disconnections = 0;
  const exits = [];
  const shutdown = createGracefulShutdown({
    server: { close: (callback) => { closes += 1; callback(); } },
    stopAccepting: () => { stops += 1; }, drain: () => pending.promise,
    disconnect: async () => { disconnections += 1; },
    exit: (code) => exits.push(code), log: () => {}, maxWaitMs: 1_000,
  });
  const first = shutdown();
  const second = shutdown();
  assert.equal(first, second);
  pending.resolve();
  assert.equal(await first, 0);
  assert.equal(shutdown(), first);
  assert.equal(stops, 1);
  assert.equal(closes, 1);
  assert.equal(disconnections, 1);
  assert.deepEqual(exits, [0]);
});

test("une tâche bloquée provoque une sortie bornée et ne déclenche aucune seconde sortie", async () => {
  const pending = deferred();
  const events = [];
  const exits = [];
  let disconnections = 0;
  const shutdown = createGracefulShutdown({
    server: { close: (callback) => callback() }, stopAccepting: () => {},
    drain: () => pending.promise, disconnect: async () => { disconnections += 1; },
    exit: (code) => exits.push(code), log: (event) => events.push(event), maxWaitMs: 20,
  });
  const started = Date.now();
  assert.equal(await shutdown(), 1);
  assert.ok(Date.now() - started < 1_000);
  assert.deepEqual(exits, [1]);
  assert.deepEqual(events, ["server_shutdown_started", "server_shutdown_timeout"]);
  pending.resolve();
  await tick();
  assert.equal(disconnections, 0);
  assert.deepEqual(exits, [1]);
});

test("une fermeture en erreur reste bornée et ne journalise pas les détails privés", async () => {
  const events = [];
  const exits = [];
  const shutdown = createGracefulShutdown({
    server: { close: (callback) => callback(new Error("secret-key test@example.invalid")) },
    stopAccepting: () => {}, drain: async () => {}, disconnect: async () => {},
    exit: (code) => exits.push(code), log: (event) => events.push(event), maxWaitMs: 1_000,
  });
  assert.equal(await shutdown(), 1);
  assert.deepEqual(exits, [1]);
  assert.deepEqual(events, ["server_shutdown_started", "server_shutdown_failed"]);
  assert.doesNotMatch(JSON.stringify(events), /secret-key|test@example.invalid/);
});
