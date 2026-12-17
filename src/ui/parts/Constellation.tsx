// Star-map view of the corpus domain breakdown: one star per paper, Vogel-spiral clusters on a navy night sky.
import { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { layoutConstellation, starRect, constellationRows, LABEL_H, type Box, type Star } from "../constellation.ts";
import { domainLabel } from "../format.ts";
import { radius, space, type } from "../theme.ts";

interface Props {
  domains: { domain: string; count: number }[];
  total?: number;
}

const StarsLayer = memo(function StarsLayer({ stars, cell }: { stars: Star[]; cell: Box }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
      {stars.map((s, i) => {
        const r = starRect(s, cell);
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: r.left, top: r.top, width: r.size, height: r.size, borderRadius: r.size / 2,
              backgroundColor: "#e8eef7", opacity: s.o,
            }}
          />
        );
      })}
    </View>
  );
});

export default function Constellation({ domains, total }: Props) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const layout = useMemo(() => (width > 0 ? layoutConstellation(domains, width) : null), [domains, width]);
  const placeholderH = useMemo(() => {
    const rows = constellationRows(360, domains.length);
    const cellH = Math.min(140, Math.max(88, (360 / 3) * 0.95));
    return Math.max(120, rows.length * cellH + 6);
  }, [domains]);
  const totalN = total ?? domains.reduce((s, d) => s + d.count, 0);
  const sel = selected && layout ? layout.clusters.find((c) => c.domain === selected) ?? null : null;
  const selIdx = sel && layout ? layout.clusters.indexOf(sel) : -1;
  const pct = (n: number) => (totalN > 0 ? ((n / totalN) * 100).toFixed(1) : "0");

  return (
    <View>
      <View style={styles.wrap} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (width === 0 ? w > 0 : Math.abs(w - width) >= 2) setWidth(w); }}>
        {layout && layout.clusters.length > 0 ? (
          <LinearGradient colors={["#050e19", "#0b2040", "#112f50", "#1a4971"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.canvas, { height: layout.height }]}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
              {layout.dust.map((d, i) => (
                <View key={i} style={{ position: "absolute", left: d.x, top: d.y, width: d.s, height: d.s, borderRadius: d.s, backgroundColor: "#e8eef7", opacity: d.o }} />
              ))}
            </View>
            <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
              {layout.links.map((l, i) => (
                <View key={i} style={{ position: "absolute", left: l.x - l.len / 2, top: l.y - 0.5, width: l.len, height: 1, backgroundColor: "rgba(201,214,230,0.18)", transform: [{ rotate: l.deg + "deg" }] }} />
              ))}
            </View>
            {layout.clusters.map((c, ci) => {
              const active = selected === c.domain;
              const dim = sel !== null && !active;
              const offX = c.cx - c.cell.x;
              const offY = c.cy - c.cell.y;
              const rank = ci + 1;
              const outerD = Math.max(16, c.r * 0.8);
              const innerD = Math.max(8, c.r * 0.4);
              return (
                <Pressable
                  key={c.domain}
                  onPress={() => setSelected(active ? null : c.domain)}
                  style={[styles.cell, { left: c.cell.x, top: c.cell.y, width: c.cell.w, height: c.cell.h, opacity: dim ? 0.45 : 1 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={domainLabel(c.domain) + "，" + c.count + " 篇，占 " + pct(c.count) + "%，第 " + rank + " 名"}
                >
                  <View pointerEvents="none" style={[styles.halo, { left: offX - outerD / 2, top: offY - outerD / 2, width: outerD, height: outerD, borderRadius: outerD / 2, opacity: active ? 0.2 : 0.12 }]} />
                  <View pointerEvents="none" style={[styles.halo, { left: offX - innerD / 2, top: offY - innerD / 2, width: innerD, height: innerD, borderRadius: innerD / 2, opacity: active ? 0.45 : 0.28 }]} />
                  {active ? <View pointerEvents="none" style={[styles.ring, { left: offX - c.r - 4, top: offY - c.r - 4, width: (c.r + 4) * 2, height: (c.r + 4) * 2, borderRadius: c.r + 4 }]} /> : null}
                  <View pointerEvents="none" style={{ position: "absolute", left: offX - (active ? 3 : 2.5), top: offY - (active ? 3 : 2.5), width: active ? 6 : 5, height: active ? 6 : 5, borderRadius: active ? 3 : 2.5, backgroundColor: active ? "#f3dc8c" : "#e9d79a" }} />
                  <StarsLayer stars={c.stars} cell={c.cell} />
                  <Text style={[styles.name, { top: c.cell.h - LABEL_H, width: c.cell.w }]} numberOfLines={1}>{domainLabel(c.domain)}</Text>
                  <Text style={[styles.count, { top: c.cell.h - LABEL_H + 15, width: c.cell.w }]}>{c.count}</Text>
                </Pressable>
              );
            })}
          </LinearGradient>
        ) : (
          <View style={[styles.placeholder, { height: placeholderH }]}>{layout ? <Text style={styles.empty}>暂无语料</Text> : null}</View>
        )}
      </View>
      <View style={styles.footerRow}>
        <Text style={[styles.detail, { flex: 1 }]} accessibilityLiveRegion="polite">
        {sel ? domainLabel(sel.domain) + " · " + sel.count + " 篇 · 占 " + pct(sel.count) + "% · 第 " + (selIdx + 1) + " / " + (layout?.clusters.length ?? 0) : "点一个星团看详情 · 每颗星代表一篇论文"}
        </Text>
        <Text style={styles.legend}>1 颗星 = 1 篇</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#0b2037" },
  canvas: { width: "100%" },
  placeholder: { alignItems: "center", justifyContent: "center" },
  empty: { color: "rgba(201,214,230,0.7)", fontSize: 13 },
  cell: { position: "absolute" },
  halo: { position: "absolute", backgroundColor: "#b08d2f" },
  ring: { position: "absolute", borderWidth: 1, borderColor: "rgba(243,220,140,0.55)" },
  name: { position: "absolute", left: 0, fontSize: 11, lineHeight: 14, fontWeight: "600", color: "#c9d6e6", textAlign: "center" },
  count: { position: "absolute", left: 0, fontSize: 13, lineHeight: 16, fontWeight: "700", color: "#d9b75a", textAlign: "center", fontFamily: type.serif.fontFamily },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: space.sm },
  legend: { fontSize: 11, color: "#6A727C" },
  detail: { fontSize: 12.5, lineHeight: 18, color: "#4A5058" },
});
