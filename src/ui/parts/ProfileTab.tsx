// "我的" tab — just the three things that matter: model, history, library. Plus a one-line footnote.
import {
  Ionicons } from "@expo/vector-icons";
import { useCallback,
  useEffect,
  useState } from "react";
import { ActivityIndicator,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { Text, useLang, setLang } from "../i18n";
import { Directory, File, Paths } from "expo-file-system";
import { PressableScale, type IconName } from "../components.tsx";
import { colors, space, fonts } from "../theme.ts";
import { BUILD_ID, BUILD_SHA } from "../../buildInfo.ts";
import { downloadE5Model, e5ModelInstalled, E5_MODEL_MB } from "../../logic/e5";
import { downloadMtModel, mtModelInstalled, MT_MB } from "../../logic/mt";
import { formatSize, isNewer, mirrorUrls, parseUpdateInfo, UPDATE_APK_NAME, UPDATE_APK_URL, UPDATE_VERSION_URL, type UpdateInfo } from "../../logic/update.ts";

interface Props {
  memoryCount: number;
  corpusCount: number;
  domains: number;
  modelLabel: string;
  modelSub: string;
  threadCount: number;
  onOpenModel: () => void;
  onOpenHistory: () => void;
  onOpenLibrary: () => void;
}

function Row({ icon, tint, bg, title, sub, onPress, last }: { icon: IconName; tint: string; bg: string; title: string; sub?: string; onPress: () => void; last?: boolean }) {
  return (
    <PressableScale onPress={onPress} style={[styles.row, !last && styles.rowDivider]} accessibilityRole="button" accessibilityLabel={title}>
      <View style={[styles.rowIcon, { backgroundColor: bg }]}><Ionicons name={icon} size={18} color={tint} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {sub ? <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={17} color="#C4C8D0" />
    </PressableScale>
  );
}

function MtRow() {
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setInstalled(mtModelInstalled()); }, []);
  const onPress = useCallback(async () => {
    if (busy || installed) return;
    setBusy(true); setMsg(null);
    try { await downloadMtModel(); setInstalled(mtModelInstalled()); }
    catch (e) { setMsg("下载失败：" + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  }, [busy, installed]);
  if (Platform.OS !== "android") return null;
  const sub = busy ? "下载中…（约 " + Math.round(MT_MB) + " MB）" : installed ? "已就绪 · 中文问题会自动翻译成英文再检索" : (msg ?? "未安装 · 点此下载（约 " + Math.round(MT_MB) + " MB，中→英查询翻译）");
  return (
    <View style={styles.updateWrap}>
      <PressableScale onPress={() => { void onPress(); }} disabled={busy || installed} style={styles.row} accessibilityRole="button" accessibilityLabel="中英翻译模型">
        <View style={[styles.rowIcon, { backgroundColor: colors.indigo }]}><Ionicons name={installed ? "checkmark" : "language-outline"} size={18} color={colors.white} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>中英翻译模型</Text>
          <Text style={styles.rowSub}>{sub}</Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={colors.moss} /> : installed ? null : <Ionicons name="chevron-forward" size={17} color="#C4C8D0" />}
      </PressableScale>
    </View>
  );
}
function E5Row() {
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setInstalled(e5ModelInstalled()); }, []);
  const onPress = useCallback(async () => {
    if (busy || installed) return;
    setBusy(true); setMsg(null);
    try { await downloadE5Model(); setInstalled(e5ModelInstalled()); }
    catch (e) { setMsg("下载失败：" + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  }, [busy, installed]);
  if (Platform.OS !== "android") return null;
  const sub = busy ? "下载中…（约 113 MB）" : installed ? "已就绪 · 中文语义检索已启用" : (msg ?? "未安装 · 点此下载（约 " + Math.round(E5_MODEL_MB) + " MB，中文语义检索）");
  return (
    <View style={styles.updateWrap}>
      <PressableScale onPress={() => { void onPress(); }} disabled={busy || installed} style={styles.row} accessibilityRole="button" accessibilityLabel="语义检索模型">
        <View style={[styles.rowIcon, { backgroundColor: colors.moss }]}><Ionicons name={installed ? "checkmark" : "search-outline"} size={18} color={colors.white} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>语义检索模型</Text>
          <Text style={styles.rowSub}>{sub}</Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={colors.moss} /> : installed ? null : <Ionicons name="chevron-forward" size={17} color="#C4C8D0" />}
      </PressableScale>
    </View>
  );
}
function UpdateRow() {
  const [state, setState] = useState<"idle" | "checking" | "latest" | "available" | "downloading" | "ready" | "error">("idle");
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [apkUri, setApkUri] = useState<string | null>(null);
  const busy = state === "checking" || state === "downloading";

  const check = useCallback(async () => {
    setState("checking"); setMsg(null);
    try {
      const res = await fetch(UPDATE_VERSION_URL + "?t=" + Date.now());
      if (!res.ok) throw new Error("HTTP " + res.status);
      const parsed = parseUpdateInfo(await res.json());
      if (!parsed) throw new Error("version.json 无效");
      setInfo(parsed);
      setState(isNewer(parsed, BUILD_ID) ? "available" : "latest");
    } catch (e) { setState("error"); setMsg("检查失败：" + (e instanceof Error ? e.message : String(e))); }
  }, []);

  const download = useCallback(async () => {
    setState("downloading"); setMsg(null);
    try {
      const dir = new Directory(Paths.cache, "updates");
      if (!dir.exists) dir.create({ intermediates: true });
      const dest = new File(dir, UPDATE_APK_NAME);
      let f: File | null = null; let lastErr: unknown = null;
      for (const u of [UPDATE_APK_URL, ...mirrorUrls(UPDATE_APK_URL)]) {
        try { f = await File.downloadFileAsync(u, dest, { idempotent: true }); break; } catch (e) { lastErr = e; }
      }
      if (!f) throw lastErr ?? new Error("下载失败");
      setApkUri(f.uri); setState("ready");
    } catch (e) { setState("error"); setMsg("下载失败：" + (e instanceof Error ? e.message : String(e))); }
  }, []);

  const install = useCallback(async () => {
    if (!apkUri) return;
    try {
      const legacy: any = await import("expo-file-system/legacy");
      const launcher: any = await import("expo-intent-launcher");
      const contentUri = await legacy.getContentUriAsync(apkUri);
      await launcher.startActivityAsync("android.intent.action.VIEW", { data: contentUri, type: "application/vnd.android.package-archive", flags: 1 });
    } catch (e) { setState("error"); setMsg("无法打开安装器：" + (e instanceof Error ? e.message : String(e)) + "（请在系统设置里允许本应用「安装未知应用」后重试）"); }
  }, [apkUri]);

  if (Platform.OS !== "android") return null;

  const sub = state === "checking" ? "正在检查…"
    : state === "available" && info ? (info.sha ? "新版本 " + info.sha : "发现新版本") + (info.size ? " · " + formatSize(info.size) : "") + " · 点此下载"
    : state === "downloading" ? "下载中…（约 213 MB，请保持网络）"
    : state === "ready" ? "已下载 · 点此安装"
    : state === "latest" ? "已是最新（build " + BUILD_ID + "）"
    : state === "error" ? (msg || "出错了，点此重试")
    : "点此检查更新" + (BUILD_ID ? "（当前 " + BUILD_SHA + "）" : "（开发版）");
  const onPress = state === "available" ? download : state === "ready" ? install : busy ? null : check;
  const icon: IconName = state === "ready" ? "download" : "cloud-download-outline";
  return (
    <View style={styles.updateWrap}>
      <PressableScale onPress={() => { if (onPress) void onPress(); }} disabled={!onPress} style={styles.row} accessibilityRole="button" accessibilityLabel="检查更新">
        <View style={[styles.rowIcon, { backgroundColor: "#7C5CFA" }]}><Ionicons name={icon} size={18} color={colors.white} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>检查更新</Text>
          <Text style={styles.rowSub}>{sub}</Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={colors.moss} /> : <Ionicons name="chevron-forward" size={17} color="#C4C8D0" />}
      </PressableScale>
      {state === "ready" ? <Text style={styles.updateHint}>安装时如提示，请允许本应用「安装未知应用」</Text> : null}
    </View>
  );
}
export default function ProfileTab({ memoryCount, corpusCount, domains, modelLabel, modelSub, threadCount, onOpenModel, onOpenHistory, onOpenLibrary }: Props) {
  const lang = useLang();
  return (
    <View>
      <View style={styles.groupCard}>
        <Row icon="hardware-chip" tint={colors.white} bg={colors.moss} title="端侧模型" sub={modelLabel + " · " + modelSub} onPress={onOpenModel} />
        <Row icon="time" tint={colors.white} bg={colors.success} title="历史对话" sub={threadCount + " 个对话"} onPress={onOpenHistory} />
        <Row icon="library" tint={colors.white} bg={colors.gold} title="文库" sub={corpusCount.toLocaleString("en-US") + " 篇论文 · " + domains + " 个领域 · " + memoryCount + " 条笔记"} onPress={onOpenLibrary} />
        <Row icon="language-outline" tint={colors.white} bg={colors.indigo} title={lang === "en" ? "Language" : "语言"} sub={lang === "en" ? "English · tap for 中文" : "中文 · tap for English"} onPress={() => setLang(lang === "en" ? "zh" : "en")} last />
      </View>
      <UpdateRow />
      <E5Row />
      <MtRow />
      <Text style={styles.foot}>语料：bioTriage 摘要 + Aella 生物医学子集（LAION / Inference.net，MIT）· 仅供研究辅助，不构成医疗建议</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  groupCard: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden", marginTop: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink },
  rowSub: { fontSize: 13, lineHeight: 18, color: colors.ink3, marginTop: 1 },
  updateWrap: { marginTop: space.md, backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  updateHint: { fontSize: 12, color: colors.ink3, paddingHorizontal: 14, paddingBottom: 10 },
  foot: { fontSize: 12, lineHeight: 18, color: colors.ink3, marginTop: space.xxl, paddingHorizontal: 4 },
});
