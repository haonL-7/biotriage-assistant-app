// Embedded galaxy viewer for native (react-native-webview): trimmed aella-data-explorer-style 3D scatter.
// RN → page messages go through injectJavaScript(__galaxyMsg(...)), queued until the page reports `ready`.
import { useEffect, useImperativeHandle, useMemo, useRef, type ComponentRef, type Ref } from "react";
import { StyleSheet, View } from "react-native";
import { useLang } from "../i18n";
import { WebView } from "react-native-webview";
import { getCorpusDocs } from "../../data/corpus";
import { domainLabel } from "../format.ts";
import { buildGalaxy, galaxyInjectScript, type GalaxyHandle, type GalaxyInMsg, type GalaxySelection } from "../galaxy.ts";
import { buildGalaxyHtml } from "../galaxyHtml.ts";
import { radius } from "../theme.ts";

export type { GalaxyHandle, GalaxySelection };
export interface GalaxyProps {
  height?: number; fill?: boolean; version?: string; paused?: boolean;
  onSelect?: (s: GalaxySelection | null) => void;
  onInteractionChange?: (active: boolean) => void;
  onFocusChange?: (c: number) => void;
  ref?: Ref<GalaxyHandle>;
}

export default function Galaxy({ height = 320, fill, version, paused, onSelect, onInteractionChange, onFocusChange, ref }: GalaxyProps) {
  const lang = useLang(); // rebuild the canvas HTML labels when the language changes
  const pausedRef = useRef(false);
  const { html, label } = useMemo(() => {
    const data = buildGalaxy(getCorpusDocs());
    const labels: Record<string, string> = {};
    for (const c of data.clusters) labels[c.domain] = domainLabel(c.domain);
    return {
      html: buildGalaxyHtml({ ...data, labels }),
      label: "语料星图：" + data.total + " 篇论文，" + data.clusters.length + " 个领域，可拖动旋转、点星系放大",
    };
  }, [version, lang]);

  const webRef = useRef<ComponentRef<typeof WebView>>(null);
  const ready = useRef(false);
  const queue = useRef<GalaxyInMsg[]>([]);
  const cfg = useRef<GalaxyInMsg | null>(null);
  useEffect(() => { ready.current = false; }, [html]);

  useImperativeHandle(ref, () => ({
    send(msg: GalaxyInMsg) {
      if (msg.type === "config") cfg.current = { ...(cfg.current ?? {}), ...msg }; // re-applied after every reload
      if (ready.current) webRef.current?.injectJavaScript(galaxyInjectScript(msg));
      else if (msg.type !== "config") queue.current = [...queue.current.filter((m) => m.type !== msg.type), msg];
    },
  }), []);

  useEffect(() => {
    const on = paused === true;
    if (pausedRef.current === on) return;
    pausedRef.current = on;
    const msg: GalaxyInMsg = { type: "pause", on };
    if (ready.current) webRef.current?.injectJavaScript(galaxyInjectScript(msg));
    else queue.current = [...queue.current.filter((m) => m.type !== "pause"), msg];
  }, [paused]);

  const flush = () => {
    ready.current = true;
    const pending: GalaxyInMsg[] = [...(cfg.current ? [cfg.current] : []), ...(pausedRef.current ? [{ type: "pause" as const, on: true }] : []), ...queue.current];
    queue.current = [];
    for (const m of pending) webRef.current?.injectJavaScript(galaxyInjectScript(m));
  };

  return (
    <View style={[fill ? styles.fill : { borderRadius: radius.lg }, !fill && { height }, fill ? { flex: 1 } : null]} accessibilityLabel={label}>
      <WebView
        ref={webRef}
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
        onLoadStart={() => { ready.current = false; }}
        onMessage={(e) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (!m) return;
            if (m.type === "ready") flush();
            if (m.type === "select") onSelect?.(m.id ? { id: String(m.id), title: String(m.title ?? ""), domain: String(m.domain ?? ""), year: typeof m.year === "number" ? m.year : null } : null);
            if (m.type === "drag") onInteractionChange?.(m.on === true);
            if (m.type === "focus") onFocusChange?.(typeof m.c === "number" ? m.c : -1);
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
