import { Platform, type ViewStyle } from "react-native";

export const colors = {
  bg: "#F4F7F6",
  card: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF3F2",
  text: "#10231F",
  ink: "#0B1F1A",
  muted: "#5F736E",
  faint: "#93A5A1",
  placeholder: "#9AAAA6",
  border: "#E2EBE8",
  borderStrong: "#CFDCD8",
  accent: "#0E7C6B",
  accentDark: "#0A5A4E",
  accentDeep: "#083E36",
  accentSoft: "#E6F3EF",
  accentSofter: "#F2FAF8",
  blue: "#2F5FA8",
  blueSoft: "#EAF1FB",
  amber: "#8A5A00",
  amberInk: "#5C4300",
  amberSoft: "#FFF7E6",
  amberBorder: "#F0DFB8",
  danger: "#B42318",
  dangerSoft: "#FDECEA",
  dangerBorder: "#F6CFCB",
  success: "#127A4B",
  successSoft: "#E7F6EE",
  shadow: "#0B1F1A",
};

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

/** Type scale: one place for size / weight / line height so screens stay consistent. */
export const type = {
  display: { fontSize: 28, fontWeight: "800" as const, letterSpacing: 0.2, color: colors.text },
  title: { fontSize: 17, fontWeight: "800" as const, color: colors.text },
  body: { fontSize: 14, lineHeight: 22, color: colors.text },
  small: { fontSize: 12.5, lineHeight: 19, color: colors.muted },
  caption: { fontSize: 11.5, lineHeight: 16, color: colors.faint },
  overline: { fontSize: 11.5, fontWeight: "700" as const, letterSpacing: 1, color: colors.faint },
};

export function shadow(level: 1 | 2 = 1): ViewStyle {
  if (Platform.OS === "android") return { elevation: level === 1 ? 1 : 3 };
  return {
    shadowColor: colors.shadow,
    shadowOpacity: level === 1 ? 0.05 : 0.1,
    shadowRadius: level === 1 ? 10 : 16,
    shadowOffset: { width: 0, height: level === 1 ? 3 : 8 },
  };
}
