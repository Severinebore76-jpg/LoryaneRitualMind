import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useState } from "react";
import { Alert, Linking, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "../components/themed-text";
import { ThemedView } from "../components/themed-view";
import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import { getLoryaneTheme } from "../constants/theme";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import type { ProfileStackParamList } from "../navigation/types";
import { GOOGLE_SUBSCRIPTIONS_URL } from "../services/androidSubscriptionOffer";
import { clearAuthSession, readAuthSession } from "../services/authSession";
import {
  isDailyReminderEnabled,
  setDailyReminderEnabled,
} from "../services/dailyReminder";
import { currentOwner, eraseJourney } from "../services/personalized/storage";
import { syncCycleReminder } from "../services/personalized/reminder";
import type { AuthenticatedUser } from "../types/auth";

type Props = NativeStackScreenProps<ProfileStackParamList, "ProfilMain">;

export default function ProfileScreen({ navigation }: Props) {
  const theme = getLoryaneTheme("light");
  const insets = useSafeAreaInsets();
  const { isPremium } = usePremiumAccess();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const [session, enabled] = await Promise.all([
        readAuthSession(),
        isDailyReminderEnabled(),
      ]);
      setUser(session?.user ?? null);
      setReminderEnabled(enabled);
    } catch {
      setUser(null);
      setReminderEnabled(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile])
  );

  const handleLogout = async () => {
    setBusy(true);
    try {
      await clearAuthSession();
      setUser(null);
    } finally {
      setBusy(false);
    }
  };

  const handleManageSubscription = async () => {
    setBusy(true);
    try {
      await Linking.openURL(GOOGLE_SUBSCRIPTIONS_URL);
    } catch {
      Alert.alert(
        "Google Play indisponible",
        "Ouvre Google Play, puis Paiements et abonnements → Abonnements pour gérer ton abonnement."
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleReminder = async () => {
    setBusy(true);
    try {
      const enabled = await setDailyReminderEnabled(!reminderEnabled);
      setReminderEnabled(enabled);
      if (!enabled && !reminderEnabled) {
        Alert.alert(
          "Notifications désactivées",
          "Autorisez les notifications dans les réglages de l’iPhone pour recevoir le rappel quotidien."
        );
      }
    } catch {
      Alert.alert("Rappel indisponible", "Le rappel quotidien n’a pas pu être modifié.");
    } finally {
      setBusy(false);
    }
  };

  const displayName = user?.pseudo || user?.email.split("@")[0] || "Utilisateur invité";

  return (
    <ThemedView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: 50,
          alignItems: "center",
          paddingTop: insets.top + 10,
        }}
      >
        <ThemedText type="title" style={{ color: theme.primary }}>
          Profil
        </ThemedText>

        <ThemedView style={styles.card}>
          <ThemedView style={styles.avatar}>
            <ThemedText style={styles.avatarInitial}>
              {displayName.charAt(0).toUpperCase()}
            </ThemedText>
          </ThemedView>

          <ThemedText style={styles.userName}>{displayName}</ThemedText>
          <ThemedText style={styles.userEmail}>
            {user?.email ?? "Aucune adresse enregistrée"}
          </ThemedText>
          <ThemedText style={styles.connectionStatus}>
            {user ? "Connectée" : "Non connectée"}
          </ThemedText>

          {user ? (
            <>
              <SecondaryButton
                label="Modifier mes informations"
                onPress={() => navigation.navigate("Auth", { mode: "edit" })}
                disabled={busy}
                style={styles.buttonSpacing}
              />
              <SecondaryButton
                label="Se déconnecter"
                onPress={handleLogout}
                disabled={busy}
              />
            </>
          ) : (
            <PrimaryButton
              label="Créer un compte / Se connecter"
              onPress={() => navigation.navigate("Auth")}
              disabled={busy}
            />
          )}
        </ThemedView>

        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Statut d’abonnement</ThemedText>
          {isPremium ? (
            <>
              <ThemedText style={styles.statusPlus}>✨ Loryane+ — accès complet</ThemedText>
              <ThemedText style={styles.subscriptionText}>
                Votre accès premium est actif.
              </ThemedText>
            </>
          ) : (
            <>
              <ThemedText style={styles.statusFree}>✦ Accès gratuit</ThemedText>
              <ThemedText style={styles.subscriptionText}>
                Activez Loryane+ pour accéder aux rituels, méditations, favoris et historique.
              </ThemedText>
              <PrimaryButton
                label="Découvrir Loryane+"
                onPress={() => navigation.navigate("Subscription")}
              />
            </>
          )}
          {Platform.OS === "android" && (
            <SecondaryButton
              label="Gérer mon abonnement Google Play"
              onPress={handleManageSubscription}
              disabled={busy}
            />
          )}
          <SecondaryButton
            label="Abonnement et restauration des achats"
            onPress={() => navigation.navigate("Subscription")}
            disabled={busy}
          />
        </ThemedView>

        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Rappel quotidien</ThemedText>
          <ThemedText style={styles.subscriptionText}>
            Recevez un rappel local chaque jour à 9 h. L’autorisation n’est demandée qu’après votre choix.
          </ThemedText>
          <SecondaryButton
            label={reminderEnabled ? "Désactiver le rappel" : "Activer le rappel à 9 h"}
            onPress={toggleReminder}
            disabled={busy}
          />
        </ThemedView>

        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Informations légales</ThemedText>
          <SecondaryButton label="Mentions légales & RGPD" onPress={() => navigation.navigate("Legal")} />
          <SecondaryButton label="Politique de confidentialité" onPress={() => navigation.navigate("Confidentiality")} />
          <SecondaryButton label="Effacer mes données de rituels personnalisés" onPress={() => {
            Alert.alert("Effacer mes cycles et mes rituels sur cet appareil ?", undefined, [
              {text:"Annuler",style:"cancel"}, {text:"Effacer",style:"destructive",onPress:async()=>{
                try { await eraseJourney(await currentOwner()); await syncCycleReminder(); Alert.alert("Données locales effacées."); }
                catch { Alert.alert("Impossible de terminer la suppression. Réessaie depuis ton profil."); }
              }}]);
          }}/>
          <SecondaryButton label="Données personnelles" onPress={() => navigation.navigate("DataPolicy")} />
          <SecondaryButton label="Conditions d’utilisation (CGU)" onPress={() => navigation.navigate("CGU")} />
          <SecondaryButton label="Conditions de vente (CGV)" onPress={() => navigation.navigate("CGV")} />
          <SecondaryButton label="Facturation & remboursement" onPress={() => navigation.navigate("Billing")} />
        </ThemedView>

        <PrimaryButton
          label="À propos de Loryane"
          onPress={() => navigation.navigate("Apropos")}
        />
        <PrimaryButton
          label="Loryane Essentielle"
          onPress={() => setModalVisible(true)}
          style={styles.buttonSpacing}
        />
      </ScrollView>

      <Modal
        transparent
        animationType="fade"
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <ThemedText style={styles.modalTitle}>Disponible prochainement ✨</ThemedText>
            <ThemedText style={styles.modalText}>
              La version Loryane Essentielle sera bientôt intégrée dans l’app.
            </ThemedText>
            <PrimaryButton label="Fermer" onPress={() => setModalVisible(false)} size="sm" />
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  card: {
    width: "90%",
    marginTop: 26,
    paddingVertical: 22,
    paddingHorizontal: 18,
    backgroundColor: "#f7efe8",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d6b98c55",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 40,
    backgroundColor: "#fff5f0",
    borderWidth: 1,
    borderColor: "#dec5a5",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitial: { fontSize: 30, lineHeight: 30, color: "#7c4e3a", fontWeight: "600" },
  userName: { fontSize: 17, fontWeight: "600", color: "#3f2f28", marginTop: 8 },
  userEmail: { fontSize: 14, color: "#5c4439", textAlign: "center" },
  connectionStatus: { fontSize: 14, color: "#7c4e3a", fontWeight: "600" },
  cardTitle: { fontSize: 17, fontWeight: "700", color: "#3f2f28" },
  statusFree: { fontSize: 15, fontWeight: "600", color: "#7c4e3a" },
  statusPlus: { fontSize: 15, fontWeight: "700", color: "#806025" },
  subscriptionText: { fontSize: 14, color: "#3f2f28", textAlign: "center", lineHeight: 20 },
  buttonSpacing: { marginTop: 12 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalBox: {
    width: "80%",
    backgroundColor: "#fff5f0",
    padding: 26,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d6b98c",
    alignItems: "center",
    gap: 14,
  },
  modalTitle: { fontSize: 18, color: "#3f2f28", fontWeight: "700", textAlign: "center" },
  modalText: { fontSize: 15, color: "#3f2f28", textAlign: "center" },
});
