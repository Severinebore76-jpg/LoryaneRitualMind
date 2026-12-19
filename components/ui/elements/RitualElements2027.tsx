import type { ImageSourcePropType } from "react-native";
import {
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { getLoryaneTheme } from "../../../constants/theme";
import { typography } from "../../../constants/typography";
import type { Ritual } from "../../../services/api";

const theme = getLoryaneTheme("light");

const stoneImages: Partial<Record<string, ImageSourcePropType>> = {
  "Agate mousse": require("../../../assets/images/stones/agate_mousse.png"),
  "Amazonite": require("../../../assets/images/stones/amazonite.png"),
  "Améthyste": require("../../../assets/images/stones/amethyste.png"),
  "Aventurine": require("../../../assets/images/stones/aventurine.png"),
  "Aventurine verte": require("../../../assets/images/stones/aventurine.png"),
  "Calcite orange": require("../../../assets/images/stones/calcite_orange.png"),
  "Citrine": require("../../../assets/images/stones/citrine.png"),
  "Cornaline": require("../../../assets/images/stones/cornaline.png"),
  "Cristal de roche": require("../../../assets/images/stones/cristal_de_roche.png"),
  "Fluorite": require("../../../assets/images/stones/fluorite.png"),
  "Hématite": require("../../../assets/images/stones/hematite.png"),
  "Howlite": require("../../../assets/images/stones/howlite.png"),
  "Jade": require("../../../assets/images/stones/jade.png"),
  "Lapis-lazuli": require("../../../assets/images/stones/lapis_lazuli.png"),
  "Œil de tigre": require("../../../assets/images/stones/oeil_de_tigre.png"),
  "Pierre de lune": require("../../../assets/images/stones/pierre_de_lune.png"),
  "Quartz clair": require("../../../assets/images/stones/quartz_clair.png"),
  "Quartz rose": require("../../../assets/images/stones/quartz_rose.png"),
  "Sélénite": require("../../../assets/images/stones/selenite.png"),
  "Sodalite": require("../../../assets/images/stones/sodalite.png"),
};

const oilImages: Partial<Record<string, ImageSourcePropType>> = {
  "Amyris": require("../../../assets/images/oils/amyris.png"),
  "Bergamote": require("../../../assets/images/oils/bergamote.png"),
  "Bois de cèdre": require("../../../assets/images/oils/bois_de_cedre.png"),
  "Bois de rose": require("../../../assets/images/oils/bois_de_rose.png"),
  "Citron": require("../../../assets/images/oils/citron.png"),
  "Citronnelle": require("../../../assets/images/oils/citronnelle.png"),
  "Encens": require("../../../assets/images/oils/encens.png"),
  "Eucalyptus": require("../../../assets/images/oils/eucalyptus.png"),
  "Géranium": require("../../../assets/images/oils/geranium_rosat.png"),
  "Géranium rosat": require("../../../assets/images/oils/geranium_rosat.png"),
  "Lavande": require("../../../assets/images/oils/lavande.png"),
  "Lavande fine": require("../../../assets/images/oils/lavande_fine.png"),
  "Mandarine rouge": require("../../../assets/images/oils/mandarine_rouge.png"),
  "Menthe poivrée": require("../../../assets/images/oils/menthe_poivree.png"),
  "Myrrhe": require("../../../assets/images/oils/myrrhe.png"),
  "Néroli": require("../../../assets/images/oils/neroli.png"),
  "Orange douce": require("../../../assets/images/oils/orange_douce_01.png"),
  "Palmarosa": require("../../../assets/images/oils/palmarosa.png"),
  "Pamplemousse": require("../../../assets/images/oils/pamplemousse.png"),
  "Patchouli": require("../../../assets/images/oils/patchouli.png"),
  "Petit grain bigarade": require("../../../assets/images/oils/petit_grain_bigarade.png"),
  "Romarin": require("../../../assets/images/oils/romarin.png"),
  "Sauge sclarée": require("../../../assets/images/oils/sauge_sclaree.png"),
  "Ylang-ylang": require("../../../assets/images/oils/ylang_ylang.png"),
};

const accessoryImages: Partial<Record<string, ImageSourcePropType>> = {
  "decouverte-2027-01": require("../../../assets/images/accessories/rituel_offert.png"),
  "2027-01-01": require("../../../assets/images/accessories/12_janvier.png"),
  "2027-01-02": require("../../../assets/images/accessories/02_janvier.png"),
  "2027-01-03": require("../../../assets/images/accessories/03_janvier.png"),
  "2027-01-04": require("../../../assets/images/accessories/04_janvier.png"),
  "2027-01-05": require("../../../assets/images/accessories/05_janvier.png"),
  "2027-01-06": require("../../../assets/images/accessories/06_janvier.png"),
  "2027-01-07": require("../../../assets/images/accessories/07_janvier.png"),
  "2027-01-08": require("../../../assets/images/accessories/08_janvier.png"),
  "2027-01-09": require("../../../assets/images/accessories/09_janvier.png"),
  "2027-01-10": require("../../../assets/images/accessories/10_janvier.png"),
  "2027-01-11": require("../../../assets/images/accessories/11_janvier.png"),
  "2027-01-12": require("../../../assets/images/accessories/12_janvier.png"),
  "2027-01-13": require("../../../assets/images/accessories/13_janvier.png"),
  "2027-01-14": require("../../../assets/images/accessories/14_janvier.png"),
  "2027-01-15": require("../../../assets/images/accessories/15_janvier.png"),
  "2027-01-16": require("../../../assets/images/accessories/16_janvier.png"),
  "2027-01-17": require("../../../assets/images/accessories/17_janvier.png"),
  "2027-01-18": require("../../../assets/images/accessories/18_janvier.png"),
  "2027-01-19": require("../../../assets/images/accessories/19_janvier.png"),
  "2027-01-20": require("../../../assets/images/accessories/20_janvier.png"),
  "2027-01-21": require("../../../assets/images/accessories/21_janvier.png"),
  "2027-01-22": require("../../../assets/images/accessories/22_janvier.png"),
  "2027-01-23": require("../../../assets/images/accessories/23_janvier.png"),
  "2027-01-24": require("../../../assets/images/accessories/24_janvier.png"),
  "2027-01-25": require("../../../assets/images/accessories/25_janvier.png"),
  "2027-01-26": require("../../../assets/images/accessories/26_janvier.png"),
  "2027-01-27": require("../../../assets/images/accessories/27_janvier.png"),
  "2027-01-28": require("../../../assets/images/accessories/28_janvier.png"),
  "2027-01-29": require("../../../assets/images/accessories/29_janvier.png"),
  "2027-01-30": require("../../../assets/images/accessories/30_janvier.png"),
  "2027-01-31": require("../../../assets/images/accessories/31_janvier.png"),
};

type Props = {
  ritual: Pick<
    Ritual,
    "stone" | "essential_oil" | "details_2027"
  >;
};

export default function RitualElements2027({ ritual }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 350 || fontScale > 1.3;

  const details = ritual.details_2027;

  if (!details) return null;

  const stoneImage = ritual.stone
    ? stoneImages[ritual.stone]
    : undefined;

  const oilImage = ritual.essential_oil
    ? oilImages[ritual.essential_oil]
    : undefined;

  const accessoryImage = details.banner_id
    ? accessoryImages[details.banner_id]
    : undefined;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Tes compagnons de rituel
      </Text>

      <View style={[styles.row, stacked && styles.stacked]}>

        {ritual.stone && (
          <View style={[styles.item, stacked && styles.stackedItem]}>
            {stoneImage ? (
              <Image
                source={stoneImage}
                style={styles.image}
                accessible
                accessibilityLabel={ritual.stone}
              />
            ) : (
              <Text style={styles.name}>
                {ritual.stone}
              </Text>
            )}

            <Text style={styles.category}>
              Pierre naturelle
            </Text>
          </View>
        )}

        {ritual.essential_oil && (
          <View style={[styles.item, stacked && styles.stackedItem]}>
            {oilImage ? (
              <Image
                source={oilImage}
                style={styles.image}
                accessible
                accessibilityLabel={ritual.essential_oil}
              />
            ) : (
              <Text style={styles.name}>
                {ritual.essential_oil}
              </Text>
            )}

            <Text style={styles.category}>
              Huile essentielle
            </Text>
          </View>
        )}

        {details.accessories.length > 0 && (
          <View style={[styles.item, stacked && styles.stackedItem]}>
            {accessoryImage && (
              <Image
                source={accessoryImage}
                style={styles.image}
                accessible
                accessibilityLabel={details.accessories.join(", ")}
              />
            )}

            <Text style={styles.category}>
              Accessoire
            </Text>

            {!accessoryImage &&
              details.accessories.map((accessory, index) => (
                <Text key={index} style={styles.description}>
                  {accessory}
                </Text>
              ))}
          </View>
        )}

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    marginVertical: 16,
    gap: 12,
  },

  title: {
    color: theme.primary,
    fontSize: typography.size.md,
    fontWeight: "600",
  },

  row: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
  },

  stacked: {
    flexDirection: "column",
  },

  item: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    backgroundColor: "#F7EFEA",
    borderRadius: 10,
    padding: 6,
    gap: 6,
  },

  stackedItem: {
    flex: 0,
    width: "100%",
  },

  image: {
    width: "100%",
    maxWidth: 96,
    height: 96,
    resizeMode: "stretch",
    borderRadius: 8,
  },

  name: {
    color: theme.primary,
    fontSize: typography.size.sm,
    fontWeight: "600",
    textAlign: "center",
  },

  category: {
    width: "100%",
    minHeight: 32,
    color: theme.primary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    textAlign: "center",
  },

  description: {
    color: theme.text,
    fontSize: typography.size.sm,
    lineHeight: 18,
    textAlign: "center",
  },
});