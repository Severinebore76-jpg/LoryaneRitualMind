import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Home, Moon, Orbit, Scroll, Star, User } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { getLoryaneTheme } from "../constants/theme";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import PersonalizedScreen from "../screens/PersonalizedScreen";
import AboutScreen from "../screens/AboutScreen";
import AuthScreen from "../screens/AuthScreen";
import BillingPolicyScreen from "../screens/Billing/BillingPolicyScreen";
import CGUScreen from "../screens/CGU/CGUScreen";
import SubscriptionPolicyScreen from "../screens/CGV/SubscriptionPolicyScreen";
import ConfidentialityScreen from "../screens/Confidentiality/ConfidentialityScreen";
import DataPolicyScreen from "../screens/Data/DataPolicyScreen";
import FavoritesScreen from "../screens/FavoritesScreen";
import ForgotPasswordScreen from "../screens/ForgotPasswordScreen";
import HistoryScreen from "../screens/HistoryScreen";
import HomeScreen from "../screens/HomeScreen";
import LegalScreen from "../screens/Legal/LegalScreen";
import MeditationScreen from "../screens/MeditationScreen";
import PremiumScreen from "../screens/PremiumScreen";
import ProfileScreen from "../screens/ProfileScreen";
import RitualScreen from "../screens/RitualScreen";
import type { ProfileStackParamList, RootTabParamList } from "./types";

const Tab = createBottomTabNavigator<RootTabParamList>();
const Stack = createNativeStackNavigator<ProfileStackParamList>();

function ProfileStack() {
  const { isPremium } = usePremiumAccess();
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="ProfilMain"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="Personalized" component={isPremium ? PersonalizedScreen : PremiumScreen} options={{ title: "Mon rituel personnalisé" }}/>
      <Stack.Screen
        name="Apropos"
        component={AboutScreen}
        options={{ title: "À propos de Loryane" }}
      />
      <Stack.Screen
        name="Legal"
        component={LegalScreen}
        options={{ title: "Mentions légales" }}
      />
      <Stack.Screen
        name="Confidentiality"
        component={ConfidentialityScreen}
        options={{ title: "Politique de confidentialité" }}
      />
      <Stack.Screen
        name="DataPolicy"
        component={DataPolicyScreen}
        options={{ title: "Données & RGPD" }}
      />
      <Stack.Screen
        name="CGU"
        component={CGUScreen}
        options={{ title: "Conditions d’utilisation" }}
      />
      <Stack.Screen
        name="CGV"
        component={SubscriptionPolicyScreen}
        options={{ title: "CGV & Abonnement" }}
      />
      <Stack.Screen
        name="Billing"
        component={BillingPolicyScreen}
        options={{ title: "Facturation & remboursement" }}
      />
      <Stack.Screen
        name="Subscription"
        component={PremiumScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const theme = getLoryaneTheme("light");
  const { isPremium } = usePremiumAccess();

  if (isPremium === null) {
    return (
      <View style={[styles.loader, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        animation: "fade",
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.accent,
        tabBarStyle: {
          backgroundColor: theme.background,
          borderTopWidth: 0,
          height: 70,
          paddingBottom: 10,
          paddingTop: 6,
          shadowColor: "#000",
          shadowOpacity: 0.05,
          shadowRadius: 6,
          elevation: 3,
        },
        tabBarLabelStyle: {
          color: theme.text,
          fontSize: 12,
        },
      }}
    >
      <Tab.Screen
        name="Accueil"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ color }) => (
            <Home size={26} color={color} strokeWidth={1.3} />
          ),
        }}
      />
      <Tab.Screen
        name="Rituel"
        component={isPremium ? RitualScreen : PremiumScreen}
        options={{
          tabBarIcon: ({ color }) => (
            <Orbit size={24} color={color} strokeWidth={1.2} />
          ),
        }}
      />
      <Tab.Screen
        name="Méditation"
        component={isPremium ? MeditationScreen : PremiumScreen}
        options={{
          tabBarIcon: ({ color }) => <Moon size={26} color={color} />,
        }}
      />
      <Tab.Screen
        name="Favoris"
        component={isPremium ? FavoritesScreen : PremiumScreen}
        options={{
          tabBarIcon: ({ color }) => (
            <Star size={26} color={color} strokeWidth={1.3} />
          ),
        }}
      />
      <Tab.Screen
        name="Historique"
        component={isPremium ? HistoryScreen : PremiumScreen}
        options={{
          tabBarIcon: ({ color }) => <Scroll size={26} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profil"
        component={ProfileStack}
        options={{
          tabBarIcon: ({ color }) => <User size={26} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
