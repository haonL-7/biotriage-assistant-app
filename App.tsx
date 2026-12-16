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
const TABS: { key: Tab; label: string }[] = [
  { key: "home", label: "首页" },
  { key: "memory", label: "我的记忆" },
  { key: "qa", label: "问答" },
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
      <StatusBar style="dark" />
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
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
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
  tabBar: { flexDirection: "row", backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { fontSize: 13, color: colors.muted },
  tabTextActive: { color: colors.accent, fontWeight: "700" },
});
