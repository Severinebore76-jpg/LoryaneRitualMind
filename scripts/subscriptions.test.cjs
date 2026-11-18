const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const ts = require("typescript");
/* global __dirname */

const ANONYMOUS = "$RCAnonymousID:11111111111141118111111111111111";
const ACCOUNT = "db635b0f-fd66-48ad-a0ce-4417cf7cde90";
const premium = { entitlements: { active: { "Loryane Ritual Mind Pro": {} } } };
const free = { entitlements: { active: {} } };

function loadModule(relative, mocks) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", relative), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, process: { env: {} },
    require(name) {
      if (name in mocks) return mocks[name];
      if (name.endsWith(".json")) return JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", path.dirname(relative), name), "utf8"));
      throw new Error(`Unexpected import ${name}`);
    },
    fetch() { throw new Error("The local ritual must not use the network"); },
  }, { filename: relative });
  return exports;
}

function fixture({ noMerge = false, restoreFails = false } = {}) {
  let configured = false;
  let identity = ANONYMOUS;
  let configurations = 0;
  let lastConfiguration;
  const rights = new Map([[ANONYMOUS, free], [ACCOUNT, free]]);
  const storage = new Map();
  const api = loadModule("services/revenueCatIdentity.ts", {
    "@react-native-async-storage/async-storage": {
      getItem: async (key) => storage.get(key), setItem: async (key, value) => storage.set(key, value), removeItem: async (key) => storage.delete(key),
    },
    "react-native": { Platform: { OS: "ios" } },
    "react-native-purchases": {
      isConfigured: async () => configured,
      configure(options) { configurations++; lastConfiguration = options; configured = true; identity = options.appUserID ?? identity; },
      getAppUserID: async () => identity,
      isAnonymous: async () => identity.startsWith("$RCAnonymousID:"),
      logIn: async (id) => {
        if (!noMerge && identity.startsWith("$RCAnonymousID:") && id === ACCOUNT && rights.get(identity) === premium) rights.set(id, premium);
        identity = id;
        return { customerInfo: rights.get(id) ?? free };
      },
      logOut: async () => { identity = ANONYMOUS; return free; },
      getCustomerInfo: async () => rights.get(identity) ?? free,
      restorePurchases: async () => {
        if (restoreFails) throw new Error("Store unavailable");
        rights.set(identity, premium);
        return premium;
      },
    },
  });
  return { api, rights, storage, identity: () => identity, configurations: () => configurations, configuration: () => lastConfiguration };
}

test("les chargements simultanés créent une seule identité anonyme native", async () => {
  const f = fixture();
  await Promise.all([f.api.getDeviceCustomerInfo(), f.api.ensureRevenueCatConfigured()]);
  assert.equal(f.configurations(), 1);
  assert.equal(f.configuration().appUserID, undefined);
  assert.equal(f.identity(), ANONYMOUS);
});

test("un achat sans compte débloque les droits au prochain chargement", async () => {
  const f = fixture();
  assert.equal(f.api.hasPremiumEntitlement(await f.api.getDeviceCustomerInfo()), false);
  f.rights.set(ANONYMOUS, premium);
  assert.equal(f.api.hasPremiumEntitlement(await f.api.getDeviceCustomerInfo()), true);
});

test("la connexion rattache un achat anonyme lorsque RevenueCat fusionne les identités", async () => {
  const f = fixture();
  await f.api.getDeviceCustomerInfo();
  f.rights.set(ANONYMOUS, premium);
  assert.equal(f.api.hasPremiumEntitlement(await f.api.ensureRevenueCatIdentity(ACCOUNT, "test@example.com")), true);
  assert.equal(f.identity(), ACCOUNT);
});

test("une connexion sans fusion conserve l’accès déjà payé sur l’appareil", async () => {
  const f = fixture({ noMerge: true });
  await f.api.getDeviceCustomerInfo();
  f.rights.set(ANONYMOUS, premium);
  assert.equal(f.api.hasPremiumEntitlement(await f.api.ensureRevenueCatIdentity(ACCOUNT, "test@example.com")), true);
  assert.equal(f.identity(), ANONYMOUS);
  assert.equal(f.storage.get(`loryane.revenueCat.uuidMigration.${ACCOUNT}`), undefined);
});

test("la restauration volontaire rattache l’achat au compte existant", async () => {
  const f = fixture({ noMerge: true });
  await f.api.getDeviceCustomerInfo();
  f.rights.set(ANONYMOUS, premium);
  assert.equal(f.api.hasPremiumEntitlement(await f.api.restoreRevenueCatPurchases(ACCOUNT)), true);
  assert.equal(f.identity(), ACCOUNT);
});

test("un échec de restauration conserve l’identité et les droits précédents", async () => {
  const f = fixture({ noMerge: true, restoreFails: true });
  await f.api.getDeviceCustomerInfo();
  f.rights.set(ANONYMOUS, premium);
  await assert.rejects(f.api.restoreRevenueCatPurchases(ACCOUNT), /Store unavailable/);
  assert.equal(f.identity(), ANONYMOUS);
  assert.equal(f.api.hasPremiumEntitlement(await f.api.getDeviceCustomerInfo()), true);
});

test("la lecture sans session conserve l’abonnement d’un compte déconnecté", async () => {
  const f = fixture();
  f.rights.set(ACCOUNT, premium);
  await f.api.ensureRevenueCatIdentity(ACCOUNT, "test@example.com");
  assert.equal(f.api.hasPremiumEntitlement(await f.api.getDeviceCustomerInfo()), true);
  assert.equal(f.identity(), ACCOUNT);
});

test("la restauration fonctionne aussi sans compte", async () => {
  const f = fixture();
  assert.equal(f.api.hasPremiumEntitlement(await f.api.restoreRevenueCatPurchases()), true);
  assert.equal(f.identity(), ANONYMOUS);
});

test("une identité de compte invalide est refusée", async () => {
  const f = fixture();
  await assert.rejects(f.api.ensureRevenueCatIdentity("not-a-uuid", "test@example.com"), /invalide/);
});

const rituals = loadModule("services/localRituals.ts", { "./api": {
  ApiError: class extends Error { constructor(message, status) { super(message); this.status = status; } },
} });

test("les 365 jours sont disponibles hors connexion et correspondent aux textes du serveur", () => {
  for (let month = 0; month < 12; month++) {
    const days = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
      const result = rituals.getRitualForDate(new Date(Date.UTC(2026, month, day, 12)));
      const original = JSON.parse(fs.readFileSync(path.join(__dirname, "../backend/data/rituals_json", `${result.month}.json`), "utf8"));
      assert.equal(result.day, day);
      assert.deepEqual(result.ritual, original.find((item) => item.day === day));
    }
  }
});

test("le rituel respecte le passage à minuit et le changement d’année à Paris", () => {
  assert.equal(rituals.getRitualForDate(new Date("2026-07-31T22:30:00Z")).month.slice(0, 2), "08");
  const january = rituals.getRitualForDate(new Date("2026-12-31T23:30:00Z"));
  assert.equal(january.month.slice(0, 2), "01");
  assert.equal(january.day, 1);
});
