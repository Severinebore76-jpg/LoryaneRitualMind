import { readFileSync } from "node:fs";
import jwt from "jsonwebtoken";
import { SignedDataVerifier, Environment } from "@apple/app-store-server-library";
import { isEntitlementActive } from "./revenueCat.js";

const app = "com.loryane.ritualmind";
const name = "Loryane Ritual Mind Pro";
let verifier;
async function appleTransaction(proof) {
  // Apple Root CA G3, https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
  verifier ??= new SignedDataVerifier(
    [readFileSync(new URL("./apple-root-g3.pem", import.meta.url))],
    true, Environment.PRODUCTION, app, 6756082623
  );
  return verifier.verifyAndDecodeTransaction(proof).catch(() => null);
}

let playAuth;
async function googlePurchase(token) {
  const oauth = "https://oauth2.googleapis.com/token";
  if (!playAuth || playAuth.until <= Date.now()) {
    const { client_email, private_key } = JSON.parse(process.env.GOOGLE_PLAY_AUDIO_SERVICE_ACCOUNT_JSON || "{}");
    if (!client_email || !private_key) throw new Error("Play non configuré");
    const assertion = jwt.sign({
      scope: "https://www.googleapis.com/auth/androidpublisher"
    }, private_key, { algorithm: "RS256", issuer: client_email, audience: oauth, expiresIn: 600 });
    const res = await fetch(oauth, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(3500),
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
    });
    if (!res.ok) throw new Error("Play indisponible");
    const data = await res.json();
    if (!data.access_token) throw new Error("Play indisponible");
    playAuth = { bearer: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
  }
  const url = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" +
    app + "/purchases/subscriptionsv2/tokens/" + encodeURIComponent(token);
  const res = await fetch(url, { signal: AbortSignal.timeout(3500), redirect: "error",
    headers: { Authorization: "Bearer " + playAuth.bearer } });
  if ([400,404,410].includes(res.status)) return null;
  if (!res.ok) throw new Error("Play indisponible");
  return res.json();
}

// Ne pas créer de client, transférer d'achat ou enregistrer un justificatif.
// Le droit et la transaction doivent correspondre sur les deux services.
export async function deviceAccess(input, verifyApple = appleTransaction, verifyPlay = googlePurchase) {
  const { customer, store, proof } = input ?? {};
  if (typeof customer !== "string" ||
      !/^(?:\$RCAnonymousID:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(customer) ||
      typeof proof !== "string" || proof.length > 20000 || proof.length < 20) return false;
  let tx, purchase;
  if (store === "app_store") {
    tx = await verifyApple(proof);
    if (!tx || !tx.transactionId || tx.revocationDate || tx.isUpgraded ||
        !(tx.expiresDate > Date.now()) || tx.bundleId !== app || tx.environment !== "Production") return false;
  } else if (store === "play_store" && /^[a-zA-Z0-9_.-]+$/.test(proof) && !/^\.+$/.test(proof)) {
    purchase = await verifyPlay(proof);
    if (!purchase || purchase.testPurchase ||
      !["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_CANCELED", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"]
        .includes(purchase.subscriptionState)) return false;
  } else return false;
  const secret = process.env.REVENUECAT_SECRET_API_KEY?.trim();
  if (!secret) throw new Error("RevenueCat indisponible");
  const res = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(customer), {
    headers: { Authorization: "Bearer " + secret, Accept: "application/json" },
    redirect: "error", signal: AbortSignal.timeout(4500)
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error("RevenueCat indisponible");
  const { subscriber } = await res.json();
  const entitlement = subscriber?.entitlements?.[name];
  const product = entitlement?.product_identifier;
  const subscription = subscriber?.subscriptions?.[product];
  if (!product || !isEntitlementActive(entitlement) || subscription?.store !== store ||
      subscription.is_sandbox !== false || subscription.refunded_at || !subscription.store_transaction_id) return false;
  const order = subscription.store_transaction_id;
  if (tx) return tx.productId === product && tx.transactionId === order;
  return purchase.lineItems?.some(item => item.productId === product.split(":")[0] &&
    (item.latestSuccessfulOrderId ?? purchase.latestOrderId) === order && Date.parse(item.expiryTime) > Date.now()) === true;
}
