import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import {
  BookOpen,
  ChevronRight,
  Clock,
  Compass,
  Headphones,
  Heart,
  Moon,
  Sparkles,
  TrendingUp,
  Wind,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import ScreenContainer from "../components/layout/ScreenContainer";
import DailyElementsRow from "../components/ui/elements/DailyElementsRow";
import RitualElements2027 from "../components/ui/elements/RitualElements2027";
import { RITUAL_PREVIEW_DATE } from "../constants/ritualPreview";
import { getLoryaneTheme } from "../constants/theme";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import type { RootTabParamList } from "../navigation/types";
import {
  getTodayMessage,
  type DailyContent,
  type Ritual2027Details,
} from "../services/api";
import {
  getDiscoveryRitualForDate,
  getRitualForDate,
} from "../services/localRituals";

const theme = getLoryaneTheme("light");

const ritualBanners: Partial<Record<string, number>> = {
  "decouverte-2027-01": require("../assets/images/banners/rituel_decouverte_janvier_2027.jpg"),
  "2027-01-01": require("../assets/images/banners/01_janvier_aube_interieure.jpg"),
  "2027-01-02": require("../assets/images/banners/02_janvier_lumiere_du_souffle.jpg"),
  "2027-01-03": require("../assets/images/banners/03_janvier_page_des_possibles.jpg"),
  "2027-01-04": require("../assets/images/banners/04_janvier_eclosion_silencieuse.jpg"),
  "2027-01-05": require("../assets/images/banners/05_janvier_or_de_tes_failles.jpg"),
  "2027-01-06": require("../assets/images/banners/06_janvier_au-dela_des_apparences.jpg"),
  "2027-01-07": require("../assets/images/banners/07_janvier_silence_avant_elan.jpg"),
  "2027-01-08": require("../assets/images/banners/08_janvier_lettre_a_la_personne_que_j_etais.jpg"),
  "2027-01-09": require("../assets/images/banners/09_janvier_chemin_de_la_serenite.jpg"),
  "2027-01-10": require("../assets/images/banners/10_janvier_pouvoir_du_oui.jpg"),
  "2027-01-11": require("../assets/images/banners/11_janvier_la_ou_renait-l_espoir.jpg"),
  "2027-01-12": require("../assets/images/banners/12_janvier_l_art_de_laisser_grandir.jpg"),
  "2027-01-13": require("../assets/images/banners/13_janvier_le_courant_des_nouveaux_departs.jpg"),
  "2027-01-14": require("../assets/images/banners/14_janvier_la_juste_mesure_de_tes_victoires.jpg"),
  "2027-01-15": require("../assets/images/banners/15_janvier_les_fenetres_de_l_ame.jpg"),
  "2027-01-16": require("../assets/images/banners/16_janvier_la_vie_sous_le_givre.jpg"),
  "2027-01-17": require("../assets/images/banners/17_janvier_au_rythme_de_tes_saisons.jpg"),
  "2027-01-18": require("../assets/images/banners/18_janvier_l_espace_entre_les_pensees.jpg"),
  "2027-01-19": require("../assets/images/banners/19_janvier_l_ancre_du_souffle.jpg"),
  "2027-01-20": require("../assets/images/banners/20_janvier_la_force_des_gestes_tendres.jpg"),
  "2027-01-21": require("../assets/images/banners/21_janvier_l_art_de_suspendre_le_temps.jpg"),
  "2027-01-22": require("../assets/images/banners/22_janvier_retrouver_ses_reperes.jpg"),
  "2027-01-23": require("../assets/images/banners/23_janvier_la_force_d_un_non.jpg"),
  "2027-01-24": require("../assets/images/banners/24_janvier_l_etincelle_de_l_envie.jpg"),
  "2027-01-25": require("../assets/images/banners/25_janvier_le_plaisir_sans_condition.jpg"),
  "2027-01-26": require("../assets/images/banners/26_janvier_les_pensees_en_veille.jpg"),
  "2027-01-27": require("../assets/images/banners/27_janvier_le_corps_se_libere.jpg"),
  "2027-01-28": require("../assets/images/banners/28_janvier_quand_le_monde_devient_trop_intense.jpg"),
  "2027-01-29": require("../assets/images/banners/29_janvier_une_source_de_vitalite.jpg"),
  "2027-01-30": require("../assets/images/banners/30_janvier_le_passage_vers_la_nuit.jpg"),
  "2027-01-31": require("../assets/images/banners/31_janvier_l_ivresse_des_possibles.jpg"),
};
function formatRitualDuration(duration: number): string {
  const totalSeconds = Math.round(duration * 60);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return [
    minutes > 0
      ? `${minutes} minute${minutes > 1 ? "s" : ""}`
      : "",
    seconds > 0
      ? `${seconds} seconde${seconds > 1 ? "s" : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "long",
  day: "numeric",
  month: "long",
});

type Section = {
  title: string;
  icon: typeof Heart;
  detail?: string;
  open?: () => void;
};

export default function HomeScreen() {
  const nav = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const { isPremium } = usePremiumAccess();
  const isFocused = useIsFocused();
  const { width, fontScale } = useWindowDimensions();

  const oneColumn = width < 360 || fontScale > 1.3;

  const [dayLabel, setDayLabel] = useState(() =>
    dateFormatter.format(RITUAL_PREVIEW_DATE ?? new Date())
  );

  const [dailyMessage, setDailyMessage] = useState<
    (DailyContent & { details_2027?: Ritual2027Details }) | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [bannerWidth, setBannerWidth] = useState(0);
  const [discoveryBannerWidth, setDiscoveryBannerWidth] = useState(0);

  const details = dailyMessage?.details_2027;
  const bannerId = details?.banner_id;
  const banner = bannerId ? ritualBanners[bannerId] : undefined;
  const bannerSize = banner ? Image.resolveAssetSource(banner) : null;
  const discoveryRitual =
    isPremium === false
      ? getDiscoveryRitualForDate(RITUAL_PREVIEW_DATE)
      : null;

  const discoveryDetails = discoveryRitual?.details_2027;

  const discoveryBanner = discoveryDetails?.banner_id
    ? ritualBanners[discoveryDetails.banner_id]
    : undefined;

  const discoveryBannerSize = discoveryBanner
    ? Image.resolveAssetSource(discoveryBanner)
    : null;

  useEffect(() => {
    if (!isFocused) return;

    let active = true;
    const date = RITUAL_PREVIEW_DATE ?? new Date();

    setDayLabel(dateFormatter.format(date));
    setDailyMessage(null);
    setLoading(true);

    const loadMessage = async () => {
      try {
        return getRitualForDate(date).ritual;
      } catch (error) {
        if (RITUAL_PREVIEW_DATE) throw error;
        return getTodayMessage();
      }
    };

    void loadMessage()
      .then((message) => {
        if (active) setDailyMessage(message);
      })
      .catch(() => {
        if (active) setDailyMessage(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isFocused, attempt]);

  // ACCÈS AU RITUEL ET À L'ANCRAGE

  const openRitual = (mode: "reading" | "anchor") => {
    if (isPremium !== true) {
      nav.navigate("Profil", {
        screen: "Subscription",
        initial: false,
      });

      return;
    }

    nav.navigate("Rituel", {
      mode,
      fromFavorites: false,
      favorite: undefined,
    });
  };

  // RUBRIQUES DE L'APPLICATION

  const sections: Section[] = [
    { title: "Mes émotions", icon: Heart },
    { title: "Mes pauses express", icon: Clock },
    { title: "Ma respiration", icon: Wind },
    {
      title: "Mes méditations",
      icon: Headphones,
      detail: isPremium ? "Méditation mensuelle" : "Loryane+",
      open: () => nav.navigate("Méditation"),
    },
    { title: "Mon sommeil", icon: Moon },
    {
      title: "Mes parcours",
      icon: Compass,
      detail: isPremium ? "Rituel personnalisé" : "Loryane+",
      open: () =>
        nav.navigate("Profil", {
          screen: "Personalized",
          initial: false,
        }),
    },
    { title: "Mon journal intérieur", icon: BookOpen },
    { title: "Mon évolution", icon: TrendingUp },
  ];

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Image
            source={require("../assets/images/logo_loryane.png")}
            style={styles.logo}
            accessibilityLabel="Loryane"
          />

          <View style={styles.brand}>
            <Text style={styles.brandName}>LORYANE</Text>
            <Text style={styles.brandSubtitle}>Ritual Mind</Text>
          </View>
        </View>

        <Text style={styles.date}>{dayLabel}</Text>
        {/* RITUEL DÉCOUVERTE OFFERT */}

        {discoveryRitual && discoveryDetails && (
          <View style={styles.dailyCard}>
            <View style={styles.dailyHeading}>
              <View style={styles.dailyIcon}>
                <Sparkles
                  color={theme.primary}
                  size={24}
                  strokeWidth={1.4}
                />
              </View>

              <Text
                accessibilityRole="header"
                style={styles.dailyTitle}
              >
                Ton rituel découverte offert
              </Text>
            </View>

            {discoveryBanner && discoveryBannerSize ? (
              <View
                style={styles.bannerWrapper}
                onLayout={(event) =>
                  setDiscoveryBannerWidth(event.nativeEvent.layout.width)
                }
              >
                {discoveryBannerWidth > 0 && (
                  <Image
                    source={discoveryBanner}
                    style={{
                      width: discoveryBannerWidth,
                      height:
                        discoveryBannerWidth *
                        (discoveryBannerSize.height /
                          discoveryBannerSize.width),
                    }}
                    resizeMode="contain"
                    accessible
                    accessibilityLabel={discoveryDetails.title}
                  />
                )}
              </View>
            ) : (
              <Text style={styles.ritualTitle}>
                {discoveryDetails.title}
              </Text>
            )}

            <Text style={styles.duration}>
              {discoveryDetails.duration_minutes.max} minutes pour toi
            </Text>

            <Text style={styles.quote}>
              « {discoveryRitual.message} »
            </Text>

            <View style={styles.reflection}>
              <Text style={styles.reflectionText}>
                {discoveryDetails.reflection}
              </Text>
            </View>

            <RitualElements2027 ritual={discoveryRitual} />

            <Pressable
              accessibilityRole="button"
              onPress={() =>
                nav.navigate("Rituel", {
                  mode: "discovery",
                  fromFavorites: false,
                  favorite: undefined,
                })
              }
              style={({ pressed }) => [
                styles.dailyButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.dailyButtonText}>
                Commencer mon rituel offert
              </Text>

              <ChevronRight
                color={theme.textOnPrimary}
                size={20}
                strokeWidth={1.6}
              />
            </Pressable>
          </View>
        )}

        {/* MON RITUEL QUOTIDIEN */}

        <View style={styles.dailyCard}>
          <View style={styles.dailyHeading}>
            <View style={styles.dailyIcon}>
              <Sparkles
                color={theme.primary}
                size={24}
                strokeWidth={1.4}
              />
            </View>

            <Text
              accessibilityRole="header"
              style={styles.dailyTitle}
            >
              Mon rituel quotidien
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator
              color={theme.primary}
              style={styles.loading}
            />
          ) : dailyMessage ? (
            <>
              {details && (
                <>
                  {banner && bannerSize ? (
                    <View
                      style={styles.bannerWrapper}
                      onLayout={(event) =>
                        setBannerWidth(
                          event.nativeEvent.layout.width
                        )
                      }
                    >
                      {bannerWidth > 0 && (
                        <Image
                          source={banner}
                          style={{
                            width: bannerWidth,
                            height:
                              bannerWidth *
                              (bannerSize.height / bannerSize.width),
                          }}
                          resizeMode="contain"
                          accessible
                          accessibilityLabel={details.title}
                        />
                      )}
                    </View>
                  ) : (
                    <Text style={styles.ritualTitle}>
                      {details.title}
                    </Text>
                  )}

                  <Text style={styles.duration}>
                    {details.duration_minutes.min ===
                      details.duration_minutes.max
                      ? `${formatRitualDuration(details.duration_minutes.min)} pour toi`
                      : `${formatRitualDuration(details.duration_minutes.min)} à ${formatRitualDuration(details.duration_minutes.max)} pour toi`}
                  </Text>
                </>
              )}

              <Text style={styles.quote}>
                « {dailyMessage.message} »
              </Text>

              {details ? (
                <>
                  <View style={styles.reflection}>
                    <Text style={styles.reflectionText}>
                      {details.reflection}
                    </Text>
                  </View>

                  <RitualElements2027 ritual={dailyMessage} />
                </>
              ) : (
                <DailyElementsRow
                  stone={dailyMessage.stone}
                  essential_oil={dailyMessage.essential_oil}
                  symbol={dailyMessage.symbol}
                />
              )}
            </>
          ) : (
            <View style={styles.retry}>
              <Text style={styles.unavailable}>
                Le message du jour est indisponible.
              </Text>

              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setAttempt((previous) => previous + 1)
                }
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>Réessayer</Text>
              </Pressable>
            </View>
          )}

          {/* BOUTON RITUEL DU JOUR */}

          <Pressable
            accessibilityRole="button"
            onPress={() => openRitual("reading")}
            style={({ pressed }) => [
              styles.dailyButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.dailyButtonText}>
              Ton rituel du jour
            </Text>

            <ChevronRight
              color={theme.textOnPrimary}
              size={20}
              strokeWidth={1.6}
            />
          </Pressable>

          {/* BOUTON ANCRAGE ET ACTION DU JOUR */}

          {details && (
            <Pressable
              accessibilityRole="button"
              onPress={() => openRitual("anchor")}
              style={({ pressed }) => [
                styles.anchorButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.anchorButtonText}>
                Ton ancrage et ton action du jour
              </Text>

              <ChevronRight
                color={theme.primary}
                size={20}
                strokeWidth={1.6}
              />
            </Pressable>
          )}
        </View>

        {/* AUTRES RUBRIQUES */}

        <View style={styles.sections}>
          {sections.map(({ title, icon: Icon, detail, open }) => (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityLabel={
                open
                  ? `${title}, ${detail}`
                  : `${title}, à venir`
              }
              accessibilityState={{ disabled: !open }}
              disabled={!open}
              onPress={open}
              style={({ pressed }) => [
                styles.sectionCard,
                oneColumn && styles.fullWidth,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.sectionTop}>
                <View style={styles.sectionIcon}>
                  <Icon
                    color={theme.primary}
                    size={24}
                    strokeWidth={1.5}
                  />
                </View>

                {open && (
                  <ChevronRight
                    color={theme.primary}
                    size={19}
                    strokeWidth={1.5}
                  />
                )}
              </View>

              <Text style={styles.sectionTitle}>{title}</Text>

              <Text style={styles.sectionDetail}>
                {detail ?? "À venir"}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: theme.surface,
  },

  container: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },

  logo: {
    width: 64,
    height: 64,
    resizeMode: "contain",
  },

  brand: {
    flex: 1,
  },

  brandName: {
    color: theme.primary,
    fontSize: 24,
    fontWeight: "600",
    letterSpacing: 4,
  },

  brandSubtitle: {
    color: theme.accent,
    fontSize: 16,
    fontStyle: "italic",
  },

  date: {
    color: theme.accent,
    fontSize: 15,
    textTransform: "capitalize",
    marginBottom: 12,
  },

  dailyCard: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: "#FAF4EF",
    borderWidth: 1,
    borderColor: "#D6C1BE",
    marginBottom: 24,
  },

  dailyHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  dailyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E8D9D4",
    alignItems: "center",
    justifyContent: "center",
  },

  dailyTitle: {
    flex: 1,
    color: theme.primary,
    fontSize: 21,
    fontWeight: "600",
  },

  quote: {
    color: theme.text,
    fontSize: 19,
    lineHeight: 28,
    fontStyle: "italic",
    marginTop: 20,
    marginBottom: 12,
  },

  loading: {
    marginVertical: 28,
  },

  unavailable: {
    color: theme.text,
    fontSize: 15,
    lineHeight: 22,
  },

  retry: {
    marginTop: 18,
  },

  retryButton: {
    alignSelf: "flex-start",
    paddingVertical: 12,
  },

  retryText: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: "600",
    textDecorationLine: "underline",
  },

  dailyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: theme.primary,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderRadius: 13,
    marginTop: 20,
  },

  dailyButtonText: {
    flex: 1,
    color: theme.textOnPrimary,
    fontSize: 15,
    fontWeight: "600",
  },

  anchorButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderWidth: 1,
    borderColor: theme.primary,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderRadius: 13,
    marginTop: 12,
  },

  anchorButtonText: {
    flex: 1,
    color: theme.primary,
    fontSize: 15,
    fontWeight: "600",
  },

  sections: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },

  sectionCard: {
    flexBasis: "48%",
    padding: 14,
    minHeight: 132,
    borderWidth: 1,
    borderColor: "#DCCBC8",
    borderRadius: 17,
    backgroundColor: "#FBF5F1",
  },

  fullWidth: {
    flexBasis: "100%",
  },

  sectionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  sectionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#EADDD9",
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "600",
    flexGrow: 1,
  },

  sectionDetail: {
    color: theme.accent,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },

  pressed: {
    opacity: 0.8,
  },

  bannerWrapper: {
    width: "100%",
    marginTop: 16,
    borderRadius: 10,
    overflow: "hidden",
  },

  duration: {
    color: theme.accent,
    fontSize: 15,
    textAlign: "center",
    marginTop: 10,
  },

  ritualTitle: {
    color: theme.primary,
    fontSize: 24,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 16,
  },

  reflection: {
    marginTop: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#D6C1BE",
  },

  reflectionText: {
    color: theme.text,
    fontSize: 15,
    lineHeight: 23,
  },
});