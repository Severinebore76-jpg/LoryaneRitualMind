import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Purchases, { type CustomerInfo } from "react-native-purchases";

const RITUAL_MIND_ENTITLEMENT_ID = "Loryane Ritual Mind Pro";
const DEFAULT_IOS_REVENUECAT_API_KEY = "appl_peHYzKTulrvkHZZtudWzTCEzQrH";
const LORYANE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let identityQueue: Promise<unknown> = Promise.resolve();

function serialise<T>(action: () => Promise<T>): Promise<T> {
  const result = identityQueue.then(action, action);
  identityQueue = result.catch(() => undefined);
  return result;
}

async function configureIfNeeded(): Promise<void> {
  if (!(await Purchases.isConfigured())) {
    // Let the SDK create and persist its native anonymous ID. Restoring on
    // another Apple device can then alias anonymous purchase identities.
    Purchases.configure({ apiKey: revenueCatApiKey() });
  }
}

export function ensureRevenueCatConfigured(): Promise<void> {
  return serialise(configureIfNeeded);
}

export function getDeviceCustomerInfo(): Promise<CustomerInfo> {
  return serialise(async () => {
    await configureIfNeeded();
    return Purchases.getCustomerInfo();
  });
}

export function ensureRevenueCatIdentity(loryaneId: string, email: string): Promise<CustomerInfo> {
  return serialise(async () => {
    if (!LORYANE_ID_PATTERN.test(loryaneId)) throw new Error("Identité Loryane invalide.");
    const migrationKey = `loryane.revenueCat.uuidMigration.${loryaneId}`;
    const migrated = (await AsyncStorage.getItem(migrationKey)) === "true";
    if (!(await Purchases.isConfigured())) {
      // Keep the historical email identity available until its purchase has
      // actually been recovered under the stable Loryane ID.
      Purchases.configure({ apiKey: revenueCatApiKey(),
        appUserID: migrated ? loryaneId : email.trim().toLowerCase() });
    }
    const previousId = await Purchases.getAppUserID();
    const previousInfo = await Purchases.getCustomerInfo();
    if (previousId === loryaneId) return previousInfo;

    const { customerInfo } = await Purchases.logIn(loryaneId);
    if (hasPremiumEntitlement(previousInfo) && !hasPremiumEntitlement(customerInfo)) {
      // An existing account may already have an anonymous alias. In that case
      // logIn does not merge the purchase. Preserve access on this device and
      // let the user explicitly restore onto the account when they choose.
      await Purchases.logIn(previousId);
      return previousInfo;
    }
    await AsyncStorage.setItem(migrationKey, "true");
    return customerInfo;
  });
}

export function restoreRevenueCatPurchases(loryaneId?: string): Promise<CustomerInfo> {
  return serialise(async () => {
    if (loryaneId && !LORYANE_ID_PATTERN.test(loryaneId)) throw new Error("Identité Loryane invalide.");
    await configureIfNeeded();
    const previousId = await Purchases.getAppUserID();
    const previousInfo = await Purchases.getCustomerInfo();
    try {
      if (loryaneId && previousId !== loryaneId) await Purchases.logIn(loryaneId);
      // This is only called from the explicit Restore Purchases button.
      const restoredInfo = await Purchases.restorePurchases();
      if (hasPremiumEntitlement(restoredInfo) && loryaneId) {
        await AsyncStorage.setItem(`loryane.revenueCat.uuidMigration.${loryaneId}`, "true");
      } else if (hasPremiumEntitlement(previousInfo) && !hasPremiumEntitlement(restoredInfo)) {
        await Purchases.logIn(previousId);
      }
      return restoredInfo;
    } catch (error) {
      if (await Purchases.getAppUserID() !== previousId) await Purchases.logIn(previousId);
      throw error;
    }
  });
}

export function hasPremiumEntitlement(customerInfo: CustomerInfo): boolean {
  return customerInfo.entitlements.active[RITUAL_MIND_ENTITLEMENT_ID] !== undefined;
}

function revenueCatApiKey(): string {
  if (Platform.OS === "ios") {
    return process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY ?? DEFAULT_IOS_REVENUECAT_API_KEY;
  }
  if (Platform.OS === "android") {
    const key = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    if (key) return key;
  }
  throw new Error("RevenueCat n’est pas configuré pour cette plateforme.");
}

export function resetRevenueCatAfterAccountDeletion(loryaneId: string): Promise<void> {
  return serialise(async () => {
    await AsyncStorage.removeItem(`loryane.revenueCat.uuidMigration.${loryaneId}`);
    if (await Purchases.isConfigured() && !(await Purchases.isAnonymous())) await Purchases.logOut();
  });
}
