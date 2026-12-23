// Embedded galaxy viewer for web: same HTML page rendered in an iframe (react-native-webview has no web build).
// RN → page messages go through iframe.contentWindow.postMessage, queued until the page reports `ready`.
import { createElement, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { View } from "react-native";
import { useLang } from "../i18n";
import { getCorpusDocs } from "../../data/corpus";
import { domainLabel } from "../format.ts";
import { buildGalaxy, type GalaxyHandle, type GalaxyInMsg, type GalaxySelection } from "../galaxy.ts";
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

  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const ready = useRef(false);
  const queue = useRef<GalaxyInMsg[]>([]);
  const cfg = useRef<GalaxyInMsg | null>(null);
  const cbs = useRef({ onSelect, onInteractionChange, onFocusChange });
  cbs.current = { onSelect, onInteractionChange, onFocusChange };
  useEffect(() => { ready.current = false; }, [html]);

  const post = (m: GalaxyInMsg) => { frameRef.current?.contentWindow?.postMessage(m, "*"); };

  useImperativeHandle(ref, () => ({
    send(msg: GalaxyInMsg) {
      if (msg.type === "config") cfg.current = { ...(cfg.current ?? {}), ...msg };
      if (ready.current) post(msg);
      else if (msg.type !== "config") queue.current = [...queue.current.filter((m) => m.type !== msg.type), msg];
    },
  }), []);

  useEffect(() => {
    const on = paused === true;
    if (pausedRef.current === on) return;
    pausedRef.current = on;
    const msg: GalaxyInMsg = { type: "pause", on };
    if (ready.current) post(msg);
    else queue.current = [...queue.current.filter((m) => m.type !== "pause"), msg];
  }, [paused]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (!frameRef.current || ev.source !== frameRef.current.contentWindow) return;
      const d = ev.data;
      if (!d || typeof d !== "object") return;
      if (d.type === "ready") {
        ready.current = true;
        const pending: GalaxyInMsg[] = [...(cfg.current ? [cfg.current] : []), ...(pausedRef.current ? [{ type: "pause" as const, on: true }] : []), ...queue.current];
        queue.current = [];
        pending.forEach(post);
      }
      if (d.type === "select") cbs.current.onSelect?.(d.id ? { id: String(d.id), title: String(d.title ?? ""), domain: String(d.domain ?? ""), year: typeof d.year === "number" ? d.year : null } : null);
      if (d.type === "drag") cbs.current.onInteractionChange?.(d.on === true);
      if (d.type === "focus") cbs.current.onFocusChange?.(typeof d.c === "number" ? d.c : -1);
    };
    if (typeof window !== "undefined") window.addEventListener("message", onMsg);
    return () => { if (typeof window !== "undefined") window.removeEventListener("message", onMsg); };
  }, []);

  return (
    <View
      style={fill ? { flex: 1, overflow: "hidden", backgroundColor: "#050E19" } : { height, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#050E19" }}
      accessibilityLabel={label}
    >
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
