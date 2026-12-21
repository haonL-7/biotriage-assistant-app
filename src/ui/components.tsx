// Shared UI primitives: press feedback, fade-in, notices, bottom sheet, segmented control, toggle, typing dots.
import {
  Ionicons } from "@expo/vector-icons";
import { useEffect,
  useRef,
  useState,
  type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Text } from "./i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, MAX_WIDTH, radius, shadow, space, type, fonts } from "./theme.ts";

export const NATIVE_DRIVER = Platform.OS !== "web";
export type IconName = keyof typeof Ionicons.glyphMap;

/** Smooth height change for the next render (expand / collapse, list insert / delete). */
export function animateLayout(): void {
  if (Platform.OS === "web") return;
  LayoutAnimation.configureNext(LayoutAnimation.create(200, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

type ScaleProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  /** Layout style for the outer Pressable (e.g. flex: 1 inside a row). */
  wrapStyle?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  children?: ReactNode;
};

/** Pressable with a subtle spring scale on press. */
export function PressableScale({ style, wrapStyle, pressedStyle, scaleTo = 0.97, children, disabled, onPressIn, onPressOut, ...rest }: ScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: NATIVE_DRIVER, speed: 40, bounciness: 0 }).start();
  return (
    <Pressable
      {...rest}
      style={wrapStyle}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled, ...(rest.accessibilityState ?? {}) }}
      onPressIn={(e) => { if (!disabled) to(scaleTo); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      {({ pressed }) => (
        <Animated.View style={[style, { transform: [{ scale }] }, pressed && !disabled ? pressedStyle : null]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** Fades + rises content in once on mount. */
export function FadeIn({ children, style, delay = 0, offset = 10 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number; offset?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 280, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }).start();
  }, [v, delay]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Round icon button for top bars / sheet headers. */
export function IconButton({ icon, label, onPress, badge, dot, tone = "plain", disabled }: {
  icon: IconName; label: string; onPress: () => void; badge?: string | null; dot?: string | null; tone?: "plain" | "filled"; disabled?: boolean;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.9}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.iconBtn, tone === "filled" && styles.iconBtnFilled, disabled && { opacity: 0.4 }]}
      pressedStyle={{ backgroundColor: colors.sunkenStrong }}
    >
      <Ionicons name={icon} size={20} color={colors.ink} />
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : null}
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
    </PressableScale>
  );
}

type NoticeTone = "info" | "warn" | "error" | "success";
const TONES: Record<NoticeTone, { bg: string; line: string; fg: string; ink: string; icon: IconName }> = {
  info: { bg: colors.mossTint, line: colors.mossSoft, fg: colors.moss, ink: colors.ink, icon: "information-circle" },
  warn: { bg: colors.amberSoft, line: colors.amberLine, fg: colors.amber, ink: colors.amberInk, icon: "alert-circle" },
  error: { bg: colors.dangerSoft, line: colors.dangerLine, fg: colors.danger, ink: colors.danger, icon: "close-circle" },
  success: { bg: colors.successSoft, line: "#CBE7D6", fg: colors.success, ink: colors.ink, icon: "checkmark-circle" },
};

export function Notice({ tone, text, action, onAction, style }: { tone: NoticeTone; text: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const t = TONES[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: t.bg, borderColor: t.line }, style]}
      accessibilityRole={tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={t.icon} size={17} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.noticeText, { color: t.ink }]}>{text}</Text>
        {action && onAction ? (
          <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={action} hitSlop={8} style={({ pressed }) => [styles.noticeAction, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.noticeActionText, { color: t.fg }]}>{action}</Text>
            <Ionicons name="arrow-forward" size={13} color={t.fg} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Segmented control with a sliding thumb. */
export function Segmented<K extends string>({ items, value, onChange, size = "md", labelPrefix = "" }: {
  items: { key: K; label: string; count?: string }[]; value: K; onChange: (k: K) => void; size?: "sm" | "md"; labelPrefix?: string;
}) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, items.findIndex((i) => i.key === value));
  const x = useRef(new Animated.Value(idx)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: idx, useNativeDriver: NATIVE_DRIVER, speed: 22, bounciness: 4 }).start();
  }, [idx, x]);
  const seg = w > 0 ? (w - 6) / items.length : 0;
  const h = size === "sm" ? 34 : 40;
  return (
    <View style={[styles.seg, { height: h }]} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {seg > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.segThumb, { width: seg, height: h - 6, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, seg] }) }] }]}
        />
      ) : null}
      {items.map((it) => {
        const active = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            style={styles.segItem}
            accessibilityRole="tab"
            accessibilityLabel={labelPrefix + it.label + (it.count ? "，" + it.count : "")}
            accessibilityState={{ selected: active }}
          >
            <Text numberOfLines={1} style={[styles.segText, size === "sm" && { fontSize: 13 }, active && styles.segTextActive]}>
              {it.label}
              {it.count ? <Text style={[styles.segCount, active && { color: colors.ink2 }]}> {it.count}</Text> : null}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** iOS-style switch drawn with Animated (looks identical on Android and web). */
export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  const v = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: value ? 1 : 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [value, v]);
  return (
    <Pressable
      onPress={onChange}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Animated.View style={[styles.toggle, { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.sunkenStrong, colors.moss] }) }]}>
        <Animated.View style={[styles.knob, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
      </Animated.View>
    </Pressable>
  );
}

/** Three breathing dots — used while the on-device model is thinking. */
export function TypingDots({ color = colors.moss }: { color?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((i) => {
        const s = i / 3;
        const opacity = v.interpolate({ inputRange: [0, s, s + 0.2, s + 0.4, 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25], extrapolate: "clamp" });
        return <Animated.View key={i} style={[styles.dotItem, { backgroundColor: color, opacity }]} />;
      })}
    </View>
  );
}

/** Gentle pulsing placeholder block (loading skeleton). */
export function Skeleton({ width, height = 12, style }: { width: number | `${number}%`; height?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(v, { toValue: 0, duration: 650, useNativeDriver: NATIVE_DRIVER }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ width, height, borderRadius: height / 2, backgroundColor: colors.sunkenStrong, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }, style]} />;
}

/** Bottom sheet rendered as an in-tree overlay (works the same on native and web). */
export function Sheet({ visible, onClose, title, subtitle, icon, children, scrollEnabled = true }: {
  visible: boolean; onClose: () => void; title: string; subtitle?: string; icon?: IconName; children: ReactNode; scrollEnabled?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.spring(v, { toValue: 1, useNativeDriver: NATIVE_DRIVER, damping: 24, stiffness: 240, mass: 0.9 }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE_DRIVER }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, v]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onClose(); return true; });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted) return null;
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [700, 0] });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? "auto" : "none"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: v }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="关闭面板" />
      </Animated.View>
      <View style={styles.sheetHost} pointerEvents="box-none">
        <Animated.View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg), transform: [{ translateY }] }]}
          accessibilityViewIsModal
        >
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={type.title} accessibilityRole="header">{title}</Text>
              {subtitle ? <Text style={[type.caption, { marginTop: 2 }]}>{subtitle}</Text> : null}
            </View>
            <IconButton icon="close" label="关闭" onPress={onClose} tone="filled" />
          </View>
          <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={scrollEnabled}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  iconBtnFilled: { backgroundColor: colors.sunken },
  badge: { position: "absolute", top: 3, right: 1, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.moss, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: colors.white, fontSize: 12, lineHeight: 15, fontWeight: "700", fontFamily: fonts.bold },
  dot: { position: "absolute", top: 8, right: 8, width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.bg },

  notice: { flexDirection: "row", gap: 9, borderRadius: radius.sm, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11 },
  noticeText: { fontSize: 13, lineHeight: 19.5 },
  noticeAction: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 6, alignSelf: "flex-start" },
  noticeActionText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold },

  seg: { flexDirection: "row", padding: 3, borderRadius: radius.pill, backgroundColor: colors.sunken },
  segThumb: { position: "absolute", left: 3, top: 3, borderRadius: radius.pill, backgroundColor: colors.paper, ...shadow(1) },
  segItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  segText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink3 },
  segTextActive: { color: colors.ink, fontWeight: "600", fontFamily: fonts.semi },
  segCount: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink3 },

  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, ...shadow(1) },

  dots: { flexDirection: "row", gap: 5, alignItems: "center", height: 20 },
  dotItem: { width: 7, height: 7, borderRadius: 4 },

  sheetHost: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: MAX_WIDTH, maxHeight: "90%", backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadow(3) },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginTop: 8 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.md },
  sheetIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetBody: { paddingHorizontal: space.xl, paddingBottom: space.sm },
});
