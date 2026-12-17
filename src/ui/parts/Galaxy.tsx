// Embedded galaxy viewer for native (react-native-webview): trimmed aella-data-explorer-style 3D scatter.
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { getCorpusDocs } from "../../data/corpus.ts";
import { domainLabel } from "../format.ts";
import { buildGalaxy } from "../galaxy.ts";
import { buildGalaxyHtml } from "../galaxyHtml.ts";
import { radius } from "../theme.ts";

export interface GalaxySelection { id: string; title: string; domain: string; year: number | null; }
export interface GalaxyProps { height?: number; version?: string; onSelect?: (s: GalaxySelection | null) => void; onInteractionChange?: (active: boolean) => void; }

export default function Galaxy({ height = 420, version, onSelect, onInteractionChange }: GalaxyProps) {
  const html = useMemo(() => {
    const data = buildGalaxy(getCorpusDocs());
    const labels: Record<string, string> = {};
    for (const c of data.clusters) labels[c.domain] = domainLabel(c.domain);
    return buildGalaxyHtml({ ...data, labels });
  }, [version]);
  return (
    <View style={[styles.wrap, { height }]} accessibilityLabel={"语料星图，共 503 篇论文，可切换到列表"}>
      <WebView
        source={{ html }}
        style={styles.web}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        nestedScrollEnabled
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={() => false}
        onMessage={(e) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m && m.type === "select") onSelect?.(m.id ? { id: String(m.id), title: String(m.title ?? ""), domain: String(m.domain ?? ""), year: typeof m.year === "number" ? m.year : null } : null);
            if (m && m.type === "drag") onInteractionChange?.(m.on === true);
          } catch { /* ignore */ }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#050e19" },
  web: { flex: 1, backgroundColor: "#050e19" },
});
