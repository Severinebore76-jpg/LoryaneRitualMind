// screens/CGV/SubscriptionPolicyScreen.tsx
import React from "react";
import { Platform, ScrollView, StyleSheet } from "react-native";
import { ThemedText } from "../../components/themed-text";
import { ThemedView } from "../../components/themed-view";
import { getLoryaneTheme } from "../../constants/theme";

export default function SubscriptionPolicyScreen() {
  const theme = getLoryaneTheme("light");
  const storeName = Platform.OS === "android" ? "Google Play" : "l’App Store";
  const paymentPlatform = Platform.OS === "android"
    ? "Sur Android, le paiement est géré par Google via Google Play."
    : "Sur iOS, le paiement est géré par Apple via l’App Store.";
  const cancellationSettings = Platform.OS === "android"
    ? "Google Play"
    : "les réglages de ton compte Apple";

  return (
    <ThemedView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>

        <ThemedText
          type="title"
          style={{
            color: theme.primary,
            textAlign: "center",
            marginTop: 40,
            marginBottom: 20,
          }}
        >
          Conditions Générales de Vente & Abonnement Loryane+
        </ThemedText>

        {/* 1 — Objet */}
        <ThemedText style={styles.sectionTitle}>1. Objet</ThemedText>
        <ThemedText style={styles.text}>
          Les présentes Conditions Générales de Vente (CGV) encadrent l’abonnement
          Loryane+ permettant d'accéder aux contenus et fonctionnalités Premium de
          l’application Loryane Ritual Mind.
        </ThemedText>

        {/* 2 — Services Premium */}
        <ThemedText style={styles.sectionTitle}>2. Contenus & Services Premium</ThemedText>
        <ThemedText style={styles.text}>
          L’abonnement Loryane+ donne accès notamment à :
          {"\n"}• rituel complet du jour{"\n"}
          • méditations audio-guidées et leurs textes{"\n"}
          • favoris conservés sur l’appareil{"\n"}
          • historique local des 7 derniers rituels
          {"\n"}{"\n"}
          Loryane Ritual Mind peut faire évoluer ces services à tout moment.
        </ThemedText>

        {/* 3 — Prix */}
        <ThemedText style={styles.sectionTitle}>3. Prix</ThemedText>
        <ThemedText style={styles.text}>
          Une formule mensuelle et une formule annuelle peuvent être proposées.
          Le prix contractuel est celui affiché par {storeName} dans l’application
          au moment de la confirmation ; il peut varier selon le pays, la devise et les taxes.
        </ThemedText>

        {/* 4 — Paiement */}
        <ThemedText style={styles.sectionTitle}>4. Paiement</ThemedText>
        <ThemedText style={styles.text}>
          {paymentPlatform} RevenueCat transmet
          à l’application le statut du droit d’abonnement. Aucune donnée bancaire n’est
          stockée par Loryane Ritual Mind.
        </ThemedText>

        {/* 5 — Renouvellement */}
        <ThemedText style={styles.sectionTitle}>5. Renouvellement automatique</ThemedText>
        <ThemedText style={styles.text}>
          Les abonnements sont reconduits automatiquement.
          {"\n"}{"\n"}
          Tu peux annuler le renouvellement depuis {cancellationSettings}.
          L’accès Premium reste actif jusqu’à la fin de la période déjà payée.
        </ThemedText>

        {/* 6 — Résiliation */}
        <ThemedText style={styles.sectionTitle}>6. Résiliation</ThemedText>
        <ThemedText style={styles.text}>
          La résiliation ne donne lieu à aucun remboursement partiel.
          {"\n"}{"\n"}
          En cas de problème technique majeur, tu peux contacter :
          {"\n"}📧 support@loryane.com
        </ThemedText>

        {/* 7 — Modifications */}
        <ThemedText style={styles.sectionTitle}>7. Modifications des CGV</ThemedText>
        <ThemedText style={styles.text}>
          Loryane Ritual Mind peut modifier les présentes CGV. Toute modification
          sera annoncée avant son entrée en vigueur.
        </ThemedText>

        {/* 8 — Droit applicable */}
        <ThemedText style={styles.sectionTitle}>8. Droit applicable</ThemedText>
        <ThemedText style={styles.text}>
          Les présentes CGV sont soumises au droit français.
        </ThemedText>

        <ThemedText
          style={[
            styles.text,
            { marginTop: 40, opacity: 0.6, textAlign: "center" },
          ]}
        >
          Dernière mise à jour : 11 septembre 2026
        </ThemedText>

      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 26 },
  sectionTitle: {
    marginTop: 24,
    fontSize: 17,
    fontWeight: "600",
    color: "#3f2f28",
  },
  text: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 21,
    color: "#3f2f28",
  },
});
