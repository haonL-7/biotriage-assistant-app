import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** 拜文 app tokens — grouped grey canvas, white filled cards, system sans, one blue primary + gold for corpus/STATE. */
export const colors = {
  bg: "#F3F4F8",
  paper: "#FFFFFF",
  surface: "#FFFFFF",
  fill: "#EBEDF2",
  sunken: "#EBEDF2",
  sunkenStrong: "#DFE3EA",
  line: "#E2E5EB",
  lineStrong: "#D3D8E0",

  ink: "#111318",
  ink2: "#4B5260",
  ink3: "#6B7280",
  placeholder: "#6B7280",

  // 拜文蓝 — primary actions, selection, user bubbles, memory
  moss: "#2F5BEA",
  mossDeep: "#2449C7",
  mossSoft: "#E8EEFD",
  mossTint: "#F1F5FE",
  lime: "#F0B429",

  // 星芒金 — corpus + STATE
  indigo: "#D9A21B",
  indigoSoft: "#FBF3DE",
  indigoTint: "#FDF8EC",
  gold: "#D9A21B",
  goldInk: "#8A6208",

  amber: "#B45309",
  amberInk: "#78350F",
  amberSoft: "#FEF3E2",
  amberLine: "#F6DFBF",

  danger: "#DC2626",
  dangerSoft: "#FDECEC",
  dangerLine: "#F8C9C9",

  success: "#16A34A",
  successSoft: "#E7F6EC",

  // brand night sky (hero card, galaxy page)
  night: "#0B1026",
  night2: "#1C2A5E",
  violet: "#7C5CFA",

  scrim: "rgba(11,16,38,0.45)",
  shadow: "#0B1026",
  white: "#FFFFFF",
};

export const radius = { xs: 8, sm: 10, md: 12, lg: 16, xl: 22, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

/** Inter (SIL OFL) — the DeepSeek Harness UI font, Latin/numerals; CJK falls back to the system font. */
export const fonts = { regular: "Inter-Regular", medium: "Inter-Medium", semi: "Inter-SemiBold", bold: "Inter-Bold" };

/** App type scale — system sans only (no serif). */
export const type = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: "700", fontFamily: fonts.bold, letterSpacing: -0.2, color: colors.ink } as TextStyle,
  hero: { fontSize: 28, lineHeight: 34, fontWeight: "700", fontFamily: fonts.bold, letterSpacing: -0.2, color: colors.ink } as TextStyle,
  title: { fontSize: 20, lineHeight: 26, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink } as TextStyle,
  heading: { fontSize: 17, lineHeight: 22, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink } as TextStyle,
  body: { fontSize: 16, lineHeight: 25, fontFamily: fonts.regular, color: colors.ink } as TextStyle,
  callout: { fontSize: 15, lineHeight: 22, fontFamily: fonts.regular, color: colors.ink2 } as TextStyle,
  small: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular, color: colors.ink2 } as TextStyle,
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500", fontFamily: fonts.medium, color: colors.ink3 } as TextStyle,
  overline: { fontSize: 13, lineHeight: 18, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink3 } as TextStyle,
  serif: {} as TextStyle,
  mono: { fontSize: 12, fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" }), color: colors.ink2 } as TextStyle,
};

/** Floating surfaces only (composer, sheets, star-map cards); grouped cards rely on the grey canvas. */
export function shadow(level: 1 | 2 | 3 = 1): ViewStyle {
  if (Platform.OS === "android") return { elevation: level === 1 ? 2 : level === 2 ? 6 : 12 };
  const o = { 1: [0.06, 10, 3], 2: [0.10, 20, 6], 3: [0.16, 28, 10] }[level];
  return { shadowColor: colors.shadow, shadowOpacity: o[0], shadowRadius: o[1], shadowOffset: { width: 0, height: o[2] } };
}

/** Max content width so the web export reads like a phone column, not a stretched page. */
export const MAX_WIDTH = 720;
