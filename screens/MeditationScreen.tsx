// screens/MeditationScreen.tsx
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import { requestMeditationPreview } from "../services/api";
import ScreenContainer from "../components/layout/ScreenContainer"; // ✅ AJOUT

import { ThemedText } from "../components/themed-text";
import { ThemedView } from "../components/themed-view";
import BaseCard from "../components/ui/cards/BaseCard";

import {
  meditationAudios,
  meditationImages,
  meditationTexts,
} from "../constants/meditationAssets";

import { energiesByMonth } from "../constants/meditationEnergies";
import { getLoryaneTheme } from "../constants/theme";

// SVG icons
import { PauseIcon } from "../components/icons/PauseIcon";
import { PlayIcon } from "../components/icons/PlayIcon";
import { StopIcon } from "../components/icons/StopIcon";

const MeditationScreen: React.FC = () => {
  const { accessOwner, isPremium } = usePremiumAccess();
  const month = (new Date().getMonth() + 1) as keyof typeof meditationImages;
  const trial = __DEV__ && process.env.EXPO_PUBLIC_TEST_R2 === "1";
  // Un changement de compte démonte le lecteur d'essai et écarte les réponses tardives.
  const owner = trial && isPremium && accessOwner?.startsWith("account.") ? accessOwner : null;
  return <MonthlyMeditation key={month + ":" + owner} month={month} owner={owner} />;
};

function MonthlyMeditation({ month, owner }: {
  month: keyof typeof meditationImages;
  owner: string | null;
}) {
  const theme = getLoryaneTheme("light");

  const monthlyImage = meditationImages[month];
  const monthlyAudio = meditationAudios[month];
  const monthlyTextFile = meditationTexts[month];
  const monthlyEnergy = energiesByMonth[month];

  const [preview, setPreview] = useState<
    Awaited<ReturnType<typeof requestMeditationPreview>> | undefined
  >(owner ? undefined : null);
  const player = useAudioPlayer(preview === undefined ? null : preview?.uri ?? monthlyAudio);
  const audioStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (!owner || preview !== undefined) return;
    let active = true;
    void requestMeditationPreview(owner, true, month).then((source) => {
      if (active) setPreview(source);
    });
    return () => { active = false; };
  }, [owner, month, preview]);

  useEffect(() => {
    if (!preview || audioStatus.isLoaded) return;
    const timeout = setTimeout(() => setPreview(null), 12000);
    return () => clearTimeout(timeout);
  }, [preview, audioStatus.isLoaded]);

  // Un lien qui arrive à échéance pendant une pause est renouvelé sans couper
  // une lecture en cours. Le lien et sa date ne quittent pas ce composant.
  useEffect(() => {
    if (!preview || audioStatus.playing) return;
    const timeout = setTimeout(() => setPreview(undefined), Math.max(0, preview.validUntil - Date.now()));
    return () => clearTimeout(timeout);
  }, [preview, audioStatus.playing]);

  const [meditationText, setMeditationText] = useState<string>("");
  // TEXTE
  useEffect(() => {
    try {
      const text = monthlyTextFile?.text;

      if (text) {
        setMeditationText(text);
      } else {
        setMeditationText("Texte indisponible pour le moment.");
      }
    } catch {
      setMeditationText("Texte indisponible pour le moment.");
    }
  }, [monthlyTextFile]);

  const playMeditation = async () => {
    try {
      if (preview && Date.now() >= preview.validUntil) {
        setPreview(undefined);
        return;
      }
      if (audioStatus.didJustFinish) await player.seekTo(0);
      player.play();
    } catch {
      if (preview) setPreview(null);
      Alert.alert("Audio indisponible", "La méditation ne peut pas être lue pour le moment.");
    }
  };

  const pauseMeditation = () => {
    try {
      player.pause();
    } catch {
      Alert.alert("Audio indisponible", "La lecture ne peut pas être mise en pause.");
    }
  };

  const stopMeditation = async () => {
    try {
      player.pause();
      await player.seekTo(0);
    } catch {
      Alert.alert("Audio indisponible", "La lecture ne peut pas être arrêtée.");
    }
  };

  return (
    <ScreenContainer>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={{
          paddingBottom: 70,
          paddingTop: 10, // ✅ remplace ton insets.top
        }}
        showsVerticalScrollIndicator={false}
      >
        <ThemedView
          style={[styles.container, { backgroundColor: theme.background }]}
        >
          {/* TITRE */}
          <ThemedText
            type="title"
            style={[
              styles.title,
              {
                color: theme.primary,
                marginTop: 10, // ✅ conservé (ton équilibre visuel)
              },
            ]}
          >
            Méditation de {monthlyEnergy.name}
          </ThemedText>

          {/* IMAGE */}
          <View
            style={[
              styles.imageWrapper,
              { borderColor: theme.accent },
            ]}
          >
            <Image source={monthlyImage} style={styles.image} />
          </View>

          {/* AUDIO */}
          <View style={[styles.card, { borderColor: theme.primary }]}>
            <ThemedText
              style={[styles.cardTitle, { color: theme.primary }]}
            >
              🎧 Méditation audio
            </ThemedText>

            {owner && (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={preview === null}
                onPress={() => setPreview(null)}
              >
                <ThemedText style={{ color: theme.text, textAlign: "center" }}>
                  {preview === null ? "Test · fichier local" :
                    (preview ? "Test R2" : "Connexion R2…") + " · Revenir au fichier local"}
                </ThemedText>
              </TouchableOpacity>
            )}
            <View
              style={[
                styles.controlsRow,
                { borderColor: theme.primary },
              ]}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={audioStatus.playing ? "Mettre la méditation en pause" : "Lire la méditation"}
                accessibilityState={{ disabled: !audioStatus.isLoaded }}
                onPress={
                  audioStatus.playing
                    ? pauseMeditation
                    : playMeditation
                }
                disabled={!audioStatus.isLoaded}
                activeOpacity={0.8}
                style={[
                  styles.iconBtn,
                  { borderColor: theme.primary },
                  !audioStatus.isLoaded && styles.disabled,
                ]}
              >
                {audioStatus.playing ? (
                  <PauseIcon size={26} />
                ) : (
                  <PlayIcon size={26} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Arrêter la méditation"
                accessibilityState={{ disabled: !audioStatus.isLoaded }}
                onPress={stopMeditation}
                disabled={!audioStatus.isLoaded}
                activeOpacity={0.8}
                style={[
                  styles.iconBtn,
                  { borderColor: theme.primary },
                  !audioStatus.isLoaded && styles.disabled,
                ]}
              >
                <StopIcon size={26} />
              </TouchableOpacity>
            </View>
          </View>

          {/* ENERGIES */}
          <BaseCard borderColor={theme.primary}>
            <ThemedText
              style={[styles.cardTitle, { color: theme.primary }]}
            >
              ✨ Énergies du mois
            </ThemedText>

            <ThemedText style={[styles.bodyText, { color: theme.text }]}>
              {monthlyEnergy.description}
            </ThemedText>
          </BaseCard>

          {/* TEXTE */}
          <BaseCard borderColor={theme.primary}>
            <ThemedText
              style={[styles.cardTitle, { color: theme.primary }]}
            >
              🕊️ Texte de la méditation
            </ThemedText>

            <ThemedText style={[styles.bodyText, { color: theme.text }]}>
              {meditationText}
            </ThemedText>
          </BaseCard>
        </ThemedView>
      </ScrollView>
    </ScreenContainer>
  );
}

export default MeditationScreen;

// STYLES INCHANGÉS
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 22,
  },

  title: {
    marginBottom: 18,
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
  },

  imageWrapper: {
    width: 230,
    height: 230,
    borderRadius: 18,
    overflow: "hidden",
    marginBottom: 22,
    borderWidth: 2,
    backgroundColor: "#f4e7e3",
  },

  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },

  card: {
    width: "100%",
    backgroundColor: "#f4e7e3",
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginBottom: 18,
  },

  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },

  bodyText: {
    fontSize: 15,
    lineHeight: 22,
  },

  controlsRow: {
    width: "100%",
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
  },

  iconBtn: {
    width: 62,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    backgroundColor: "rgba(255,245,240,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
});
