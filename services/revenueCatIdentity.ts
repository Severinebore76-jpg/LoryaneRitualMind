import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Purchases, { type CustomerInfo } from "react-native-purchases";

export const RITUAL_MIND_ENTITLEMENT_ID = "Loryane Ritual Mind Pro";
const DEFAULT_IOS_REVENUECAT_API_KEY = "appl_peHYzKTulrvkHZZtudWzTCEzQrH";
const LORYANE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function ensureRevenueCatIdentity(
  loryaneId: string,
  email: string
): Promise<CustomerInfo> {
  if (!LORYANE_ID_PATTERN.test(loryaneId)) {
    throw new Error("Identité Loryane invalide.");
  }

  const migrationKey = `loryane.revenueCat.uuidMigration.${loryaneId}`;
  const identityMigrated = (await AsyncStorage.getItem(migrationKey)) === "true";
  const configured = await Purchases.isConfigured();

  if (!configured) {
    Purchases.configure({
      apiKey: revenueCatApiKey(),
      appUserID: identityMigrated ? loryaneId : email.trim().toLowerCase(),
    });
  }

  if (!identityMigrated) {
    await Purchases.logIn(loryaneId);
    await AsyncStorage.setItem(migrationKey, "true");
  } else if ((await Purchases.getAppUserID()) !== loryaneId) {
    await Purchases.logIn(loryaneId);
  }

  if ((await Purchases.getAppUserID()) !== loryaneId) {
    throw new Error("L’identité d’abonnement ne correspond pas au compte.");
  }

  return Purchases.getCustomerInfo();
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

export async function resetRevenueCatAfterAccountDeletion(
  loryaneId: string
): Promise<void> {
  await AsyncStorage.removeItem(`loryane.revenueCat.uuidMigration.${loryaneId}`);
  if (await Purchases.isConfigured()) {
    await Purchases.logOut();
  }
}
