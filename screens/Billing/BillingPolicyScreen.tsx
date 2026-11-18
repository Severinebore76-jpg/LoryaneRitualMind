// screens/BillingPolicyScreen.tsx
import React from "react";
import { Platform, ScrollView, StyleSheet } from "react-native";
import { ThemedText } from "../../components/themed-text";
import { ThemedView } from "../../components/themed-view";
import { getLoryaneTheme } from "../../constants/theme";

export default function BillingPolicyScreen() {
  const theme = getLoryaneTheme("light");
  const paymentPlatform = Platform.OS === "android"
    ? "Sur Android, les paiements sont traités par Google via Google Play."
    : "Sur iOS, les paiements sont traités par Apple via l’App Store.";
  const storeProvider = Platform.OS === "android" ? "Google Play" : "Apple";
  const storeConditions = Platform.OS === "android" ? "de Google Play" : "d’Apple";
  const billingAccount = Platform.OS === "android" ? "Google Play" : "Apple";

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
          Facturation & remboursement
        </ThemedText>

        {/* 1 — Traitement des paiements */}
        <ThemedText style={styles.sectionTitle}>
          1. Traitement des paiements
        </ThemedText>
        <ThemedText style={styles.text}>
          {paymentPlatform}
          {"\n"}{"\n"}
          Tes coordonnées bancaires ne sont jamais stockées dans l’application.
        </ThemedText>

        {/* 2 — Facturation */}
        <ThemedText style={styles.sectionTitle}>2. Facturation</ThemedText>
        <ThemedText style={styles.text}>
          La facture et l’historique d’achat sont disponibles dans ton compte {billingAccount}.
        </ThemedText>

        {/* 3 — Droit de rétractation */}
        <ThemedText style={styles.sectionTitle}>
          3. Droit de rétractation
        </ThemedText>
        <ThemedText style={styles.text}>
          Pour les achats effectués via les stores, la gestion du droit de
          rétractation et des remboursements est encadrée par les conditions {storeConditions}.
          {"\n"}{"\n"}
          Tu peux consulter directement leurs politiques respectives pour connaître
          les modalités précises.
        </ThemedText>

        {/* 4 — Remboursement */}
        <ThemedText style={styles.sectionTitle}>4. Remboursement</ThemedText>
        <ThemedText style={styles.text}>
          En règle générale :
          {"\n"}• aucun remboursement partiel de période entamée n’est effectué{"\n"}
          • toute demande de remboursement liée à un achat via {storeProvider} doit être
          adressée à {storeProvider}
          {"\n"}{"\n"}
          En cas de bug majeur ou problème technique avéré empêchant l’usage de
          l’abonnement, tu peux nous contacter afin que nous examinions ta situation.
        </ThemedText>

        {/* 5 — Frais & taxes */}
        <ThemedText style={styles.sectionTitle}>5. Taxes & devises</ThemedText>
        <ThemedText style={styles.text}>
          Les montants peuvent varier selon le pays, la devise et les taxes en vigueur.
          Le prix effectivement facturé est celui affiché sur la page de confirmation
          de paiement du store.
        </ThemedText>

        {/* 6 — Contact */}
        <ThemedText style={styles.sectionTitle}>6. Contact</ThemedText>
        <ThemedText style={styles.text}>
          Pour toute question liée à la facturation ou à un paiement :{"\n"}
          📧 support@loryane.com
        </ThemedText>

        <ThemedText
          style={[
            styles.text,
            { marginTop: 40, textAlign: "center", opacity: 0.6 },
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
    color: "#3f2f28",
    lineHeight: 21,
  },
});
