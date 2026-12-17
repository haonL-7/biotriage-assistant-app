// Bottom tab bar (app shell): 问答 · 星图 · 文库 · 我的. Hand-rolled (no router dependency).
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, space } from "../theme.ts";

export type AppTab = "chat" | "galaxy" | "library" | "profile";

export const TABS: { key: AppTab; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { key: "chat", label: "问答", icon: "chatbubbles-outline", iconOn: "chatbubbles" },
  { key: "galaxy", label: "星图", icon: "planet-outline", iconOn: "planet" },
  { key: "library", label: "文库", icon: "library-outline", iconOn: "library" },
  { key: "profile", label: "我的", icon: "person-circle-outline", iconOn: "person-circle" },
];

export default function TabBar({ tab, onChange }: { tab: AppTab; onChange: (t: AppTab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      {TABS.map((t) => {
        const active = tab === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={styles.item}
            android_ripple={{ color: "rgba(17,19,24,0.08)", borderless: true }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t.label}
          >
            <View style={[styles.pill, active && styles.pillOn]}>
              <Ionicons name={active ? t.iconOn : t.icon} size={24} color={active ? colors.moss : colors.ink3} />
            </View>
            <Text style={[styles.label, active && styles.labelOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", backgroundColor: colors.paper, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6, paddingHorizontal: space.sm },
  item: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 2 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  pillOn: { backgroundColor: colors.mossSoft },
  label: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.ink3 },
  labelOn: { color: colors.moss, fontWeight: "700" },
});
