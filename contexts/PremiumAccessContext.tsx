import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  hasPremiumEntitlement,
} from "../services/revenueCatIdentity";

type PremiumAccessValue = {
  isPremium: boolean | null;
  refreshPremiumAccess: () => Promise<void>;
};

const PremiumAccessContext = createContext<PremiumAccessValue | null>(null);

export function PremiumAccessProvider({ children }: PropsWithChildren) {
  const [isPremium, setIsPremium] = useState<boolean | null>(null);

  const refreshPremiumAccess = useCallback(async () => {
    try {
      const session = await readAuthSession();
      if (!session) {
        setIsPremium(false);
        return;
      }

      let profile = session.user;
      try {
        profile = await getCurrentProfile();
        await updateStoredUser(profile);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await clearAuthSession();
          setIsPremium(false);
          return;
        }

        // RevenueCat conserve localement le dernier état connu, utile hors connexion.
      }

      if (profile.role === "founder") {
        setIsPremium(true);
        return;
      }

      const customerInfo = await ensureRevenueCatIdentity(
        profile.loryaneId,
        profile.email
      );
      setIsPremium(hasPremiumEntitlement(customerInfo));
    } catch {
      setIsPremium(false);
    }
  }, []);

  useEffect(() => {
    void refreshPremiumAccess();
    return subscribeToAuthSession(() => void refreshPremiumAccess());
  }, [refreshPremiumAccess]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshPremiumAccess();
    });
    return () => subscription.remove();
  }, [refreshPremiumAccess]);

  const value = useMemo(
    () => ({ isPremium, refreshPremiumAccess }),
    [isPremium, refreshPremiumAccess]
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
