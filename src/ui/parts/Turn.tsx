// One question → answer exchange in the thread: question bubble, answer, notices and expandable sources.
import {
  Ionicons } from "@expo/vector-icons";
import { useState,
  type ReactNode } from "react";
import { Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../i18n";
import { openableUrl, urlHost } from "../../logic/links.ts";
import type { LocalCitation, QAResult, QAScope } from "../../logic/qa.ts";
import { animateLayout, FadeIn, Notice, Skeleton, TypingDots } from "../components.tsx";
import { citationMeta, SCOPE_LABELS } from "../format.ts";
import { colors, radius, shadow, space, type, fonts } from "../theme.ts";

export interface TurnData {
  id: number;
  query: string;
  scope: QAScope;
  /** null while retrieval is still running. */
  result: QAResult | null;
  /** On-device LLM answer; null = show the extractive answer. "" = generation started, nothing streamed yet. */
  llm: string | null;
  llmNote: string | null;
  llmError: string | null;
  stopped: boolean;
}

interface Props {
  turn: TurnData;
  generating: boolean;
  stopping: boolean;
  memoryEmpty: boolean;
  onStop: () => void;
  onImport: () => void;
  onRetryAll: (query: string) => void;
}

function citeKey(c: LocalCitation): string {
  return c.origin + ":" + c.id + ":" + c.rank;
}

export default function Turn({ turn, generating, stopping, memoryEmpty, onStop, onImport, onRetryAll }: Props) {
  const { result } = turn;
  const showLlm = turn.llm !== null;

  const label = generating
    ? stopping ? "正在停止…" : "端侧模型生成中"
    : showLlm
      ? turn.stopped ? "端侧模型 · 已停止（内容不完整）" : "端侧模型 · 依据检索片段生成"
      : "抽取式回答";

  return (
    <View style={styles.turn}>
      <FadeIn offset={6} style={styles.qWrap}>
        <View style={styles.qBubble} accessible accessibilityLabel={"问题：" + turn.query + "，范围：" + SCOPE_LABELS[turn.scope]}>
          <Text style={styles.qText} selectable>{turn.query}</Text>
        </View>
        {turn.scope !== "all" ? <Text style={styles.qScope}>{SCOPE_LABELS[turn.scope]}</Text> : null}
      </FadeIn>

      {!result ? (
        <View style={styles.answer} accessibilityLabel="正在检索" accessible>
          <AnswerHead icon="search" label="正在检索…" />
          <Skeleton width="92%" style={{ marginTop: 4 }} />
          <Skeleton width="78%" style={{ marginTop: 10 }} />
          <Skeleton width="56%" style={{ marginTop: 10 }} />
        </View>
      ) : (
        <FadeIn delay={60}>
          <View style={styles.answer} accessibilityLiveRegion="polite">
            <AnswerHead
              icon={showLlm ? "sparkles" : "reader-outline"}
              label={label}
              warn={turn.stopped && !generating}
              busy={generating}
              right={null}
            />

            {result.notice ? (
              <Notice
                tone="warn"
                text={result.notice}
                action={memoryEmpty ? "导入我的资料" : undefined}
                onAction={memoryEmpty ? onImport : undefined}
                style={styles.gap}
              />
            ) : null}
            {turn.llmNote ? <Notice tone="info" text={turn.llmNote} style={styles.gap} /> : null}
            {turn.llmError ? <Notice tone="error" text={turn.llmError} style={styles.gap} /> : null}

            {showLlm && turn.llm === "" ? (
              <View style={styles.pending}>
                <TypingDots />
                <Text style={type.caption}>正在依据 {result.citations.length} 段检索片段生成…</Text>
              </View>
            ) : result.citations.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>{result.text}</Text>
                <Text style={type.small}>换个更具体的关键词（基因名、方法名、疾病名），或扩大检索范围。</Text>
                {turn.scope !== "all" ? (
                  <Pressable onPress={() => onRetryAll(turn.query)} accessibilityRole="button" accessibilityLabel="在全部范围重新检索" style={({ pressed }) => [styles.retry, pressed && { opacity: 0.6 }]}>
                    <Ionicons name="refresh" size={14} color={colors.moss} />
                    <Text style={styles.retryText}>在「全部」中重试</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : showLlm ? (
              <Text style={type.body} selectable>{turn.llm}</Text>
            ) : (
              <AnswerText text={result.text} />
            )}
          </View>

          {result.citations.length > 0 ? <Sources citations={result.citations} /> : null}
        </FadeIn>
      )}
    </View>
  );
}

const COLLAPSE_CHARS = 260;
const COLLAPSED_LINES = 7;

/** Extractive answers repeat every source inline, so long ones start collapsed (sources are listed below). */
function AnswerText({ text }: { text: string }) {
  const long = text.length > COLLAPSE_CHARS;
  const [open, setOpen] = useState(!long);
  return (
    <View>
      <Text style={type.body} selectable={open} numberOfLines={open ? undefined : COLLAPSED_LINES}>{text}</Text>
      {long ? (
        <Pressable
          onPress={() => { animateLayout(); setOpen((v) => !v); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={open ? "收起回答" : "展开完整回答"}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.moreText}>{open ? "收起" : "展开完整回答"}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={13} color={colors.moss} />
        </Pressable>
      ) : null}
    </View>
  );
}

function AnswerHead({ icon, label, warn, busy, right }: { icon: keyof typeof Ionicons.glyphMap; label: string; warn?: boolean; busy?: boolean; right?: ReactNode }) {
  const chipBg = warn ? colors.amberSoft : colors.sunken;
  const chipInk = warn ? colors.amber : colors.ink2;
  return (
    <View style={styles.aHead}>
      <View style={[styles.aMark, warn && { backgroundColor: colors.amber }]}>
        {busy ? <TypingDots color={colors.white} /> : <Ionicons name={icon} size={14} color={colors.white} />}
      </View>
      <Text style={styles.aName}>拜文</Text>
      <View style={[styles.statusChip, { backgroundColor: chipBg }]}><Text style={[styles.statusChipText, { color: chipInk }]} numberOfLines={1}>{label}</Text></View>
      {right}
    </View>
  );
}

function Sources({ citations }: { citations: LocalCitation[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const hasMem = citations.some((c) => c.origin === "memory");
  const hasCorpus = citations.some((c) => c.origin === "corpus");

  const toggle = (key: string) => {
    animateLayout();
    setOpen((cur) => (cur === key ? null : key));
  };
  const openLink = (key: string, url: string) => {
    setLinkError(null);
    Linking.openURL(url).catch(() => setLinkError(key));
  };

  return (
    <View style={styles.sources}>
      <View style={styles.srcHead}>
        <Text style={type.overline}>来源 · {citations.length}</Text>
        <View style={styles.legend}>
          {hasMem ? <Legend color={colors.moss} label="用户记忆" /> : null}
          {hasCorpus ? <Legend color={colors.indigo} label="站点语料" /> : null}
        </View>
      </View>
      <View style={styles.srcList}>
        {citations.map((c, i) => {
          const key = citeKey(c);
          const isOpen = open === key;
          const url = openableUrl(c.url);
          const isMem = c.origin === "memory";
          const tint = isMem ? colors.moss : colors.goldInk;
          const meta = citationMeta(c);
          return (
            <Pressable
              key={key}
              onPress={() => toggle(key)}
              style={({ pressed }) => [styles.src, pressed && { backgroundColor: colors.mossTint }]}
              accessibilityRole="button"
              accessibilityLabel={"来源 " + c.rank + "，" + (isMem ? "用户记忆" : "站点语料") + "：" + c.title}
              accessibilityHint={isOpen ? "收起原文" : "展开原文"}
              accessibilityState={{ expanded: isOpen }}
            >
              <View style={[styles.rank, { backgroundColor: isMem ? colors.mossSoft : colors.indigoSoft }]}>
                <Text style={[styles.rankText, { color: tint }]}>{c.rank}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.srcTitle} numberOfLines={isOpen ? undefined : 2}>{c.title}</Text>
                {meta ? <Text style={styles.srcMeta} numberOfLines={isOpen ? undefined : 1}>{meta}</Text> : null}
                <Text style={[styles.srcSnippet, isOpen && styles.srcFull]} numberOfLines={isOpen ? undefined : 2} selectable={isOpen}>
                  {isOpen && c.fullText ? c.fullText : c.snippet}
                </Text>
                {c.url && (isOpen || url) ? (
                  <View style={styles.linkBlock}>
                    {url ? (
                      <Pressable
                        onPress={() => openLink(key, url)}
                        accessibilityRole="link"
                        accessibilityLabel={"在浏览器打开原文：" + urlHost(url)}
                        hitSlop={6}
                        style={({ pressed }) => [styles.linkBtn, { borderColor: isMem ? colors.mossSoft : colors.indigoSoft }, pressed && { backgroundColor: isMem ? colors.mossTint : colors.indigoTint }]}
                      >
                        <Text style={[styles.linkText, { color: tint }]} numberOfLines={1}>{urlHost(url)}</Text>
                        <Ionicons name="arrow-up-outline" size={12} color={tint} style={{ transform: [{ rotate: "45deg" }] }} />
                      </Pressable>
                    ) : null}
                    {isOpen || linkError === key ? <Text style={styles.url} selectable>{c.url}</Text> : null}
                    {linkError === key ? <Text style={styles.linkErr}>无法打开链接，可长按上方地址复制。</Text> : null}
                  </View>
                ) : null}
              </View>
              <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.ink3} style={{ marginTop: 2 }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  turn: { marginBottom: space.xxl },
  gap: { marginBottom: space.md },

  qWrap: { alignItems: "flex-end", marginBottom: space.lg },
  qBubble: { maxWidth: "80%", backgroundColor: colors.moss, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  qText: { color: colors.white, fontSize: 16, lineHeight: 23 },
  qScope: { ...type.caption, fontSize: 12, marginTop: 4, marginRight: 4 },

  answer: { paddingHorizontal: 0 },
  aHead: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: space.md },
  aMark: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.night },
  aName: { fontSize: 14, lineHeight: 18, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  statusChip: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center" },
  statusChipText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi },
  aLabel: { fontSize: 12.5, fontWeight: "700", fontFamily: fonts.bold },
  stopChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.sunken },
  stopChipText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  more: { flexDirection: "row", alignItems: "center", gap: 3, alignSelf: "flex-start", marginTop: 8 },
  moreText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.moss },
  pending: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },

  empty: { gap: 6, padding: space.lg, borderRadius: 16, backgroundColor: colors.paper },
  emptyTitle: { ...type.heading },
  retry: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.mossTint },
  retryText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.bold, color: colors.moss },

  sources: { marginTop: space.xl },
  srcHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.sm, paddingHorizontal: 2 },
  legend: { flexDirection: "row", gap: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 12, color: colors.ink3, fontWeight: "600", fontFamily: fonts.semi },
  srcList: { gap: 10 },
  src: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 14, paddingVertical: 14, backgroundColor: colors.paper, borderRadius: 14 },
  srcDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  rank: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 1 },
  rankText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.semi },
  srcTitle: { fontSize: 15, lineHeight: 21, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  srcMeta: { fontSize: 12, color: colors.ink3, marginTop: 3 },
  srcSnippet: { fontSize: 14, lineHeight: 21, color: colors.ink2, marginTop: 6 },
  srcFull: { fontSize: 13.5, lineHeight: 21.5, color: colors.ink, marginTop: 10 },
  linkBlock: { marginTop: 10, gap: 6 },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1 },
  linkText: { flexShrink: 1, fontSize: 12, fontWeight: "700", fontFamily: fonts.bold },
  url: { fontSize: 12, color: colors.ink3 },
  linkErr: { fontSize: 12, color: colors.danger },
});
