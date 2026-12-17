import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import type { MemoryDoc } from "./src/core/memory.ts";
import type { QAScope } from "./src/logic/qa.ts";
import { loadMemoryDocs } from "./src/storage/memoryStore.ts";
import { FadeIn } from "./src/ui/components.tsx";
import { colors } from "./src/ui/theme.ts";
import HomeScreen from "./src/ui/screens/HomeScreen.tsx";
import ImportScreen from "./src/ui/screens/ImportScreen.tsx";
import QAScreen from "./src/ui/screens/QAScreen.tsx";

type Tab = "home" | "memory" | "qa";
const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }[] = [
  { key: "home", label: "首页", icon: "home-outline", iconActive: "home" },
  { key: "memory", label: "我的记忆", icon: "folder-open-outline", iconActive: "folder-open" },
  { key: "qa", label: "问答", icon: "chatbubble-ellipses-outline", iconActive: "chatbubble-ellipses" },
];

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("home");
  const [docs, setDocs] = useState<MemoryDoc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [qaScope, setQaScope] = useState<QAScope>("all");

  useEffect(() => {
    let alive = true;
    loadMemoryDocs().then((d) => {
      if (alive) {
        setDocs(d);
        setLoaded(true);
      }
    });
    return () => { alive = false; };
  }, []);

  const openQa = useCallback((scope: QAScope) => {
    setQaScope(scope);
    setTab("qa");
  }, []);

  const onHome = tab === "home";

  return (
    <View style={[styles.root, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Status-bar band: dark on Home so it blends into the hero gradient; light elsewhere. */}
      <StatusBar style={onHome ? "light" : "dark"} />
      <View style={{ height: insets.top, backgroundColor: onHome ? colors.accentDeep : colors.bg }} />
      <View style={styles.content}>
        <FadeIn key={tab} style={styles.content} offset={6}>
          {tab === "home" ? (
            <HomeScreen
              memoryCount={docs.length}
              memoryLoaded={loaded}
              onOpenMemory={() => setTab("memory")}
              onOpenCorpus={() => openQa("corpus")}
              onOpenQa={() => openQa("all")}
            />
          ) : null}
          {tab === "memory" ? (
            <ImportScreen
              docs={docs}
              loaded={loaded}
              onDocsChange={setDocs}
              onOpenQa={() => openQa(docs.length ? "memory" : "corpus")}
            />
          ) : null}
          {tab === "qa" ? (
            <QAScreen docs={docs} initialScope={qaScope} onGoImport={() => setTab("memory")} />
          ) : null}
        </FadeIn>
      </View>
      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 6) }]} accessibilityRole="tablist">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              style={styles.tab}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: active }}
              hitSlop={4}
            >
              {({ pressed }) => (
                <>
                  <View style={[styles.tabIconWrap, active && styles.tabIconWrapActive, pressed && !active && styles.tabIconWrapPressed]}>
                    <Ionicons name={active ? t.iconActive : t.icon} size={21} color={active ? colors.accent : colors.faint} />
                  </View>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 2 },
  tabIconWrap: { width: 52, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  tabIconWrapActive: { backgroundColor: colors.accentSoft },
  tabIconWrapPressed: { backgroundColor: colors.surfaceMuted },
  tabText: { fontSize: 11, color: colors.faint, fontWeight: "600" },
  tabTextActive: { color: colors.accent, fontWeight: "700" },
});
