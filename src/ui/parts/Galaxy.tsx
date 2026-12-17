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
export interface GalaxyProps { height?: number; fill?: boolean; version?: string; onSelect?: (s: GalaxySelection | null) => void; onInteractionChange?: (active: boolean) => void; }

export default function Galaxy({ height = 320, fill, version, onSelect, onInteractionChange }: GalaxyProps) {
  const { html, label } = useMemo(() => {
    const data = buildGalaxy(getCorpusDocs());
    const labels: Record<string, string> = {};
    for (const c of data.clusters) labels[c.domain] = domainLabel(c.domain);
    return {
      html: buildGalaxyHtml({ ...data, labels }),
      label: "语料星图：" + data.total + " 篇论文，" + data.clusters.length + " 个领域，可拖动旋转、点星系放大",
    };
  }, [version]);
  return (
    <View style={[fill ? styles.fill : { borderRadius: radius.lg }, !fill && { height }, fill ? { flex: 1 } : null]} accessibilityLabel={label}>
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
  fill: { flex: 1, overflow: "hidden", backgroundColor: "#050E19" },
  web: { flex: 1, backgroundColor: "#050e19" },
});
