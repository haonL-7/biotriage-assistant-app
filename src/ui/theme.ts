import { Platform, type TextStyle, type ViewStyle } from "react-native";

/**
 * "Paper & Ink" — warm paper background, near-black ink, one moss accent.
 * Memory (your notes) = moss green; site corpus = indigo. Colour is only used to carry meaning.
 */
export const colors = {
  bg: "#F6F4EF",
  paper: "#FFFFFF",
  sunken: "#EDEAE3",
  sunkenStrong: "#E3DFD6",
  line: "#E6E2D9",
  lineStrong: "#D6D1C6",

  ink: "#14161A",
  ink2: "#4B5058",
  ink3: "#8B9098",
  placeholder: "#A3A7AE",

  moss: "#1F6B50",
  mossDeep: "#0F3B2C",
  mossSoft: "#E3EFE8",
  mossTint: "#F1F7F3",
  lime: "#C8F169",

  indigo: "#3949AB",
  indigoSoft: "#E7E9F7",
  indigoTint: "#F3F4FB",

  amber: "#9A5B00",
  amberInk: "#5E3B00",
  amberSoft: "#FBF1DE",
  amberLine: "#EEDCB5",

  danger: "#B93A28",
  dangerSoft: "#FBEAE6",
  dangerLine: "#F1CDC5",

  success: "#1E7A4C",
  successSoft: "#E4F3EA",

  scrim: "rgba(20,22,26,0.42)",
  shadow: "#1B1A16",
  white: "#FFFFFF",
};

export const radius = { xs: 8, sm: 12, md: 16, lg: 22, xl: 28, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };

/** Type scale (system font; weight contrast carries the hierarchy). */
export const type = {
  hero: { fontSize: 34, lineHeight: 42, fontWeight: "800", letterSpacing: -0.4, color: colors.ink } as TextStyle,
  title: { fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.2, color: colors.ink } as TextStyle,
  heading: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.ink } as TextStyle,
  body: { fontSize: 15.5, lineHeight: 25, color: colors.ink } as TextStyle,
  callout: { fontSize: 14, lineHeight: 21, color: colors.ink2 } as TextStyle,
  small: { fontSize: 13, lineHeight: 19, color: colors.ink2 } as TextStyle,
  caption: { fontSize: 12, lineHeight: 17, color: colors.ink3 } as TextStyle,
  overline: { fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 1.4, color: colors.ink3 } as TextStyle,
  mono: { fontSize: 12, fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" }), color: colors.ink2 } as TextStyle,
};

export function shadow(level: 1 | 2 | 3 = 1): ViewStyle {
  if (Platform.OS === "android") return { elevation: level === 1 ? 1 : level === 2 ? 4 : 12 };
  const o = { 1: [0.04, 8, 2], 2: [0.08, 18, 6], 3: [0.16, 32, 12] }[level];
  return { shadowColor: colors.shadow, shadowOpacity: o[0], shadowRadius: o[1], shadowOffset: { width: 0, height: o[2] } };
}

/** Max content width so the web export reads like a phone column, not a stretched page. */
export const MAX_WIDTH = 720;
