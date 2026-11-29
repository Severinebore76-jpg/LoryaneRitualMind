import React from "react";
import { ScrollView, StyleSheet } from "react-native";
import { ThemedText } from "../../components/themed-text";
import { ThemedView } from "../../components/themed-view";
import { getLoryaneTheme } from "../../constants/theme";

export default function ConfidentialityScreen() {
  const theme = getLoryaneTheme("light");

  return (
    <ThemedView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>

        {/* TITRE */}
        <ThemedText
          type="title"
          style={{
            color: theme.primary,
            textAlign: "center",
            marginTop: 40,
            marginBottom: 20,
          }}
        >
          Politique de confidentialité
        </ThemedText>

        {/* INTRO */}
        <ThemedText style={styles.text}>
          Loryane Ritual Mind accorde une importance essentielle à la confidentialité
          et au respect de ton espace personnel.{"\n"}
          L’application a été conçue pour limiter la collecte de données,
          assurer une utilisation sereine et garder toutes tes informations sous ton contrôle.
        </ThemedText>

        <ThemedText style={styles.sectionTitle}>Données de compte</ThemedText>
        <ThemedText style={styles.text}>
          Si tu crées un compte, nous traitons ton adresse e-mail, ton pseudo facultatif,
          un identifiant Loryane aléatoire et les dates techniques du compte. Le mot de
          passe est transformé avant stockage et n’est jamais restitué par l’API.
        </ThemedText>

        {/* DONNÉES LOCALES */}
        <ThemedText style={styles.sectionTitle}>Données stockées localement</ThemedText>
        <ThemedText style={styles.text}>
          Les réponses du cycle personnalisé et les rituels composés sont conservés sur cet appareil. Tu peux les effacer dans « Mon rituel personnalisé ».{"\n"}{"\n"}
          Certaines informations sont conservées uniquement sur ton appareil :{"\n"}
          • favoris{"\n"}
          • historique des rituels{"\n"}
          • préférence du rappel quotidien{"\n"}
          Les textes des rituels sont aussi embarqués dans l’application pour permettre
          leur consultation hors connexion avec un accès Loryane+ actif.
          Le jeton de connexion est protégé par le stockage sécurisé du système.
          Ces données locales peuvent être effacées en supprimant l’app ; supprimer le
          compte depuis le profil efface également les données de compte du serveur.
        </ThemedText>

        {/* CONNECTIVITÉ SERVEUR */}
        <ThemedText style={styles.sectionTitle}>Connexion au serveur</ThemedText>
        <ThemedText style={styles.text}>
          L’application se connecte à l’API Loryane pour authentifier le compte et
          récupérer le message du jour. Le compte est facultatif pour acheter,
          restaurer et utiliser Loryane+. Sans compte, RevenueCat utilise un identifiant
          technique anonyme. L’e-mail et le pseudo sont transmis uniquement lors
          des opérations de compte. L’identifiant Loryane et le statut d’abonnement sont
          traités par RevenueCat ; Apple traite le paiement. Lors de la migration depuis
          la 1.0.7, l’e-mail peut être utilisé une fois pour relier l’ancien achat à
          l’identifiant Loryane, puis l’identifiant aléatoire devient la référence durable.
        </ThemedText>

        {/* UTILISATION DES DONNÉES */}
        <ThemedText style={styles.sectionTitle}>Utilisation des données</ThemedText>
        <ThemedText style={styles.text}>
          Les données sont utilisées pour fournir le service, sécuriser la connexion,
          gérer l’accès Loryane+ et conserver tes favoris, ton historique et ton rappel.
          Elles ne sont ni vendues ni utilisées pour de la publicité ciblée.

        </ThemedText>

        <ThemedText style={styles.sectionTitle}>Conservation</ThemedText>
        <ThemedText style={styles.text}>
          Les données de compte sont conservées tant que le compte existe. Les données
          locales restent sur l’appareil jusqu’à leur suppression ou à la désinstallation.
          Les prestataires peuvent conserver leurs journaux techniques selon leurs propres
          durées légales et de sécurité.
        </ThemedText>

        {/* DROITS UTILISATEUR */}
        <ThemedText style={styles.sectionTitle}>
          Tes droits (RGPD)
        </ThemedText>
        <ThemedText style={styles.text}>
          Conformément au RGPD, tu peux demander :{"\n"}
          • l’accès à tes données{"\n"}
          • leur modification{"\n"}
          • leur suppression{"\n"}
          • leur portabilité{"\n"}
          Il suffit de nous contacter.
        </ThemedText>

        {/* CONTACT */}
        <ThemedText style={styles.sectionTitle}>Contact</ThemedText>
        <ThemedText style={styles.text}>
          Pour toute question concernant la confidentialité :{"\n"}
          📧 support@loryane.com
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
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    color: "#3f2f28",
  },
});
