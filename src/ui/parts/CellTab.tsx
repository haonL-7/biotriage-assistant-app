// 细胞 tab — SE-100M (Arc STATE) local cell-state embedding on device: model download / pick, run demo cells with ONNX Runtime.
import {
  Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Directory,
  File,
  Paths } from "expo-file-system";
import { useCallback,
  useEffect,
  useMemo,
  useRef,
  useState } from "react";
import { Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notice, PressableScale } from "../components.tsx";
import { colors, fonts, space, type } from "../theme.ts";
import { cosSimilarity, formatMB, pca2d, SE_EMBED_DIM, SE_MODEL_FILE, SE_MODEL_MB, SE_MODEL_URL, type SeDemo } from "../../logic/cellState.ts";
import { createSeSession, type SeSession } from "../../logic/ort";
import { mirrorUrls } from "../../logic/update.ts";

declare const require: (id: string) => unknown;
const DEMO = require("../../../assets/se/demo.json") as SeDemo;

interface RunCell { id: string; ms: number; cos: number; x: number; y: number }
interface RunResult { cells: RunCell[]; totalMs: number; backend: string }
const DOT_COLORS = ["#2F5BEA", "#D9A21B", "#16A34A", "#7C5CFA", "#DC2626", "#0891B2"];
const PLOT_H = 190;
function errMsg(e: unknown): string { return e instanceof Error ? e.message : String(e); }

export default function CellTab() {
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const [model, setModel] = useState<{ uri: string; size: number } | null>(null);
  const [busy, setBusy] = useState<"download" | "pick" | "run" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<RunResult | null>(null);
  const [plotW, setPlotW] = useState(0);
  const sessionRef = useRef<SeSession | null>(null);
  const demo = useMemo(() => DEMO, []);

  const modelFile = useCallback(() => new File(new Directory(Paths.document, "models"), SE_MODEL_FILE), []);
  const refresh = useCallback(() => {
    try { const f = modelFile(); setModel(f.exists ? { uri: f.uri, size: Number(f.size ?? 0) } : null); }
    catch { setModel(null); }
  }, [modelFile]);

  useEffect(() => {
    refresh();
    return () => { const s = sessionRef.current; sessionRef.current = null; if (s) void s.release(); };
  }, [refresh]);

  useEffect(() => { if (busy !== "run") return; setError(null); }, [busy]);

  const download = useCallback(async () => {
    if (isWeb || busy) return;
    setBusy("download"); setError(null);
    try {
      const dir = new Directory(Paths.document, "models");
      if (!dir.exists) dir.create({ intermediates: true });
      let f: File | null = null; let lastErr: unknown = null;
      for (const u of [SE_MODEL_URL, ...mirrorUrls(SE_MODEL_URL)]) {
        try { f = await File.downloadFileAsync(u, modelFile(), { idempotent: true }); break; } catch (e) { lastErr = e; }
      }
      if (!f) throw lastErr ?? new Error("下载失败");
      if (!f.exists || Number(f.size ?? 0) < 400 * 1024 * 1024) throw new Error("下载的文件不完整，请重试");
      const old = sessionRef.current; sessionRef.current = null; if (old) void old.release();
      setRun(null); refresh();
    } catch (e) {
      setError("下载失败：" + errMsg(e) + "。也可以把 " + SE_MODEL_FILE + " 传到手机，再用「选择 .onnx 文件」导入。");
    } finally { setBusy(null); }
  }, [busy, isWeb, modelFile, refresh]);

  const pick = useCallback(async () => {
    if (busy) return;
    setBusy("pick"); setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
      if (res.canceled) return;
      const asset = res.assets[0];
      if (!/\.onnx$/i.test(asset.name ?? "")) throw new Error("请选择 .onnx 模型文件");
      const dir = new Directory(Paths.document, "models");
      if (!dir.exists) dir.create({ intermediates: true });
      const dst = modelFile(); if (dst.exists) dst.delete();
      await new File(asset.uri).copy(dst);
      const old = sessionRef.current; sessionRef.current = null; if (old) void old.release();
      setRun(null); refresh();
    } catch (e) { setError("导入失败：" + errMsg(e)); } finally { setBusy(null); }
  }, [busy, modelFile, refresh]);

  const runDemo = useCallback(async () => {
    if (busy || !model || isWeb) return;
    setBusy("run"); setError(null);
    try {
      let s = sessionRef.current;
      if (!s) { s = await createSeSession(model.uri); sessionRef.current = s; }
      const t0 = Date.now();
      const rows: { id: string; ms: number; cos: number; emb: Float32Array }[] = [];
      for (const c of demo.cells) {
        const t = Date.now();
        const out = await s.run(c.geneIds, c.counts);
        const ms = Date.now() - t;
        rows.push({ id: c.id, ms, cos: c.expected ? cosSimilarity(out, c.expected, SE_EMBED_DIM) : NaN, emb: out.slice(0, SE_EMBED_DIM) });
      }
      const pts = pca2d(rows.map((r) => r.emb));
      setRun({
        cells: rows.map((r, i) => ({ id: r.id, ms: r.ms, cos: r.cos, x: pts[i].x, y: pts[i].y })),
        totalMs: Date.now() - t0,
        backend: s.backend,
      });
    } catch (e) {
      setError("运行失败：" + errMsg(e));
      sessionRef.current = null;
    } finally { setBusy(null); }
  }, [busy, demo, isWeb, model]);

  const minCos = run ? Math.min(...run.cells.map((c) => c.cos)) : NaN;

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.head, { paddingTop: insets.top + 10 }]}>
        <Text style={type.display}>细胞</Text>
        <Text style={styles.sub}>STATE · SE-100M · 本地细胞状态嵌入</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {isWeb ? <Notice tone="info" text="细胞状态嵌入运行在手机端（ONNX Runtime）；Web 预览只展示界面。" style={{ marginBottom: space.md }} /> : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>SE-100M 模型</Text>
          <Text style={styles.cardBody}>选择性 int8 · {SE_MODEL_MB} MB · 输出 1024 维细胞状态 + 10 维数据集头</Text>
          <View style={styles.stateRow}>
            <View style={[styles.dot, model ? styles.dotOk : styles.dotOff]} />
            <Text style={styles.stateText}>{model ? "已就绪 · " + formatMB(model.size) : "未安装"}</Text>
          </View>
          <View style={styles.btnRow}>
            <PressableScale style={[styles.btn, styles.btnPrimary, (busy !== null || isWeb) && styles.dim]} disabled={busy !== null || isWeb} onPress={() => void download()} accessibilityRole="button" accessibilityLabel="下载 SE-100M 模型">
              <Text style={styles.btnTextOn}>{busy === "download" ? "下载中…" : model ? "重新下载" : "下载模型（" + SE_MODEL_MB + " MB）"}</Text>
            </PressableScale>
            <PressableScale style={[styles.btn, (busy !== null || isWeb) && styles.dim]} disabled={busy !== null || isWeb} onPress={() => void pick()} accessibilityRole="button" accessibilityLabel="选择 .onnx 模型文件">
              <Text style={styles.btnText}>选择 .onnx 文件</Text>
            </PressableScale>
          </View>
          <Text style={styles.hint}>下载慢时，可把 {SE_MODEL_FILE} 传到手机后用「选择 .onnx 文件」导入。模型采用 Arc Institute 非商用许可，仅供研究使用。</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>运行示例</Text>
          <Text style={styles.cardBody}>4 个 Tahoe-100M 真实细胞 → 本地推理 → 1024 维细胞状态向量；点投影用 PCA</Text>
          <PressableScale style={[styles.btn, styles.btnPrimary, styles.runBtn, (busy !== null || !model || isWeb) && styles.dim]} disabled={busy !== null || !model || isWeb} onPress={() => void runDemo()} accessibilityRole="button" accessibilityLabel="运行示例细胞">
            <Ionicons name="play" size={15} color={colors.white} />
            <Text style={styles.btnTextOn}>{busy === "run" ? "推理中…" : "运行（4 个细胞）"}</Text>
          </PressableScale>

          {run ? (
            <View style={{ marginTop: space.lg }}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryText}>4 个细胞 · 共 {(run.totalMs / 1000).toFixed(1)} s · 自检 cos ≥ {minCos.toFixed(4)}</Text>
                <View style={styles.badge}><Text style={styles.badgeText}>{run.backend}</Text></View>
              </View>
              <View style={styles.plot} onLayout={(e) => setPlotW(e.nativeEvent.layout.width)}>
                {plotW > 0 ? run.cells.map((c, i) => (
                  <View key={c.id} pointerEvents="none" style={[styles.plotDot, { left: ((c.x + 1) / 2) * (plotW - 26) + 6, top: ((c.y + 1) / 2) * (PLOT_H - 26) + 6 }, { backgroundColor: DOT_COLORS[i % DOT_COLORS.length] }]} />
                )) : null}
              </View>
              {run.cells.map((c, i) => (
                <View key={c.id} style={[styles.row, i > 0 && styles.rowDivider]}>
                  <View style={[styles.legendDot, { backgroundColor: DOT_COLORS[i % DOT_COLORS.length] }]} />
                  <Text style={styles.rowId} numberOfLines={1}>{c.id}</Text>
                  <Text style={styles.rowMs}>{(c.ms / 1000).toFixed(2)} s</Text>
                  <Text style={styles.rowCos}>cos {c.cos.toFixed(4)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {error ? <Notice tone="error" text={error} style={{ marginTop: space.md }} /> : null}
        <Text style={styles.foot}>SE-100M © Arc Institute（State 模型非商用许可）· 仅供研究，不构成医疗建议</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: space.xl, paddingBottom: space.sm, backgroundColor: colors.bg },
  sub: { fontSize: 13, lineHeight: 18, color: colors.ink3, marginTop: 2 },
  body: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xxxl },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: space.lg },
  cardTitle: { fontSize: 17, lineHeight: 22, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  cardBody: { fontSize: 13.5, lineHeight: 20, color: colors.ink2, marginTop: 4 },
  stateRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: colors.success },
  dotOff: { backgroundColor: colors.ink3 },
  stateText: { fontSize: 13, color: colors.ink2 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: space.md, flexWrap: "wrap" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 999, borderWidth: 1, borderColor: colors.moss, minHeight: 42 },
  btnPrimary: { backgroundColor: colors.moss },
  btnTextOn: { fontSize: 14, fontWeight: "600", fontFamily: fonts.semi, color: colors.white },
  btnText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.semi, color: colors.moss },
  dim: { opacity: 0.45 },
  runBtn: { marginTop: space.md, alignSelf: "flex-start" },
  hint: { fontSize: 12, lineHeight: 18, color: colors.ink3, marginTop: 10 },
  summaryRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  summaryText: { fontSize: 13, color: colors.ink2, flex: 1 },
  badge: { backgroundColor: colors.fill, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 10.5, color: colors.ink3 },
  plot: { height: PLOT_H, borderRadius: 14, backgroundColor: colors.sunken, marginBottom: 6, overflow: "hidden" },
  plotDot: { position: "absolute", width: 14, height: 14, borderRadius: 7 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  rowId: { flex: 1, fontSize: 12.5, color: colors.ink2 },
  rowMs: { fontSize: 12.5, color: colors.ink3, width: 56, textAlign: "right" },
  rowCos: { fontSize: 12.5, color: colors.ink2, width: 82, textAlign: "right" },
  foot: { fontSize: 12, lineHeight: 18, color: colors.ink3, marginTop: space.xl, paddingHorizontal: 4 },
});
