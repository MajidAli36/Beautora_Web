/** Fallback before prefs load — same as Salon classic. */
export const fallbackColors = {
  primary: "#4A0A12",
  accent: "#D4AF37",
  bg: "#F8F4EE",
  bgSoft: "#F0E6DA",
  card: "#FFFCF8",
  text: "#2A0A0E",
  muted: "#8B6B5C",
  border: "#E2D4C4",
  danger: "#B91C1C",
  success: "#15803D",
  warning: "#B45309",
  overlay: "rgba(61, 21, 28, 0.45)",
};

export const space = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
};

export function themeFromBrand(primary?: string, accent?: string) {
  return {
    ...fallbackColors,
    primary: primary || fallbackColors.primary,
    accent: accent || fallbackColors.accent,
  };
}

export {
  THEME_PRESETS,
  buildThemeFromPreset,
  getThemePreset,
  isDarkTheme,
  SALON_PRIMARY,
  SALON_ACCENT,
  type AppTheme,
  type ThemePreset,
  type ThemePresetId,
} from "./presets";
