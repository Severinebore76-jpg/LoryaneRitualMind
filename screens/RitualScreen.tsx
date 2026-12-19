import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import {
  type RouteProp,
  useIsFocused,
  useNavigation,
  useRoute,
} from "@react-navigation/native";
import { ChevronLeft, Heart } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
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
import RitualTimer, {
  type RitualStep,
} from "../components/ui/elements/RitualTimer";

import { scale, verticalScale } from "../constants/layout";
import { plantesMensuelles } from "../constants/plantes";
import { RITUAL_PREVIEW_DATE } from "../constants/ritualPreview";
import { getErrorColor, getLoryaneTheme } from "../constants/theme";
import { typography } from "../constants/typography";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import type {
  RootTabParamList,
  SavedRitual,
} from "../navigation/types";
import {
  ApiError,
  type Ritual,
  type TodayRitualResponse,
} from "../services/api";
import {
  getDiscoveryRitualForDate,
  getRitualForDate,
} from "../services/localRituals";
import { normalizeMonthKey } from "../utils/normalizeMonthKey";

type RitualRoute = RouteProp<RootTabParamList, "Rituel">;

const theme = getLoryaneTheme("light");

const ritualAudios: Partial<Record<string, number>> = {
  test_musique: require("../assets/meditations/audio/rituals2027/atlasaudio-buddhist-meditation-588150.mp3"),
};

function parseSavedRituals(value: string | null): SavedRitual[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as SavedRitual[]) : [];
  } catch {
    return [];
  }
}

function parseRitualSteps(text: string): RitualStep[] {
  const steps: RitualStep[] = [];
  let current: RitualStep | null = null;

  const headingPattern =
    /^(.+?)\s*·\s*(?:(\d+)\s*minutes?(?:\s+(\d+)(?:\s*secondes?)?)?|(\d+)\s*secondes?)\s*$/i;

  for (const line of text.split(/\r?\n/)) {
    const heading = headingPattern.exec(line.trim());

    if (heading) {
      if (current) {
        current.text = current.text.trim();
        steps.push(current);
      }

      current = {
        title: heading[1],
        durationSeconds:
          Number(heading[2] ?? 0) * 60 +
          Number(heading[3] ?? heading[4] ?? 0),
        text: "",
      };
    } else if (current) {
      current.text += `${line}\n`;
    } else if (line.trim()) {
      return [];
    }
  }

  if (current) {
    current.text = current.text.trim();
    steps.push(current);
  }

  return steps.every(
    (step) => step.durationSeconds > 0 && step.text.length > 0
  )
    ? steps
    : [];
}

export default function RitualScreen() {
  const route = useRoute<RitualRoute>();
  const isFocused = useIsFocused();

  const navigation =
    useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  const { isPremium } = usePremiumAccess();

  const discoveryMode =
    route.params?.mode === "discovery" &&
    !route.params?.fromFavorites;

  const discoveryRitual = discoveryMode
    ? getDiscoveryRitualForDate(RITUAL_PREVIEW_DATE)
    : null;

  const favorite =
    !discoveryMode &&
      isPremium === true &&
      route.params?.fromFavorites
      ? route.params.favorite
      : undefined;

  const mode =
    !favorite && route.params?.mode === "anchor"
      ? "anchor"
      : "reading";

  const [dailyRitual, setRitual] = useState<Ritual | null>(
    favorite ?? null
  );

  const ritual = discoveryMode
    ? discoveryRitual
    : dailyRitual;

  const canAccess = discoveryMode
    ? discoveryRitual !== null
    : isPremium === true;

  const [loading, setLoading] = useState(!favorite);
  const [error, setError] = useState<string | null>(null);

  const [monthFile, setMonthFile] = useState<string | null>(
    favorite?.month ?? null
  );

  const [completed, setCompleted] = useState(false);

  const showClosure = completed || mode === "anchor";

  const immersive =
    isFocused &&
    canAccess &&
    Boolean(ritual?.details_2027);

  // MASQUER LA NAVIGATION PENDANT LE RITUEL

  useEffect(() => {
    if (!immersive) return;

    navigation.setOptions({
      tabBarStyle: { display: "none" },
    });

    return () => {
      navigation.setOptions({
        tabBarStyle: {
          backgroundColor: theme.background,
          borderTopWidth: 0,
          height: 70,
          paddingBottom: 10,
          paddingTop: 6,
          shadowColor: "#000",
          shadowOpacity: 0.05,
          shadowRadius: 6,
          elevation: 3,
        },
      });
    };
  }, [immersive, navigation]);

  // CHARGEMENT DU RITUEL

  useEffect(() => {
    setCompleted(false);

    if (!isFocused || discoveryMode) return;

    setError(null);

    if (favorite) {
      setRitual(favorite);
      setMonthFile(favorite.month);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    const load = async () => {
      try {
        const data = getRitualForDate(RITUAL_PREVIEW_DATE);

        if (!active) return;

        setRitual(data.ritual);
        setMonthFile(data.month);

        if (isPremium === true && !RITUAL_PREVIEW_DATE) {
          await saveRitualToHistory(data);
        }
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
  }, [favorite, isPremium, isFocused, discoveryMode]);

  // FAVORIS

  const addToFavorites = async () => {
    if (
      discoveryMode ||
      RITUAL_PREVIEW_DATE ||
      isPremium !== true ||
      !ritual ||
      !monthFile
    ) {
      return;
    }
    if (
      RITUAL_PREVIEW_DATE ||
      isPremium !== true ||
      !ritual ||
      !monthFile
    ) {
      return;
    }

    if (favorite) {
      Alert.alert(
        "Déjà enregistré",
        "Ce rituel est déjà dans vos favoris."
      );
      return;
    }

    try {
      const favorites = parseSavedRituals(
        await AsyncStorage.getItem("favorites")
      );

      const monthNumber = Number.parseInt(
        monthFile.substring(0, 2),
        10
      );

      const year = new Date().getFullYear();

      const alreadySaved = favorites.some(
        (item) =>
          item.day === ritual.day &&
          item.monthNumber === monthNumber &&
          item.year === year
      );

      if (alreadySaved) {
        Alert.alert(
          "Déjà enregistré",
          "Ce rituel est déjà dans vos favoris."
        );
        return;
      }

      favorites.push({
        ...ritual,
        month: monthFile,
        monthNumber,
        year,
        dateSaved: new Date().toISOString(),
      });

      await AsyncStorage.setItem(
        "favorites",
        JSON.stringify(favorites)
      );

      Alert.alert(
        "Ajouté",
        "Ce rituel a été ajouté à vos favoris."
      );
    } catch {
      Alert.alert(
        "Erreur",
        "Impossible d’ajouter ce rituel aux favoris."
      );
    }
  };

  // RETOUR À L'ACCUEIL

  const closeRitual = () => {
    setCompleted(false);

    navigation.setParams({
      mode: "reading",
      fromFavorites: false,
      favorite: undefined,
    });

    navigation.navigate("Accueil");
  };

  if (loading && !discoveryMode) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>
            Chargement du rituel…
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  if ((!discoveryMode && error) || !ritual) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <Text
            style={[
              styles.errorText,
              { color: getErrorColor("light") },
            ]}
          >
            {error ?? "Aucun rituel disponible."}
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  const details = ritual.details_2027;

  // NOUVELLE EXPÉRIENCE 2027

  if (details) {
    const parsedSteps = parseRitualSteps(ritual.ritual);

    const steps: RitualStep[] = parsedSteps.length
      ? parsedSteps
      : [
        {
          title: "Pratique guidée",
          text: ritual.ritual,
          durationSeconds:
            details.duration_minutes.max * 60,
        },
      ];

    const audioId = details.audio?.track_id;

    const ritualAudio = audioId
      ? ritualAudios[audioId]
      : undefined;

    return (
      <ScreenContainer>
        <ScrollView
          key={canAccess && showClosure ? "closure" : "practice"}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.experience}
        >
          <View style={styles.experienceHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retour à l’accueil"
              onPress={closeRitual}
              style={styles.headerButton}
            >
              <ChevronLeft
                size={24}
                color={theme.primary}
              />
            </Pressable>

            <Text style={styles.brand}>LORYANE</Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajouter aux favoris"
              disabled={
                discoveryMode ||
                isPremium !== true ||
                Boolean(RITUAL_PREVIEW_DATE)
              }
              onPress={addToFavorites}
              style={styles.headerButton}
            >
              <Heart
                size={23}
                color={theme.primary}
                strokeWidth={1.5}
              />
            </Pressable>
          </View>

          {/* ACCÈS LORYANE+ */}

          {!canAccess ? (
            <View style={styles.premiumGate}>
              <Text style={styles.experienceTitle}>
                {details.title}
              </Text>

              <PrimaryButton
                label="Découvrir Loryane+"
                icon="✨"
                onPress={() =>
                  navigation.navigate("Profil", {
                    screen: "Subscription",
                  })
                }
              />
            </View>

          ) : showClosure ? (

            /* ANCRAGE ET ACTION DU JOUR */

            <View style={styles.closure}>
              <Image
                source={require("../assets/images/icone_loryane.png")}
                style={{
                  width: 240,
                  height: 130,
                  marginBottom: -8,
                  transform: [{ scale: 1.8 }],
                }}
                resizeMode="contain"
                accessible={false}
              />

              <Text style={styles.closureSymbol}>
                {ritual.symbol}
              </Text>

              <Text style={styles.closureLabel}>
                TON ANCRAGE ÉMOTIONNEL
              </Text>

              <Text style={styles.anchor}>
                {details.emotional_anchor}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.closureLabel}>
                TON ACTION DU JOUR
              </Text>

              <Text style={styles.action}>
                {details.daily_action}
              </Text>

              <View style={styles.closureFooter}>
                <Text style={styles.closureMessage}>
                  Un moment consacré à toi.
                </Text>

                <PrimaryButton
                  label="Clore ma parenthèse"
                  onPress={closeRitual}
                />
              </View>
            </View>

          ) : (

            /* MINUTEUR, AUDIO ET PRATIQUE GUIDÉE */

            <>
              <Text style={styles.experienceTitle}>
                {details.title}
              </Text>

              {isFocused && (
                <RitualTimer
                  key={`${details.banner_id ?? monthFile}-${ritual.day}`}
                  durationMinutes={
                    details.duration_minutes.max
                  }
                  symbol={ritual.symbol}
                  steps={steps}
                  audioSource={ritualAudio}
                  isTestAudio={audioId === "test_musique"}
                  onComplete={() => setCompleted(true)}
                />
              )}
            </>
          )}
        </ScrollView>
      </ScreenContainer>
    );
  }

  // ANCIEN FORMAT : CONSERVÉ

  const monthKey = normalizeMonthKey(monthFile);

  const formattedDate = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(RITUAL_PREVIEW_DATE ?? new Date());

  return (
    <ScreenContainer>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.sparkle}>✨</Text>
          <Text style={styles.title}>Rituel du jour</Text>
          <Text style={styles.subtitle}>{formattedDate}</Text>
        </View>

        <View style={styles.card}>
          <Image
            source={
              plantesMensuelles[monthKey] ??
              plantesMensuelles.default
            }
            style={styles.cardBackground}
            accessibilityIgnoresInvertColors
          />

          <Text style={styles.message}>
            “{ritual.message}”
          </Text>

          <DailyElementsRow
            stone={ritual.stone}
            essential_oil={ritual.essential_oil}
            symbol={ritual.symbol}
          />

          {isPremium === true ? (
            <>
              <View
                style={styles.iconWrapper}
                accessibilityElementsHidden
              >
                <View pointerEvents="none">
                  <LoryaneRotatingIcon />
                </View>
              </View>

              <BaseCard
                borderColor={theme.accent}
                style={styles.ritualBox}
              >
                <Text style={styles.ritualLabel}>
                  Pratique guidée
                </Text>

                <Text style={styles.ritualText}>
                  {ritual.ritual}
                </Text>
              </BaseCard>
            </>
          ) : (
            <PrimaryButton
              label="Découvrir Loryane+"
              icon="✨"
              onPress={() =>
                navigation.navigate("Profil", {
                  screen: "Subscription",
                })
              }
            />
          )}
        </View>

        {isPremium === true && !RITUAL_PREVIEW_DATE && (
          <View style={styles.favoriteButton}>
            <PrimaryButton
              label="Ajouter aux favoris"
              icon="⭐"
              onPress={addToFavorites}
            />
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

async function saveRitualToHistory(
  data: TodayRitualResponse
): Promise<void> {
  const history = parseSavedRituals(
    await AsyncStorage.getItem("ritualHistory")
  );

  const monthNumber = Number.parseInt(
    data.month.substring(0, 2),
    10
  );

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

    await AsyncStorage.setItem(
      "ritualHistory",
      JSON.stringify(history)
    );
  }
}

const styles = StyleSheet.create({
  experience: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 24,
    alignItems: "center",
  },

  experienceHeader: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  headerButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  brand: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: "600",
    letterSpacing: 4,
  },

  experienceTitle: {
    color: theme.accent,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    textTransform: "uppercase",
    marginTop: 12,
    marginBottom: 8,
  },

  premiumGate: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
  },

  closure: {
    width: "100%",
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },

  closureSymbol: {
    color: theme.primary,
    fontSize: 44,
  },

  closureLabel: {
    color: theme.accent,
    fontSize: 19,
    fontWeight: "700",
    textAlign: "center",
  },

  anchor: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: "300",
    lineHeight: 36,
    textAlign: "center",
  },

  divider: {
    width: "90%",
    height: 1,
    backgroundColor: "#CAB4B3",
  },

  action: {
    color: theme.text,
    fontSize: 18,
    lineHeight: 26,
    textAlign: "center",
  },

  closureFooter: {
    width: "100%",
    alignItems: "center",
    marginTop: 30,
    gap: 16,
  },

  closureMessage: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },

  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  loadingText: {
    marginTop: verticalScale(10),
    color: "#3f2f28",
  },

  errorText: {
    textAlign: "center",
    fontSize: typography.size.md,
  },

  scrollContent: {
    paddingHorizontal: 10,
    paddingBottom: 60,
    alignItems: "center",
  },

  header: {
    width: "100%",
    alignItems: "center",
    gap: 12,
    marginBottom: verticalScale(10),
  },

  sparkle: {
    fontSize: 22,
    marginBottom: 4,
  },

  title: {
    color: theme.primary,
    fontSize: typography.size.xl,
    fontWeight: typography.weight.semibold,
  },

  subtitle: {
    color: theme.primary,
    fontSize: typography.size.md,
    textTransform: "capitalize",
  },

  card: {
    width: "100%",
    borderRadius: scale(20),
    borderWidth: 1,
    borderColor: theme.primary,
    padding: scale(18),
    marginTop: verticalScale(40),
    marginBottom: verticalScale(40),
    backgroundColor: "rgba(255,245,240,0.85)",
    position: "relative",
    overflow: "hidden",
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
    color: theme.primary,
    fontSize: typography.size.md,
    fontStyle: "italic",
    lineHeight: typography.lineHeight.spacious,
    textAlign: "center",
    marginVertical: verticalScale(30),
  },

  iconWrapper: {
    height: 220,
    alignItems: "center",
    marginVertical: verticalScale(-60),
  },

  ritualBox: {
    borderRadius: scale(10),
    padding: scale(14),
    marginTop: verticalScale(8),
    backgroundColor: "#f4e7e3",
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

  favoriteButton: {
    marginTop: verticalScale(30),
  },
});