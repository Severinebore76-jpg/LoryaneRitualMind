import AsyncStorage from "@react-native-async-storage/async-storage";
import { type RouteProp, useRoute } from "@react-navigation/native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import LoryaneRotatingIcon from "../components/LoryaneRotatingIcon";
import ScreenContainer from "../components/layout/ScreenContainer";
import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import BaseCard from "../components/ui/cards/BaseCard";
import DailyElementsRow from "../components/ui/elements/DailyElementsRow";
import { scale, verticalScale } from "../constants/layout";
import { plantesMensuelles } from "../constants/plantes";
import { getErrorColor, getLoryaneTheme } from "../constants/theme";
import { typography } from "../constants/typography";
import type { RootTabParamList, SavedRitual } from "../navigation/types";
import {
  ApiError,
  type Ritual,
  type TodayRitualResponse,
} from "../services/api";
import { getRitualForDate } from "../services/localRituals";
import { normalizeMonthKey } from "../utils/normalizeMonthKey";

type RitualRoute = RouteProp<RootTabParamList, "Rituel">;

function parseSavedRituals(value: string | null): SavedRitual[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as SavedRitual[]) : [];
  } catch {
    return [];
  }
}

export default function RitualScreen() {
  const route = useRoute<RitualRoute>();
  const favorite = route.params?.fromFavorites ? route.params.favorite : undefined;
  const [ritual, setRitual] = useState<Ritual | null>(favorite ?? null);
  const [loading, setLoading] = useState(!favorite);
  const [error, setError] = useState<string | null>(null);
  const [monthFile, setMonthFile] = useState<string | null>(favorite?.month ?? null);
  const theme = getLoryaneTheme("light");

  useEffect(() => {
    if (favorite) return;
    let active = true;

    const load = async () => {
      try {
        const data = getRitualForDate();
        if (!active) return;
        setRitual(data.ritual);
        setMonthFile(data.month);
        await saveRitualToHistory(data);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : "Le rituel du jour n’a pas pu être chargé."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [favorite]);

  const addToFavorites = async () => {
    if (!ritual || !monthFile) return;

    try {
      const favorites = parseSavedRituals(await AsyncStorage.getItem("favorites"));
      const monthNumber = Number.parseInt(monthFile.substring(0, 2), 10);
      const year = new Date().getFullYear();
      const alreadySaved = favorites.some(
        (item) =>
          item.day === ritual.day &&
          item.monthNumber === monthNumber &&
          item.year === year
      );

      if (alreadySaved) {
        Alert.alert("Déjà enregistré", "Ce rituel est déjà dans vos favoris.");
        return;
      }

      favorites.push({
        ...ritual,
        month: monthFile,
        monthNumber,
        year,
        dateSaved: new Date().toISOString(),
      });
      await AsyncStorage.setItem("favorites", JSON.stringify(favorites));
      Alert.alert("Ajouté", "Ce rituel a été ajouté à vos favoris.");
    } catch {
      Alert.alert("Erreur", "Impossible d’ajouter ce rituel aux favoris.");
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>Chargement du rituel…</Text>
        </View>
      </ScreenContainer>
    );
  }

  if (error || !ritual) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <Text style={[styles.errorText, { color: getErrorColor("light") }]}>
            {error ?? "Aucun rituel disponible."}
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  const monthKey = normalizeMonthKey(monthFile);
  const formattedDate = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <ScreenContainer>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.sparkle} accessibilityElementsHidden>
            ✨
          </Text>
          <Text style={[styles.title, { color: theme.primary }]}>Rituel du jour</Text>
          <Text style={[styles.subtitle, { color: theme.primary }]}>{formattedDate}</Text>
        </View>

        <View style={[styles.card, { borderColor: theme.primary }]}>
          <Image
            source={plantesMensuelles[monthKey] ?? plantesMensuelles.default}
            style={styles.cardBackground}
            accessibilityIgnoresInvertColors
          />
          <Text style={[styles.message, { color: theme.primary }]}>“{ritual.message}”</Text>
          <View style={styles.iconWrapper} accessibilityElementsHidden>
            <View pointerEvents="none">
              <LoryaneRotatingIcon />
            </View>
          </View>
          <BaseCard
            borderColor={theme.accent}
            style={[styles.ritualBoxOverrides, { backgroundColor: "#f4e7e3" }]}
          >
            <Text style={styles.ritualLabel}>Rituel :</Text>
            <Text style={styles.ritualText}>{ritual.ritual}</Text>
          </BaseCard>
          <DailyElementsRow
            stone={ritual.stone}
            essential_oil={ritual.essential_oil}
            symbol={ritual.symbol}
          />
        </View>
        <View style={styles.favoriteButton}>
          <PrimaryButton label="Ajouter aux favoris" icon="⭐" onPress={addToFavorites} />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

async function saveRitualToHistory(data: TodayRitualResponse): Promise<void> {
  const history = parseSavedRituals(await AsyncStorage.getItem("ritualHistory"));
  const monthNumber = Number.parseInt(data.month.substring(0, 2), 10);
  const year = new Date().getFullYear();
  const exists = history.some(
    (item) =>
      item.day === data.ritual.day &&
      item.monthNumber === monthNumber &&
      item.year === year
  );

  if (!exists) {
    history.push({
      ...data.ritual,
      month: data.month,
      monthNumber,
      year,
      dateSaved: new Date().toISOString(),
    });
    await AsyncStorage.setItem("ritualHistory", JSON.stringify(history));
  }
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loadingText: { marginTop: verticalScale(10), color: "#3f2f28" },
  errorText: { textAlign: "center", fontSize: typography.size.md },
  scrollContent: { paddingHorizontal: 10, paddingBottom: 60, alignItems: "center" },
  header: { alignItems: "center", marginBottom: verticalScale(10) },
  sparkle: { fontSize: 22, marginBottom: 4 },
  title: { fontSize: typography.size.xl, fontWeight: typography.weight.semibold },
  subtitle: { fontSize: typography.size.md, textTransform: "capitalize" },
  card: {
    borderRadius: scale(20),
    padding: scale(18),
    borderWidth: 1,
    marginTop: verticalScale(40),
    marginBottom: verticalScale(40),
    backgroundColor: "rgba(255, 245, 240, 0.85)",
    position: "relative",
    overflow: "hidden",
    width: "100%",
  },
  cardBackground: {
    position: "absolute",
    top: 0,
    width: "120%",
    height: "120%",
    resizeMode: "cover",
    opacity: 1,
    zIndex: -1,
    transform: [{ scale: 1.05 }],
  },
  message: {
    fontSize: typography.size.md,
    fontStyle: "italic",
    lineHeight: typography.lineHeight.spacious,
    textAlign: "center",
    marginVertical: verticalScale(30),
  },
  iconWrapper: { height: 220, alignItems: "center", marginVertical: verticalScale(-60) },
  ritualBoxOverrides: {
    borderRadius: scale(10),
    padding: scale(14),
    marginTop: verticalScale(8),
    shadowOpacity: 0,
    elevation: 0,
  },
  ritualLabel: {
    color: "#3f2f28",
    fontWeight: "600",
    marginBottom: verticalScale(4),
    fontSize: typography.size.md,
  },
  ritualText: {
    color: "#3f2f28",
    fontSize: typography.size.md,
    lineHeight: typography.lineHeight.relaxed,
  },
  favoriteButton: { marginTop: verticalScale(30) },
});
