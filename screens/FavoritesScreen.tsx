import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import LoryaneRotatingIcon from "../components/LoryaneRotatingIcon";
import ScreenContainer from "../components/layout/ScreenContainer";
import SecondaryButton from "../components/ui/buttons/SecondaryButton";
import BaseCard from "../components/ui/cards/BaseCard";
import DailyElementsRow from "../components/ui/elements/DailyElementsRow";
import type { Theme } from "../constants/theme";
import { getErrorColor, getLoryaneTheme, getThemeForMonth } from "../constants/theme";
import type { SavedRitual } from "../navigation/types";

function parseFavorites(value: string | null): Partial<SavedRitual>[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as Partial<SavedRitual>[]) : [];
  } catch {
    return [];
  }
}

function migrateFavorites(items: Partial<SavedRitual>[]): SavedRitual[] {
  const now = new Date();

  return items.flatMap((item) => {
    if (
      typeof item.day !== "number" ||
      typeof item.message !== "string" ||
      typeof item.ritual !== "string"
    ) {
      return [];
    }

    const month = typeof item.month === "string" ? item.month : "01_Janvier";
    const parsedMonth = Number.parseInt(month.substring(0, 2), 10);
    const monthNumber = item.monthNumber ?? (Number.isNaN(parsedMonth) ? 1 : parsedMonth);
    const dateSaved = item.dateSaved ?? now.toISOString();
    const parsedDate = new Date(dateSaved);

    return [{
      ...item,
      day: item.day,
      message: item.message,
      ritual: item.ritual,
      month,
      monthNumber,
      year: item.year ?? (Number.isNaN(parsedDate.getTime()) ? now.getFullYear() : parsedDate.getFullYear()),
      dateSaved,
      stone: item.stone ?? null,
      essential_oil: item.essential_oil ?? null,
      symbol: item.symbol ?? null,
    }];
  });
}

export default function FavoritesScreen() {
  const theme = getLoryaneTheme("light");
  const styles = makeStyles(theme);
  const [favorites, setFavorites] = useState<SavedRitual[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFavorites = useCallback(async () => {
    try {
      const migrated = migrateFavorites(
        parseFavorites(await AsyncStorage.getItem("favorites"))
      );
      setFavorites(migrated);
      await AsyncStorage.setItem("favorites", JSON.stringify(migrated));
    } catch {
      Alert.alert("Favoris indisponibles", "Les favoris locaux n’ont pas pu être chargés.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadFavorites();
    }, [loadFavorites])
  );

  const removeFavorite = async (index: number) => {
    const updated = favorites.filter((_, itemIndex) => itemIndex !== index);
    await AsyncStorage.setItem("favorites", JSON.stringify(updated));
    setFavorites(updated);
  };

  const clearFavorites = () => {
    Alert.alert("Supprimer tous les favoris ?", "Cette action est irréversible.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.removeItem("favorites");
          setFavorites([]);
        },
      },
    ]);
  };

  if (loading || favorites.length === 0) {
    return (
      <ScreenContainer>
        <View style={[styles.centered, styles.emptyPadding]}>
          <Text style={styles.pageTitle}>⭐ Mes rituels favoris</Text>
          <Text style={styles.emptyText}>
            {loading ? "Chargement des favoris…" : "Aucun favori pour le moment."}
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>⭐ Mes rituels favoris</Text>
        {favorites.map((item, index) => {
          const monthTheme = getThemeForMonth(item.monthNumber);
          const date = new Date(item.dateSaved).toLocaleDateString("fr-FR", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          });

          return (
            <BaseCard key={`${item.year}-${item.monthNumber}-${item.day}`} borderColor={monthTheme.primary}>
              <Text style={styles.date}>{date}</Text>
              <Text style={styles.message}>“{item.message}”</Text>
              <DailyElementsRow
                stone={item.stone}
                essential_oil={item.essential_oil}
                symbol={item.symbol}
              />
              <SecondaryButton
                label="Retirer"
                onPress={() => removeFavorite(index)}
                style={styles.removeButton}
              />
            </BaseCard>
          );
        })}
        <View style={styles.iconWrapper} accessibilityElementsHidden>
          <LoryaneRotatingIcon />
        </View>
        <SecondaryButton
          label="Supprimer tous les favoris"
          onPress={clearFavorites}
          style={styles.clearButton}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    scrollContent: { padding: 20, paddingTop: 10 },
    centered: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: theme.background,
    },
    emptyPadding: { paddingHorizontal: 20 },
    pageTitle: {
      fontSize: 26,
      fontWeight: "700",
      textAlign: "center",
      color: theme.primary,
      marginBottom: 25,
      marginTop: 20,
    },
    emptyText: { color: getErrorColor("light"), fontSize: 16, fontWeight: "500", textAlign: "center" },
    date: { fontSize: 13, marginBottom: 8, textTransform: "capitalize", color: "#3f2f28" },
    message: { fontSize: 16, fontStyle: "italic", marginBottom: 12, lineHeight: 22, color: "#3f2f28" },
    removeButton: { marginTop: 14 },
    iconWrapper: { alignItems: "center", marginVertical: 40 },
    clearButton: { marginTop: 20 },
  });
