// 星图 Tab: full-screen galaxy canvas + RN overlays (search capsule / reset / domain legend / selected-paper card).
import {
  Ionicons } from "@expo/vector-icons";
import { useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef } from "react";
import { Animated,
  Easing,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput, useLang } from "../i18n";
import { getCorpusDocs } from "../../data/corpus";
import { NATIVE_DRIVER } from "../components.tsx";
import { domainLabel } from "../format.ts";
import {
  abstractOf, buildGalaxy, constellationFor, flyMessage, legendItems, paperMeta, pointForDoc, relatedDocs, searchDocs, shouldSearch,
  type GalaxyHandle, type GalaxySelection, type RelatedPaper, type SearchHit,
} from "../galaxy.ts";
import { colors, shadow, fonts } from "../theme.ts";
import Galaxy from "./Galaxy";

const GOLD = "rgba(243,220,140,0.55)";
const pad = (n: number) => n.toLocaleString("en-US");

export default function GalaxyTab({ version, onAskPaper, active = true }: { version: string; onAskPaper: (title: string) => void; active?: boolean }) {
  const lang = useLang(); // re-render legend/canvas labels when the app language changes
  const galaxy = useRef<GalaxyHandle>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const docs = useMemo(() => getCorpusDocs(), [version]);
  const legend = useMemo(() => legendItems(buildGalaxy(docs).clusters, domainLabel), [docs, lang]);
  const colorOf = useMemo(() => new Map(legend.map((l) => [l.domain, l.color] as [string, string])), [legend]);

  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ q: string; hits: SearchHit[] }>({ q: "", hits: [] });
  const [open, setOpen] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [activeC, setActiveC] = useState(-1);
  const [sel, setSel] = useState<GalaxySelection | null>(null);
  const [showAbs, setShowAbs] = useState(false);
  const [headH, setHeadH] = useState(0);

  // Search: debounce 120ms, gated by shouldSearch (≥1 CJK or ≥2 Latin).
  useEffect(() => {
    const k = q.trim();
    if (!shouldSearch(k)) { setRes({ q: k, hits: [] }); return; }
    const t = setTimeout(() => setRes({ q: k, hits: searchDocs(docs, k, 6, domainLabel) }), 120);
    return () => clearTimeout(t);
  }, [q, docs]);

  // Page config: keep canvas labels / breadcrumb below the overlay, RN card replaces the in-canvas tip.
  useEffect(() => { galaxy.current?.send({ type: "config", top: Math.round(headH), tip: false }); }, [headH, version]);

  useEffect(() => { setShowAbs(false); }, [sel?.id]);

  const related = useMemo(() => (sel ? relatedDocs(docs, sel.id, 6) : []), [docs, sel?.id]);
  useEffect(() => {
    if (!sel) { galaxy.current?.send({ type: "constellation", links: [] }); return; }
    galaxy.current?.send(constellationFor(docs, sel.id, 6));
  }, [sel?.id, docs]);

  const dismiss = () => { Keyboard.dismiss(); inputRef.current?.blur(); setOpen(false); };

  const pick = (h: SearchHit) => {
    dismiss();
    const p = pointForDoc(docs, h.id);
    if (p) galaxy.current?.send(flyMessage(p));
  };

  const query = q.trim();
  const showList = open && shouldSearch(query);
  const settled = res.q === query;
  const hits = res.hits.slice(0, 5);
  const abs = useMemo(() => (sel && showAbs ? abstractOf(docs, sel.id) : ""), [docs, sel, showAbs]);

  return (
    <View style={styles.root}>
      <Galaxy
        ref={galaxy}
        fill
        paused={!active}
        version={version}
        onSelect={(s) => { setSel(s); if (s) dismiss(); }}
        onFocusChange={setActiveC}
        onInteractionChange={(on) => { if (on && (open || inputFocused)) dismiss(); }}
      />

      <View style={styles.overlay} pointerEvents="box-none">
        <View pointerEvents="box-none" onLayout={(e) => setHeadH(e.nativeEvent.layout.height + 8)}>
          <View style={styles.searchRow}>
            <View style={[styles.capsule, inputFocused && { borderColor: GOLD }]}>
              <Ionicons name="search" size={17} color="rgba(255,255,255,0.72)" />
              <TextInput
                ref={inputRef}
                style={styles.input}
                value={q}
                onChangeText={(t) => { setQ(t); setOpen(true); }}
                onFocus={() => { setInputFocused(true); setOpen(true); }}
                onBlur={() => setInputFocused(false)}
                onSubmitEditing={() => { if (settled && hits[0]) pick(hits[0]); }}
                placeholder="搜索论文、基因、方法"
                placeholderTextColor="rgba(255,255,255,0.5)"
                selectionColor="#F3DC8C"
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="搜索星图中的论文"
              />
              {q ? (
                <Pressable onPress={() => { setQ(""); inputRef.current?.focus(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="清除搜索">
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.6)" />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={() => { dismiss(); setSel(null); galaxy.current?.send({ type: "reset" }); }}
              style={({ pressed }) => [styles.roundBtn, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel="重置视角，回到全景"
            >
              <Ionicons name="refresh" size={19} color="#FFFFFF" />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.legend} style={styles.legendScroll}>
            {legend.map((l) => {
              const on = activeC === l.c;
              return (
                <Pressable
                  key={l.domain}
                  onPress={() => { dismiss(); galaxy.current?.send({ type: "focus", c: l.c }); }}
                  style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.75 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={l.label + "，" + l.count + " 篇，" + (on ? "点击回到全景" : "点击聚焦")}
                >
                  <View style={[styles.dot, { backgroundColor: l.color }]} />
                  <Text style={styles.chipText} numberOfLines={1}>{l.label}</Text>
                  <Text style={styles.chipCount}>{pad(l.count)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {showList ? (
          <View style={styles.results}>
            {settled && hits.length === 0 ? (
              <View style={styles.row}><Text style={styles.noHit}>没有匹配</Text></View>
            ) : (
              hits.map((h, i) => (
                <Pressable
                  key={h.id}
                  onPress={() => pick(h)}
                  style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && { backgroundColor: "rgba(255,255,255,0.06)" }]}
                  accessibilityRole="button"
                  accessibilityLabel={h.title + "，" + paperMeta(domainLabel(h.domain), h.year)}
                >
                  <View style={[styles.dot, { backgroundColor: colorOf.get(h.domain) ?? "#9DB8D9" }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{h.title}</Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>{paperMeta(domainLabel(h.domain), h.year)}</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        ) : null}
      </View>

      {sel ? (
        <PaperCard
          key={sel.id}
          sel={sel}
          color={colorOf.get(sel.domain) ?? "#9DB8D9"}
          abstract={abs}
          showAbs={showAbs}
          onToggleAbs={() => setShowAbs((v) => !v)}
          onAsk={() => onAskPaper(sel.title)}
          related={related}
          colorOf={colorOf}
          onPickRelated={(rid) => { const p = pointForDoc(docs, rid); if (p) galaxy.current?.send(flyMessage(p)); }}
          onClose={() => { setSel(null); galaxy.current?.send({ type: "deselect" }); }}
        />
      ) : null}
    </View>
  );
}

function PaperCard({ sel, color, abstract, showAbs, related, colorOf, onToggleAbs, onAsk, onClose, onPickRelated }: {
  sel: GalaxySelection; color: string; abstract: string; showAbs: boolean; related: RelatedPaper[]; colorOf: Map<string, string>;
  onToggleAbs: () => void; onAsk: () => void; onClose: () => void; onPickRelated: (id: string) => void;
}) {
  const v = useRef(new Animated.Value(0)).current;
  const abs = useRef(new Animated.Value(showAbs ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.bezier(0.22, 0.7, 0.18, 1), useNativeDriver: NATIVE_DRIVER }).start();
  }, [v]);
  useEffect(() => {
    Animated.timing(abs, { toValue: showAbs ? 1 : 0, duration: showAbs ? 320 : 240, easing: Easing.bezier(0.22, 0.7, 0.18, 1), useNativeDriver: false }).start();
  }, [showAbs, abs]);
  const meta = paperMeta(domainLabel(sel.domain), sel.year);
  return (
    <Animated.View style={[styles.card, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      <View style={[styles.cardBar, { backgroundColor: color }]} />
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>{sel.title}</Text>
          {meta ? <Text style={styles.cardMeta} numberOfLines={1}>{meta}</Text> : null}
        </View>
        <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="关闭">
          <Ionicons name="close" size={18} color={colors.ink3} />
        </Pressable>
      </View>
      <Animated.View pointerEvents={showAbs ? "auto" : "none"} style={{ maxHeight: abs.interpolate({ inputRange: [0, 1], outputRange: [0, 152] }), opacity: abs, marginTop: abs.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }), overflow: "hidden" }}>
        <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={styles.absBox}>
          <Text style={styles.absText}>{abstract || "这篇论文没有收录摘要。"}</Text>
        </ScrollView>
      </Animated.View>
      {related.length ? (
        <View style={styles.relWrap}>
          <Text style={styles.relHead}>相关文献 · {related.length}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.relRow}>
            {related.map((r) => (
              <Pressable key={r.id} onPress={() => onPickRelated(r.id)} style={({ pressed }) => [styles.relCard, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={"相关文献：" + r.title}>
                <View style={[styles.relDot, { backgroundColor: colorOf.get(r.domain) ?? "#8FB8E8" }]} />
                <Text style={styles.relTitle} numberOfLines={2}>{r.title}</Text>
                {r.year ? <Text style={styles.relMeta}>{r.year}</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Pressable onPress={onAsk} style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={"就此提问：" + sel.title}>
          <Ionicons name="chatbubble-ellipses-outline" size={16} color="#FFFFFF" />
          <Text style={styles.btnPrimaryText}>就此提问</Text>
        </Pressable>
        <Pressable onPress={onToggleAbs} style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityState={{ expanded: showAbs }} accessibilityLabel={showAbs ? "收起摘要" : "查看摘要"}>
          <Text style={styles.btnGhostText}>{showAbs ? "收起摘要" : "查看摘要"}</Text>
          <Animated.View style={{ transform: [{ rotate: abs.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) }] }}>
            <Ionicons name="chevron-down" size={14} color="#4B5260" />
          </Animated.View>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const webNoOutline = Platform.OS === "web" ? ({ outlineWidth: 0 } as object) : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050E19" },
  overlay: { position: "absolute", top: 8, left: 12, right: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  capsule: {
    flex: 1, height: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 14, paddingRight: 12,
    backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)",
  },
  input: { flex: 1, height: 42, fontSize: 15, color: "#FFFFFF", paddingVertical: 0, ...webNoOutline },
  roundBtn: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)",
  },
  legendScroll: { marginTop: 8, marginHorizontal: -12 },
  legend: { paddingHorizontal: 12, gap: 6 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 15,
    backgroundColor: "rgba(8,18,33,0.62)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)",
  },
  chipOn: { borderColor: GOLD, backgroundColor: "rgba(243,220,140,0.14)" },
  chipText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi, color: "#E6ECF4", maxWidth: 120 },
  chipCount: { fontSize: 11, color: "rgba(217,190,106,0.85)" },
  dot: { width: 8, height: 8, borderRadius: 4 },

  results: {
    position: "absolute", top: 52, left: 0, right: 0, borderRadius: 14, overflow: "hidden",
    backgroundColor: "rgba(8,18,33,0.94)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)",
  },
  row: { height: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.10)" },
  rowTitle: { fontSize: 14, lineHeight: 18, fontWeight: "600", fontFamily: fonts.semi, color: "#F2F5FA" },
  rowMeta: { fontSize: 11, lineHeight: 14, color: "rgba(201,214,230,0.7)" },
  noHit: { fontSize: 13, color: "rgba(201,214,230,0.75)" },

  card: {
    position: "absolute", left: 12, right: 12, bottom: 12, borderRadius: 20, backgroundColor: colors.paper,
    paddingLeft: 18, paddingRight: 12, paddingTop: 14, paddingBottom: 12, overflow: "hidden", ...shadow(3),
  },
  cardBar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  cardTitle: { fontSize: 15, lineHeight: 21, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  cardMeta: { fontSize: 12, lineHeight: 17, color: "#6B7280", marginTop: 3 },
  closeBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.fill },
  absBox: { maxHeight: 8 * 19, paddingRight: 4 },
  absText: { fontSize: 13, lineHeight: 19, color: colors.ink2 },
  relWrap: { marginTop: 12 },
  relHead: { fontSize: 12, fontWeight: "700", fontFamily: fonts.bold, color: "#6B7280", marginBottom: 6 },
  relRow: { gap: 8, paddingRight: 4 },
  relCard: { width: 156, minHeight: 62, borderRadius: 12, backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 8 },
  relDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 4 },
  relTitle: { fontSize: 12.5, lineHeight: 16.5, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink },
  relMeta: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, height: 40, borderRadius: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  btnPrimary: { backgroundColor: colors.moss },
  btnPrimaryText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.bold, color: "#FFFFFF" },
  btnGhost: { backgroundColor: colors.fill },
  btnGhostText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink2 },
});
