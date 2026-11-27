import { Image, useWindowDimensions, View } from "react-native";
import {
  DEFAULT_BRAND,
  DEFAULT_BRAND_LOGO,
} from "../brand/defaults";
import { radius, space } from "../theme";

/**
 * Full-width, short brand strip for login / register.
 * Caps height so phones, tablets, and web all stay compact.
 */
export function AuthBrandBanner({
  bleed = true,
}: {
  /** Extend edge-to-edge past Screen horizontal padding */
  bleed?: boolean;
}) {
  const { width: windowWidth } = useWindowDimensions();

  // Short band on every device: ~18% of width, clamped 68–104px
  const bannerHeight = Math.round(
    Math.min(104, Math.max(68, windowWidth * 0.18))
  );

  return (
    <View
      style={{
        width: bleed ? windowWidth : "100%",
        alignSelf: bleed ? "center" : "stretch",
        marginHorizontal: bleed ? -space.lg : 0,
        marginBottom: space.md,
        height: bannerHeight,
        backgroundColor: DEFAULT_BRAND.primaryColor,
        borderRadius: bleed ? 0 : radius.lg,
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: space.md,
      }}
      accessibilityRole="image"
      accessibilityLabel={DEFAULT_BRAND.brandName}
    >
      <Image
        source={DEFAULT_BRAND_LOGO}
        style={{
          width: "100%",
          height: "100%",
        }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
