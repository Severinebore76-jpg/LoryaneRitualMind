import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";

import ScreenContainer from "../components/layout/ScreenContainer";
import { ThemedView } from "../components/themed-view";
import BaseCard from "../components/ui/cards/BaseCard";
import DailyElementsRow from "../components/ui/elements/DailyElementsRow";
import { getLoryaneTheme, getThemeForMonth } from "../constants/theme";
import { typography } from "../constants/typography";
import type { SavedRitual } from "../navigation/types";

function parseHistory(value: string | null): SavedRitual[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as SavedRitual[]) : [];
  } catch {
    return [];
  }
}

export default function HistoryScreen() {
  const theme = getLoryaneTheme("light");
  const [history, setHistory] = useState<SavedRitual[]>([]);

  useFocusEffect(
    useCallback(() => {
      void AsyncStorage.getItem("ritualHistory").then((value) => {
        const sorted = parseHistory(value).sort(
          (a, b) => new Date(b.dateSaved).getTime() - new Date(a.dateSaved).getTime()
        );
        setHistory(sorted.slice(0, 7));
      });
    }, [])
  );

  return (
    <ScreenContainer>
      <ThemedView style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={[styles.title, { color: theme.primary }]}>🕰 Historique</Text>
        <Text style={styles.subtitle}>Tes 7 derniers rituels</Text>
        {history.length === 0 && (
          <Text style={styles.empty}>Aucun rituel sauvegardé pour le moment.</Text>
        )}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {history.map((ritual) => {
            const monthTheme = getThemeForMonth(ritual.monthNumber);
            const date = new Date(ritual.dateSaved).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "long",
              year: "numeric",
            });

            return (
              <BaseCard key={`${ritual.year}-${ritual.monthNumber}-${ritual.day}`} borderColor={monthTheme.primary}>
                <Text style={[styles.date, { color: monthTheme.primary }]}>{date}</Text>
                <Text style={styles.message}>“{ritual.message}”</Text>
                <DailyElementsRow
                  stone={ritual.stone}
                  essential_oil={ritual.essential_oil}
                  symbol={ritual.symbol}
                />
                <Text style={[styles.label, { color: monthTheme.primary }]}>Rituel :</Text>
                <Text style={styles.ritualText}>{ritual.ritual}</Text>
              </BaseCard>
            );
          })}
        </ScrollView>
      </ThemedView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, alignItems: "center" },
  title: { fontSize: 28, fontWeight: "700", textAlign: "center", marginBottom: 6 },
  subtitle: { fontSize: 15, opacity: 0.8, fontWeight: "500", color: "#3f2f28" },
  empty: { marginTop: 30, fontSize: 16, color: "#3f2f28", textAlign: "center" },
  scroll: { width: "100%", marginTop: 30 },
  scrollContent: { paddingBottom: 120, paddingTop: 10 },
  date: {
    fontSize: typography.size.md,
    fontWeight: "600",
    marginBottom: 10,
    textTransform: "capitalize",
    textAlign: "center",
  },
  message: {
    fontSize: typography.size.md,
    fontStyle: "italic",
    marginBottom: 14,
    color: "#3f2f28",
    lineHeight: 22,
    textAlign: "center",
  },
  label: { fontWeight: "600", marginBottom: 4, fontSize: typography.size.md },
  ritualText: { fontSize: typography.size.sm, lineHeight: typography.lineHeight.relaxed, color: "#3f2f28" },
});
