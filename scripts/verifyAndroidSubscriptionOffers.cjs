const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const sdkTypes = require("@revenuecat/purchases-typescript-internal");

const root = path.dirname(require.resolve("../package.json"));
const { PACKAGE_TYPE, PERIOD_UNIT, RECURRENCE_MODE, OFFER_PAYMENT_MODE, PURCHASES_ERROR_CODE } = sdkTypes;

function loadSource(relativePath, mocks) {
  const source = fs.readFileSync(path.join(root, relativePath), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(code, {
    exports: mod.exports,
    module: mod,
    require: name => {
      if (!(name in mocks)) throw new Error(`Missing mock: ${name}`);
      return mocks[name];
    },
  }, { filename: relativePath });
  return mod.exports;
}

const offerModule = loadSource("services/androidSubscriptionOffer.ts", {
  "react-native-purchases": sdkTypes,
});
const { getAndroidSubscriptionOffer } = offerModule;
const clone = value => JSON.parse(JSON.stringify(value));
const period = (unit, value, iso8601) => ({ unit, value, iso8601 });
function fixture({ annual = false, trial = true, week = false, price = "9,99 €", currency = "EUR" } = {}) {
  const plan = annual ? "annuel" : "mensuel";
  const full = {
    billingPeriod: annual ? period(PERIOD_UNIT.YEAR, 1, "P1Y") : period(PERIOD_UNIT.MONTH, 1, "P1M"),
    recurrenceMode: RECURRENCE_MODE.INFINITE_RECURRING,
    billingCycleCount: 0,
    price: { amountMicros: annual ? 89990000 : 9990000, formatted: price, currencyCode: currency },
    offerPaymentMode: null,
  };
  const free = {
    // Hybrid common 17.55.1 maps WEEK to DAY/value7 but preserves P1W.
    billingPeriod: period(PERIOD_UNIT.DAY, 7, week ? "P1W" : "P7D"),
    recurrenceMode: RECURRENCE_MODE.FINITE_RECURRING,
    billingCycleCount: 1,
    price: { amountMicros: 0, formatted: "0", currencyCode: currency },
    offerPaymentMode: OFFER_PAYMENT_MODE.FREE_TRIAL,
  };
  const option = {
    id: trial ? `${plan}:essai-7-jours` : plan,
    storeProductId: `loryane_plus:${plan}`,
    productId: "loryane_plus",
    pricingPhases: trial ? [clone(free), clone(full)] : [clone(full)],
    tags: [], isBasePlan: !trial, billingPeriod: clone(full.billingPeriod),
    isPrepaid: false, fullPricePhase: clone(full), freePhase: trial ? clone(free) : null,
    introPhase: null, presentedOfferingIdentifier: "default",
    presentedOfferingContext: { offeringIdentifier: "default", placementIdentifier: null, targetingContext: null },
    installmentsInfo: null,
  };
  return {
    identifier: annual ? "$rc_annual" : "$rc_monthly",
    packageType: annual ? PACKAGE_TYPE.ANNUAL : PACKAGE_TYPE.MONTHLY,
    product: {
      identifier: option.storeProductId,
      // Deliberately misleading initial-phase price: the UI must use fullPricePhase.
      priceString: "0,00 €", defaultOption: option, subscriptionOptions: [clone(option)],
    },
  };
}

let checks = 0;
function check(name, run) { run(); checks++; console.log(`PASS: ${name}`); }
function syncAvailable(pack) { pack.product.subscriptionOptions = [clone(pack.product.defaultOption)]; }
check("eligible P7D trial uses full price, not the product's initial zero price", () => {
  const pack = fixture(); const offer = getAndroidSubscriptionOffer(pack);
  assert.equal(offer.option, pack.product.defaultOption);
  assert.equal(offer.trialDays, 7); assert.equal(offer.priceLabel, "9,99 € / mois");
  assert.match(offer.terms, /7 jours gratuits, puis 9,99 € par mois/);
  assert.match(offer.terms, /avant la fin de l’essai/);
});
check("native DAY7/P1W annual trial states actual annual total and single yearly charge", () => {
  const offer = getAndroidSubscriptionOffer(fixture({ annual: true, week: true, price: "99,99 CAD", currency: "CAD" }));
  assert.equal(offer.trialDays, 7); assert.equal(offer.priceLabel, "99,99 CAD / an");
  assert.match(offer.terms, /facturés en une fois chaque année/);
});
check("ineligible user's base option has no free-trial promise or invented eligibility", () => {
  const pack = fixture({ trial: false });
  pack.product.subscriptionOptions.push(fixture().product.defaultOption);
  const offer = getAndroidSubscriptionOffer(pack);
  assert.equal(offer.trialDays, null); assert.doesNotMatch(offer.terms, /gratuit|essai/);
  assert.equal(offer.option, pack.product.defaultOption);
});
check("missing default option, missing full price or unavailable default cannot be purchased", () => {
  for (const mutation of [
    p => { p.product.defaultOption = null; },
    p => { p.product.defaultOption.fullPricePhase = null; },
    p => { p.product.defaultOption.fullPricePhase.billingPeriod = null; },
    p => { p.product.defaultOption.fullPricePhase.price = null; },
    p => { p.product.defaultOption.fullPricePhase.price.formatted = null; },
    p => { p.product.defaultOption.id = null; },
    p => { p.product.defaultOption.pricingPhases = null; },
    p => { p.product.subscriptionOptions = []; },
  ]) { const p = fixture(); mutation(p); assert.equal(getAndroidSubscriptionOffer(p), null); }
});
check("wrong product, plan or recurring period cannot silently purchase another formula", () => {
  for (const mutation of [
    p => { p.product.defaultOption.productId = "another_product"; },
    p => { p.product.defaultOption.id = "annuel:essai-7-jours"; },
    p => { p.packageType = PACKAGE_TYPE.ANNUAL; },
    p => { const o = p.product.defaultOption; o.fullPricePhase.billingPeriod = period(PERIOD_UNIT.YEAR, 1, "P1Y"); o.pricingPhases[1] = clone(o.fullPricePhase); syncAvailable(p); },
  ]) { const p = fixture(); mutation(p); assert.equal(getAndroidSubscriptionOffer(p), null); }
});
check("unknown introductory phases or trial durations are disabled, with no base-plan fallback", () => {
  for (const mutation of [
    p => { const o = p.product.defaultOption; o.freePhase.billingPeriod = period(PERIOD_UNIT.DAY, 14, "P14D"); o.pricingPhases[0] = clone(o.freePhase); },
    p => { const o = p.product.defaultOption; const intro = clone(o.fullPricePhase); intro.price.amountMicros = 1000000; intro.price.formatted = "1 €"; intro.recurrenceMode = RECURRENCE_MODE.FINITE_RECURRING; o.pricingPhases.splice(1, 0, intro); },
    p => { p.product.defaultOption.freePhase = null; },
    p => { const o = p.product.defaultOption; o.freePhase.billingCycleCount = 2; o.pricingPhases[0] = clone(o.freePhase); },
    p => { const o = p.product.defaultOption; o.freePhase.recurrenceMode = RECURRENCE_MODE.NON_RECURRING; o.freePhase.billingCycleCount = 0; o.freePhase.offerPaymentMode = null; o.pricingPhases[0] = clone(o.freePhase); },
  ]) { const p = fixture(); mutation(p); syncAvailable(p); assert.equal(getAndroidSubscriptionOffer(p), null); }
});
check("invalid price, mismatched currency, prepaid or installment options are disabled", () => {
  for (const mutation of [
    p => { p.product.defaultOption.fullPricePhase.price.formatted = ""; },
    p => { p.product.defaultOption.fullPricePhase.price.amountMicros = 0; },
    p => { p.product.defaultOption.freePhase.price.currencyCode = "USD"; },
    p => { p.product.defaultOption.isPrepaid = true; },
    p => { p.product.defaultOption.installmentsInfo = { commitmentPaymentsCount: 12 }; },
  ]) { const p = fixture(); mutation(p); syncAvailable(p); assert.equal(getAndroidSubscriptionOffer(p), null); }
});

let platform = "android", mode = "success", states = [], cursor = 0;
let calls = [], alerts = [], navigations = [], refreshes = 0, openedUrls = [], linkFails = false;
const jsx = (type, props) => ({ type, props });
const Component = name => ({ __esModule: true, default: name });
const purchase = async (kind, value) => {
  calls.push({ kind, value });
  if (mode === "pending") throw { code: PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR };
  if (mode === "cancel") throw { userCancelled: true };
  if (mode === "error") throw new Error("mock store failure");
  return { customerInfo: { premium: mode !== "noentitlement" } };
};
const reactMocks = {
  react: { useCallback: f => f, useState: () => { const index = cursor++; return [states[index], value => { states[index] = value; }]; } },
  "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
  "@react-navigation/native": { useFocusEffect: () => {}, useNavigation: () => ({ navigate: (...args) => navigations.push(args) }) },
  "react-native": {
    Alert: { alert: (...args) => alerts.push(args) },
    Platform: { get OS() { return platform; } }, ScrollView: "ScrollView", Modal: "Modal", View: "View",
    StyleSheet: { create: o => o },
    Linking: { openURL: async url => { openedUrls.push(url); if (linkFails) throw new Error("no browser"); } },
  },
  "react-native-purchases": {
    __esModule: true, ...sdkTypes,
    default: {
      purchaseSubscriptionOption: option => purchase("option", option),
      purchasePackage: pack => purchase("package", pack),
      restorePurchases: async () => {
        if (mode === "error") throw new Error("mock restore failure");
        return { premium: mode !== "noentitlement" };
      },
    },
  },
  "../constants/theme": { getLoryaneTheme: () => ({}) },
  "../contexts/PremiumAccessContext": { usePremiumAccess: () => ({ isPremium: true, refreshPremiumAccess: async () => { refreshes++; } }) },
  "../services/api": { ApiError: class extends Error {} },
  "../services/authSession": { readAuthSession: async () => null },
  "../services/androidSubscriptionOffer": offerModule,
  "../services/revenueCatIdentity": {
    hasPremiumEntitlement: info => info.premium,
    restoreRevenueCatPurchases: async () => {
      if (mode === "error") throw new Error("mock restore failure");
      return { premium: mode !== "noentitlement" };
    },
  },
  "../components/themed-text": { ThemedText: "ThemedText" },
  "../components/themed-view": { ThemedView: "ThemedView" },
  "../components/layout/ScreenContainer": Component("ScreenContainer"),
  "../components/ui/buttons/SecondaryButton": Component("SecondaryButton"),
};
const PremiumScreen = loadSource("screens/PremiumScreen.tsx", reactMocks).default;
function renderPremium(packs, hasAccount = true) { cursor = 0; states = [packs, hasAccount, false, null]; return PremiumScreen(); }
function allNodes(node, acc = []) {
  if (Array.isArray(node)) { node.forEach(child => allNodes(child, acc)); return acc; }
  if (!node || typeof node !== "object") return acc;
  acc.push(node); allNodes(node.props?.children, acc); return acc;
}
const button = (tree, prefix) => allNodes(tree).find(n => n.props?.label?.startsWith(prefix)).props;

async function run() {
  const monthly = fixture(), annual = fixture({ annual: true, price: "89,99 €" });
  let tree = renderPremium([annual, monthly]);
  assert.equal(button(tree, "Formule mensuelle").label, "Formule mensuelle — 7 jours gratuits, puis 9,99 € / mois");
  assert.equal(button(tree, "Formule annuelle").label, "Formule annuelle — 7 jours gratuits, puis 89,99 € / an");
  await button(tree, "Formule mensuelle").onPress();
  await button(tree, "Formule annuelle").onPress();
  assert.equal(calls[0].kind, "option"); assert.equal(calls[0].value, monthly.product.defaultOption);
  assert.equal(calls[1].value, annual.product.defaultOption);
  assert.equal(refreshes, 2); assert.equal(navigations.length, 2);
  checks++; console.log("PASS: actual Android screen shows and buys the same exact monthly/annual option");

  const base = fixture({ trial: false }); tree = renderPremium([base]);
  assert.equal(button(tree, "Formule mensuelle").label, "Formule mensuelle — 9,99 € / mois");
  await button(tree, "Formule mensuelle").onPress(); assert.equal(calls.at(-1).value, base.product.defaultOption);
  checks++; console.log("PASS: actual Android screen does not promise a trial to an ineligible user");

  const broken = fixture(); broken.product.defaultOption.fullPricePhase = null;
  tree = renderPremium([broken]); const before = calls.length;
  assert.equal(button(tree, "Formule mensuelle").disabled, true);
  await button(tree, "Formule mensuelle").onPress(); assert.equal(calls.length, before);
  assert.equal(alerts.at(-1)[0], "Offre indisponible");
  checks++; console.log("PASS: incomplete Android data disables buying and never falls back to purchasePackage");

  tree = renderPremium([monthly]);
  for (const [action, title] of [["pending", "Achat en attente"], ["cancel", null], ["error", "Paiement impossible"], ["noentitlement", "Achat en attente"]]) {
    mode = action; alerts = []; const previousRefreshes = refreshes;
    await button(tree, "Formule mensuelle").onPress();
    assert.equal(alerts.length, title ? 1 : 0);
    if (title) assert.equal(alerts[0][0], title);
    assert.equal(refreshes, previousRefreshes); assert.equal(states[3], null);
  }
  checks++; console.log("PASS: pending payment, cancellation, failure and missing entitlement preserve previous behavior");

  mode = "success"; alerts = []; let previousRefreshes = refreshes;
  await button(tree, "Restaurer mes achats").onPress();
  assert.equal(alerts[0][0], "Achats restaurés"); assert.equal(refreshes, previousRefreshes + 1);
  for (const [action, title] of [["noentitlement", "Aucun achat actif"], ["error", "Restauration impossible"]]) {
    mode = action; alerts = []; previousRefreshes = refreshes;
    await button(tree, "Restaurer mes achats").onPress();
    assert.equal(alerts[0][0], title); assert.equal(refreshes, previousRefreshes);
  }
  checks++; console.log("PASS: restoring a live entitlement refreshes access; expired or failed restoration does not grant access");

  mode = "success"; platform = "ios";
  const iosMonthly = { ...monthly, product: { identifier: "loryane_monthly", priceString: "9,99 €", defaultOption: null } };
  tree = renderPremium([iosMonthly]);
  assert.equal(button(tree, "Formule mensuelle").label, "Formule mensuelle — 9,99 €");
  await button(tree, "Formule mensuelle").onPress();
  assert.equal(calls.at(-1).kind, "package"); assert.equal(calls.at(-1).value, iosMonthly);
  checks++; console.log("PASS: iOS package label and purchasePackage path remain unchanged");

  tree = renderPremium([iosMonthly], false);
  assert.equal(button(tree, "Formule mensuelle").disabled, false);
  assert.ok(button(tree, "Restaurer mes achats"));
  alerts = [];
  await button(tree, "Formule mensuelle").onPress();
  assert.equal(alerts[0][0], "Loryane+ activé");
  assert.ok(alerts[0][2].some(action => action.text === "Plus tard"));
  checks++; console.log("PASS: a guest can buy and restore; account creation after purchase is optional");

  const ProfileScreen = loadSource("screens/ProfileScreen.tsx", {
    ...reactMocks,
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0 }) },
    "../services/dailyReminder": {},
    "../services/personalized/storage": {},
    "../services/personalized/reminder": {},
    "../components/ui/buttons/PrimaryButton": Component("PrimaryButton"),
  }).default;
  function renderProfile() { cursor = 0; states = [null, false, false, false]; return ProfileScreen({ navigation: { navigate() {} } }); }
  platform = "android"; tree = renderProfile();
  await button(tree, "Gérer mon abonnement").onPress();
  assert.equal(openedUrls.at(-1), "https://play.google.com/store/account/subscriptions");
  linkFails = true; alerts = []; await button(tree, "Gérer mon abonnement").onPress();
  assert.equal(alerts[0][0], "Google Play indisponible"); assert.equal(states[3], false);
  platform = "ios";
  assert.equal(allNodes(renderProfile()).some(n => n.props?.label?.startsWith("Gérer mon abonnement")), false);
  checks++; console.log("PASS: existing Profile opens Google subscription management and handles link failure; iOS is unchanged");
  console.log(`${checks} meaningful checks passed using actual transpiled source and mocked native/store boundaries.`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
