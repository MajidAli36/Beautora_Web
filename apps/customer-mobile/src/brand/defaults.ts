/**
 * Default client brand — Hair and Care Salon.
 * This binary is single-store (no multi-salon picker).
 */
import type { ImageSourcePropType } from "react-native";

/** Customer App slug in Beautora (`customer_apps.slug`). Override with EXPO_PUBLIC_APP_SLUG. */
export const HAIR_AND_CARE_APP_SLUG = "hair-care";

export const HAIR_AND_CARE_STORE = {
  slug: HAIR_AND_CARE_APP_SLUG,
  displayName: "Hair and Care Salon",
} as const;

export const DEFAULT_BRAND = {
  appName: "Hair and Care",
  brandName: "Hair and Care Salon",
  salonDisplayName: "Hair and Care Salon",
  shortDescription: "Hair · Beauty · Care — book, earn rewards, look your best.",
  /** Default theme: Off-white · Burgundy · Golden */
  primaryColor: "#4A0A12",
  accentColor: "#D4AF37",
  whatsappNumber: "+923001234567",
  supportPhone: "+924235551234",
} as const;

export const DEFAULT_BRAND_LOGO: ImageSourcePropType = require("../../assets/hair-and-care-logo.png");

/** Native asset size: 1024 × 602 — use for contain banners so text is not cropped. */
export const DEFAULT_BRAND_LOGO_ASPECT = 1024 / 602;
