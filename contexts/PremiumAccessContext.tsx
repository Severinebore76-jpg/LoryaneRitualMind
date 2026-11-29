import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";

import { ApiError, getCurrentProfile } from "../services/api";
import {
  clearAuthSession,
  readAuthSession,
  subscribeToAuthSession,
  updateStoredUser,
} from "../services/authSession";
import {
  ensureRevenueCatIdentity,
  getDeviceCustomerInfo,
  hasPremiumEntitlement,
} from "../services/revenueCatIdentity";

type PremiumAccessValue = {
  isPremium: boolean | null;
  accessOwner: string | null;
  refreshPremiumAccess: () => Promise<void>;
};

const PremiumAccessContext = createContext<PremiumAccessValue | null>(null);

export function PremiumAccessProvider({ children }: PropsWithChildren) {
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [accessOwner, setAccessOwner] = useState<string | null>(null);
  const refreshSequence = useRef(0);

  const refreshPremiumAccess = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    let owner: string | null = null;
    const updateAccess = (value: boolean) => {
      if (sequence === refreshSequence.current) { setAccessOwner(value ? owner : null); setIsPremium(value); }
    };
    try {
      const session = await readAuthSession();
      owner = session ? "account." + session.user._id : "device";
      if (!session) {
        // Sans compte : l'abonnement acheté sur cet appareil suffit.
        updateAccess(hasPremiumEntitlement(await getDeviceCustomerInfo()));
        return;
      }

      let profile = session.user;
      try {
        profile = await getCurrentProfile();
        await updateStoredUser(profile);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          owner = "device";
          await clearAuthSession();
          updateAccess(hasPremiumEntitlement(await getDeviceCustomerInfo()));
          return;
        }

        // RevenueCat conserve localement le dernier état connu, utile hors connexion.
      }

      if (profile.role === "founder") {
        updateAccess(true);
        return;
      }

      const customerInfo = await ensureRevenueCatIdentity(
        profile.loryaneId,
        profile.email
      );
      updateAccess(hasPremiumEntitlement(customerInfo));
    } catch {
      // Account-service failures must not lock a purchase already known by the SDK.
      try {
        updateAccess(hasPremiumEntitlement(await getDeviceCustomerInfo()));
      } catch {
        updateAccess(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshPremiumAccess();
    return subscribeToAuthSession(() => { setAccessOwner(null); void refreshPremiumAccess(); });
  }, [refreshPremiumAccess]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshPremiumAccess();
    });
    return () => subscription.remove();
  }, [refreshPremiumAccess]);

  const value = useMemo(
    () => ({ isPremium, accessOwner, refreshPremiumAccess }),
    [isPremium, accessOwner, refreshPremiumAccess]
  );

  return (
    <PremiumAccessContext.Provider value={value}>
      {children}
    </PremiumAccessContext.Provider>
  );
}

export function usePremiumAccess(): PremiumAccessValue {
  const value = useContext(PremiumAccessContext);
  if (!value) throw new Error("PremiumAccessProvider manquant.");
  return value;
}
