import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";

import ScreenContainer from "../components/layout/ScreenContainer";
import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import { getLoryaneTheme } from "../constants/theme";
import type { ProfileStackParamList } from "../navigation/types";
import {
  ApiError,
  deleteProfile,
  login,
  register,
  updateProfile,
} from "../services/api";
import {
  clearAuthSession,
  readAuthSession,
  saveAuthSession,
  updateStoredUser,
} from "../services/authSession";
import { clearUserLocalData } from "../services/localData";
import { resetRevenueCatAfterAccountDeletion } from "../services/revenueCatIdentity";

type Props = NativeStackScreenProps<ProfileStackParamList, "Auth">;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export default function AuthScreen({ navigation, route }: Props) {
  const theme = getLoryaneTheme("light");
  const mode = route.params?.mode ?? "auth";
  const [pseudo, setPseudo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (mode !== "edit") return;

    void readAuthSession()
      .then((session) => {
        if (!session) {
          Alert.alert("Accès refusé", "Vous devez être connecté.");
          navigation.goBack();
          return;
        }

        setPseudo(session.user.pseudo ?? "");
        setEmail(session.user.email);
      })
      .catch(() => {
        Alert.alert("Profil indisponible", "La session locale n’a pas pu être lue.");
        navigation.goBack();
      });
  }, [mode, navigation]);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert("Champs manquants", "Renseignez votre e-mail et votre mot de passe.");
      return;
    }

    setLoading(true);
    try {
      await saveAuthSession(await login(email, password));
      Alert.alert("Connexion", "Connexion réussie.");
      navigation.goBack();
    } catch (error) {
      Alert.alert("Connexion impossible", errorMessage(error, "Réessayez dans un instant."));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!email.trim() || !password) {
      Alert.alert("Champs manquants", "Renseignez votre e-mail et un mot de passe.");
      return;
    }

    if (password.length < 10) {
      Alert.alert("Mot de passe trop court", "Utilisez au moins 10 caractères.");
      return;
    }

    setLoading(true);
    try {
      await saveAuthSession(await register(email, password, pseudo));
      Alert.alert("Inscription", "Votre compte a été créé.");
      navigation.goBack();
    } catch (error) {
      Alert.alert("Inscription impossible", errorMessage(error, "Réessayez dans un instant."));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (!email.trim()) {
      Alert.alert("Champ manquant", "Renseignez votre adresse e-mail.");
      return;
    }

    setLoading(true);
    try {
      const user = await updateProfile(pseudo, email);
      await updateStoredUser(user, true);
      Alert.alert("Profil", "Vos informations ont été mises à jour.");
      navigation.goBack();
    } catch (error) {
      Alert.alert("Mise à jour impossible", errorMessage(error, "Réessayez dans un instant."));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Supprimer définitivement le compte ?",
      Platform.OS === "android"
        ? "Le compte et ses données d’identification seront supprimés. Un abonnement Google Play actif doit être annulé séparément dans Google Play."
        : "Le compte et ses données d’identification seront supprimés. Un abonnement Apple actif doit être annulé séparément dans les réglages de l’App Store.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Gérer l’abonnement",
          onPress: () => {
            const url =
              Platform.OS === "ios"
                ? "https://apps.apple.com/account/subscriptions"
                : "https://play.google.com/store/account/subscriptions";
            void Linking.openURL(url);
          },
        },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              const session = await readAuthSession();
              await deleteProfile();
              await Promise.allSettled([
                clearAuthSession(),
                clearUserLocalData(session?.user._id),
                session
                  ? resetRevenueCatAfterAccountDeletion(session.user.loryaneId)
                  : Promise.resolve(),
              ]);
              Alert.alert("Compte supprimé", "Votre compte Loryane a été supprimé.");
              navigation.popToTop();
            } catch (error) {
              Alert.alert(
                "Suppression impossible",
                errorMessage(error, "Réessayez dans un instant.")
              );
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: theme.primary }]}>
            {mode === "edit" ? "Modifier mon profil" : "Connexion / Inscription"}
          </Text>

          <TextInput
            accessibilityLabel="Pseudo"
            placeholder="Pseudo (facultatif)"
            placeholderTextColor="#777"
            value={pseudo}
            onChangeText={setPseudo}
            style={styles.input}
            autoCapitalize="words"
            autoComplete="nickname"
            maxLength={50}
          />

          <TextInput
            accessibilityLabel="Adresse e-mail"
            placeholder="Adresse e-mail"
            placeholderTextColor="#777"
            value={email}
            onChangeText={setEmail}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            maxLength={254}
          />

          {mode !== "edit" && (
            <TextInput
              accessibilityLabel="Mot de passe"
              placeholder="Mot de passe (10 caractères minimum)"
              placeholderTextColor="#777"
              value={password}
              onChangeText={setPassword}
              style={styles.input}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              maxLength={128}
            />
          )}

          <PrimaryButton
            label={mode === "edit" ? "Mettre à jour" : "Se connecter"}
            onPress={mode === "edit" ? handleUpdate : handleLogin}
            disabled={loading}
          />

          {mode !== "edit" && (
            <>
              <SecondaryButton
                label="Mot de passe oublié ?"
                onPress={() => {
                  const recoveryEmail = email.trim();
                  setPassword("");
                  navigation.navigate("ForgotPassword", {
                    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)
                      ? recoveryEmail
                      : undefined,
                  });
                }}
                disabled={loading}
              />
              <SecondaryButton
                label="Créer un compte"
                onPress={handleRegister}
                disabled={loading}
              />
            </>
          )}

          {mode === "edit" && (
            <>
              <SecondaryButton
                label="Annuler"
                onPress={navigation.goBack}
                disabled={loading}
              />
              <SecondaryButton
                label="Supprimer définitivement mon compte"
                onPress={handleDeleteAccount}
                disabled={loading}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
    justifyContent: "center",
    alignItems: "stretch",
    gap: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  input: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#aa755d",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#fff",
    color: "#251b17",
  },
});
