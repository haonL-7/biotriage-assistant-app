// Bottom tab bar — sliding active pill + biotriage press feel (squash 70ms → damped spring .54s, scale easing cubic-bezier(.3,.7,.3,1)).
import {
  Ionicons } from "@expo/vector-icons";
import { useEffect,
  useRef,
  useState } from "react";
import { Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NATIVE_DRIVER } from "../components.tsx";
import { colors, space, fonts } from "../theme.ts";

export type AppTab = "chat" | "galaxy" | "cell" | "library" | "profile";

export const TABS: { key: AppTab; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { key: "chat", label: "问答", icon: "chatbubbles-outline", iconOn: "chatbubbles" },
  { key: "galaxy", label: "星图", icon: "planet-outline", iconOn: "planet" },
  { key: "cell", label: "细胞", icon: "flask-outline", iconOn: "flask" },
  { key: "library", label: "文库", icon: "library-outline", iconOn: "library" },
  { key: "profile", label: "我的", icon: "person-circle-outline", iconOn: "person-circle" },
];

// biotriage page-transition / press curves (from the site's page-transition.css + press.css)
const EASE_IN = Easing.bezier(0.22, 0.7, 0.18, 1);
const EASE_PRESS = Easing.bezier(0.3, 0.9, 0.3, 1);
const EASE_SPRING = Easing.bezier(0.3, 0.7, 0.3, 1);
const PAD = space.sm;
const PILL_W = 56;

function TabItem({ t, active, onPress }: { t: (typeof TABS)[number]; active: boolean; onPress: () => void }) {
  const sx = useRef(new Animated.Value(1)).current;
  const sy = useRef(new Animated.Value(1)).current;
  const pressIn = () => {
    sx.stopAnimation(); sy.stopAnimation();
    Animated.parallel([
      Animated.timing(sx, { toValue: 0.955, duration: 70, easing: EASE_PRESS, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(sy, { toValue: 0.935, duration: 70, easing: EASE_PRESS, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  };
  const step = (x: number, y: number, d: number) =>
    Animated.parallel([
      Animated.timing(sx, { toValue: x, duration: d, easing: EASE_SPRING, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(sy, { toValue: y, duration: d, easing: EASE_SPRING, useNativeDriver: NATIVE_DRIVER }),
    ]);
  const pressOut = () => {
    sx.stopAnimation(); sy.stopAnimation();
    Animated.sequence([step(1.026, 1.016, 184), step(0.989, 0.995, 130), step(1.007, 1.004, 108), step(1, 1, 118)]).start();
  };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      style={styles.item}
      android_ripple={{ color: "rgba(17,19,24,0.06)", borderless: true }}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={t.label}
    >
      <Animated.View style={[styles.itemInner, { transform: [{ scaleX: sx }, { scaleY: sy }] }]}>
        <View style={styles.pill}><Ionicons name={active ? t.iconOn : t.icon} size={24} color={active ? colors.moss : colors.ink3} /></View>
        <Text style={[styles.label, active && styles.labelOn]}>{t.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export default function TabBar({ tab, onChange }: { tab: AppTab; onChange: (t: AppTab) => void }) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const idx = Math.max(0, TABS.findIndex((t) => t.key === tab));
  const pos = useRef(new Animated.Value(idx)).current;
  const pillScale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; pos.setValue(idx); return; }
    Animated.parallel([
      Animated.timing(pos, { toValue: idx, duration: 320, easing: EASE_IN, useNativeDriver: NATIVE_DRIVER }),
      Animated.sequence([
        Animated.timing(pillScale, { toValue: 1.08, duration: 130, easing: EASE_IN, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pillScale, { toValue: 0.97, duration: 120, easing: EASE_SPRING, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pillScale, { toValue: 1, duration: 140, easing: EASE_SPRING, useNativeDriver: NATIVE_DRIVER }),
      ]),
    ]).start();
  }, [idx, pos, pillScale]);
  const cell = w > 0 ? (w - PAD * 2) / TABS.length : 0;
  const translateX = pos.interpolate({ inputRange: TABS.map((_, i) => i), outputRange: TABS.map((_, i) => PAD + i * cell + (cell - PILL_W) / 2) });
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.pillOn, { transform: [{ translateX }, { scaleX: pillScale }, { scaleY: pillScale }] }]} />
      ) : null}
      {TABS.map((t) => (
        <TabItem key={t.key} t={t} active={t.key === tab} onPress={() => onChange(t.key)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", backgroundColor: colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6, paddingHorizontal: PAD },
  pillOn: { position: "absolute", top: 6, left: 0, width: PILL_W, height: 30, borderRadius: 15, backgroundColor: colors.mossSoft },
  item: { flex: 1, paddingVertical: 2 },
  itemInner: { alignItems: "center", gap: 2 },
  pill: { width: PILL_W, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 11, lineHeight: 14, fontWeight: "500", fontFamily: fonts.medium, color: colors.ink3 },
  labelOn: { color: colors.moss, fontWeight: "700", fontFamily: fonts.bold },
});
