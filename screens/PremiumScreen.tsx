import { type NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet } from "react-native";
import Purchases, {
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
  type PurchasesPackage,
} from "react-native-purchases";

import ScreenContainer from "../components/layout/ScreenContainer";
import { ThemedText } from "../components/themed-text";
import { ThemedView } from "../components/themed-view";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import { getLoryaneTheme } from "../constants/theme";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import type { ProfileStackParamList, RootTabParamList } from "../navigation/types";
import { ApiError, getCurrentProfile } from "../services/api";
import { getAndroidSubscriptionOffer } from "../services/androidSubscriptionOffer";
import {
  clearAuthSession,
  readAuthSession,
  updateStoredUser,
} from "../services/authSession";
import {
  ensureRevenueCatConfigured,
  ensureRevenueCatIdentity,
  hasPremiumEntitlement,
  restoreRevenueCatPurchases,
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

function isPaymentPending(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR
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
  const storeInstructions = Platform.OS === "android" ? "de Google Play" : "d’Apple";
  const pendingPurchaseMessage =
    `Suis les instructions ${storeInstructions} pour finaliser ton achat. ` +
    "L’accès sera activé après validation.";
  const subscriptionTerms = Platform.OS === "android"
    ? "Prix affichés par Google Play. L’abonnement est renouvelé automatiquement sauf résiliation depuis Google Play. Les conditions Google Play s’appliquent."
    : "Prix affichés par l’App Store. L’abonnement est renouvelé automatiquement sauf résiliation depuis les réglages Apple. Les conditions Apple s’appliquent.";

  useFocusEffect(useCallback(() => {
    let active = true;

    const loadOffers = async () => {
      setHasAccount(null);
      setPackages([]);
      setLoading(true);
      try {
        const session = await readAuthSession();
        if (!active) return;

        setHasAccount(Boolean(session));
        if (!session) {
          // Achat possible sans compte (règle App Store 5.1.1(v)).
          await ensureRevenueCatConfigured();
          if (!active) return;
          const offerings = await Purchases.getOfferings();
          if (active) setPackages(offerings.current?.availablePackages ?? []);
          return;
        }

        let profile = session.user;
        try {
          profile = await getCurrentProfile();
          if (!active) return;
          await updateStoredUser(profile);
        } catch (error) {
          if (!active) return;
          if (error instanceof ApiError && error.status === 401) {
            await clearAuthSession();
            if (active) {
              setHasAccount(false);
              Alert.alert(
                "Session expirée",
                "Tu peux te reconnecter depuis ton profil. Les formules restent disponibles sans compte."
              );
            }
            await ensureRevenueCatConfigured();
            if (!active) return;
            const offerings = await Purchases.getOfferings();
            if (active) setPackages(offerings.current?.availablePackages ?? []);
            return;
          }

          if (!profile.loryaneId) {
            await clearAuthSession();
            if (!active) return;
            setHasAccount(false);
            await ensureRevenueCatConfigured();
            const offerings = await Purchases.getOfferings();
            if (active) setPackages(offerings.current?.availablePackages ?? []);
            return;
          }
        }

        if (!active) return;
        await ensureRevenueCatIdentity(profile.loryaneId, profile.email)
          .catch(() => ensureRevenueCatConfigured());
        if (!active) return;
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
  }, []));

  const monthly = packages.find(
    (item) => item.packageType === PACKAGE_TYPE.MONTHLY
  );
  const yearly = packages.find(
    (item) => item.packageType === PACKAGE_TYPE.ANNUAL
  );
  const monthlyOffer = Platform.OS === "android"
    ? getAndroidSubscriptionOffer(monthly) : null;
  const yearlyOffer = Platform.OS === "android"
    ? getAndroidSubscriptionOffer(yearly) : null;

  const handleSubscribe = async (packageType: PACKAGE_TYPE) => {
    const selectedPackage = packages.find(
      (item) => item.packageType === packageType
    );
    const displayedOffer = packageType === PACKAGE_TYPE.MONTHLY
      ? monthlyOffer : yearlyOffer;
    if (!selectedPackage || (Platform.OS === "android" && !displayedOffer)) {
      Alert.alert("Offre indisponible", "Rechargez cette page et réessayez.");
      return;
    }

    setActiveAction(packageType);
    try {
      const { customerInfo } = Platform.OS === "android" && displayedOffer
        ? await Purchases.purchaseSubscriptionOption(displayedOffer.option)
        : await Purchases.purchasePackage(selectedPackage);
      if (!hasPremiumEntitlement(customerInfo)) {
        Alert.alert("Achat en attente", pendingPurchaseMessage);
        return;
      }

      await refreshPremiumAccess();
      navigation.navigate("Accueil");
      if (hasAccount) {
        Alert.alert("Loryane+ activé", "Votre accès premium est maintenant actif.");
      } else {
        Alert.alert("Loryane+ activé", "Votre accès est actif sans compte. Vous pouvez créer un compte Loryane maintenant ou plus tard depuis Profil.", [
          { text: "Plus tard", style: "cancel" },
          { text: "Créer un compte / Se connecter", onPress: () => navigation.navigate("Profil", { screen: "Auth" }) },
        ]);
      }
    } catch (error) {
      if (isPaymentPending(error)) {
        Alert.alert("Achat en attente", pendingPurchaseMessage);
      } else if (!wasCancelled(error)) {
        Alert.alert("Paiement impossible", "Aucun débit n’a été confirmé. Réessayez plus tard.");
      }
    } finally {
      setActiveAction(null);
    }
  };

  const handleRestore = async () => {
    setActiveAction("restore");
    try {
      const session = await readAuthSession();
      const customerInfo = await restoreRevenueCatPurchases(session?.user.loryaneId);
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

            {loading ? (
              <ThemedText style={styles.heroText}>Chargement des offres…</ThemedText>
            ) : (
              <>
                <SecondaryButton
                  label={Platform.OS === "android"
                    ? `Formule mensuelle — ${monthlyOffer
                      ? `${monthlyOffer.trialDays ? "7 jours gratuits, puis " : ""}${monthlyOffer.priceLabel}`
                      : "indisponible"}`
                    : `Formule mensuelle — ${monthly?.product.priceString ?? "indisponible"}`}
                  onPress={() => handleSubscribe(PACKAGE_TYPE.MONTHLY)}
                  disabled={!monthly || (Platform.OS === "android" && !monthlyOffer) || loading || activeAction !== null}
                  loading={activeAction === PACKAGE_TYPE.MONTHLY}
                />
                {monthlyOffer && (
                  <ThemedText style={styles.legalNote}>{monthlyOffer.terms}</ThemedText>
                )}
                <SecondaryButton
                  label={Platform.OS === "android"
                    ? `Formule annuelle — ${yearlyOffer
                      ? `${yearlyOffer.trialDays ? "7 jours gratuits, puis " : ""}${yearlyOffer.priceLabel}`
                      : "indisponible"}`
                    : `Formule annuelle — ${yearly?.product.priceString ?? "indisponible"}`}
                  onPress={() => handleSubscribe(PACKAGE_TYPE.ANNUAL)}
                  disabled={!yearly || (Platform.OS === "android" && !yearlyOffer) || loading || activeAction !== null}
                  loading={activeAction === PACKAGE_TYPE.ANNUAL}
                />
                {yearlyOffer && (
                  <ThemedText style={styles.legalNote}>{yearlyOffer.terms}</ThemedText>
                )}
                <ThemedText style={styles.legalNote}>
                  {subscriptionTerms}
                </ThemedText>
                <SecondaryButton
                  label="Restaurer mes achats"
                  onPress={handleRestore}
                  disabled={loading || activeAction !== null}
                  loading={activeAction === "restore"}
                />
                {!hasAccount && (
                  <>
                    <ThemedText style={styles.legalNote}>
                      Aucun compte n’est nécessaire pour t’abonner. Si tu le souhaites, crée un
                      compte Loryane, à tout moment, pour y rattacher ton abonnement.
                      Si nécessaire, utilise ensuite « Restaurer mes achats ».
                      Les favoris et l’historique restent enregistrés sur cet appareil.
                    </ThemedText>
                    <SecondaryButton
                      label="Créer un compte (facultatif)"
                      onPress={() => navigation.navigate("Profil", { screen: "Auth" })}
                      disabled={activeAction !== null}
                    />
                  </>
                )}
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
