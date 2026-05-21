// screens/AuthScreen.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import ScreenContainer from "../components/layout/ScreenContainer";

import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";

import { getLoryaneTheme } from "../constants/theme";

// ✅ AJOUT API
import { login, register, updateProfile } from "../backend/services/api";

export default function AuthScreen() {
  const theme = getLoryaneTheme("light");
  const nav = useNavigation();
  const route = useRoute<any>();

  const mode = route.params?.mode || "auth";

  const [pseudo, setPseudo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [originalEmail, setOriginalEmail] = useState("");

  useEffect(() => {
    const loadUser = async () => {
      try {
        if (mode === "edit") {
          const stored = await AsyncStorage.getItem("auth");

          if (!stored) {
            Alert.alert("Accès refusé", "Vous devez être connecté.");
            nav.goBack();
            return;
          }

          const parsed = JSON.parse(stored);

          setPseudo(parsed.user?.pseudo || "");
          setEmail(parsed.user?.email || "");
          setOriginalEmail(parsed.user?.email || "");
        }
      } catch (err) {
        console.log("Erreur prefill user:", err);
      }
    };

    loadUser();
  }, [mode]);

  // ✅ LOGIN
  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert("Erreur", "Veuillez remplir tous les champs.");
      return;
    }

    try {
      const data = await login(email, password);

      await AsyncStorage.setItem(
        "auth",
        JSON.stringify({
          token: data.token,
          user: data.user,
        })
      );

      Alert.alert("Connexion", "Connexion réussie.");
      nav.goBack();
    } catch (err) {
      console.log("LOGIN ERROR:", err);
      Alert.alert("Erreur", "Email ou mot de passe incorrect.");
    }
  };

  const API_URL = "http://192.168.0.38:5050/api";

  // ✅ REGISTER
  const handleRegister = async () => {
    if (!email || !password) {
      Alert.alert("Erreur", "Veuillez remplir tous les champs.");
      return;
    }

    try {
      const data = await register(email, password, pseudo);

      await AsyncStorage.setItem(
        "auth",
        JSON.stringify({
          token: data.token,
          user: data.user,
        })
      );

      Alert.alert("Inscription", "Compte créé.");
      nav.goBack();
    } catch (err) {
      console.log("REGISTER ERROR:", err);
      Alert.alert("Erreur", "Impossible de créer le compte.");
    }
  };

  const handleUpdate = async () => {
    if (!pseudo || !email) {
      Alert.alert("Erreur", "Veuillez remplir les champs.");
      return;
    }

    try {
      const storedAuth = await AsyncStorage.getItem("auth");
      if (!storedAuth) {
        Alert.alert("Accès refusé", "Utilisateur non connecté.");
        return;
      }
      const parsed = JSON.parse(storedAuth);

      const data = await updateProfile(pseudo, email);

      await AsyncStorage.setItem(
        "auth",
        JSON.stringify({
          token: parsed.token,
          user: data.user,
        })
      );

      Alert.alert("Profil", "Informations mises à jour.");
      nav.goBack();
    } catch (err) {
      console.log("UPDATE ERROR:", err);
      Alert.alert("Erreur", "Impossible de mettre à jour.");
    }
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      "Supprimer le compte",
      "Cette action est irréversible. Voulez-vous continuer ?",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            try {
              await AsyncStorage.removeItem("auth");

              Alert.alert("Compte supprimé");
              nav.navigate("ProfilMain" as never);
            } catch (err) {
              console.log("DELETE ERROR:", err);
              Alert.alert("Erreur", "Impossible de supprimer le compte.");
            }
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.container}>
          <Text style={[styles.title, { color: theme.primary }]}>
            {mode === "edit"
              ? "Modifier mon profil"
              : "Connexion / Inscription"}
          </Text>

          <TextInput
            placeholder="Pseudo"
            placeholderTextColor="#aaa"
            value={pseudo}
            onChangeText={setPseudo}
            style={styles.input}
          />

          <TextInput
            placeholder="Email"
            placeholderTextColor="#aaa"
            value={email}
            onChangeText={setEmail}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          {mode !== "edit" && (
            <TextInput
              placeholder="Mot de passe"
              placeholderTextColor="#aaa"
              value={password}
              onChangeText={setPassword}
              style={styles.input}
              secureTextEntry
            />
          )}

          <PrimaryButton
            label={mode === "edit" ? "Mettre à jour" : "Se connecter"}
            onPress={mode === "edit" ? handleUpdate : handleLogin}
            size="md"
          />

          {mode !== "edit" && (
            <SecondaryButton
              label="Créer un compte"
              onPress={handleRegister}
            />
          )}

          {mode === "edit" && (
            <>
              <SecondaryButton
                label="Annuler"
                onPress={() => nav.goBack()}
              />

              <SecondaryButton
                label="Supprimer mon compte"
                onPress={handleDeleteAccount}
              />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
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
    borderWidth: 1,
    borderColor: "#d6b98c",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#fff",
  },
});