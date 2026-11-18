import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import ScreenContainer from "../components/layout/ScreenContainer";
import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import { getLoryaneTheme } from "../constants/theme";
import type { ProfileStackParamList } from "../navigation/types";
import { ApiError, requestPasswordReset } from "../services/api";

type Props = NativeStackScreenProps<ProfileStackParamList, "ForgotPassword">;

export default function ForgotPasswordScreen({ navigation, route }: Props) {
  const theme = getLoryaneTheme("light");
  const [email, setEmail] = useState(route.params?.email ?? "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestPending = useRef(false);

  const handleRequest = async () => {
    if (requestPending.current) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      setError("Renseignez l’adresse e-mail complète utilisée pour votre compte Loryane.");
      return;
    }

    requestPending.current = true;
    setLoading(true);
    setError(null);
    Keyboard.dismiss();

    try {
      setMessage(await requestPasswordReset(normalizedEmail));
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.status === 404
            ? "La récupération du mot de passe est momentanément indisponible. Réessayez plus tard."
            : requestError.message
          : "L’envoi de la demande a échoué. Réessayez dans un instant."
      );
    } finally {
      requestPending.current = false;
      setLoading(false);
    }
  };

  const returnToLogin = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace("Auth", { mode: "auth" });
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, { backgroundColor: theme.surface }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.primary }]}>
              Mot de passe oublié
            </Text>

            {message ? (
              <>
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.body, { color: theme.text }]}
                >
                  {message}
                </Text>
                <Text style={[styles.body, { color: theme.text }]}>
                  Consultez aussi vos courriers indésirables. Ouvrez le lien reçu pour choisir
                  un nouveau mot de passe, puis revenez vous connecter dans Loryane.
                </Text>
                <PrimaryButton label="Se connecter" onPress={returnToLogin} />
              </>
            ) : (
              <>
                <Text style={[styles.body, { color: theme.text }]}>
                  Saisissez l’adresse e-mail utilisée pour votre compte Loryane afin de
                  demander un lien de réinitialisation.
                </Text>

                <TextInput
                  accessibilityLabel="Adresse e-mail du compte Loryane"
                  placeholder="Adresse e-mail"
                  placeholderTextColor="#777"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setError(null);
                  }}
                  style={styles.input}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  maxLength={254}
                  editable={!loading}
                  returnKeyType="send"
                  onSubmitEditing={() => void handleRequest()}
                />

                {error && (
                  <Text
                    accessibilityRole="alert"
                    accessibilityLiveRegion="assertive"
                    style={[styles.body, { color: theme.error }]}
                  >
                    {error}
                  </Text>
                )}

                <PrimaryButton
                  label="Envoyer le lien"
                  onPress={() => void handleRequest()}
                  loading={loading}
                  disabled={loading}
                />
                <SecondaryButton
                  label="Retour à la connexion"
                  onPress={returnToLogin}
                  disabled={loading}
                />
              </>
            )}
          </View>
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
  },
  card: {
    borderWidth: 1,
    borderColor: "#d6b98c",
    borderRadius: 24,
    padding: 24,
    gap: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    textAlign: "center",
  },
  body: { fontSize: 16, lineHeight: 24 },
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
