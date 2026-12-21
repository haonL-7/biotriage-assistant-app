// "端侧模型" sheet: pick a .gguf, enable / disable generation, unload; web shows an unavailable state.
import {
  Ionicons } from "@expo/vector-icons";
import { ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { Notice, PressableScale, Sheet, Toggle, type IconName } from "../components.tsx";
import type { LocalLlm } from "../hooks.ts";
import { MODEL_PRESETS, formatBytes } from "../../logic/models.ts";
import { colors, radius, space, type, fonts } from "../theme.ts";

interface Props {
  visible: boolean;
  onClose: () => void;
  llm: LocalLlm;
  generating: boolean;
}

const STEPS: { icon: IconName; text: string }[] = [
  { icon: "search", text: "先在本机检索最相关的片段" },
  { icon: "sparkles", text: "端侧模型只依据这些片段作答，并标注 [1][2]" },
  { icon: "return-down-back", text: "失败或无输出时，自动回退抽取式回答" },
];

export default function ModelSheet({ visible, onClose, llm, generating }: Props) {
  const { supported, settings, status, error, busy } = llm;
  const locked = busy || generating;
  const name = settings.modelName || settings.modelPath || "";

  const state: { tint: string; bg: string; icon: IconName; title: string; sub: string } =
    status === "ready"
      ? { tint: colors.success, bg: colors.successSoft, icon: "hardware-chip", title: settings.llmEnabled ? "已就绪 · 生成已开启" : "已加载 · 生成未开启", sub: name }
      : status === "copying"
        ? { tint: colors.amber, bg: colors.amberSoft, icon: "copy-outline", title: "正在复制模型到应用目录…", sub: "大文件可能需要几十秒" }
        : status === "loading"
          ? { tint: colors.amber, bg: colors.amberSoft, icon: "hourglass-outline", title: "模型加载中…", sub: name }
          : status === "error"
            ? { tint: colors.danger, bg: colors.dangerSoft, icon: "warning-outline", title: "模型加载失败", sub: name || "请重新选择 .gguf 文件" }
            : settings.modelPath
              ? { tint: colors.ink3, bg: colors.sunken, icon: "hardware-chip-outline", title: "未加载", sub: "上次选择：" + (settings.modelName || "模型") }
              : { tint: colors.ink3, bg: colors.sunken, icon: "hardware-chip-outline", title: "还没有模型", sub: "需要一个 .gguf 文件，如 Qwen3-0.6B Q4_K_M" };

  return (
    <Sheet visible={visible} onClose={onClose} title="端侧模型" subtitle="实验功能 · 模型只在设备本地运行" icon="sparkles-outline">
      {!supported ? (
        <View style={styles.unsupported}>
          <View style={[styles.stateIcon, { backgroundColor: colors.sunken }]}>
            <Ionicons name="phone-portrait-outline" size={22} color={colors.ink2} />
          </View>
          <Text style={[type.heading, { textAlign: "center" }]}>Web 版暂不支持端侧模型</Text>
          <Text style={[type.small, { textAlign: "center" }]}>端侧 LLM 生成仅在 iOS / Android 独立 App 中可用。{"\n"}这里仍可使用抽取式回答，引用与原文一样可查。</Text>
        </View>
      ) : (
        <>
          <View style={styles.stateCard} accessible accessibilityLiveRegion="polite" accessibilityLabel={state.title + "。" + state.sub}>
            <View style={[styles.stateIcon, { backgroundColor: state.bg }]}>
              {busy ? <ActivityIndicator color={state.tint} /> : <Ionicons name={state.icon} size={22} color={state.tint} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stateTitle, { color: status === "idle" ? colors.ink : state.tint }]}>{state.title}</Text>
              {state.sub ? <Text style={[type.mono, { marginTop: 3 }]} numberOfLines={2}>{state.sub}</Text> : null}
            </View>
          </View>

          <View style={styles.group}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>用端侧模型生成回答</Text>
                <Text style={type.caption}>{settings.modelPath ? "关闭时使用抽取式回答" : "请先选择模型"}</Text>
              </View>
              <Toggle value={settings.llmEnabled} onChange={llm.toggle} disabled={locked || !settings.modelPath} label="端侧生成" />
            </View>
            <PressableScale
              onPress={llm.pickModel}
              disabled={locked}
              scaleTo={0.99}
              style={[styles.row, styles.divider, locked && { opacity: 0.4 }]}
              pressedStyle={{ backgroundColor: colors.bg }}
              accessibilityRole="button"
              accessibilityLabel={settings.modelPath ? "更换 GGUF 模型" : "选择 GGUF 模型"}
            >
              <Ionicons name="folder-open-outline" size={18} color={colors.ink} />
              <Text style={[styles.rowTitle, { flex: 1 }]}>{settings.modelPath ? "更换模型…" : "选择 .gguf 模型…"}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
            </PressableScale>
            {status === "ready" ? (
              <Pressable
                onPress={llm.unload}
                disabled={generating}
                style={({ pressed }) => [styles.row, styles.divider, (pressed || generating) && { opacity: 0.5 }]}
                accessibilityRole="button"
                accessibilityLabel="卸载模型，释放内存"
              >
                <Ionicons name="power" size={18} color={colors.danger} />
                <Text style={[styles.rowTitle, { flex: 1, color: colors.danger }]}>卸载模型（释放内存）</Text>
              </Pressable>
            ) : null}
          </View>

          {llm.installedModels.length > 0 ? (
            <>
              <View style={styles.sectionHead}>
                <Text style={type.overline}>已下载 · {llm.installedModels.length}</Text>
              </View>
              <View style={[styles.group, { marginTop: 0 }]}>
                {llm.installedModels.map((m, i) => {
                  const active = settings.modelPath === m.path;
                  return (
                    <View key={m.path} style={[styles.row, i > 0 && styles.divider, active && { backgroundColor: colors.mossTint }]}>
                      <View style={[styles.tile, active && { backgroundColor: colors.moss }]}>
                        <Ionicons name={active ? "hardware-chip" : "hardware-chip-outline"} size={16} color={active ? colors.white : colors.moss} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{m.name}</Text>
                        <View style={styles.metaRow}>
                          <Text style={styles.meta}>{formatBytes(m.sizeBytes)}</Text>
                          {active ? <Text style={styles.tag}>当前模型</Text> : null}
                        </View>
                      </View>
                      {!active || status !== "ready" ? (
                        <Pressable onPress={() => void llm.selectInstalled(m)} hitSlop={8} style={({ pressed }) => [styles.useBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={"使用 " + m.name}>
                          <Text style={styles.useBtnText}>使用</Text>
                        </Pressable>
                      ) : null}
                      <Pressable onPress={() => void llm.deleteInstalledModel(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={"删除 " + m.name} style={({ pressed }) => [styles.trash, pressed && { backgroundColor: colors.dangerSoft }]}>
                        {({ pressed }) => <Ionicons name="trash-outline" size={16} color={pressed ? colors.danger : colors.ink3} />}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          <View style={styles.sectionHead}>
            <Text style={type.overline}>推荐模型 · App 内下载</Text>
          </View>
          <View style={[styles.group, { marginTop: 0 }]}>
            {MODEL_PRESETS.map((p, i) => {
              const dl = llm.downloadingId === p.id;
              const anyDl = llm.downloadingId !== null;
              const disabled = anyDl || locked;
              return (
                <PressableScale key={p.id} onPress={() => void llm.downloadModel(p)} disabled={disabled} scaleTo={0.99} style={[styles.row, i > 0 && styles.divider, disabled && !dl && { opacity: 0.45 }]} pressedStyle={{ backgroundColor: colors.sunken }} accessibilityRole="button" accessibilityLabel={"下载 " + p.name + " " + p.quant} accessibilityState={{ busy: dl }}>
                  <View style={styles.tile}>
                    <Ionicons name="cube-outline" size={16} color={colors.moss} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.quant}>{p.quant}</Text>
                      <Text style={styles.meta}>{p.sizeMB} MB</Text>
                    </View>
                    <Text style={[type.caption, { marginTop: 3 }]}>{p.note}</Text>
                  </View>
                  <View style={[styles.dlPill, dl && styles.dlPillActive]}>
                    {dl ? <ActivityIndicator size="small" color={colors.moss} style={{ transform: [{ scale: 0.75 }] }} /> : <Ionicons name="arrow-down" size={13} color={colors.moss} />}
                    <Text style={styles.dlAction}>{dl ? "下载中" : "下载"}</Text>
                  </View>
                </PressableScale>
              );
            })}
          </View>
          {llm.downloadMsg ? <Notice tone="error" text={llm.downloadMsg} style={{ marginTop: space.md }} /> : null}
          {error ? <Notice tone="error" text={error} style={{ marginTop: space.md }} /> : null}
        </>
      )}

      <View style={styles.steps}>
        <Text style={[type.overline, { marginBottom: space.sm }]}>工作方式</Text>
        {STEPS.map((s, i) => (
          <View key={s.text} style={styles.step}>
            <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
            <Text style={[type.small, { flex: 1 }]}>{s.text}</Text>
            <Ionicons name={s.icon} size={15} color={colors.ink3} />
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  unsupported: { alignItems: "center", gap: 8, paddingVertical: space.xl, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  sectionHead: { marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 2 },
  tile: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.mossTint, alignItems: "center", justifyContent: "center" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  meta: { fontSize: 12, color: colors.ink3 },
  quant: { ...type.mono, fontSize: 12, color: colors.ink2, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: colors.sunken, overflow: "hidden" },
  tag: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi, color: colors.moss, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.mossSoft, overflow: "hidden" },
  dlPill: { flexDirection: "row", alignItems: "center", gap: 3, height: 30, paddingHorizontal: 11, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.mossSoft, backgroundColor: colors.paper },
  dlPillActive: { backgroundColor: colors.mossTint, paddingLeft: 4 },
  dlAction: { fontSize: 12.5, fontWeight: "700", fontFamily: fonts.bold, color: colors.moss },
  useBtn: { height: 30, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.moss },
  useBtnText: { fontSize: 12.5, fontWeight: "700", fontFamily: fonts.bold, color: colors.white },
  trash: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginRight: -6 },
  stateCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  stateIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  stateTitle: { fontSize: 15, fontWeight: "700", fontFamily: fonts.bold },
  group: { marginTop: space.md, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 56 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  rowTitle: { fontSize: 15, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink },
  steps: { marginTop: space.xl, paddingHorizontal: 2 },
  step: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7 },
  stepNum: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: colors.lineStrong, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi, color: colors.ink2 },
});
