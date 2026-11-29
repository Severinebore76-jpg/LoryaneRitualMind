import {
  createNavigationContainerRef,
  NavigationContainer,
} from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useRef } from "react";
import { ActivityIndicator, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  PremiumAccessProvider,
  usePremiumAccess,
} from "./contexts/PremiumAccessContext";
import AppNavigator from "./navigation/AppNavigator";
import type { RootTabParamList } from "./navigation/types";
import {
  configureNotificationPresentation,
  migrateLegacyAutomaticReminder,
} from "./services/dailyReminder";
import { readJourney } from "./services/personalized/storage";
import { syncCycleReminder } from "./services/personalized/reminder";

const navigation = createNavigationContainerRef<RootTabParamList>();

function AppNavigation() {
  const { accessOwner, isPremium } = usePremiumAccess();
  const pending = useRef(false);
  const openReminder = useCallback(() => {
    if (!pending.current || !navigation.isReady() || isPremium === null) return;
    pending.current = false;
    navigation.navigate("Profil", { screen: "Personalized", initial: false });
  }, [isPremium]);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const receive = (response: Notifications.NotificationResponse | null) => {
      if (
        response?.notification.request.content.data?.personalizedCycle !== true
      )
        return;
      pending.current = true;
      Notifications.clearLastNotificationResponse();
      openReminder();
    };
    const subscription =
      Notifications.addNotificationResponseReceivedListener(receive);
    receive(Notifications.getLastNotificationResponse());
    openReminder();
    return () => subscription.remove();
  }, [openReminder]);
  useEffect(() => {
    if (isPremium === null || Platform.OS === "web") return;
    let live = true;
    async function restoreReminder() {
      await migrateLegacyAutomaticReminder();
      const journey = accessOwner ? await readJourney(accessOwner) : undefined;
      if (live) await syncCycleReminder(journey);
    }
    void restoreReminder().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [accessOwner, isPremium]);
  return (
    <NavigationContainer
      ref={navigation}
      onReady={openReminder}
      fallback={<ActivityIndicator />}
    >
      <AppNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  useEffect(() => {
    configureNotificationPresentation();
  }, []);
  return (
    <SafeAreaProvider>
      <PremiumAccessProvider>
        <AppNavigation />
      </PremiumAccessProvider>
    </SafeAreaProvider>
  );
}
