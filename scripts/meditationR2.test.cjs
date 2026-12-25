/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../services/api.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const link = "https://" + "a".repeat(32) +
  ".r2.cloudflarestorage.com/loryane-ritual-mind-audio/meditations/01_Janvier.mp3?X-Amz-Signature=" + "f".repeat(64);
const ok = { success: true, month: 1, url: link, expiresInSeconds: 1800 };

function fixture({ enabled = "1", dev = true, status = 200, body = ok, offline = false } = {}) {
  const calls = [];
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, __DEV__: dev, process: { env: { EXPO_PUBLIC_TEST_R2: enabled,
      EXPO_PUBLIC_API_URL: "https://local.invalid/api" } },
    AbortController, setTimeout, clearTimeout, Headers,
    require(name) {
      assert.equal(name, "./authSession");
      return { getAuthToken: async () => "session-test" };
    },
    fetch: async (target, options) => {
      calls.push({ target, options });
      if (offline) throw new Error("Hors ligne");
      return Response.json(body, { status });
    },
  });
  return { calls, preview: exports.requestMeditationPreview };
}

test("abonnée sans compte ou déconnectée : aucun appel audio", async () => {
  const f = fixture();
  for (const owner of ["device", null, "account."]) assert.equal(await f.preview(owner, true, 1), null);
  assert.equal(f.calls.length, 0);
});
test("droits absents ou en cours de vérification : aucun appel", async () => {
  const f = fixture();
  for (const premium of [false, null]) assert.equal(await f.preview("account.1", premium, 1), null);
  assert.equal(f.calls.length, 0);
});
test("production ou essai désactivé : aucun appel", async () => {
  for (const config of [{ dev: false }, { enabled: "" }]) {
    const f = fixture(config);
    assert.equal(await f.preview("account.1", true, 1), null);
    assert.equal(f.calls.length, 0);
  }
});
test("essai connecté : POST authentifié, sans mois ni fichier imposé", async () => {
  const f = fixture();
  const start = Date.now();
  const result = await f.preview("account.1", true, 1);
  assert.equal(result.uri, link);
  assert.ok(result.validUntil >= start + 1770000 && result.validUntil <= Date.now() + 1770000);
  assert.equal(f.calls.length, 1);
  const [{ target, options }] = f.calls;
  assert.equal(target, "https://local.invalid/api/audio/meditation");
  assert.equal(options.method, "POST");
  assert.equal(options.headers.get("Authorization"), "Bearer session-test");
  assert.equal(options.body, undefined);
});
test("erreur réseau ou HTTP : retour au fichier local", async () => {
  for (const config of [{ offline: true }, { status: 401 }, { status: 403 }, { status: 503 }]) {
    const f = fixture(config);
    assert.equal(await f.preview("account.1", true, 1), null);
    assert.equal(f.calls.length, 1);
  }
});
test("mois, durée, URL et signature inattendus : lien écarté", async () => {
  for (const change of [{ month: 2 }, { expiresInSeconds: 0 }, { url: link.split("?")[0] },
    { url: link.replace("01_", "02_") }, { url: link.replace("https:", "http:") },
    { url: link.replace(".com/", ".com.example/") }, { success: false }]) {
    const f = fixture({ body: { ...ok, ...change } });
    assert.equal(await f.preview("account.1", true, 1), null);
  }
});
