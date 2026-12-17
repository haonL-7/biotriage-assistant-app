// Small shared UI primitives: press feedback, fade-in, screen header, banners.
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, type ReactNode } from "react";
import {
  Animated,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, radius, space, type } from "./theme.ts";

const NATIVE_DRIVER = Platform.OS !== "web";

/** Smooth height change for the next render (expand / collapse, list insert / delete). */
export function animateLayout(): void {
  if (Platform.OS === "web") return;
  LayoutAnimation.configureNext(LayoutAnimation.create(180, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

type ScaleProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  children?: ReactNode;
};

/** Pressable with a subtle spring scale + opacity on press. */
export function PressableScale({ style, pressedStyle, scaleTo = 0.97, children, disabled, onPressIn, onPressOut, ...rest }: ScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: NATIVE_DRIVER, speed: 40, bounciness: 0 }).start();
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled, ...(rest.accessibilityState ?? {}) }}
      onPressIn={(e) => { if (!disabled) to(scaleTo); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      {({ pressed }) => (
        <Animated.View style={[style, { transform: [{ scale }] }, pressed && !disabled ? [{ opacity: 0.9 }, pressedStyle] : null]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** Fades + slides content in once on mount (used for tab switches and new results). */
export function FadeIn({ children, style, delay = 0, offset = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number; offset?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 220, delay, useNativeDriver: NATIVE_DRIVER }).start();
  }, [v, delay]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={type.display} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

type BannerTone = "info" | "warn" | "error" | "success";
const TONES: Record<BannerTone, { bg: string; border: string; fg: string; ink: string; icon: keyof typeof Ionicons.glyphMap }> = {
  info: { bg: colors.accentSofter, border: colors.accentSoft, fg: colors.accent, ink: colors.text, icon: "information-circle" },
  warn: { bg: colors.amberSoft, border: colors.amberBorder, fg: colors.amber, ink: colors.amberInk, icon: "alert-circle" },
  error: { bg: colors.dangerSoft, border: colors.dangerBorder, fg: colors.danger, ink: colors.danger, icon: "close-circle" },
  success: { bg: colors.successSoft, border: "#CDEBDB", fg: colors.success, ink: colors.text, icon: "checkmark-circle" },
};

export function Banner({ tone, text, action, onAction, style }: { tone: BannerTone; text: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const t = TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: t.bg, borderColor: t.border }, style]} accessibilityRole={tone === "error" ? "alert" : undefined}>
      <Ionicons name={t.icon} size={17} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerText, { color: t.ink }]}>{text}</Text>
        {action && onAction ? (
          <Pressable onPress={onAction} accessibilityRole="link" accessibilityLabel={action} hitSlop={8} style={styles.bannerAction}>
            <Text style={[styles.bannerActionText, { color: t.fg }]}>{action}</Text>
            <Ionicons name="arrow-forward" size={13} color={t.fg} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-end", marginTop: space.sm, marginBottom: space.lg },
  headerSub: { ...type.small, marginTop: 4 },
  banner: { flexDirection: "row", gap: 9, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11 },
  bannerText: { fontSize: 12.5, lineHeight: 19 },
  bannerAction: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 6, alignSelf: "flex-start" },
  bannerActionText: { fontSize: 13, fontWeight: "700" },
});
