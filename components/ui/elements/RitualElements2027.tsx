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
  "Sélénite": require("../../../assets/images/stones/selenite.png"),
};

const oilImages: Partial<Record<string, ImageSourcePropType>> = {
  "Citron": require("../../../assets/images/oils/citron.png"),
};

const accessoryImages: Partial<Record<string, ImageSourcePropType>> = {
  "2027-01-01": require("../../../assets/images/accessories/12_janvier.png"),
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
    height: 96,
    resizeMode: "contain",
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