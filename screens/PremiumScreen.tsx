import { type NavigationProp, useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet } from "react-native";
import Purchases, { type PurchasesPackage } from "react-native-purchases";

import ScreenContainer from "../components/layout/ScreenContainer";
import { ThemedText } from "../components/themed-text";
import { ThemedView } from "../components/themed-view";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import { getLoryaneTheme } from "../constants/theme";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import type { ProfileStackParamList, RootTabParamList } from "../navigation/types";
import { ApiError, getCurrentProfile } from "../services/api";
import {
  clearAuthSession,
  readAuthSession,
  updateStoredUser,
} from "../services/authSession";
import {
  ensureRevenueCatIdentity,
  hasPremiumEntitlement,
} from "../services/revenueCatIdentity";

type PremiumNavigation = NavigationProp<RootTabParamList & ProfileStackParamList>;

function wasCancelled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "userCancelled" in error &&
    error.userCancelled === true
  );
}

export default function PremiumScreen() {
  const theme = getLoryaneTheme("light");
  const navigation = useNavigation<PremiumNavigation>();
  const { refreshPremiumAccess } = usePremiumAccess();
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [hasAccount, setHasAccount] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeAction, setActiveAction] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadOffers = async () => {
      try {
        const session = await readAuthSession();
        if (!active) return;

        setHasAccount(Boolean(session));
        if (!session) return;

        let profile = session.user;
        try {
          profile = await getCurrentProfile();
          await updateStoredUser(profile);
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            await clearAuthSession();
            if (active) {
              setHasAccount(false);
              Alert.alert(
                "Session expirée",
                "Reconnectez-vous pour charger les formules d’abonnement."
              );
            }
            return;
          }

          if (!profile.loryaneId) {
            if (active) {
              Alert.alert(
                "Connexion requise",
                "Reconnectez-vous lorsque vous avez accès à Internet."
              );
            }
            return;
          }
        }

        await ensureRevenueCatIdentity(profile.loryaneId, profile.email);
        const offerings = await Purchases.getOfferings();
        if (active) setPackages(offerings.current?.availablePackages ?? []);
      } catch {
        if (active) {
          Alert.alert(
            "Offres indisponibles",
            "Les formules d’abonnement ne peuvent pas être chargées pour le moment."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadOffers();
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async (productId: string) => {
    const selectedPackage = packages.find(
      (item) => item.product.identifier === productId
    );
    if (!selectedPackage) {
      Alert.alert("Offre indisponible", "Rechargez cette page et réessayez.");
      return;
    }

    setActiveAction(productId);
    try {
      const { customerInfo } = await Purchases.purchasePackage(selectedPackage);
      if (!hasPremiumEntitlement(customerInfo)) {
        Alert.alert("Achat en attente", "L’accès sera activé après validation par Apple.");
        return;
      }

      await refreshPremiumAccess();
      navigation.navigate("Accueil");
      Alert.alert("Loryane+ activé", "Votre accès premium est maintenant actif.");
    } catch (error) {
      if (!wasCancelled(error)) {
        Alert.alert("Paiement impossible", "Aucun débit n’a été confirmé. Réessayez plus tard.");
      }
    } finally {
      setActiveAction(null);
    }
  };

  const handleRestore = async () => {
    setActiveAction("restore");
    try {
      const customerInfo = await Purchases.restorePurchases();
      if (!hasPremiumEntitlement(customerInfo)) {
        Alert.alert("Aucun achat actif", "Aucun abonnement Loryane+ actif n’a été trouvé.");
        return;
      }

      await refreshPremiumAccess();
      navigation.navigate("Accueil");
      Alert.alert("Achats restaurés", "Votre accès Loryane+ est de nouveau actif.");
    } catch {
      Alert.alert("Restauration impossible", "Réessayez dans un instant.");
    } finally {
      setActiveAction(null);
    }
  };

  const monthly = packages.find(
    (item) => item.product.identifier === "loryane.premium.monthly"
  );
  const yearly = packages.find(
    (item) => item.product.identifier === "loryane.premium.yearly"
  );

  return (
    <ScreenContainer>
      <ThemedView style={[styles.container, { backgroundColor: theme.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <ThemedText type="title" style={[styles.title, { color: theme.primary }]}>
            Loryane+
          </ThemedText>
          <ThemedText style={styles.subtitle}>
            Un espace intérieur, rien que pour toi.
          </ThemedText>

          <ThemedView style={styles.heroCard}>
            <ThemedText style={styles.heroTitle}>Quand le rituel devient un refuge</ThemedText>
            <ThemedText style={styles.heroText}>
              Loryane+ ouvre le rituel quotidien, les méditations guidées et leurs textes,
              ainsi que les favoris et l’historique enregistrés sur cet appareil.
            </ThemedText>
          </ThemedView>

          <ThemedView style={styles.card}>
            <ThemedText style={styles.sectionTitle}>Ce que Loryane+ débloque</ThemedText>
            <ThemedText style={styles.bullet}>✦ Rituel complet du jour</ThemedText>
            <ThemedText style={styles.bullet}>✦ Méditation guidée de chaque mois</ThemedText>
            <ThemedText style={styles.bullet}>✦ Favoris conservés sur l’appareil</ThemedText>
            <ThemedText style={styles.bullet}>✦ Historique des 7 derniers rituels</ThemedText>
          </ThemedView>

          <ThemedView style={styles.card}>
            <ThemedText style={styles.sectionTitle}>Choisis ton rythme</ThemedText>

            {hasAccount === null ? (
              <ThemedText style={styles.heroText}>Chargement des offres…</ThemedText>
            ) : !hasAccount ? (
              <>
                <ThemedText style={styles.heroText}>
                  Connecte-toi ou crée un compte avant de choisir une formule. Cela permet de
                  rattacher correctement ton achat à ton compte Loryane.
                </ThemedText>
                <SecondaryButton
                  label="Créer un compte / Se connecter"
                  onPress={() => navigation.navigate("Profil", { screen: "Auth" })}
                />
              </>
            ) : (
              <>
                <SecondaryButton
                  label={`Formule mensuelle — ${monthly?.product.priceString ?? "indisponible"}`}
                  onPress={() => handleSubscribe("loryane.premium.monthly")}
                  disabled={!monthly || loading || activeAction !== null}
                  loading={activeAction === "loryane.premium.monthly"}
                />
                <SecondaryButton
                  label={`Formule annuelle — ${yearly?.product.priceString ?? "indisponible"}`}
                  onPress={() => handleSubscribe("loryane.premium.yearly")}
                  disabled={!yearly || loading || activeAction !== null}
                  loading={activeAction === "loryane.premium.yearly"}
                />
                <ThemedText style={styles.legalNote}>
                  Prix affichés par l’App Store. L’abonnement est renouvelé automatiquement sauf
                  résiliation depuis les réglages Apple. Les conditions Apple s’appliquent.
                </ThemedText>
                <SecondaryButton
                  label="Restaurer mes achats"
                  onPress={handleRestore}
                  disabled={loading || activeAction !== null}
                  loading={activeAction === "restore"}
                />
              </>
            )}
          </ThemedView>

          <SecondaryButton
            label="Continuer en mode gratuit"
            onPress={() => navigation.navigate("Accueil")}
            style={styles.continueButton}
          />
        </ScrollView>
      </ThemedView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  scrollContent: { paddingBottom: 40, paddingTop: 20, alignItems: "center" },
  title: { marginBottom: 4, textAlign: "center" },
  subtitle: { fontSize: 15, textAlign: "center", color: "#5c4439", marginBottom: 20 },
  heroCard: {
    width: "94%",
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "#d6b98c66",
    backgroundColor: "#f7efe8",
    marginBottom: 20,
  },
  heroTitle: { fontSize: 18, fontWeight: "700", color: "#3f2f28", marginBottom: 8 },
  heroText: { fontSize: 14, lineHeight: 20, color: "#3f2f28", marginBottom: 10 },
  card: {
    width: "94%",
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "#d6b98c55",
    backgroundColor: "#f7efe8",
    marginTop: 18,
    gap: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#3f2f28", marginBottom: 6 },
  bullet: { fontSize: 14, color: "#3f2f28" },
  legalNote: { fontSize: 11, lineHeight: 16, color: "#6f574a", marginTop: 10 },
  continueButton: { marginTop: 30 },
});
