import { NavigationContainer } from "@react-navigation/native";
import { useEffect } from "react";
import { ActivityIndicator } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { PremiumAccessProvider } from "./contexts/PremiumAccessContext";
import AppNavigator from "./navigation/AppNavigator";
import {
  configureNotificationPresentation,
  migrateLegacyAutomaticReminder,
} from "./services/dailyReminder";

export default function App() {
  useEffect(() => {
    configureNotificationPresentation();
    void migrateLegacyAutomaticReminder().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <PremiumAccessProvider>
        <NavigationContainer fallback={<ActivityIndicator size="large" />}>
          <AppNavigator />
        </NavigationContainer>
      </PremiumAccessProvider>
    </SafeAreaProvider>
  );
}
