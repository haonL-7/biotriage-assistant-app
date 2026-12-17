import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { MemoryDoc } from "./src/core/memory.ts";
import type { QAScope } from "./src/logic/qa.ts";
import { loadMemoryDocs } from "./src/storage/memoryStore.ts";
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

  return (
    <SafeAreaProvider>
      <StatusBar style={tab === "home" ? "light" : "dark"} />
      <SafeAreaView style={styles.root} edges={["top", "left", "right", "bottom"]}>
        <View style={styles.content}>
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
              onDocsChange={setDocs}
              onOpenQa={() => openQa(docs.length ? "memory" : "corpus")}
            />
          ) : null}
          {tab === "qa" ? (
            <QAScreen docs={docs} initialScope={qaScope} onGoImport={() => setTab("memory")} />
          ) : null}
        </View>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                style={styles.tab}
                onPress={() => setTab(t.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons name={active ? t.iconActive : t.icon} size={22} color={active ? colors.accent : colors.faint} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                <View style={[styles.tabDot, active && styles.tabDotActive]} />
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  tabBar: { flexDirection: "row", backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6, paddingBottom: 4 },
  tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 4 },
  tabText: { fontSize: 11, color: colors.faint, fontWeight: "600" },
  tabTextActive: { color: colors.accent },
  tabDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent", marginTop: 2 },
  tabDotActive: { backgroundColor: colors.accent },
});
