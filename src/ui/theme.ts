import { Platform, type TextStyle, type ViewStyle } from "react-native";

/**
 * BioTriage design tokens — lifted from the biotriage website: white ground, near-black ink,
 * one deep accent (#1a4d80), gold secondary (#b08d2f), hairline borders, serif display type.
 * Semantic colours: memory = primary blue, site corpus = gold.
 */
export const colors = {
  bg: "#FFFFFF",
  paper: "#FFFFFF",
  sunken: "#F7F8FA",
  sunkenStrong: "#EDF0F3",
  line: "#E3E6EA",
  lineStrong: "#D6DCE3",

  ink: "#16181C",
  ink2: "#4A5058",
  ink3: "#5F6670",
  placeholder: "#6A727C",

  // primary deep blue of biotriage (used for "我的记忆")
  moss: "#1A4D80",
  mossDeep: "#123A63",
  mossSoft: "#E8EEF5",
  mossTint: "#F2F6FA",
  lime: "#C9A24A",

  // gold secondary of biotriage (used for "站点语料")
  indigo: "#B08D2F",
  indigoSoft: "#F7F3E8",
  indigoTint: "#FBF8F0",
  /** Gold for small text on white (AA contrast); #B08D2F stays for icons and large numerals. */
  goldInk: "#7A5E17",

  amber: "#8F7020",
  amberInk: "#5C4A12",
  amberSoft: "#F7F3E8",
  amberLine: "#E7DCC0",

  danger: "#B42318",
  dangerSoft: "#FBEAE6",
  dangerLine: "#F1CDC5",

  success: "#1E7A4C",
  successSoft: "#E4F3EA",

  scrim: "rgba(22,24,28,0.42)",
  shadow: "#0B1B2E",
  white: "#FFFFFF",
};

export const radius = { xs: 6, sm: 10, md: 12, lg: 14, xl: 20, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };

const serifFamily = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" });

/** Type scale — serif display for headlines (like the site), system sans for body. */
export const type = {
  display: { fontSize: 34, lineHeight: 42, fontWeight: "600", letterSpacing: -0.2, color: colors.ink, fontFamily: serifFamily } as TextStyle,
  hero: { fontSize: 34, lineHeight: 42, fontWeight: "600", letterSpacing: -0.2, color: colors.ink, fontFamily: serifFamily } as TextStyle,
  title: { fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: -0.2, color: colors.ink } as TextStyle,
  heading: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.ink } as TextStyle,
  body: { fontSize: 15, lineHeight: 24, color: colors.ink } as TextStyle,
  callout: { fontSize: 14, lineHeight: 21, color: colors.ink2 } as TextStyle,
  small: { fontSize: 13, lineHeight: 19, color: colors.ink2 } as TextStyle,
  caption: { fontSize: 12, lineHeight: 17, color: colors.ink3 } as TextStyle,
  overline: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.5, color: colors.ink3 } as TextStyle,
  serif: { fontFamily: serifFamily } as TextStyle,
  mono: { fontSize: 12, fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" }), color: colors.ink2 } as TextStyle,
};

export function shadow(level: 1 | 2 | 3 = 1): ViewStyle {
  if (Platform.OS === "android") return { elevation: level === 1 ? 1 : level === 2 ? 4 : 12 };
  const o = { 1: [0.04, 8, 2], 2: [0.08, 18, 6], 3: [0.16, 32, 12] }[level];
  return { shadowColor: colors.shadow, shadowOpacity: o[0], shadowRadius: o[1], shadowOffset: { width: 0, height: o[2] } };
}

/** Max content width so the web export reads like a phone column, not a stretched page. */
export const MAX_WIDTH = 720;
