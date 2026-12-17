// Embedded galaxy viewer for web: same HTML page rendered in an iframe (react-native-webview has no web build).
import { createElement, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { getCorpusDocs } from "../../data/corpus.ts";
import { domainLabel } from "../format.ts";
import { buildGalaxy } from "../galaxy.ts";
import { buildGalaxyHtml } from "../galaxyHtml.ts";
import { radius } from "../theme.ts";

export interface GalaxySelection { id: string; title: string; domain: string; year: number | null; }
export interface GalaxyProps { height?: number; fill?: boolean; version?: string; onSelect?: (s: GalaxySelection | null) => void; }

export default function Galaxy({ height = 320, fill, version, onSelect }: GalaxyProps) {
  const html = useMemo(() => {
    const data = buildGalaxy(getCorpusDocs());
    const labels: Record<string, string> = {};
    for (const c of data.clusters) labels[c.domain] = domainLabel(c.domain);
    return buildGalaxyHtml({ ...data, labels });
  }, [version]);

  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (!frameRef.current || ev.source !== frameRef.current.contentWindow) return;
      const d = ev.data;
      if (!d || typeof d !== "object" || d.type !== "select") return;
      onSelect?.(d.id ? { id: String(d.id), title: String(d.title ?? ""), domain: String(d.domain ?? ""), year: typeof d.year === "number" ? d.year : null } : null);
    };
    if (typeof window !== "undefined") window.addEventListener("message", onMsg);
    return () => { if (typeof window !== "undefined") window.removeEventListener("message", onMsg); };
  }, [onSelect]);

  return (
    <View style={fill ? { flex: 1, overflow: "hidden", backgroundColor: "#050E19" } : { height, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#050E19" }}>
      {createElement("iframe", {
        title: "corpus galaxy",
        ref: frameRef,
        srcDoc: html,
        sandbox: "allow-scripts allow-same-origin",
        style: { width: "100%", height: "100%", border: "0", display: "block", background: "#050e19" },
      })}
    </View>
  );
}
