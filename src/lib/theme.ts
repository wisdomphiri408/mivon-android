import {
  DarkTheme,
  DefaultTheme,
  type Theme,
} from "expo-router/react-navigation";

// Keep these values the same as your global CSS file
export const THEME = {
  light: {
    background: "hsl(60 16.7% 97.6%)",
    foreground: "hsl(225 5.9% 13.3%)",
    card: "hsl(80 13% 95.5%)",
    cardForeground: "hsl(225 5.9% 13.3%)",
    popover: "hsl(80 13% 95.5%)",
    popoverForeground: "hsl(225 5.9% 13.3%)",
    primary: "hsl(171.6 70.5% 43.9%)",
    primaryForeground: "hsl(0 0% 100%)",
    secondary: "hsl(218.2 5.5% 39%)",
    secondaryForeground: "hsl(60 16.7% 97.6%)",
    muted: "hsl(210 13% 91%)",
    mutedForeground: "hsl(207.3 4.6% 52.7%)",
    accent: "hsl(171.6 70.5% 43.9%)",
    accentForeground: "hsl(0 0% 100%)",
    destructive: "hsl(0 84.2% 60.2%)",
    destructiveForeground: "hsl(0 0% 100%)",
    border: "hsl(210 5.6% 85.9%)",
    input: "hsl(80 13% 95.5%)",
    ring: "hsl(171.6 70.5% 43.9%)",
    radius: "0.625rem",
  },

  dark: {
    background: "hsl(210 5.1% 15.3%)",
    foreground: "hsl(220 13% 95.5%)",
    card: "hsl(204 5.7% 17.1%)",
    cardForeground: "hsl(220 13% 95.5%)",
    popover: "hsl(204 5.7% 17.1%)",
    popoverForeground: "hsl(220 13% 95.5%)",
    primary: "hsl(171.6 70.5% 43.9%)",
    primaryForeground: "hsl(0 0% 100%)",
    secondary: "hsl(216 7.6% 74.1%)",
    secondaryForeground: "hsl(210 5.1% 15.3%)",
    muted: "hsl(210 6.3% 24.7%)",
    mutedForeground: "hsl(212.7 4.8% 54.7%)",
    accent: "hsl(171.6 70.5% 43.9%)",
    accentForeground: "hsl(0 0% 100%)",
    destructive: "hsl(0 84.2% 60.2%)",
    destructiveForeground: "hsl(0 0% 100%)",
    border: "hsl(210 6.3% 24.7%)",
    input: "hsl(204 5.7% 17.1%)",
    ring: "hsl(171.6 70.5% 43.9%)",
    radius: "0.625rem",
  },
};

export const NAV_THEME: Record<"light" | "dark", Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },

  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};