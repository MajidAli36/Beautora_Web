import { Image, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  DEFAULT_BRAND,
  DEFAULT_BRAND_LOGO,
} from "../brand/defaults";
import { radius, space } from "../theme";

/**
 * Full-width brand strip for login / register.
 * Extends under the status bar (burgundy) so clock/icons stay readable with
 * StatusBar style="light" on auth screens. Logo sits below the notch/time.
 */
export function AuthBrandBanner({
  bleed = true,
}: {
  /** Extend edge-to-edge past Screen horizontal padding */
  bleed?: boolean;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // Short band on every device: ~18% of width, clamped 68–104px (logo area only)
  const logoBand = Math.round(
    Math.min(104, Math.max(68, windowWidth * 0.18))
  );

  return (
    <View
      style={{
        width: bleed ? windowWidth : "100%",
        alignSelf: bleed ? "center" : "stretch",
        marginHorizontal: bleed ? -space.lg : 0,
        // Cancel Screen top padding so burgundy reaches the physical top edge
        marginTop: bleed ? -space.lg : 0,
        marginBottom: space.md,
        paddingTop: Math.max(insets.top, 12),
        height: logoBand + Math.max(insets.top, 12),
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
          height: logoBand,
        }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
